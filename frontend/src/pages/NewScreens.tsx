import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  FilePlus2,
  Info,
  Keyboard,
  Languages,
  Loader2,
  Save,
  ShieldCheck,
  Sun,
  Moon,
  AlertTriangle,
  Inbox,
  Mic,
} from 'lucide-react';
import { cn } from '../utils/cn';
import { apiFetch } from '../api';
import { useI18n } from '../i18n/I18nContext';
import { useTheme } from '../theme/ThemeContext';
import { useToast } from '../ui/Toast';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card, CardHeader, SectionLabel } from '../ui/Card';
import { SelectField, TextAreaField, TextField } from '../ui/Input';
import { ConfirmDialog } from '../ui/Modal';
import { ChartSkeleton, EmptyState, ErrorState, ForbiddenState, Skeleton, TableSkeleton } from '../ui/States';

/** Districts the backend aggregates on (mirrors the heatmap service). */
const DISTRICTS = ['Chennai', 'Coimbatore', 'Madurai', 'Trichy', 'Salem', 'Tirunelveli', 'Vellore', 'Thanjavur'];

/* ==========================================================================
   04 — Create Complaint
   ========================================================================== */

interface ComplaintFormState {
  complaint_ref: string;
  title: string;
  raw_text: string;
  suspect_details: string;
  reported_loss_amount: string;
  district: string;
}

const EMPTY_FORM: ComplaintFormState = {
  complaint_ref: '',
  title: '',
  raw_text: '',
  suspect_details: '',
  reported_loss_amount: '',
  district: '',
};

export const ComplaintCreatePage: React.FC<{ notify: (type: 'success' | 'error' | 'info', message: string) => void }> = ({
  notify,
}) => {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [form, setForm] = useState<ComplaintFormState>(EMPTY_FORM);
  const [errors, setErrors] = useState<Partial<Record<keyof ComplaintFormState, string>>>({});
  const [saving, setSaving] = useState(false);

  const update = (key: keyof ComplaintFormState) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    setForm((current) => ({ ...current, [key]: event.target.value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };

  const validate = (): boolean => {
    const next: Partial<Record<keyof ComplaintFormState, string>> = {};
    if (form.complaint_ref.trim().length < 2) next.complaint_ref = t('validation.required');
    if (form.raw_text.trim().length < 3) next.raw_text = t('validation.required');
    if (form.reported_loss_amount && Number.isNaN(Number(form.reported_loss_amount))) {
      next.reported_loss_amount = t('validation.invalidNumber');
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!validate()) return;

    setSaving(true);
    try {
      const created = await apiFetch<{ id?: number; complaint_ref?: string }>('/api/complaints', {
        method: 'POST',
        body: JSON.stringify({
          complaint_ref: form.complaint_ref.trim(),
          title: form.title.trim(),
          raw_text: form.raw_text.trim(),
          suspect_details: form.suspect_details.trim(),
          reported_loss_amount: form.reported_loss_amount ? Number(form.reported_loss_amount) : null,
          reported_loss_currency: 'INR',
          district: form.district,
        }),
      });

      notify('success', `${created?.complaint_ref ?? form.complaint_ref} registered.`);
      if (created?.id) navigate(`/complaints/${created.id}`);
      else navigate('/complaints');
    } catch (caught) {
      notify('error', caught instanceof Error ? caught.message : 'Unable to register the complaint');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-3.5">
      <div>
        <h1 className="font-display text-[19px] font-semibold text-ink">{t('nav.complaintNew')}</h1>
        <p className="mt-1 text-[12px] text-secondary">
          Register an authorised complaint record. Indicators are extracted from the text on save; no AI classification runs
          until analysis is requested.
        </p>
      </div>

      <form onSubmit={submit} noValidate className="space-y-3.5">
        <Card>
          <CardHeader title={t('common.details')} icon={<FilePlus2 className="size-3.5" />} as="h2" />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <TextField
              label={t('common.reference')}
              required
              value={form.complaint_ref}
              onChange={update('complaint_ref')}
              error={errors.complaint_ref}
              placeholder="CMP-2026-001"
              hint={t('common.required')}
            />
            <TextField
              label={t('common.title')}
              value={form.title}
              onChange={update('title')}
              placeholder="UPI refund scam — Chennai"
            />
            <SelectField
              label={t('common.district')}
              value={form.district}
              onChange={update('district')}
              options={[{ value: '', label: t('common.none') }, ...DISTRICTS.map((district) => ({ value: district, label: district }))]}
            />
            <TextField
              label={`${t('common.amount')} (INR)`}
              type="number"
              min="0"
              step="1"
              value={form.reported_loss_amount}
              onChange={update('reported_loss_amount')}
              error={errors.reported_loss_amount}
              placeholder="0"
              hint={t('common.optional')}
            />
          </div>
        </Card>

        <Card>
          <CardHeader title={t('common.description')} icon={<Info className="size-3.5" />} as="h2" />
          <div className="space-y-3">
            <TextAreaField
              label={t('common.description')}
              required
              rows={5}
              value={form.raw_text}
              onChange={update('raw_text')}
              error={errors.raw_text}
              placeholder="Complaint narrative as recorded — English, Tamil or Tanglish"
              hint={t('brand.syntheticNotice')}
            />
            <TextAreaField
              label={t('common.notes')}
              rows={3}
              value={form.suspect_details}
              onChange={update('suspect_details')}
              placeholder="Handles, phone numbers, domains, UPI IDs"
            />
          </div>
        </Card>

        <div className="flex items-center justify-end gap-2">
          <Button variant="ghost" onClick={() => navigate('/complaints')}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" variant="primary" loading={saving} leftIcon={<Save className="size-3.5" />}>
            {saving ? t('common.saving') : t('common.save')}
          </Button>
        </div>
      </form>
    </div>
  );
};

/* ==========================================================================
   29 — Accessibility and Language
   ========================================================================== */

export const AccessibilityPage: React.FC = () => {
  const { t, locale, setLocale } = useI18n();
  const { theme, setTheme } = useTheme();
  const [reduceMotion, setReduceMotion] = useState(() =>
    typeof window === 'undefined' ? false : window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );

  return (
    <div className="mx-auto max-w-3xl space-y-3.5">
      <div>
        <h1 className="font-display text-[19px] font-semibold text-ink">{t('nav.accessibility')}</h1>
        <p className="mt-1 text-[12px] text-secondary">
          Interface language, appearance and input preferences for this browser profile. Complaint and evidence text is never
          translated — original wording is preserved.
        </p>
      </div>

      <Card>
        <CardHeader title={t('common.language')} icon={<Languages className="size-3.5" />} as="h2" meta="English · தமிழ்" />
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {[
            { code: 'en' as const, title: 'English', subtitle: 'Latin interface, Indian number grouping', font: '' },
            { code: 'ta' as const, title: 'தமிழ்', subtitle: 'தமிழ் இடைமுகம், நோட்டோ சான்ஸ் தமிழ்', font: 'font-tamil' },
          ].map((option) => (
            <button
              key={option.code}
              type="button"
              onClick={() => setLocale(option.code)}
              aria-pressed={locale === option.code}
              className={cn(
                'flex items-start justify-between gap-2 rounded-sm border p-3 text-left transition-colors cursor-pointer',
                locale === option.code ? 'border-gold/50 bg-gold-wash' : 'border-line bg-inset hover:border-line-strong',
              )}
            >
              <span className="min-w-0">
                <span className={cn('block text-[13px] font-semibold text-ink', option.font)}>{option.title}</span>
                <span className={cn('mt-0.5 block text-[11px] leading-snug text-secondary', option.font)}>{option.subtitle}</span>
              </span>
              {locale === option.code && <CheckCircle2 className="size-4 shrink-0 text-gold" aria-hidden />}
            </button>
          ))}
        </div>
      </Card>

      <Card>
        <CardHeader title={t('shell.theme')} icon={theme === 'dark' ? <Moon className="size-3.5" /> : <Sun className="size-3.5" />} as="h2" />
        <div className="grid grid-cols-2 gap-2">
          {[
            { value: 'dark' as const, label: t('shell.themeDark'), swatch: '#080D17' },
            { value: 'light' as const, label: t('shell.themeLight'), swatch: '#F4F6FB' },
          ].map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setTheme(option.value)}
              aria-pressed={theme === option.value}
              className={cn(
                'flex items-center gap-2.5 rounded-sm border p-2.5 text-left transition-colors cursor-pointer',
                theme === option.value ? 'border-gold/50 bg-gold-wash' : 'border-line bg-inset hover:border-line-strong',
              )}
            >
              <span className="size-7 shrink-0 rounded-xs border border-line" style={{ background: option.swatch }} aria-hidden />
              <span className="min-w-0 text-[12.5px] font-medium text-ink">{option.value === 'dark' ? 'Dark' : 'Light'}</span>
            </button>
          ))}
        </div>
      </Card>

      <Card>
        <CardHeader title={t('a11y.reducedMotion')} icon={<ShieldCheck className="size-3.5" />} as="h2" />
        <div className="flex items-start justify-between gap-3">
          <p className="max-w-lg text-[12px] leading-relaxed text-secondary">
            Follows your operating system setting. When reduced motion is on, the login film is replaced by a static emblem and
            transitions collapse to near-zero duration.
          </p>
          <Badge tone={reduceMotion ? 'success' : 'neutral'} dot>
            {reduceMotion ? 'On' : 'Off'}
          </Badge>
        </div>
        <Button
          variant="secondary"
          size="sm"
          className="mt-3"
          onClick={() => setReduceMotion(window.matchMedia('(prefers-reduced-motion: reduce)').matches)}
        >
          {t('common.refresh')}
        </Button>
      </Card>

      <Card>
        <CardHeader title={t('shell.help')} icon={<Keyboard className="size-3.5" />} as="h2" />
        <dl className="divide-y divide-[var(--line)]">
          {[
            { keys: 'Ctrl + K', action: t('shell.commandPalette') },
            { keys: 'Esc', action: t('common.close') },
            { keys: 'Tab / Shift + Tab', action: 'Move between controls' },
            { keys: 'Enter', action: 'Activate the focused control' },
          ].map((row) => (
            <div key={row.keys} className="flex items-center justify-between gap-3 py-1.5">
              <dt>
                <kbd className="rounded-xs border border-line bg-inset px-1.5 py-0.5 font-mono text-[10.5px] text-secondary">{row.keys}</kbd>
              </dt>
              <dd className="text-[12px] text-secondary">{row.action}</dd>
            </div>
          ))}
        </dl>
        <Button variant="quiet" size="sm" className="mt-2 px-1" leftIcon={<Mic className="size-3.5" />} onClick={() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true }))}>
          {t('nav.voice')}
        </Button>
      </Card>
    </div>
  );
};

/* ==========================================================================
   30 — Reusable System States
   ========================================================================== */

export const SystemStatesPage: React.FC = () => {
  const { t } = useI18n();
  const toast = useToast();
  const [confirmOpen, setConfirmOpen] = useState(false);

  return (
    <div className="space-y-3.5">
      <div>
        <h1 className="font-display text-[19px] font-semibold text-ink">{t('nav.systemSettings')} — {t('state.loadingTitle')}</h1>
        <p className="mt-1 text-[12px] text-secondary">
          The shared states used by all 30 workspaces, shown together so their behaviour and wording stay consistent.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
        <Card flush>
          <div className="p-3.5 pb-1">
            <CardHeader title={t('state.emptyTitle')} icon={<Inbox className="size-3.5" />} as="h2" />
          </div>
          <EmptyState
            title={t('state.emptyTitle')}
            body={t('state.emptyBody')}
            action={<Button variant="secondary" size="sm">{t('common.refresh')}</Button>}
          />
        </Card>

        <Card flush>
          <div className="p-3.5 pb-1">
            <CardHeader title={t('state.errorTitle')} icon={<AlertTriangle className="size-3.5" />} as="h2" />
          </div>
          <ErrorState
            title={t('state.errorTitle')}
            body={t('state.errorBody')}
            detail="HTTP 503 · /api/complaints/stats"
            retryLabel={t('common.retry')}
            onRetry={() => toast.info(t('common.retry'))}
          />
        </Card>

        <Card flush>
          <div className="p-3.5 pb-1">
            <CardHeader title={t('state.forbiddenTitle')} icon={<ShieldCheck className="size-3.5" />} as="h2" />
          </div>
          <ForbiddenState title={t('state.forbiddenTitle')} body={t('state.forbiddenBody')} />
        </Card>

        <Card flush>
          <div className="p-3.5 pb-2">
            <CardHeader title={t('state.loadingTitle')} icon={<Loader2 className="size-3.5" />} as="h2" />
          </div>
          <div className="space-y-3 px-3.5 pb-3.5">
            <Skeleton className="h-4 w-2/3" />
            <ChartSkeleton height={96} />
            <TableSkeleton rows={3} columns={3} />
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader title="Notifications and confirmation" icon={<Info className="size-3.5" />} as="h2" />
        <SectionLabel className="mb-2">Toasts</SectionLabel>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={() => toast.success('Complaint registered.')}>
            Success
          </Button>
          <Button variant="secondary" size="sm" onClick={() => toast.error('Request failed (503).')}>
            Error
          </Button>
          <Button variant="secondary" size="sm" onClick={() => toast.info('Analysis queued for the local model.')}>
            Info
          </Button>
        </div>
        <SectionLabel className="mb-2 mt-4">Confirmation dialog</SectionLabel>
        <Button variant="danger" size="sm" onClick={() => setConfirmOpen(true)}>
          Open destructive confirm
        </Button>
      </Card>

      <ConfirmDialog
        open={confirmOpen}
        title="Escalate this complaint?"
        body="Escalation is recorded against your officer account in the audit log and notifies the supervising officer."
        confirmLabel={t('common.confirm')}
        cancelLabel={t('common.cancel')}
        onConfirm={() => {
          setConfirmOpen(false);
          toast.success('Escalation recorded.');
        }}
        onCancel={() => setConfirmOpen(false)}
        tone="danger"
        requireAcknowledgement
        acknowledgementLabel="I understand this action is recorded in the audit log."
      />
    </div>
  );
};
