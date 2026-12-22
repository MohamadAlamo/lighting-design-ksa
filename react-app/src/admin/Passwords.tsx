import { useState, type FormEvent } from 'react';
import type { PasswordView } from '@schemas';
import { useLang } from '@/i18n';
import { api, ApiError } from '@/shop/api';
import { Button, Field, Input } from './ui';

/** Change your own password: the current one, then the new one twice. Used in the admin panel and on the worker page. */
export function ChangePassword({ endpoint, min, forced, onDone }: { endpoint: string; min: number; forced?: boolean; onDone: () => void }) {
  const { t } = useLang();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [err, setErr] = useState('');
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErr('');
    if (next.length < min) return setErr(t('admin.pwTooShort', { n: min }));
    if (next !== again) return setErr(t('admin.pwNoMatch'));
    setBusy(true);
    try {
      await api(endpoint, { method: 'POST', json: { current, next } });
      setOk(true);
      setCurrent(''); setNext(''); setAgain('');
      onDone();
    } catch (x) {
      const ae = x as ApiError;
      setErr(ae.status === 429 ? t('team.tooMany') : /current/.test(ae.message) ? t('admin.pwWrongCurrent') : /different/.test(ae.message) ? t('admin.pwSame') : ae.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      {forced ? <p className="text-[0.88rem] leading-[1.7] text-sand">{t('admin.pwForcedLead')}</p> : null}
      <Field label={forced ? t('admin.pwTemporary') : t('admin.pwCurrent')}><Input type="password" dir="ltr" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} /></Field>
      <Field label={t('admin.pwNew')} hint={t('admin.pwTooShort', { n: min })}><Input type="password" dir="ltr" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} /></Field>
      <Field label={t('admin.pwAgain')}><Input type="password" dir="ltr" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} /></Field>
      {err ? <p className="text-[0.82rem] text-[#e08b77]">{err}</p> : null}
      {ok && !forced ? <p className="text-[0.82rem] text-[#8fc19b]">{t('admin.pwChanged')}</p> : null}
      <Button type="submit" disabled={busy || !current || !next}>{busy ? '…' : t('admin.pwSave')}</Button>
    </form>
  );
}

/** Owner only: look up a person's current password. Every look-up is written to the activity log. */
export function PasswordPeek({ url }: { url: string }) {
  const { t, lang } = useLang();
  const [view, setView] = useState<PasswordView | null>(null);
  const [busy, setBusy] = useState(false);
  const fmt = (d?: string | null) => (d ? new Date(d).toLocaleString(lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '');
  const show = async () => {
    if (view) return setView(null);
    setBusy(true);
    try { setView(await api<PasswordView>(url)); } finally { setBusy(false); }
  };
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[0.7rem] uppercase tracking-[0.16em] text-muted">{t('admin.pwTheirs')}</span>
      <div className="flex flex-wrap items-center gap-3">
        <span dir="ltr" className="min-w-[9rem] rounded-[10px] border border-[rgba(176,162,141,0.28)] bg-inkDeep px-3 py-2 font-mono text-[0.9rem] text-cream">
          {view ? view.password ?? '—' : '••••••••'}
        </span>
        <button type="button" className="text-[0.8rem] text-gold" disabled={busy} onClick={() => void show()}>{view ? t('admin.hidePassword') : t('admin.showPassword')}</button>
      </div>
      {view ? (
        <span className="text-[0.74rem] text-muted">
          {view.password === null ? t('admin.pwUnavailable') : view.ownChoice ? t('admin.pwOwnChoice', { date: fmt(view.changedAt) }) : t('admin.pwStillTemp')}
        </span>
      ) : null}
    </div>
  );
}
