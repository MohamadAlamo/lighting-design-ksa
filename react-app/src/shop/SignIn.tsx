import { useEffect, useState, type FormEvent } from 'react';
import { useLang } from '@/i18n';
import { ApiError, shopApi } from './api';
import { setCustomer } from './account';

const inputCls = (err?: string) =>
  `w-full border bg-inkDeep px-3.5 py-3 text-[0.95rem] text-cream outline-none transition-colors focus:border-gold ${err ? 'border-[#c0614d]' : 'border-[rgba(176,162,141,0.28)]'}`;
const normalise = (v: string) => v.replace(/[\s-]/g, '').replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));

/** Mobile + one-time code. SMS is not connected yet, so in demo mode the code is shown on screen. */
export default function SignIn({ onDone }: { onDone?: () => void }) {
  const { t } = useLang();
  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [phone, setPhone] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [code, setCode] = useState('');
  const [demoCode, setDemoCode] = useState('');
  const [wait, setWait] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (wait <= 0) return;
    const id = window.setTimeout(() => setWait((w) => w - 1), 1000);
    return () => window.clearTimeout(id);
  }, [wait]);

  const fail = (e: unknown) => {
    const err = e as ApiError;
    const key = err.status === 400 && step === 'phone' ? 'phone' : err.message;
    setError(t(`account.errors.${key}`, { s: (err.data?.retryIn as number) ?? 60, defaultValue: err.message }));
    if (err.data?.retryIn) setWait(err.data.retryIn as number);
  };

  const send = async (e?: FormEvent) => {
    e?.preventDefault();
    setError('');
    if (!/^(?:\+966|00966|966|0)?5\d{8}$/.test(normalise(phone))) return setError(t('account.errors.phone'));
    setBusy(true);
    try {
      const r = await shopApi.requestCode(phone);
      setSentTo(r.phone);
      setDemoCode(r.demoCode ?? '');
      setWait(r.resendIn);
      setCode('');
      setStep('code');
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const verify = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const c = normalise(code);
    if (!/^\d{6}$/.test(c)) return setError(t('account.errors.code'));
    setBusy(true);
    try {
      setCustomer(await shopApi.verifyCode(sentTo, c));
      onDone?.();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const btn = 'bg-copper py-3.5 text-[0.78rem] uppercase tracking-[0.2em] text-ink transition-colors hover:bg-gold disabled:cursor-not-allowed disabled:opacity-40';

  if (step === 'phone') {
    return (
      <form onSubmit={send} noValidate className="flex flex-col gap-4">
        <p className="text-[0.92rem] leading-[1.75] text-sand">{t('account.signInLead')}</p>
        <label className="flex flex-col gap-1.5">
          <span className="text-[0.72rem] uppercase tracking-[0.14em] text-muted">{t('account.phone')}</span>
          <input className={inputCls(error)} value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" autoComplete="tel" dir="ltr" placeholder="05XXXXXXXX" autoFocus />
        </label>
        {error ? <p className="text-[0.8rem] text-[#e08b77]">{error}</p> : null}
        <button type="submit" disabled={busy} className={btn}>{busy ? t('account.sending') : t('account.sendCode')}</button>
      </form>
    );
  }

  return (
    <form onSubmit={verify} noValidate className="flex flex-col gap-4">
      <p className="text-[0.92rem] leading-[1.75] text-sand">
        {t('account.codeSent', { phone: `⁦${sentTo}⁩` })}{' '}
        <button type="button" onClick={() => setStep('phone')} className="text-gold underline-offset-4 hover:underline">{t('account.changePhone')}</button>
      </p>
      {demoCode ? (
        <p className="border border-[rgba(210,171,110,0.35)] bg-copper/10 px-4 py-3 text-[0.85rem] leading-[1.7] text-sand">
          {t('account.demoNote')}
          <span className="ms-1 font-mono text-[1.05rem] tracking-[0.3em] text-gold" dir="ltr">{demoCode}</span>
        </p>
      ) : null}
      <label className="flex flex-col gap-1.5">
        <span className="text-[0.72rem] uppercase tracking-[0.14em] text-muted">{t('account.code')}</span>
        <input
          className={`${inputCls(error)} text-center font-mono text-[1.4rem] tracking-[0.5em]`}
          value={code}
          onChange={(e) => setCode(normalise(e.target.value).replace(/\D/g, '').slice(0, 6))}
          inputMode="numeric"
          autoComplete="one-time-code"
          dir="ltr"
          autoFocus
        />
      </label>
      {error ? <p className="text-[0.8rem] text-[#e08b77]">{error}</p> : null}
      <button type="submit" disabled={busy || code.length !== 6} className={btn}>{busy ? t('account.verifying') : t('account.verify')}</button>
      <button type="button" disabled={wait > 0 || busy} onClick={() => void send()} className="text-[0.8rem] text-muted hover:text-cream disabled:opacity-50">
        {wait > 0 ? t('account.resendIn', { s: wait }) : t('account.resend')}
      </button>
    </form>
  );
}
