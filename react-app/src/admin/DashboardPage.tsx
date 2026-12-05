import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { SHOWROOMS, type DashboardView, type ShowroomKey } from '@schemas';
import { useLang } from '@/i18n';
import { api } from '@/shop/api';
import { PageTitle, Panel } from './ui';

function Tile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-[20px] border border-[rgba(176,162,141,0.16)] bg-ink2/50 p-5">
      <span className="block text-[0.7rem] uppercase tracking-[0.16em] text-muted">{label}</span>
      <span className="mt-2 block font-sans text-[1.7rem] font-light leading-none text-cream">{value}</span>
      {sub ? <span className="mt-2 block text-[0.78rem] text-muted">{sub}</span> : null}
    </div>
  );
}

/** Daily sales, last 30 days: one series, thin rounded bars, hover tooltip, table fallback. */
function DailyChart({ data }: { data: DashboardView['daily'] }) {
  const { t, money, lang } = useLang();
  const [hover, setHover] = useState<number | null>(null);
  const [asTable, setAsTable] = useState(false);
  const max = Math.max(1, ...data.map((d) => d.revenue));
  const W = 720, H = 200, pad = 28, bw = (W - pad) / data.length;
  const ticks = [0, max / 2, max];
  const fmtDay = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB', { day: 'numeric', month: 'short' });
  const h = hover !== null ? data[hover] : null;
  return (
    <Panel title={t('admin.dbDaily')} actions={<button type="button" className="text-[0.75rem] text-gold" onClick={() => setAsTable(!asTable)}>{asTable ? t('admin.dbChart') : t('admin.dbTable')}</button>}>
      {asTable ? (
        <div className="max-h-72 overflow-auto">
          <table className="w-full text-[0.82rem]">
            <thead><tr className="text-muted"><th className="p-1.5 text-start font-normal">{t('admin.date')}</th><th className="p-1.5 text-start font-normal">{t('admin.orders')}</th><th className="p-1.5 text-start font-normal">{t('admin.dbRevenue')}</th></tr></thead>
            <tbody>{[...data].reverse().map((d) => <tr key={d.date} className="border-t border-[rgba(176,162,141,0.08)]"><td className="p-1.5">{fmtDay(d.date)}</td><td className="p-1.5">{d.orders}</td><td className="p-1.5">{money(d.revenue)}</td></tr>)}</tbody>
          </table>
        </div>
      ) : (
        <div className="relative" dir="ltr">
          <svg viewBox={`0 0 ${W} ${H + 22}`} className="w-full" role="img" aria-label={t('admin.dbDaily')} onMouseLeave={() => setHover(null)}>
            {ticks.map((v, i) => {
              const y = H - (v / max) * (H - 10);
              return (
                <g key={i}>
                  <line x1={pad} x2={W} y1={y} y2={y} stroke="rgba(176,162,141,0.12)" strokeWidth="1" />
                  <text x={pad - 4} y={y + 3} textAnchor="end" fontSize="9" fill="#8a7f70">{v >= 1000 ? `${Math.round(v / 100) / 10}k` : Math.round(v)}</text>
                </g>
              );
            })}
            {data.map((d, i) => {
              const bh = (d.revenue / max) * (H - 10);
              const x = pad + i * bw;
              return (
                <g key={d.date} onMouseEnter={() => setHover(i)}>
                  <rect x={x} y={0} width={bw} height={H} fill="transparent" />
                  {bh > 0 ? <path d={`M${x + 2},${H} V${H - bh + 3} q0,-3 3,-3 h${bw - 10} q3,0 3,3 V${H} Z`} fill={hover === i ? '#e2c27d' : '#c9a55a'} /> : null}
                  {i % 5 === 4 ? <text x={x + bw / 2} y={H + 15} textAnchor="middle" fontSize="9" fill="#8a7f70">{fmtDay(d.date)}</text> : null}
                </g>
              );
            })}
          </svg>
          {h ? (
            <div className="pointer-events-none absolute top-0 rounded-[10px] border border-[rgba(176,162,141,0.25)] bg-ink px-3 py-2 text-[0.78rem] shadow-lg" style={{ left: `min(calc(${((pad + (hover! + 0.5) * bw) / W) * 100}% + 8px), calc(100% - 150px))` }}>
              <span className="block text-muted">{fmtDay(h.date)}</span>
              <span className="block text-cream">{money(h.revenue)}</span>
              <span className="block text-muted">{t('admin.dbOrdersN', { count: h.orders })}</span>
            </div>
          ) : null}
        </div>
      )}
    </Panel>
  );
}

function Bars({ rows }: { rows: { label: string; value: number; sub: string }[] }) {
  const { money } = useLang();
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="flex flex-col gap-3">
      {rows.map((r, i) => (
        <li key={i}>
          <div className="mb-1 flex justify-between gap-3 text-[0.82rem]">
            <span className="truncate">{r.label}</span>
            <span className="whitespace-nowrap text-cream">{money(r.value)} <span className="text-muted">· {r.sub}</span></span>
          </div>
          <div className="h-1.5 bg-[rgba(176,162,141,0.12)]"><div className="h-full rounded-e-sm bg-[#c9a55a]" style={{ width: `${(r.value / max) * 100}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}

export default function DashboardPage() {
  const { t, bi, money, lang } = useLang();
  const [d, setD] = useState<DashboardView | null>(null);
  const load = () => api<DashboardView>('/admin/dashboard').then(setD);
  useEffect(() => {
    void load();
    const id = window.setInterval(() => void load(), 60_000); // keeps itself fresh while open
    return () => window.clearInterval(id);
  }, []);
  if (!d) return <div className="h-96 animate-pulse bg-ink2" />;

  const diff = d.yesterday.revenue ? Math.round(((d.today.revenue - d.yesterday.revenue) / d.yesterday.revenue) * 100) : null;
  const branchName = (k: string) => (k in SHOWROOMS ? bi(SHOWROOMS[k as ShowroomKey].name) : t('admin.arranged'));
  const cityName = (c: string) => (c.startsWith('pickup:') ? `${t('checkout.pickup')} · ${c.slice(7) in SHOWROOMS ? bi(SHOWROOMS[c.slice(7) as ShowroomKey].name).split(/ [—+] /).pop() : ''}` : c);

  return (
    <div className="flex flex-col gap-6 pb-16">
      <PageTitle>{t('admin.dashboard')}</PageTitle>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Tile label={t('admin.dbToday')} value={money(d.today.revenue)} sub={`${t('admin.dbOrdersN', { count: d.today.orders })}${diff !== null ? ` · ${diff >= 0 ? '▲' : '▼'} ${Math.abs(diff)}% ${t('admin.dbVsYesterday')}` : ''}`} />
        <Tile label={t('admin.dbMonth')} value={money(d.month.revenue)} sub={`${t('cart.totalExVat')} ${money(d.month.net)} · ${t('cart.vatLine')} ${money(d.month.vat)}`} />
        <Tile label={t('admin.dbAvg')} value={money(d.month.avg)} sub={t('admin.dbOrdersN', { count: d.month.orders })} />
        <Link to="/admin/orders" className="block hover:opacity-90">
          <Tile label={t('admin.dbOpen')} value={String(d.open)} sub={t('admin.dbNew', { count: d.newOrders })} />
        </Link>
      </div>

      <DailyChart data={d.daily} />

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title={t('admin.dbTop')}>
          {d.topProducts.length ? <Bars rows={d.topProducts.map((p) => ({ label: bi(p.name), value: p.revenue, sub: `× ${p.qty}` }))} /> : <p className="text-muted">{t('admin.noOrders')}</p>}
        </Panel>
        <div className="flex flex-col gap-6">
          <Panel title={t('admin.dbBranches')}>
            {d.byBranch.length ? <Bars rows={d.byBranch.map((b) => ({ label: branchName(b.key), value: b.revenue, sub: t('admin.dbOrdersN', { count: b.orders }) }))} /> : <p className="text-muted">{t('admin.noOrders')}</p>}
          </Panel>
          <Panel title={t('admin.dbCities')}>
            {d.byCity.length ? <Bars rows={d.byCity.map((c) => ({ label: cityName(c.city), value: c.revenue, sub: t('admin.dbOrdersN', { count: c.orders }) }))} /> : <p className="text-muted">{t('admin.noOrders')}</p>}
          </Panel>
        </div>
      </div>

      <Panel title={t('admin.dbRecent')} actions={<Link to="/admin/orders" className="text-[0.78rem] text-gold">{t('admin.orders')} →</Link>}>
        <table className="w-full text-[0.85rem]">
          <tbody>
            {d.recent.map((o) => (
              <tr key={o.number} className="border-t border-[rgba(176,162,141,0.1)]">
                <td className="p-2"><Link to={`/admin/orders/${o.number}`} className="text-gold" dir="ltr">{o.number}</Link></td>
                <td className="p-2 text-muted">{new Date(o.createdAt).toLocaleString(lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' })}</td>
                <td className="p-2">{o.customer.name}</td>
                <td className="p-2">{money(o.total)}</td>
                <td className="p-2 text-muted">{t(`order.statuses.${o.status}`)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
    </div>
  );
}
