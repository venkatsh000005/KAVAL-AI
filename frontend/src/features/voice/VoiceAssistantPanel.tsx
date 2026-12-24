import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Mic, MicOff, Square, Volume2, X } from 'lucide-react';
import { cn } from '../../utils/cn';
import { useI18n } from '../../i18n/I18nContext';
import { Button, IconButton } from '../../ui/Button';
import { Badge } from '../../ui/Badge';
import { SelectField } from '../../ui/Input';
import { ALL_DESTINATIONS } from '../../layout/nav';

/**
 * Multilingual voice assistant.
 *
 * Runs entirely in the browser against the Web Speech API — no complaint text
 * ever leaves the machine. Chrome and Edge expose speech recognition; when it
 * is unavailable the panel still reads the current workspace aloud and says
 * plainly that dictation is unsupported rather than silently doing nothing.
 *
 * Sensitive actions (signing out, escalating a case) are never triggered
 * directly by a spoken command: the panel asks for confirmation first.
 */

interface VoiceAssistantPanelProps {
  open: boolean;
  onClose: () => void;
}

type RecognitionStatus = 'idle' | 'listening' | 'denied' | 'unsupported' | 'error';

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  abort?: () => void;
  onresult: ((event: any) => void) | null;
  onerror: ((event: any) => void) | null;
  onend: (() => void) | null;
}

function getRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** Tamil-first command matching so Tanglish phrasing still resolves. */
const COMMAND_ALIASES: { path: string; words: string[] }[] = [
  { path: '/', words: ['dashboard', 'home', 'command center', 'டாஷ்போர்டு', 'மையம்'] },
  { path: '/complaints', words: ['complaint', 'complaints', 'புகார்', 'புகார்கள்'] },
  { path: '/complaints/new', words: ['new complaint', 'புதிய புகார்'] },
  { path: '/review', words: ['review', 'queue', 'சரிபார்ப்பு'] },
  { path: '/evidence', words: ['evidence', 'சான்று'] },
  { path: '/graph', words: ['graph', 'network', 'பிணையம்'] },
  { path: '/heatmap', words: ['map', 'heatmap', 'வரைபடம்'] },
  { path: '/alerts', words: ['alerts', 'எச்சரிக்கை'] },
  { path: '/reports', words: ['report', 'reports', 'அறிக்கை'] },
  { path: '/risk', words: ['risk', 'ஆபத்து'] },
  { path: '/search', words: ['search', 'தேடு'] },
];

export default function VoiceAssistantPanel({ open, onClose }: VoiceAssistantPanelProps) {
  const { t, locale, setLocale } = useI18n();
  const navigate = useNavigate();

  const [status, setStatus] = useState<RecognitionStatus>('idle');
  const [transcript, setTranscript] = useState('');
  const [feedback, setFeedback] = useState('');
  const [speaking, setSpeaking] = useState(false);
  const [rate, setRate] = useState(1);
  const [pending, setPending] = useState<{ path: string; label: string } | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const supported = useMemo(() => Boolean(getRecognitionCtor()) && 'speechSynthesis' in window, []);

  const speechLang = locale === 'ta' ? 'ta-IN' : 'en-IN';

  // KAVAL_PANEL_STOP_FIX
  const stopSpeaking = useCallback(() => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    setSpeaking(false);
  }, []);

  const stopListening = useCallback(() => {
    const r = recognitionRef.current;
    recognitionRef.current = null;
    if (r) { r.onresult = null; r.onerror = null; r.onend = null; try { if (r.abort) r.abort(); else r.stop(); } catch {} }
    setStatus((current) => (current === 'listening' ? 'idle' : current));
  }, []);

  useEffect(() => {
    if (!open) {
      stopListening();
      stopSpeaking();
    }
  }, [open, stopListening, stopSpeaking]);

  useEffect(() => () => stopSpeaking(), [stopSpeaking]);

  const speak = useCallback(
    (text: string) => {
      if (!('speechSynthesis' in window) || !text.trim()) return;
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text.slice(0, 4000));
      utterance.lang = speechLang;
      utterance.rate = rate;
      utterance.onend = () => setSpeaking(false);
      utterance.onerror = () => setSpeaking(false);
      setSpeaking(true);
      window.speechSynthesis.speak(utterance);
    },
    [rate, speechLang],
  );

  /** Reads the visible workspace rather than a canned script. */
  const readWorkspace = useCallback(() => {
    const main = document.getElementById('kaval-main');
    const text = main?.innerText?.replace(/\s+/g, ' ').trim() ?? '';
    if (!text) {
      setFeedback(locale === 'ta' ? 'படிக்க உள்ளடக்கம் இல்லை.' : 'There is no workspace content to read.');
      return;
    }
    speak(text);
  }, [locale, speak]);

  const handleCommand = useCallback(
    (spoken: string) => {
      const phrase = spoken.toLowerCase();

      if (phrase.includes('stop') || phrase.includes('நிறுத்து')) {
        stopSpeaking();
        setFeedback(locale === 'ta' ? 'வாசிப்பு நிறுத்தப்பட்டது.' : 'Read-aloud stopped.');
        return;
      }

      if (phrase.includes('read') || phrase.includes('வாசி') || phrase.includes('படி')) {
        readWorkspace();
        setFeedback(locale === 'ta' ? 'தற்போதைய பணியிடம் வாசிக்கப்படுகிறது.' : 'Reading the current workspace aloud.');
        return;
      }

      if (phrase.includes('sign out') || phrase.includes('logout')) {
        setPending({ path: '/logout', label: t('nav.signOut') });
        setFeedback(locale === 'ta' ? 'உறுதிப்படுத்தல் தேவை.' : 'Confirmation required before signing out.');
        return;
      }

      const match = COMMAND_ALIASES.find((entry) => entry.words.some((word) => phrase.includes(word)));
      if (match) {
        const destination = ALL_DESTINATIONS.find((item) => item.path === match.path);
        if (destination) {
          navigate(destination.path);
          setFeedback(`${locale === 'ta' ? 'திறக்கப்படுகிறது' : 'Opening'} ${t(destination.labelKey)}`);
          return;
        }
      }

      setFeedback(
        locale === 'ta'
          ? 'கட்டளை புரியவில்லை. "புகார்கள்", "வரைபடம்", "அறிக்கை" அல்லது "வாசி" எனச் சொல்லவும்.'
          : 'Command not recognised. Try "complaints", "heatmap", "reports", "read aloud" or "stop".',
      );
    },
    [locale, navigate, readWorkspace, stopSpeaking, t],
  );

  const startListening = useCallback(async () => {
    const Ctor = getRecognitionCtor();
    if (!Ctor) {
      setStatus('unsupported');
      return;
    }

    const recognition = new Ctor();
    recognition.lang = speechLang;
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.onresult = (event: any) => {
      const spoken = event.results?.[0]?.[0]?.transcript ?? '';
      setTranscript(spoken);
      if (spoken) handleCommand(spoken);
    };
    recognition.onerror = (event: any) => {
      const code = event?.error;
      setStatus(code === 'not-allowed' || code === 'service-not-allowed' ? 'denied' : 'error');
      setFeedback(
        locale === 'ta'
          ? `குரல் பிழை: ${code ?? 'unknown'}`
          : `Voice recognition error: ${code ?? 'unknown'}. Speak again or use the search field.`,
      );
    };
    recognition.onend = () => {
      setStatus(current => current === 'listening' ? 'idle' : current);
      recognitionRef.current = null;
    };

    recognitionRef.current = recognition;
    setTranscript('');
    setFeedback(locale === 'ta' ? 'கேட்கிறது…' : 'Listening…');
    setStatus('listening');
    try {
      recognition.start();
    } catch {
      setStatus('error');
    }
  }, [handleCommand, locale, speechLang]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-90 flex justify-end" role="dialog" aria-modal="true" aria-label={t('nav.voice')}>
      <div className="absolute inset-0 bg-black/50 backdrop-blur-xs animate-[fadeIn_150ms_ease-out]" onClick={onClose} aria-hidden />

      <section className="relative flex h-full w-[min(400px,100vw)] flex-col border-l border-line bg-surface shadow-float animate-[slideInRight_200ms_var(--ease-out)]">
        <header className="flex items-center gap-2 border-b border-line px-3 py-2.5">
          <Mic className="size-4 text-gold" aria-hidden />
          <h2 className="flex-1 text-[13px] font-semibold text-ink font-display">{t('nav.voice')}</h2>
          <IconButton label={t('common.close')} size="sm" onClick={onClose}>
            <X className="size-4" />
          </IconButton>
        </header>

        <div className="flex-1 space-y-4 overflow-y-auto p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-secondary">{t('common.language')}</span>
            <Badge tone={supported ? 'success' : 'neutral'} dot>
              {supported ? (locale === 'ta' ? 'ஆதரவு உள்ளது' : 'Supported') : locale === 'ta' ? 'ஆதரவு இல்லை' : 'Unsupported'}
            </Badge>
          </div>

          <SelectField
            label={t('common.language')}
            value={locale}
            onChange={(event) => setLocale(event.target.value === 'ta' ? 'ta' : 'en')}
            options={[
              { value: 'en', label: 'English (en-IN)' },
              { value: 'ta', label: 'தமிழ் (ta-IN)' },
            ]}
          />

          <div className="rounded-md border border-line bg-inset p-3">
            <Button
              variant={status === 'listening' ? 'danger' : 'primary'}
              fullWidth
              size="lg"
              onClick={status === 'listening' ? stopListening : startListening}
              leftIcon={status === 'listening' ? <MicOff className="size-4" /> : <Mic className="size-4" />}
            >
              {status === 'listening'
                ? locale === 'ta'
                  ? 'கேட்பதை நிறுத்து'
                  : 'Stop listening'
                : locale === 'ta'
                  ? 'கட்டளையைச் சொல்லவும்'
                  : 'Speak a command'}
            </Button>

            {transcript && (
              <p className="mt-2.5 rounded-xs border border-line bg-surface px-2 py-1.5 text-[12px] text-ink">
                “{transcript}”
              </p>
            )}
            {feedback && <p className="mt-2 text-[11.5px] leading-snug text-secondary">{feedback}</p>}

            {(status === 'denied' || status === 'unsupported' || status === 'error') && (
              <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-snug text-warning">
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                {status === 'unsupported'
                  ? locale === 'ta'
                    ? 'இந்த உலாவி குரல் அறிதலை ஆதரிக்கவில்லை. Chrome அல்லது Edge பயன்படுத்தவும்.'
                    : 'This browser does not expose speech recognition. Use Chrome or Edge, or use the search field.'
                  : status === 'denied'
                    ? locale === 'ta'
                      ? 'மைக்ரோஃபோன் அனுமதி தேவை.'
                      : 'Microphone access is blocked. Allow it and retry.'
                    : locale === 'ta'
                      ? 'குரல் சேவை கிடைக்கவில்லை.'
                      : 'The speech service did not respond. Retry.'}
              </p>
            )}
          </div>

          <div className="space-y-2 rounded-md border border-line p-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-dim font-mono">
              {locale === 'ta' ? 'வாசிப்பு' : 'Read aloud'}
            </p>
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" className="flex-1" onClick={readWorkspace} leftIcon={<Volume2 className="size-3.5" />}>
                {locale === 'ta' ? 'பணியிடத்தை வாசி' : 'Read workspace'}
              </Button>
              <Button variant="ghost" size="sm" onClick={stopSpeaking} aria-pressed={speaking} leftIcon={<Square className="size-3" />}>
                {locale === 'ta' ? 'நிறுத்து' : 'Stop'}
              </Button>
            </div>

            <label className="flex items-center gap-2 pt-1 text-[11px] text-secondary">
              <span className="shrink-0">{locale === 'ta' ? 'வேகம்' : 'Speed'}</span>
              <input
                type="range"
                min={0.6}
                max={1.6}
                step={0.1}
                value={rate}
                onChange={(event) => setRate(Number(event.target.value))}
                className="flex-1 accent-[var(--accent)] cursor-pointer"
                aria-label={locale === 'ta' ? 'பேச்சு வேகம்' : 'Speech rate'}
              />
              <span className="w-8 shrink-0 text-right font-mono text-[10.5px] text-ink tabular-nums">{rate.toFixed(1)}×</span>
            </label>
          </div>

          <div className="rounded-md border border-line bg-inset p-3">
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-dim font-mono">
              {locale === 'ta' ? 'கட்டளைகள்' : 'Commands'}
            </p>
            <ul className="space-y-1 text-[11.5px] text-secondary">
              {[
                locale === 'ta' ? '"புகார்கள்" — புகார் பதிவைத் திற' : '"complaints" — open the register',
                locale === 'ta' ? '"வரைபடம்" — மாவட்ட வரைபடம்' : '"heatmap" — district map',
                locale === 'ta' ? '"அறிக்கை" — அறிக்கைகள்' : '"reports" — report workspaces',
                locale === 'ta' ? '"வாசி" — தற்போதைய பணியிடம்' : '"read aloud" — current workspace',
                locale === 'ta' ? '"நிறுத்து" — வாசிப்பை நிறுத்து' : '"stop" — stop speaking',
              ].map((line) => (
                <li key={line} className={cn(locale === 'ta' && 'font-tamil leading-relaxed')}>
                  {line}
                </li>
              ))}
            </ul>
            <p className="mt-2 border-t border-line pt-2 text-[10.5px] leading-snug text-dim">
              {locale === 'ta'
                ? 'முக்கியமான செயல்கள் குரல் மூலம் நேரடியாகச் செயல்படுத்தப்படாது; உறுதிப்படுத்தல் கேட்கப்படும்.'
                : 'Sensitive actions are never executed from a voice command directly — confirmation is requested first.'}
            </p>
          </div>
        </div>

        {pending && (
          <div className="border-t border-line bg-danger-wash p-3">
            <p className="text-[12px] text-ink">
              {locale === 'ta' ? 'வெளியேற வேண்டுமா?' : 'Sign out of this session?'}
            </p>
            <div className="mt-2 flex gap-2">
              <Button
                variant="danger"
                size="sm"
                onClick={() => {
                  setPending(null);
                  navigate('/logout');
                }}
              >
                {t('common.confirm')}
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setPending(null)}>
                {t('common.cancel')}
              </Button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
