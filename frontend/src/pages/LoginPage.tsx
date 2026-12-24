import { InstallKaval } from '../InstallKaval';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, Eye, EyeOff, Lock, ShieldCheck, User } from 'lucide-react';
import { cn } from '../utils/cn';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { Button } from '../ui/Button';

/**
 * Cinematic login plate.
 *
 * Left 55% is the branding film; right 45% is the credential panel.
 *
 * The video carries no controls of any kind. There is no native `controls`
 * attribute, no custom play/pause/volume/progress/fullscreen chrome, no
 * click handler on the element, and `pointer-events: none` so nothing can be
 * hit even by accident. It autoplays muted on inline loop, and every failure
 * path — reduced motion, a handset, a browser that refuses to autoplay, a
 * decode error — falls through to a composed static emblem instead of an empty
 * rectangle. The form renders and is focusable immediately; it never waits on
 * the 2.4 MB film.
 */

const VIDEO_SRC = '/brand/kaval-login.mp4?v=clean2026';
const EMBLEM_SRC = '/brand/kaval-icon.png';

function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() =>
    typeof window === 'undefined' ? false : window.matchMedia(query).matches,
  );

  useEffect(() => {
    const list = window.matchMedia(query);
    const onChange = (event: MediaQueryListEvent) => setMatches(event.matches);
    setMatches(list.matches);
    list.addEventListener('change', onChange);
    return () => list.removeEventListener('change', onChange);
  }, [query]);

  return matches;
}

/** Composed still used wherever the film cannot run. Pure CSS and SVG, so it
 *  costs no extra bytes and always matches the palette. */
const StaticEmblemBackdrop: React.FC<{ ariaHidden?: boolean }> = ({ ariaHidden = true }) => (
  <div
    className="absolute inset-0 overflow-hidden bg-[#081C40]"
    aria-hidden={ariaHidden}
    style={{ backgroundImage: 'var(--gradient-emblem)' }}
  >
    <div
      className="absolute inset-0 opacity-70"
      style={{
        backgroundImage:
          'radial-gradient(circle at 50% 46%, rgba(0,207,232,0.10), transparent 58%), radial-gradient(circle at 22% 82%, rgba(212,175,55,0.08), transparent 52%)',
      }}
    />
    <svg
      className="absolute left-1/2 top-1/2 h-[128%] w-[128%] -translate-x-1/2 -translate-y-1/2 opacity-[0.16]"
      viewBox="0 0 600 600"
      fill="none"
      aria-hidden
    >
      {[290, 232, 168, 104, 58].map((radius) => (
        <circle key={radius} cx="300" cy="300" r={radius} stroke="#00CFE8" strokeWidth="0.6" />
      ))}
      {Array.from({ length: 24 }).map((_, index) => {
        const angle = (index / 24) * Math.PI * 2;
        return (
          <line
            key={index}
            x1={300 + Math.cos(angle) * 104}
            y1={300 + Math.sin(angle) * 104}
            x2={300 + Math.cos(angle) * 290}
            y2={300 + Math.sin(angle) * 290}
            stroke="#D4AF37"
            strokeWidth="0.35"
            opacity="0.5"
          />
        );
      })}
    </svg>
    <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
      <div className="relative grid size-44 place-items-center rounded-full border border-[#D4AF37]/35 bg-[#080D17]/50 backdrop-blur-xs sm:size-56">
        <img src={EMBLEM_SRC} alt="" className="size-24 object-contain opacity-90 sm:size-32" />
      </div>
    </div>
  </div>
);

export interface LoginPageProps {
  needsSetup: boolean;
  onAuthenticated?: () => void;
  onSetupComplete?: () => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ needsSetup, onAuthenticated, onSetupComplete }) => {
  const { t, locale, setLocale } = useI18n();
  const { login, createInitialAdmin } = useAuth();
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const isHandset = useMediaQuery('(max-width: 767px)');
  const [videoFailed, setVideoFailed] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  const showVideo = !reducedMotion && !videoFailed;

  /* Some builds of Chrome leave an autoplaying inline video paused; nudging it
     once on mount is the only intervention, and there is still no UI for it. */
  useEffect(() => {
    const element = videoRef.current;
    if (!element || !showVideo) return;
    const attempt = element.play();
    if (attempt && typeof attempt.catch === 'function') {
      attempt.catch(() => setVideoFailed(true));
    }
  }, [showVideo]);

  const passwordTooShort = needsSetup && password.length > 0 && password.length < 10;

  const handleSubmit = useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault();
      setError('');

      if (!username.trim() || !password) {
        setError(t('validation.required'));
        return;
      }
      if (needsSetup && password.length < 10) {
        setError(t('validation.minLength', { count: 10 }));
        return;
      }

      setBusy(true);
      try {
        if (needsSetup) {
          await createInitialAdmin({ username: username.trim(), password, full_name: fullName.trim() || username.trim(), email: email.trim() || null });
          onSetupComplete?.();
        } else {
          await login(username.trim(), password);
        }
        onAuthenticated?.();
        navigate('/', { replace: true });
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : t('login.failed'));
      } finally {
        setBusy(false);
      }
    },
    [username, password, needsSetup, fullName, email, createInitialAdmin, login, navigate, onAuthenticated, onSetupComplete, t],
  );

  const brandLine = useMemo(
    () => (
      <div className="space-y-1">
        <p className="font-display text-[26px] font-bold leading-none tracking-[0.14em] text-[#F8FAFC] sm:text-[30px]">
          KAVAL <span className="text-gold">AI</span>
        </p>
        <p className="font-tamil text-[13px] text-[#94A3B8]">காவல் அறிவுத்திறன்</p>
      </div>
    ),
    [],
  );

  return (
    <div className="dark min-h-screen bg-[#080D17] text-ink">
      <div className="flex min-h-screen flex-col lg:flex-row">
        {/* ---------------------------------------------------------------- */}
        {/* LEFT — 55% — branding film                                       */}
        {/* ---------------------------------------------------------------- */}
        <section
          className="relative flex min-h-[300px] flex-col justify-end overflow-hidden lg:min-h-screen lg:w-[55%]"
          aria-label={`${t('brand.name')} — ${t('brand.subtitle')}`}
        >
          {showVideo ? (
            <video
              ref={videoRef}
              src={VIDEO_SRC}
              autoPlay
              muted
              loop
              playsInline
              preload="metadata"
              disablePictureInPicture
              controls={false}
              tabIndex={-1}
              aria-hidden="true"
              onLoadedData={() => setVideoReady(true)}
              onError={() => setVideoFailed(true)}
              className={cn(
                'pointer-events-none absolute inset-0 size-full select-none object-cover transition-opacity duration-500',
                videoReady ? 'opacity-100' : 'opacity-0',
              )}
              style={{ pointerEvents: 'none' }}
            />
          ) : (
            <StaticEmblemBackdrop />
          )}

          {/* Navy scrim: keeps the emblem readable and the wordmark legible. */}
          <div className="absolute inset-0" style={{ backgroundImage: 'var(--gradient-scrim)' }} aria-hidden />
          <div
            className="absolute inset-0 opacity-40"
            aria-hidden
            style={{
              backgroundImage:
                'radial-gradient(ellipse at 20% 100%, rgba(8,28,64,0.95), transparent 62%), radial-gradient(ellipse at 80% 0%, rgba(0,207,232,0.12), transparent 55%)',
            }}
          />

          {/* Route plate — vertical, technical, sits on the seam */}
          <div className="absolute right-4 top-8 hidden select-none lg:block" aria-hidden>
            <p className="vertical-rl font-mono text-[9.5px] uppercase tracking-[0.42em] text-[#94A3B8]/70">
              {t('login.routePlate')} · KVL-SEC-01
            </p>
          </div>

          <div className="relative z-10 flex flex-col gap-6 p-6 sm:p-10">
            <div className="flex items-center gap-3">
              <span className="grid size-11 place-items-center rounded-sm border border-[#D4AF37]/40 bg-[#080D17]/60 backdrop-blur-xs">
                <img src="/brand/kaval-icon.png" alt="KAVAL AI" className="size-10 object-contain" />
              </span>
              {brandLine}
            </div>

            <div className="max-w-md space-y-2">
              <p className="font-mono text-[10.5px] uppercase tracking-[0.28em] text-[#00CFE8]">{t('brand.subtitle')}</p>
              <h1 className="font-display text-[15px] font-medium uppercase tracking-[0.24em] text-[#F8FAFC]/85">
                {t('brand.tagline')}
              </h1>
              <p className="text-[12px] leading-relaxed text-[#94A3B8]">
                {t('brand.unit')} · {t('login.established')}
              </p>
            </div>

            <div className="flex items-center gap-3 border-t border-[#24344D]/70 pt-4">
              <span className="font-mono text-[9.5px] uppercase tracking-[0.18em] text-[#64748B]">
                {t('brand.syntheticNotice')}
              </span>
              {!showVideo && (
                <span className="ml-auto text-[9.5px] text-[#64748B]" title={t('login.videoUnavailable')}>
                  {reducedMotion ? t('a11y.reducedMotion') : isHandset ? t('login.videoUnavailable') : t('login.videoUnavailable')}
                </span>
              )}
            </div>
          </div>
        </section>

        {/* ---------------------------------------------------------------- */}
        {/* RIGHT — 45% — credential panel                                   */}
        {/* ---------------------------------------------------------------- */}
        <section className="flex flex-1 items-center justify-center border-t border-[#24344D]/60 bg-[#081C40] px-5 py-8 lg:w-[45%] lg:border-l lg:border-t-0 lg:px-10">
          <div className="w-full max-w-[352px]">
            {/* Circular emblem */}
            <div className="mb-6 flex items-center justify-between">
              <div className="relative">
                <div className="absolute inset-0 rounded-full blur-md" style={{ background: 'radial-gradient(circle, rgba(0,207,232,0.28), transparent 70%)' }} aria-hidden />
                <div className="relative grid size-[100px] place-items-center rounded-full border border-[#D4AF37]/45 bg-[#080D17] p-1">
                  <img src="/brand/kaval-logo.png" alt="KAVAL AI emblem" width={56} height={56} className="size-full rounded-full object-contain" />
                </div>
              </div>

              {/* Language */}
              <div className="flex flex-col items-end gap-1">
                <span className="font-mono text-[9px] uppercase tracking-[0.18em] text-[#64748B]">{t('login.language')}</span>
                <div className="flex items-center rounded-sm border border-[#24344D] p-0.5" role="group" aria-label={t('a11y.languageSwitch')}>
                  {(['en', 'ta'] as const).map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => setLocale(code)}
                      aria-pressed={locale === code}
                      className={cn(
                        'rounded-xs px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer',
                        code === 'ta' && 'font-tamil',
                        locale === code ? 'bg-[#15243B] text-[#F8FAFC]' : 'text-[#64748B] hover:text-[#94A3B8]',
                      )}
                    >
                      {code === 'en' ? 'English' : 'தமிழ்'}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <h2 className="font-display text-[20px] font-semibold leading-tight text-[#F8FAFC]">
              {needsSetup ? t('login.setupHeading') : t('login.heading')}
            </h2>
            <p className="mt-1.5 text-[12px] leading-relaxed text-[#94A3B8]">
              {needsSetup ? t('login.setupSubheading') : t('login.subheading')}
            </p>

            {error && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2 rounded-sm border border-[#FF8093]/40 bg-[#A50021]/20 px-2.5 py-2 text-[11.5px] leading-snug text-[#FFB3BE]"
              >
                <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-3.5" noValidate>
              <div className="space-y-1.5">
                <label htmlFor="login-username" className="block text-[11px] font-medium text-[#94A3B8]">
                  {t('login.username')}
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[#64748B]" aria-hidden />
                  <input
                    id="login-username"
                    name="username"
                    type="text"
                    autoComplete="username"
                    required
                    value={username}
                    onChange={(event) => setUsername(event.target.value)}
                    placeholder={t('login.usernamePlaceholder')}
                    aria-invalid={Boolean(error) || undefined}
                    className="h-10 w-full rounded-sm border border-[#24344D] bg-[#080D17] pl-8 pr-2.5 text-[13px] text-[#F8FAFC] placeholder:text-[#64748B] outline-none transition-colors hover:border-[#334766] focus-visible:border-[#00CFE8] focus-visible:ring-3 focus-visible:ring-[#00CFE8]/15"
                  />
                </div>
              </div>

              {needsSetup && (
                <>
                  <div className="space-y-1.5">
                    <label htmlFor="login-fullname" className="block text-[11px] font-medium text-[#94A3B8]">
                      {t('login.fullName')}
                    </label>
                    <input
                      id="login-fullname"
                      name="fullName"
                      type="text"
                      autoComplete="name"
                      required
                      value={fullName}
                      onChange={(event) => setFullName(event.target.value)}
                      placeholder={t('login.fullNamePlaceholder')}
                      className="h-10 w-full rounded-sm border border-[#24344D] bg-[#080D17] px-2.5 text-[13px] text-[#F8FAFC] placeholder:text-[#64748B] outline-none transition-colors hover:border-[#334766] focus-visible:border-[#00CFE8] focus-visible:ring-3 focus-visible:ring-[#00CFE8]/15"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="login-email" className="block text-[11px] font-medium text-[#94A3B8]">
                      {t('login.emailOptional')}
                    </label>
                    <input
                      id="login-email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      placeholder={t('login.emailPlaceholder')}
                      className="h-10 w-full rounded-sm border border-[#24344D] bg-[#080D17] px-2.5 text-[13px] text-[#F8FAFC] placeholder:text-[#64748B] outline-none transition-colors hover:border-[#334766] focus-visible:border-[#00CFE8] focus-visible:ring-3 focus-visible:ring-[#00CFE8]/15"
                    />
                  </div>
                </>
              )}

              <div className="space-y-1.5">
                <label htmlFor="login-password" className="block text-[11px] font-medium text-[#94A3B8]">
                  {t('login.password')}
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[#64748B]" aria-hidden />
                  <input
                    id="login-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={needsSetup ? 'new-password' : 'current-password'}
                    required
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder={t('login.passwordPlaceholder')}
                    aria-invalid={passwordTooShort || Boolean(error) || undefined}
                    aria-describedby={needsSetup ? 'login-password-hint' : undefined}
                    className={cn(
                      'h-10 w-full rounded-sm border bg-[#080D17] pl-8 pr-10 text-[13px] text-[#F8FAFC] placeholder:text-[#64748B] outline-none transition-colors',
                      passwordTooShort
                        ? 'border-[#FF8093]/60 focus-visible:border-[#FF8093] focus-visible:ring-3 focus-visible:ring-[#FF8093]/15'
                        : 'border-[#24344D] hover:border-[#334766] focus-visible:border-[#00CFE8] focus-visible:ring-3 focus-visible:ring-[#00CFE8]/15',
                    )}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((current) => !current)}
                    aria-label={showPassword ? t('login.hidePassword') : t('login.showPassword')}
                    aria-pressed={showPassword}
                    className="absolute right-1.5 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-xs text-[#64748B] transition-colors hover:bg-[#15243B] hover:text-[#94A3B8] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                  </button>
                </div>
                {needsSetup && (
                  <p id="login-password-hint" className={cn('text-[10.5px]', passwordTooShort ? 'text-[#FFB3BE]' : 'text-[#64748B]')}>
                    {t('login.passwordMin')}
                  </p>
                )}
              </div>

              <Button type="submit" variant="primary" size="lg" fullWidth loading={busy} className="mt-1">
                {busy ? t('login.submitting') : needsSetup ? t('login.submitSetup') : t('login.submit')}
              </Button>
            </form>
<InstallKaval tamil={locale === 'ta'} />

            <p className="mt-5 border-t border-[#24344D]/60 pt-3 text-[10.5px] leading-relaxed text-[#64748B]">
              {t('login.sessionNote')}
            </p>
            <p className="mt-1.5 font-mono text-[9px] uppercase tracking-[0.16em] text-[#475569]">
              {t('brand.authority')}
            </p>
          </div>
        </section>
      </div>
    </div>
  );
};
