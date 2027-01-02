import { useEffect, useState, type ReactNode } from 'react';
import { DELIVERY_CITIES, SHOWROOMS, type CityKey, type MonthReport, type ShowroomKey } from '@schemas';
import { useLang } from '@/i18n';
import { api } from '@/shop/api';
import { Card, CardTitle, Delta, SalesChart, change } from './DashboardPage';
import { MonthInput } from './Pickers';
import { Chevron, PageTitle } from './ui';

const thisMonth = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh' }).format(new Date()).slice(0, 7);
const shift = (m: string, n: number) => {
  const d = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1 + n, 1));
  return d.toISOString().slice(0, 7);
};

/** One figure of the summary, with the month before under it. */
function Figure({ label, value, before, pct, big }: { label: string; value: string; before: string; pct?: number | null; big?: boolean }) {
  return (
    <div className="border-t border-[rgba(176,162,141,0.18)] py-4">
      <dt className="text-[0.85rem] text-muted">{label}</dt>
      <dd className={`mt-1 text-cream ${big ? 'text-[2.1rem] font-light leading-tight' : 'text-[1.3rem]'}`}>{value}</dd>
      <dd className="mt-1.5 flex flex-wrap items-center gap-2 text-[0.8rem] text-muted">{pct !== undefined ? <Delta pct={pct} label="" /> : null}<span>{before}</span></dd>
    </div>
  );
}

const cell = 'border-t border-[rgba(176,162,141,0.1)] p-2.5';
function Table({ head, rows, empty }: { head: string[]; rows: ReactNode[][]; empty: string }) {
  if (!rows.length) return <p className="py-8 text-center text-[0.86rem] text-muted">{empty}</p>;
  return (
    <div className="max-h-[26rem] overflow-auto">
      <table className="w-full text-[0.88rem]">
        <thead className="sticky top-0 bg-ink2"><tr className="text-muted">{head.map((h, i) => <th key={h} scope="col" className={`p-2.5 font-normal ${i ? 'text-end' : 'text-start'}`}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={`${cell} ${j ? 'whitespace-nowrap text-end tabular-nums' : ''}`}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

export default function ReportsPage() {
  const { t, bi, money, lang } = useLang();
  const [month, setMonth] = useState(thisMonth);
  const [r, setR] = useState<MonthReport | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let stale = false;
    setFailed(false);
    api<MonthReport>(`/admin/reports/month?month=${month}`).then((x) => !stale && setR(x)).catch(() => !stale && setFailed(true));
    return () => { stale = true; };
  }, [month]);

  const nf = new Intl.NumberFormat(lang === 'ar' ? 'ar-SA-u-nu-latn' : 'en', { maximumFractionDigits: 1 });
  const hours = (n: number) => t('reports.h', { n: nf.format(n) });
  const name = (m: string) => new Date(`${m}-15T12:00:00`).toLocaleDateString(lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB', { month: 'long', year: 'numeric' });
  const branch = (k: string) => (k in SHOWROOMS ? bi(SHOWROOMS[k as ShowroomKey].name) : t('admin.arranged'));
  const place = (k: string) => {
    const [kind, id = ''] = k.split(':');
    if (kind === 'pickup') return t('reports.pickup', { name: branch(id) });
    if (kind === 'city') return id in DELIVERY_CITIES ? bi(DELIVERY_CITIES[id as CityKey].name) : id;
    return k;
  };
  const step = 'grid h-11 w-11 place-items-center rounded-full border border-[rgba(176,162,141,0.28)] text-cream transition-colors hover:border-gold disabled:opacity-35';

  return (
    <div className="flex flex-col gap-5 pb-16">
      <PageTitle
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <button type="button" className={step} aria-label={t('reports.before')} onClick={() => setMonth(shift(month, -1))}><Chevron to="back" /></button>
            <div className="w-[11.5rem]"><MonthInput value={month} max={thisMonth()} onChange={(m) => m && setMonth(m)} /></div>
            <button type="button" className={step} aria-label={t('reports.after')} disabled={month >= thisMonth()} onClick={() => setMonth(shift(month, 1))}><Chevron to="next" /></button>
            <a href={`/api/admin/reports/month/export?month=${month}`} download className="ld-btn ld-btn-sm border border-[rgba(210,171,110,0.45)] px-5 text-[0.74rem] uppercase tracking-[0.14em] text-cream hover:bg-copper/15">{t('reports.excel')}</a>
          </div>
        }
      >
        {t('reports.title')}
      </PageTitle>

      {failed ? <p role="alert" className="text-[0.9rem] text-[#e08b77]">{t('reports.failed')}</p> : null}
      {!r ? (failed ? null : <div className="h-96 animate-pulse rounded-[20px] bg-ink2" />) : (
        <div className={`flex flex-col gap-5 transition-opacity ${r.month === month ? '' : 'opacity-50'}`} aria-busy={r.month !== month}>
          {(() => {
            const s = r.sales, p = r.previous;
            const was = (v: string) => t('reports.was', { month: name(r.previousMonth), value: v });
            return (
              <Card>
                <CardTitle title={name(r.month)} sub={r.running ? t('reports.running', { count: r.days, month: name(r.previousMonth) }) : t('reports.basis')} />
                <dl className="grid gap-x-8 sm:grid-cols-3">
                  <Figure big label={t('reports.revenue')} value={money(s.revenue)} before={was(money(p.revenue))} pct={change(s.revenue, p.revenue)} />
                  <Figure big label={t('reports.net')} value={money(s.net)} before={was(money(p.net))} pct={change(s.net, p.net)} />
                  <Figure big label={t('reports.vat')} value={money(s.vat)} before={was(money(p.vat))} pct={change(s.vat, p.vat)} />
                </dl>
                <dl className="grid grid-cols-2 gap-x-8 lg:grid-cols-4">
                  <Figure label={t('reports.orders')} value={String(s.orders)} before={was(String(p.orders))} />
                  <Figure label={t('reports.avg')} value={money(s.avg)} before={was(money(p.avg))} />
                  <Figure label={t('reports.pieces')} value={String(s.pieces)} before={was(String(p.pieces))} />
                  <Figure label={t('reports.paid')} value={money(s.paid)} before={t('reports.unpaid', { value: money(Math.max(0, Math.round((s.revenue - s.paid) * 100) / 100)) })} />
                  <Figure label={t('reports.discounts')} value={money(s.discount)} before={was(money(p.discount))} />
                  <Figure label={t('reports.cancelled')} value={String(s.cancelled)} before={t('reports.worth', { value: money(s.cancelledValue) })} />
                </dl>
                <p className="mt-2 max-w-[60em] text-[0.82rem] leading-[1.7] text-muted">{t('reports.vatNote')}</p>
              </Card>
            );
          })()}

          <SalesChart d={{ series: r.series, period: { bucket: 'day', revenue: r.sales.revenue } }} curLabel={name(r.month)} prevLabel={name(r.previousMonth)} />

          <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
            <Card>
              <CardTitle title={t('reports.products')} sub={t('reports.productsSub')} />
              <Table empty={t('admin.dbNoSales')} head={[t('reports.product'), t('reports.qty'), t('reports.salesCol')]} rows={r.products.map((x) => [bi(x.name), x.qty, money(x.revenue)])} />
            </Card>
            <Card>
              <CardTitle title={t('reports.branches')} />
              <Table empty={t('admin.dbNoSales')} head={[t('reports.branch'), t('reports.orders'), t('reports.salesCol')]} rows={r.branches.map((x) => [branch(x.key), x.orders, money(x.revenue)])} />
              <h2 className="mb-2 mt-7 text-[1.1rem] font-medium text-cream">{t('reports.places')}</h2>
              <Table empty={t('admin.dbNoSales')} head={[t('reports.place'), t('reports.orders'), t('reports.salesCol')]} rows={r.places.map((x) => [place(x.key), x.orders, money(x.revenue)])} />
              {r.codes.length ? (
                <>
                  <h2 className="mb-2 mt-7 text-[1.1rem] font-medium text-cream">{t('admin.discounts')}</h2>
                  <Table empty="" head={[t('admin.code'), t('reports.orders'), t('reports.discounts')]} rows={r.codes.map((x) => [<span key="c" dir="ltr">{x.code}</span>, x.orders, money(x.discount)])} />
                </>
              ) : null}
            </Card>
          </div>

          {r.overtime ? (
            <Card>
              <CardTitle
                title={t('admin.overtime')}
                sub={`${t('reports.otSum', { approved: hours(r.overtime.total.approved), waiting: hours(r.overtime.total.waiting), paid: hours(r.overtime.total.paid) })} · ${t('reports.was', { month: name(r.previousMonth), value: hours(r.overtime.previousApproved) })}`}
              />
              <div className="grid gap-7 lg:grid-cols-2">
                <Table empty={t('reports.noOt')} head={[t('reports.team'), t('reports.workers'), t('reports.approved'), t('reports.waiting')]} rows={r.overtime.teams.map((x) => [x.manager, x.workers, hours(x.approved), hours(x.waiting)])} />
                {r.overtime.workers.length ? <Table empty="" head={[t('reports.worker'), t('reports.approved'), t('reports.waiting'), t('reports.paidH')]} rows={r.overtime.workers.map((x) => [<span key="w">{x.name} <span className="text-[0.8rem] text-muted">{x.manager}</span></span>, hours(x.approved), hours(x.waiting), hours(x.paid)])} /> : null}
              </div>
            </Card>
          ) : null}
        </div>
      )}
    </div>
  );
}
