import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { SHOWROOMS, type DashboardView, type OrderStatus, type ShowroomKey } from '@schemas';
import { useLang } from '@/i18n';
import { api } from '@/shop/api';
import { PageTitle } from './ui';
import { StatusBadge } from './OrdersPage';

type PeriodKey = DashboardView['period']['key'];
const PERIODS: PeriodKey[] = ['7', '30', '90', 'year'];
const GOLD = '#d2ab6e';
const PREV = '#8a7d69';
const GRID = 'rgba(176,162,141,0.12)';
const AXIS = '#9c8f7b';

export const change = (now: number, before: number) => (before > 0 ? Math.round(((now - before) / before) * 100) : null);

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-[20px] border border-[rgba(176,162,141,0.16)] bg-ink2/70 p-5 sm:p-6 ${className}`}>{children}</section>;
}
export function CardTitle({ title, sub, action }: { title: string; sub?: string; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-start justify-between gap-4">
      <div>
        <h2 className="text-[1.1rem] font-medium text-cream">{title}</h2>
        {sub ? <p className="mt-1 text-[0.82rem] text-muted">{sub}</p> : null}
      </div>
      {action}
    </div>
  );
}
export function Delta({ pct, label }: { pct: number | null; label: string }) {
  if (pct === null) return null;
  const up = pct >= 0;
  return (
    <>
      <span className={`rounded-full px-2 py-0.5 text-[0.75rem] ${up ? 'bg-[rgba(110,160,120,0.16)] text-[#a9d1b0]' : 'bg-[rgba(224,139,119,0.14)] text-[#e8a594]'}`} dir="ltr">
        {up ? '▲' : '▼'} {Math.abs(pct)}%
      </span>
      <span>{label}</span>
    </>
  );
}
function Kpi({ label, value, children, accent, to }: { label: string; value: string; children?: ReactNode; accent?: boolean; to?: string }) {
  const body = (
    <div className={`flex h-full flex-col rounded-[20px] border bg-ink2/70 p-5 transition-colors ${accent ? 'border-[rgba(210,171,110,0.45)]' : 'border-[rgba(176,162,141,0.16)]'} ${to ? 'hover:border-gold' : ''}`}>
      <span className="text-[0.85rem] text-muted">{label}</span>
      <span className="mt-2 font-sans text-[2rem] font-light leading-tight text-cream">{value}</span>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-[0.8rem] text-muted">{children}</div>
    </div>
  );
  return to ? <Link to={to} className="block h-full">{body}</Link> : body;
}

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}
/** A round axis top and step: 1, 2, 2.5 or 5 × a power of ten, about four lines. */
function niceAxis(max: number) {
  if (max <= 0) return { top: 1000, step: 250 };
  const raw = max / 4;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw)!;
  return { top: Math.ceil(max / step) * step, step };
}

/** Sales over the period as a line, the period before as a dashed line; hover shows one point. */
export function SalesChart({ d, curLabel, prevLabel }: { d: { series: DashboardView['series']; period: Pick<DashboardView['period'], 'bucket' | 'revenue'> }; curLabel: string; prevLabel: string }) {
  const { t, money, lang } = useLang();
  const [box, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const [asTable, setAsTable] = useState(false);
  const loc = lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB';
  const compact = new Intl.NumberFormat(lang === 'ar' ? 'ar-SA-u-nu-latn' : 'en', { notation: 'compact', maximumFractionDigits: 1 });
  const { series, period } = d;
  const date = (s: string, opts: Intl.DateTimeFormatOptions) => new Date(`${s}T12:00:00`).toLocaleDateString(loc, opts);
  const shortLabel = (s: string) => (period.bucket === 'month' ? date(s, { month: 'short' }) : date(s, { day: 'numeric', month: 'short' }));
  const longLabel = (s: string) =>
    period.bucket === 'month' ? date(s, { month: 'long', year: 'numeric' }) : period.bucket === 'week' ? t('admin.dbWeekOf', { date: date(s, { day: 'numeric', month: 'long' }) }) : date(s, { weekday: 'long', day: 'numeric', month: 'long' });

  const H = 300, L = 56, R = 38, T = 14, B = 34;
  const pw = Math.max(0, width - L - R), ph = H - T - B;
  const n = series.length;
  const { top, step } = niceAxis(Math.max(0, ...series.map((p) => Math.max(p.revenue, p.prev))));
  const x = (i: number) => L + (n > 1 ? (pw * i) / (n - 1) : pw / 2);
  const y = (v: number) => T + ph - (v / top) * ph;
  const line = (k: 'revenue' | 'prev') => series.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p[k]).toFixed(1)}`).join(' ');
  const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(pw / 90)))); // about one date label per 90px
  const dots = n <= 14;
  const h = hover !== null ? series[hover] : null;
  const subtitle = t(period.bucket === 'month' ? 'admin.dbPointMonth' : period.bucket === 'week' ? 'admin.dbPointWeek' : 'admin.dbPointDay');

  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const i = Math.round(((e.clientX - r.left - L) / Math.max(1, pw)) * (n - 1));
    setHover(Math.min(n - 1, Math.max(0, i)));
  };

  return (
    <Card>
      <CardTitle
        title={t('admin.dbSalesChart')}
        sub={`${t('admin.dbInclVat')} · ${subtitle}`}
        action={
          <div className="flex flex-wrap items-center justify-end gap-4 text-[0.8rem] text-muted">
            <span className="flex items-center gap-2"><span className="inline-block w-5 border-t-2" style={{ borderColor: GOLD }} />{curLabel}</span>
            <span className="flex items-center gap-2"><span className="inline-block w-5 border-t-2 border-dashed" style={{ borderColor: PREV }} />{prevLabel}</span>
            <button type="button" className="rounded-full border border-[rgba(176,162,141,0.28)] px-3 py-1 hover:text-cream" onClick={() => setAsTable(!asTable)}>{asTable ? t('admin.dbChart') : t('admin.dbTable')}</button>
          </div>
        }
      />
      {asTable ? (
        <div className="max-h-80 overflow-auto">
          <table className="w-full text-[0.85rem]">
            <thead><tr className="text-muted"><th className="p-2 text-start font-normal">{t('admin.date')}</th><th className="p-2 text-start font-normal">{t('admin.orders')}</th><th className="p-2 text-end font-normal">{curLabel}</th><th className="p-2 text-end font-normal">{prevLabel}</th></tr></thead>
            <tbody>{[...series].reverse().map((p) => <tr key={p.start} className="border-t border-[rgba(176,162,141,0.08)]"><td className="p-2">{longLabel(p.start)}</td><td className="p-2">{p.orders}</td><td className="p-2 text-end">{money(p.revenue)}</td><td className="p-2 text-end text-muted">{money(p.prev)}</td></tr>)}</tbody>
          </table>
        </div>
      ) : (
        <div ref={box} className="relative" dir="ltr">
          {width > 0 ? (
            <svg width={width} height={H} role="img" aria-label={t('admin.dbSalesChart')} className="block" onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
              <defs>
                <linearGradient id="ld-area" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor={GOLD} stopOpacity="0.26" />
                  <stop offset="1" stopColor={GOLD} stopOpacity="0" />
                </linearGradient>
              </defs>
              {Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step).map((v) => (
                <g key={v}>
                  <line x1={L} x2={width - R} y1={y(v)} y2={y(v)} stroke={v ? GRID : 'rgba(176,162,141,0.3)'} strokeDasharray={v ? '2 5' : undefined} />
                  <text x={L - 10} y={y(v) + 4} textAnchor="end" fontSize="12" fill={AXIS}>{v ? compact.format(v) : '0'}</text>
                </g>
              ))}
              {n > 1 ? <path d={`${line('revenue')} L${x(n - 1)},${y(0)} L${x(0)},${y(0)} Z`} fill="url(#ld-area)" /> : null}
              <path d={line('prev')} fill="none" stroke={PREV} strokeWidth="1.5" strokeDasharray="5 5" />
              <path d={line('revenue')} fill="none" stroke={GOLD} strokeWidth="2.25" strokeLinejoin="round" strokeLinecap="round" />
              {dots ? series.map((p, i) => <circle key={p.start} cx={x(i)} cy={y(p.revenue)} r="3.5" fill={GOLD} stroke="#1e1812" strokeWidth="2" />) : null}
              {series.map((p, i) => (i % every === (n - 1) % every ? <text key={p.start} x={x(i)} y={H - 10} textAnchor="middle" fontSize="12" fill={AXIS}>{shortLabel(p.start)}</text> : null))}
              {h && hover !== null ? (
                <g>
                  <line x1={x(hover)} x2={x(hover)} y1={T} y2={y(0)} stroke="rgba(241,233,219,0.35)" />
                  <circle cx={x(hover)} cy={y(h.prev)} r="4" fill={PREV} stroke="#1e1812" strokeWidth="2" />
                  <circle cx={x(hover)} cy={y(h.revenue)} r="5.5" fill={GOLD} stroke="#1e1812" strokeWidth="2" />
                </g>
              ) : null}
            </svg>
          ) : <div style={{ height: H }} />}
          {h && hover !== null ? (
            <div
              className="pointer-events-none absolute z-10 min-w-[12rem] rounded-[12px] border border-[rgba(176,162,141,0.3)] bg-ink/95 px-3.5 py-2.5 text-[0.82rem] shadow-xl"
              style={{ top: T, left: x(hover) > width / 2 ? Math.max(0, x(hover) - 220) : Math.min(x(hover) + 14, width - 210) }}
              dir={lang === 'ar' ? 'rtl' : 'ltr'}
            >
              <span className="block text-muted">{longLabel(h.start)}</span>
              <span className="my-0.5 block text-[1.05rem] text-cream">{money(h.revenue)}</span>
              <span className="block text-muted">{t('admin.dbOrdersN', { count: h.orders })} · {prevLabel}: {money(h.prev)}</span>
            </div>
          ) : null}
          {period.revenue === 0 ? <p className="pointer-events-none absolute inset-x-0 top-[38%] text-center text-[0.9rem] text-muted">{t('admin.dbNoSales')}</p> : null}
        </div>
      )}
    </Card>
  );
}

/** Wide horizontal bars: name, bar, amount and a small count. */
function HBars({ rows, empty }: { rows: { label: string; value: number; sub: string }[]; empty: string }) {
  const { money } = useLang();
  if (!rows.length) return <p className="py-8 text-center text-[0.86rem] text-muted">{empty}</p>;
  const max = Math.max(...rows.map((r) => r.value)) || 1;
  return (
    <div className="flex flex-col">
      {rows.map((r, i) => (
        <div key={i} className="grid grid-cols-[minmax(0,10rem)_1fr_auto] items-center gap-3 py-2 text-[0.88rem]">
          <span className="truncate text-cream" title={r.label}>{r.label}</span>
          <div className="h-2.5 overflow-hidden rounded-full bg-[rgba(176,162,141,0.10)]">
            <div className="h-full rounded-full bg-gold" style={{ width: `${Math.max(2, (r.value / max) * 100)}%` }} />
          </div>
          <span className="whitespace-nowrap text-end tabular-nums" dir="ltr">
            <span className="text-cream">{money(r.value)}</span>
            <span className="ms-2 text-[0.75rem] text-muted">{r.sub}</span>
          </span>
        </div>
      ))}
    </div>
  );
}

function StatusTile({ n, label, to, hot }: { n: number; label: string; to: string; hot?: boolean }) {
  return (
    <Link to={to} className={`min-w-[7.5rem] flex-1 rounded-[16px] border px-4 py-3 transition-colors hover:border-gold ${hot && n ? 'border-[rgba(210,171,110,0.55)] bg-copper/10' : 'border-[rgba(176,162,141,0.16)]'}`}>
      <span className="block text-[1.5rem] font-light text-cream">{n}</span>
      <span className="text-[0.8rem] text-muted">{label}</span>
    </Link>
  );
}

export default function DashboardPage() {
  const { t, bi, money, lang } = useLang();
  const [key, setKey] = useState<PeriodKey>('30');
  const [d, setD] = useState<DashboardView | null>(null);
  useEffect(() => {
    const load = () => api<DashboardView>(`/admin/dashboard?period=${key}`).then(setD);
    void load();
    const id = window.setInterval(() => void load(), 60_000); // keeps itself fresh while open
    return () => window.clearInterval(id);
  }, [key]);
  if (!d) return <div className="h-96 animate-pulse rounded-[20px] bg-ink2" />;

  const curLabel = t(`admin.dbP_${key}`);
  const prevLabel = t(`admin.dbPrev_${key}`);
  const vsPrev = t('admin.dbVs', { what: prevLabel });
  const branchName = (k: string) => (k in SHOWROOMS ? bi(SHOWROOMS[k as ShowroomKey].name) : t('admin.arranged'));
  const s = d.statusNow;
  const open = s.new + s.inProgress + s.ready;

  return (
    <div className="flex flex-col gap-5 pb-16">
      <PageTitle
        actions={
          <div role="tablist" aria-label={t('admin.dbPeriod')} className="flex flex-wrap rounded-full border border-[rgba(176,162,141,0.25)] p-1">
            {PERIODS.map((p) => (
              <button key={p} type="button" role="tab" aria-selected={key === p} onClick={() => setKey(p)}
                className={`rounded-full px-4 py-1.5 text-[0.82rem] transition-colors ${key === p ? 'bg-gold text-ink' : 'text-muted hover:text-cream'}`}>
                {t(`admin.dbP_${p}`)}
              </button>
            ))}
          </div>
        }
      >
        {t('admin.dashboard')}
      </PageTitle>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label={t('admin.dbSales')} value={money(d.period.revenue)}>
          <Delta pct={change(d.period.revenue, d.previous.revenue)} label={vsPrev} />
        </Kpi>
        <Kpi label={t('admin.dbOrderCount')} value={String(d.period.orders)}>
          <Delta pct={change(d.period.orders, d.previous.orders)} label="" />
          <span>{t('admin.dbAvgShort')} {money(d.period.avg)}</span>
        </Kpi>
        <Kpi label={t('admin.dbToday')} value={money(d.today.revenue)}>
          <Delta pct={change(d.today.revenue, d.yesterday.revenue)} label={t('admin.dbVsYesterday')} />
          <span>{t('admin.dbOrdersN', { count: d.today.orders })}</span>
        </Kpi>
        <Kpi label={t('admin.dbFollowUp')} value={String(open)} accent={open > 0} to="/admin/orders">
          <span>{t('admin.dbFollowUpSub', { n: s.new, p: s.inProgress + s.ready })}</span>
        </Kpi>
      </div>

      <SalesChart d={d} curLabel={curLabel} prevLabel={prevLabel} />

      <div className="grid gap-5 lg:grid-cols-[1.25fr_1fr]">
        <Card>
          <CardTitle title={t('admin.dbTop')} sub={t('admin.dbTopSub')} action={<Link to="/admin/products" className="text-[0.8rem] text-muted hover:text-gold">{t('admin.dbSeeAll')}</Link>} />
          <HBars rows={d.topProducts.map((p) => ({ label: bi(p.name), value: p.revenue, sub: `×${p.qty}` }))} empty={t('admin.dbNoSales')} />
        </Card>
        <Card>
          <CardTitle title={t('admin.dbBranches')} sub={t('admin.dbBranchesSub')} />
          <HBars rows={d.byBranch.map((b) => ({ label: branchName(b.key), value: b.revenue, sub: t('admin.dbOrdersN', { count: b.orders }) }))} empty={t('admin.dbNoSales')} />
          <h2 className="mb-3 mt-6 text-[1.1rem] font-medium text-cream">{t('admin.dbStatusNow')}</h2>
          <div className="flex flex-wrap gap-3">
            <StatusTile n={s.new} label={t('order.statuses.new')} to="/admin/orders?status=new" hot />
            <StatusTile n={s.inProgress} label={t('admin.dbInProgress')} to="/admin/orders" />
            <StatusTile n={s.ready} label={t('order.statuses.ready_for_pickup')} to="/admin/orders?status=ready_for_pickup" />
            <StatusTile n={s.completed} label={t('admin.dbCompletedPeriod')} to="/admin/orders?status=completed" />
          </div>
        </Card>
      </div>

      <Card>
        <CardTitle title={t('admin.dbRecent')} action={<Link to="/admin/orders" className="text-[0.8rem] text-muted hover:text-gold">{t('admin.dbAllOrders')}</Link>} />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-[0.88rem]">
            <tbody>
              {d.recent.map((o) => (
                <tr key={o.number} className="border-t border-[rgba(176,162,141,0.1)]">
                  <td className="p-2.5"><Link to={`/admin/orders/${o.number}`} className="text-gold hover:underline" dir="ltr">{o.number}</Link></td>
                  <td className="p-2.5 text-muted">{new Date(o.createdAt).toLocaleString(lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</td>
                  <td className="p-2.5">{o.customer.name}</td>
                  <td className="p-2.5"><StatusBadge s={o.status as OrderStatus} /></td>
                  <td className="p-2.5 text-end tabular-nums text-cream" dir="ltr">{money(o.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
