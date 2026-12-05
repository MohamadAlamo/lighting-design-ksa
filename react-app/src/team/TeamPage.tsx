import { useEffect, useState, type FormEvent } from 'react';
import type { OvertimeView } from '@schemas';
import { useLang } from '@/i18n';
import { api, ApiError } from '@/shop/api';
import { time12 } from '@/admin/time';
import '@/shop/shop.css';

type Me = { name: string; employeeNo: string; month: string; items: OvertimeView[] };
const hours = (min: number) => Math.round((min / 60) * 100) / 100;
const thisMonth = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh' }).format(new Date()).slice(0, 7);
const tone: Record<string, string> = { pending: 'bg-gold text-ink', manager_ok: 'bg-[#6f4525] text-cream', approved: 'bg-[#3f5b45] text-cream', rejected: 'border border-[#c0614d]/60 text-[#e08b77]' };

/** Workers sign in here (mobile + password from the owner) to see their own overtime. */
export default function TeamPage() {
  const { t, dir, toggle, lang } = useLang();
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const [month, setMonth] = useState(thisMonth());
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = (m = month) => api<Me>(`/worker/me?month=${m}`).then(setMe).catch(() => setMe(null));
  useEffect(() => {
    void load(month);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month]);

  const login = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await api('/worker/login', { method: 'POST', json: { phone, password } });
      setPassword('');
      await load();
    } catch (err) {
      const ae = err as ApiError;
      setError(ae.status === 429 ? t('team.tooMany') : t('team.wrong'));
    } finally {
      setBusy(false);
    }
  };
  const logout = async () => {
    await api('/worker/logout', { method: 'POST' });
    setMe(null);
  };

  const input = 'w-full border border-[rgba(176,162,141,0.28)] bg-inkDeep px-3.5 py-3 text-[0.95rem] text-cream outline-none focus:border-gold';
  const approved = (me?.items ?? []).filter((o) => o.status === 'approved').reduce((n, o) => n + o.minutes, 0);
  const pending = (me?.items ?? []).filter((o) => o.status === 'pending' || o.status === 'manager_ok').reduce((n, o) => n + o.minutes, 0);
  const fmtDate = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <div dir={dir} className="ld-store min-h-screen bg-ink px-5 py-8 text-cream">
      <div className="mx-auto max-w-xl">
        <div className="mb-10 flex items-center justify-between">
          <span className="font-display text-[1rem] tracking-[0.22em]" dir="ltr">LIGHTING DESIGN</span>
          <div className="flex gap-4 text-[0.82rem] text-muted">
            <button type="button" onClick={toggle} className="hover:text-cream">{t('nav.lang')}</button>
            {me ? <button type="button" onClick={() => void logout()} className="hover:text-cream">{t('account.signOut')}</button> : null}
          </div>
        </div>

        {me === undefined ? <div className="h-40 animate-pulse bg-ink2" /> : null}

        {me === null ? (
          <form onSubmit={login} className="flex flex-col gap-5 rounded-[24px] border border-[rgba(176,162,141,0.16)] bg-ink2/60 p-7">
            <h1 className="font-display text-[2rem] font-light">{t('team.title')}</h1>
            <p className="text-[0.88rem] leading-[1.7] text-sand">{t('team.lead')}</p>
            <label className="flex flex-col gap-1.5">
              <span className="text-[0.72rem] uppercase tracking-[0.14em] text-muted">{t('account.phone')}</span>
              <input className={input} value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" autoComplete="username" dir="ltr" placeholder="05XXXXXXXX" />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-[0.72rem] uppercase tracking-[0.14em] text-muted">{t('admin.password')}</span>
              <span className="relative" dir="ltr">
                <input className={`${input} pr-14`} type={show ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
                <button type="button" onClick={() => setShow(!show)} aria-label={show ? t('admin.hidePassword') : t('admin.showPassword')} className="absolute inset-y-0 right-0 z-10 w-12 border-l border-[rgba(176,162,141,0.18)] text-muted hover:text-cream">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="mx-auto">
                    {show ? <path d="M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8M9.9 5.1A9.8 9.8 0 0112 5c5 0 9 4.5 10 7-.4 1-1.3 2.5-2.7 3.9M6.2 6.2C4.2 7.6 2.7 9.6 2 12c1 2.5 5 7 10 7 1.8 0 3.4-.5 4.8-1.3" /> : <><path d="M2 12c1-2.5 5-7 10-7s9 4.5 10 7c-1 2.5-5 7-10 7S3 14.5 2 12z" /><circle cx="12" cy="12" r="3" /></>}
                  </svg>
                </button>
              </span>
            </label>
            {error ? <p className="text-[0.82rem] text-[#e08b77]">{error}</p> : null}
            <button type="submit" disabled={busy} className="ld-btn ld-btn-primary text-[0.78rem] uppercase tracking-[0.2em] disabled:opacity-50">{t('admin.signIn')}</button>
          </form>
        ) : null}

        {me ? (
          <>
            <span className="block text-[0.72rem] uppercase tracking-[0.3em] text-copper">{t('team.title')}</span>
            <h1 className="mt-2 font-display text-[2.4rem] font-light leading-none">{me.name}</h1>
            {me.employeeNo ? <p className="mt-1 text-[0.82rem] text-muted" dir="ltr">{me.employeeNo}</p> : null}
            <div className="mt-6 flex items-center gap-3">
              <span className="text-[0.75rem] uppercase tracking-[0.14em] text-muted">{t('admin.otMonth')}</span>
              <input type="month" dir="ltr" value={month} max={thisMonth()} onChange={(e) => e.target.value && setMonth(e.target.value)} className="border border-[rgba(176,162,141,0.28)] bg-inkDeep px-3 py-2 text-[0.9rem] text-cream" />
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <div className="rounded-[20px] border border-[rgba(176,162,141,0.16)] bg-ink2/50 p-4">
                <span className="block text-[0.7rem] uppercase tracking-[0.14em] text-muted">{t('team.approved')}</span>
                <span className="mt-1 block text-[1.8rem] font-light text-gold">{hours(approved)}</span>
              </div>
              <div className="rounded-[20px] border border-[rgba(176,162,141,0.16)] bg-ink2/50 p-4">
                <span className="block text-[0.7rem] uppercase tracking-[0.14em] text-muted">{t('team.pending')}</span>
                <span className="mt-1 block text-[1.8rem] font-light">{hours(pending)}</span>
              </div>
            </div>
            <ul className="mt-6 flex flex-col gap-2">
              {me.items.map((o) => (
                <li key={o.id} className="flex items-center justify-between gap-3 rounded-[14px] border border-[rgba(176,162,141,0.14)] px-4 py-3">
                  <span>
                    <span className="block text-[0.92rem]">{fmtDate(o.date)}</span>
                    <span className="text-[0.8rem] text-muted">{time12(o.from, lang)} – {time12(o.to, lang)}</span>
                    <span className="block text-[0.85rem] text-gold">{t('admin.otOvertime')}: {t('team.hoursN', { h: hours(o.minutes) })}</span>
                    {o.holiday ? <span className="block text-[0.72rem] text-sand">{t('admin.otHoliday', { name: o.holiday })}</span> : o.offDay ? <span className="block text-[0.72rem] text-sand">{t('admin.otDayOff')}</span> : null}
                    {o.loggedBy ? <span className="block text-[0.72rem] text-muted">{t('admin.otLoggedBy', { name: o.loggedBy })}</span> : null}
                    {o.status === 'rejected' && o.reviewNote ? <span className="block text-[0.75rem] text-[#e08b77]">{o.reviewNote}</span> : null}
                  </span>
                  <span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-[0.7rem] ${tone[o.status]}`}>{t(`admin.ot_${o.status}`)}</span>
                </li>
              ))}
            </ul>
            {!me.items.length ? <p className="mt-6 text-center text-muted">{t('admin.otEmpty')}</p> : null}
          </>
        ) : null}
      </div>
    </div>
  );
}
