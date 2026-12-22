import type { OvertimeView } from '@schemas';
import { useLang } from '@/i18n';
import { time12 } from '@/admin/time';

export type Me = { name: string; employeeNo: string; month: string; items: OvertimeView[]; mustChangePassword?: boolean };
export const thisMonth = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh' }).format(new Date()).slice(0, 7);
const hours = (min: number) => Math.round((min / 60) * 100) / 100;
const tone: Record<string, string> = { pending: 'bg-gold text-ink', manager_ok: 'bg-[#6f4525] text-cream', approved: 'bg-[#3f5b45] text-cream', rejected: 'border border-[#c0614d]/60 text-[#e08b77]' };

/** One person's own overtime for a month: on the worker page, and in the admin panel for staff who are also on a crew. */
export function MyHours({ me, month, setMonth, heading }: { me: Me; month: string; setMonth: (m: string) => void; heading?: string }) {
  const { t, lang } = useLang();
  const approved = me.items.filter((o) => o.status === 'approved').reduce((n, o) => n + o.minutes, 0);
  const pending = me.items.filter((o) => o.status === 'pending' || o.status === 'manager_ok').reduce((n, o) => n + o.minutes, 0);
  const fmtDate = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return (
    <>
          <span className="block text-[0.72rem] uppercase tracking-[0.3em] text-copper">{heading ?? t('team.title')}</span>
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
  );
}
