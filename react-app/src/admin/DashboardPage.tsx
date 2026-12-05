import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { DELIVERY_CITIES, SHOWROOMS, type CityKey, type DashboardView, type OrderStatus, type ShowroomKey } from '@schemas';
import { useLang } from '@/i18n';
import { api } from '@/shop/api';
import { PageTitle, Panel } from './ui';
import { StatusBadge } from './OrdersPage';

const PERIODS = [7, 30, 90] as const;
type Period = (typeof PERIODS)[number];
const GOLD = '#d2ab6e';
const GOLD_HOVER = '#e8c98f';
const GRID = 'rgba(176,162,141,0.14)';
const AXIS = '#9c8f7b';

/** % change against the previous value; null when there is nothing to compare with. */
const change = (now: number, before: number) => (before > 0 ? Math.round(((now - before) / before) * 100) : null);

function Delta({ pct, label }: { pct: number | null; label: string }) {
  if (pct === null) return null;
  const up = pct >= 0;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.72rem] ${up ? 'bg-[rgba(110,160,120,0.16)] text-[#a9d1b0]' : 'bg-[rgba(224,139,119,0.14)] text-[#e8a594]'}`}>
      <span aria-hidden="true">{up ? '▲' : '▼'}</span>
      <span dir="ltr">{Math.abs(pct)}%</span>
      <span className="text-muted">{label}</span>
    </span>
  );
}

function Tile({ label, value, children, to }: { label: string; value: string; children?: React.ReactNode; to?: string }) {
  const body = (
    <div className="flex h-full flex-col gap-2 rounded-[20px] border border-[rgba(176,162,141,0.16)] bg-ink2/60 p-5 transition-colors hover:border-[rgba(210,171,110,0.35)]">
      <span className="text-[0.8rem] text-muted">{label}</span>
      <span className="font-sans text-[1.9rem] font-light leading-none text-cream">{value}</span>
      <div className="mt-auto flex flex-wrap items-center gap-2 text-[0.78rem] text-muted">{children}</div>
    </div>
  );
  return to ? <Link to={to} className="block h-full">{body}</Link> : body;
}

/** Width of an element in CSS pixels, so the chart text is drawn at its real size. */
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

/** A round step for the value axis: 1, 2 or 5 × a power of ten. */
function niceMax(max: number) {
  if (max <= 0) return { top: 1000, step: 250 };
  const raw = max / 4;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw)!;
  return { top: Math.ceil(max / step) * step, step };
}

/** Sales per day: one series of thin bars, a hover band with a tooltip, and a table view. */
function DailyChart({ data, days }: { data: DashboardView['daily']; days: number }) {
  const { t, money, lang } = useLang();
  const [hover, setHover] = useState<number | null>(null);
  const [asTable, setAsTable] = useState(false);
  const [box, width] = useWidth<HTMLDivElement>();
  const loc = lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB';
  const compact = new Intl.NumberFormat(lang === 'ar' ? 'ar-SA-u-nu-latn' : 'en', { notation: 'compact', maximumFractionDigits: 1 });
  const fmtDay = (d: string, long = false) => new Date(`${d}T12:00:00`).toLocaleDateString(loc, long ? { weekday: 'long', day: 'numeric', month: 'long' } : { day: 'numeric', month: 'short' });

  const total = data.reduce((s, d) => s + d.revenue, 0);
  const best = data.reduce((b, d) => (d.revenue > b.revenue ? d : b), data[0]);
  const { top, step } = niceMax(Math.max(...data.map((d) => d.revenue)));
  const H = 240, left = 52, right = 8, topPad = 12, bottom = 28;
  const plotW = Math.max(0, width - left - right), plotH = H - topPad - bottom;
  const slot = data.length ? plotW / data.length : 0;
  const bar = Math.max(2, Math.min(18, slot - 2)); // a 2px gap between neighbouring bars
  const y = (v: number) => topPad + plotH - (v / top) * plotH;
  const labelEvery = Math.ceil(data.length / Math.max(2, Math.floor(plotW / 64))); // about one date label per 64px
  const h = hover !== null ? data[hover] : null;

  return (
    <Panel
      title={t('admin.dbDaily')}
      actions={
        <button type="button" className="rounded-full border border-[rgba(176,162,141,0.28)] px-3 py-1 text-[0.75rem] text-muted hover:text-cream" onClick={() => setAsTable(!asTable)}>
          {asTable ? t('admin.dbChart') : t('admin.dbTable')}
        </button>
      }
    >
      <div className="mb-4 flex flex-wrap gap-x-8 gap-y-2 text-[0.82rem]">
        <span className="text-muted">{t('admin.dbPeriodTotal', { days })}: <span className="text-cream">{money(total)}</span></span>
        {best && best.revenue > 0 ? <span className="text-muted">{t('admin.dbBestDay')}: <span className="text-cream">{fmtDay(best.date)} · {money(best.revenue)}</span></span> : null}
      </div>
      {asTable ? (
        <div className="max-h-80 overflow-auto">
          <table className="w-full text-[0.84rem]">
            <thead><tr className="text-muted"><th className="p-2 text-start font-normal">{t('admin.date')}</th><th className="p-2 text-start font-normal">{t('admin.orders')}</th><th className="p-2 text-end font-normal">{t('admin.dbRevenue')}</th></tr></thead>
            <tbody>{[...data].reverse().map((d) => <tr key={d.date} className="border-t border-[rgba(176,162,141,0.08)]"><td className="p-2">{fmtDay(d.date, true)}</td><td className="p-2">{d.orders}</td><td className="p-2 text-end">{money(d.revenue)}</td></tr>)}</tbody>
          </table>
        </div>
      ) : (
        <div ref={box} className="relative" dir="ltr" onMouseLeave={() => setHover(null)}>
          {width > 0 ? (
            <svg width={width} height={H} role="img" aria-label={t('admin.dbDaily')} className="block">
              {Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step).map((v) => (
                <g key={v}>
                  <line x1={left} x2={width - right} y1={y(v)} y2={y(v)} stroke={GRID} strokeWidth="1" strokeDasharray={v === 0 ? undefined : '2 4'} />
                  <text x={left - 8} y={y(v) + 4} textAnchor="end" fontSize="11" fill={AXIS}>{v === 0 ? '0' : compact.format(v)}</text>
                </g>
              ))}
              {data.map((d, i) => {
                const cx = left + slot * (i + 0.5);
                const bh = d.revenue > 0 ? Math.max(3, y(0) - y(d.revenue)) : 0;
                const r = Math.min(4, bar / 2, bh);
                const x0 = cx - bar / 2, yb = y(0);
                return (
                  <g key={d.date} onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} tabIndex={-1}>
                    {hover === i ? <rect x={left + slot * i} y={topPad} width={slot} height={plotH} fill="rgba(210,171,110,0.07)" /> : null}
                    {bh > 0 ? (
                      <path d={`M${x0},${yb} V${yb - bh + r} Q${x0},${yb - bh} ${x0 + r},${yb - bh} H${x0 + bar - r} Q${x0 + bar},${yb - bh} ${x0 + bar},${yb - bh + r} V${yb} Z`} fill={hover === i ? GOLD_HOVER : GOLD} />
                    ) : null}
                    {i % labelEvery === (data.length - 1) % labelEvery ? (
                      <text x={cx} y={H - 8} textAnchor="middle" fontSize="11" fill={AXIS}>{fmtDay(d.date)}</text>
                    ) : null}
                    <rect x={left + slot * i} y={topPad} width={slot} height={plotH + bottom} fill="transparent" />
                  </g>
                );
              })}
            </svg>
          ) : <div style={{ height: H }} />}
          {h && hover !== null ? (
            <div
              className="pointer-events-none absolute top-2 z-10 min-w-[9rem] rounded-[12px] border border-[rgba(176,162,141,0.25)] bg-ink/95 px-3 py-2 text-[0.8rem] shadow-xl backdrop-blur"
              style={{ left: Math.min(Math.max(left + slot * (hover + 0.5) - 72, 0), Math.max(0, width - 160)) }}
              dir={lang === 'ar' ? 'rtl' : 'ltr'}
            >
              <span className="block text-muted">{fmtDay(h.date, true)}</span>
              <span className="block text-[1rem] text-cream">{money(h.revenue)}</span>
              <span className="block text-muted">{t('admin.dbOrdersN', { count: h.orders })}</span>
            </div>
          ) : null}
          {total === 0 ? <p className="pointer-events-none absolute inset-x-0 top-[40%] text-center text-[0.85rem] text-muted">{t('admin.dbNoSales')}</p> : null}
        </div>
      )}
    </Panel>
  );
}

/** A ranked list: name, amount, a share bar and the share in percent. */
function Ranked({ rows, empty }: { rows: { label: string; value: number; sub: string }[]; empty: string }) {
  const { money } = useLang();
  if (!rows.length) return <p className="py-6 text-center text-[0.85rem] text-muted">{empty}</p>;
  const total = rows.reduce((s, r) => s + r.value, 0) || 1;
  const max = Math.max(...rows.map((r) => r.value)) || 1;
  return (
    <ol className="flex flex-col gap-4">
      {rows.map((r, i) => (
        <li key={i} className="grid grid-cols-[1.5rem_1fr] gap-x-2">
          <span className="pt-0.5 text-[0.78rem] text-muted">{i + 1}</span>
          <div className="min-w-0">
            <div className="flex items-baseline justify-between gap-3 text-[0.86rem]">
              <span className="truncate text-cream">{r.label}</span>
              <span className="whitespace-nowrap text-cream">{money(r.value)}</span>
            </div>
            <div className="mt-1.5 flex items-center gap-3">
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-[rgba(176,162,141,0.12)]">
                <div className="h-full rounded-full bg-gold" style={{ width: `${Math.max(2, (r.value / max) * 100)}%` }} />
              </div>
              <span className="w-24 shrink-0 text-end text-[0.75rem] text-muted"><span dir="ltr">{Math.round((r.value / total) * 100)}%</span> · {r.sub}</span>
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}

export default function DashboardPage() {
  const { t, bi, money, lang } = useLang();
  const [days, setDays] = useState<Period>(30);
  const [d, setD] = useState<DashboardView | null>(null);
  useEffect(() => {
    const load = () => api<DashboardView>(`/admin/dashboard?days=${days}`).then(setD);
    void load();
    const id = window.setInterval(() => void load(), 60_000); // keeps itself fresh while open
    return () => window.clearInterval(id);
  }, [days]);
  if (!d) return <div className="h-96 animate-pulse rounded-[20px] bg-ink2" />;

  const branchName = (k: string) => (k in SHOWROOMS ? bi(SHOWROOMS[k as ShowroomKey].name) : t('admin.arranged'));
  const cityName = (c: string) =>
    c.startsWith('city:') ? (c.slice(5) in DELIVERY_CITIES ? bi(DELIVERY_CITIES[c.slice(5) as CityKey].name) : c.slice(5)) :
    c.startsWith('pickup:') ? `${t('admin.dbPickup')} · ${c.slice(7) in SHOWROOMS ? bi(SHOWROOMS[c.slice(7) as ShowroomKey].name).split(/ [—+] /).pop() : ''}` : c;
  const prevLabel = t('admin.dbVsPrev', { days });

  return (
    <div className="flex flex-col gap-6 pb-16">
      <PageTitle
        actions={
          <div role="tablist" aria-label={t('admin.dbPeriod')} className="flex rounded-full border border-[rgba(176,162,141,0.25)] p-1">
            {PERIODS.map((p) => (
              <button key={p} type="button" role="tab" aria-selected={days === p} onClick={() => setDays(p)}
                className={`rounded-full px-4 py-1.5 text-[0.8rem] transition-colors ${days === p ? 'bg-gold text-ink' : 'text-muted hover:text-cream'}`}>
                {t('admin.dbDays', { count: p })}
              </button>
            ))}
          </div>
        }
      >
        {t('admin.dashboard')}
      </PageTitle>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Tile label={t('admin.dbToday')} value={money(d.today.revenue)}>
          <span>{t('admin.dbOrdersN', { count: d.today.orders })}</span>
          <Delta pct={change(d.today.revenue, d.yesterday.revenue)} label={t('admin.dbVsYesterday')} />
        </Tile>
        <Tile label={t('admin.dbSales', { days })} value={money(d.period.revenue)}>
          <span>{t('cart.totalExVat')} {money(d.period.net)}</span>
          <Delta pct={change(d.period.revenue, d.previous.revenue)} label={prevLabel} />
        </Tile>
        <Tile label={t('admin.dbOrders', { days })} value={String(d.period.orders)}>
          <span>{t('admin.dbAvgShort')} {money(d.period.avg)}</span>
          <Delta pct={change(d.period.orders, d.previous.orders)} label={prevLabel} />
        </Tile>
        <Tile label={t('admin.dbOpen')} value={String(d.open)} to="/admin/orders">
          {d.newOrders ? <span className="rounded-full bg-gold px-2 py-0.5 text-[0.72rem] text-ink">{t('admin.dbNew', { count: d.newOrders })}</span> : d.open ? <span>{t('admin.dbAllHandled')}</span> : null}
        </Tile>
      </div>

      <DailyChart data={d.daily} days={days} />

      <div className="grid gap-6 lg:grid-cols-3">
        <Panel title={t('admin.dbTop')}>
          <Ranked rows={d.topProducts.map((p) => ({ label: bi(p.name), value: p.revenue, sub: `× ${p.qty}` }))} empty={t('admin.dbNoSales')} />
        </Panel>
        <Panel title={t('admin.dbBranches')}>
          <Ranked rows={d.byBranch.map((b) => ({ label: branchName(b.key), value: b.revenue, sub: t('admin.dbOrdersN', { count: b.orders }) }))} empty={t('admin.dbNoSales')} />
        </Panel>
        <Panel title={t('admin.dbCities')}>
          <Ranked rows={d.byCity.map((c) => ({ label: cityName(c.city), value: c.revenue, sub: t('admin.dbOrdersN', { count: c.orders }) }))} empty={t('admin.dbNoSales')} />
        </Panel>
      </div>

      <Panel title={t('admin.dbRecent')} actions={<Link to="/admin/orders" className="text-[0.8rem] text-gold">{t('admin.dbAllOrders')}</Link>}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-[0.86rem]">
            <tbody>
              {d.recent.map((o) => (
                <tr key={o.number} className="border-t border-[rgba(176,162,141,0.1)] first:border-t-0">
                  <td className="p-2.5"><Link to={`/admin/orders/${o.number}`} className="text-gold hover:underline" dir="ltr">{o.number}</Link></td>
                  <td className="p-2.5 text-muted">{new Date(o.createdAt).toLocaleString(lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</td>
                  <td className="p-2.5">{o.customer.name}</td>
                  <td className="p-2.5"><StatusBadge s={o.status as OrderStatus} /></td>
                  <td className="p-2.5 text-end text-cream">{money(o.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
