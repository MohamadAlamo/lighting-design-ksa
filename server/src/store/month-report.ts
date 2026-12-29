/**
 * The monthly report: plain arithmetic over a list of orders and overtime entries, so it can be tested without a database.
 * Sales are counted the same way as on the dashboard: by the day the order was placed (Saudi time), without cancelled orders.
 */
import type { MonthReport, OvertimeTotals, SalesTotals } from './schemas.js';

export interface ReportOrder {
  number?: string | null; createdAt?: Date | string; status?: string | null; total?: number | null; vat?: number | null; discount?: number | null; code?: string | null;
  fulfilment?: string | null; showroom?: string | null; servedBy?: string | null; address?: { cityKey?: string | null; city?: string | null } | null;
  payment?: { status?: string | null } | null;
  lines?: { sku?: string | null; name?: { en?: string | null; ar?: string | null } | null; qty?: number | null; lineTotal?: number | null }[] | null;
}
export interface ReportOvertime { date: string; workerId: string; workerName?: string | null; managerName?: string | null; minutes?: number | null; status?: string | null; paidAt?: Date | string | null }

const r2 = (n: number) => Math.round(n * 100) / 100;
export const riyadhDay = (d: Date | string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh' }).format(new Date(d));
export const monthBefore = (m: string) => {
  const [y, n] = m.split('-').map(Number);
  return n === 1 ? `${y - 1}-12` : `${y}-${String(n - 1).padStart(2, '0')}`;
};
export const daysIn = (m: string) => new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0)).getUTCDate();

/** Which showroom an order belongs to, and where it goes: also used by the Excel file. */
export const branchOf = (o: ReportOrder) => o.servedBy || (o.fulfilment === 'pickup' ? o.showroom : '') || 'arranged';
export const placeOf = (o: ReportOrder) =>
  o.fulfilment === 'pickup' ? `pickup:${o.showroom ?? ''}` : o.address?.cityKey && o.address.cityKey !== 'other' ? `city:${o.address.cityKey}` : o.address?.city?.trim() || '—';

function totals(list: ReportOrder[]): SalesTotals {
  const sold = list.filter((o) => o.status !== 'cancelled');
  const gone = list.filter((o) => o.status === 'cancelled');
  const sum = (l: ReportOrder[], f: (o: ReportOrder) => number) => r2(l.reduce((s, o) => s + f(o), 0));
  const revenue = sum(sold, (o) => o.total ?? 0);
  const vat = sum(sold, (o) => o.vat ?? 0);
  return {
    orders: sold.length,
    pieces: sold.reduce((s, o) => s + (o.lines ?? []).reduce((q, l) => q + (l.qty ?? 0), 0), 0),
    revenue, vat, net: r2(revenue - vat), avg: sold.length ? r2(revenue / sold.length) : 0,
    discount: sum(sold, (o) => o.discount ?? 0),
    paid: sum(sold.filter((o) => o.payment?.status === 'paid'), (o) => o.total ?? 0),
    cancelled: gone.length, cancelledValue: sum(gone, (o) => o.total ?? 0),
  };
}

const none = (): OvertimeTotals => ({ approved: 0, waiting: 0, paid: 0 });
function addHours(t: OvertimeTotals, o: ReportOvertime) {
  const h = (o.minutes ?? 0) / 60;
  if (o.status === 'approved') t.approved += h;
  else t.waiting += h;
  if (o.paidAt) t.paid += h;
}
const tidy = (t: OvertimeTotals): OvertimeTotals => ({ approved: r2(t.approved), waiting: r2(t.waiting), paid: r2(t.paid) });

/** `orders` and `overtime` may hold more than the two months: what falls outside is left out. */
export function buildMonthReport(month: string, orders: ReportOrder[], overtime: ReportOvertime[] | null, now = new Date()): MonthReport {
  const today = riyadhDay(now);
  const running = today.slice(0, 7) === month;
  const days = running ? Number(today.slice(8)) : daysIn(month);
  const previousMonth = monthBefore(month);
  const dated = orders.map((o) => ({ o, day: riyadhDay(o.createdAt!) }));
  const cur = dated.filter((x) => x.day.startsWith(month));
  const fair = (day: string) => day.startsWith(previousMonth) && (!running || Number(day.slice(8)) <= days);
  const prev = dated.filter((x) => fair(x.day));

  const series = Array.from({ length: days }, (_, i) => ({ start: `${month}-${String(i + 1).padStart(2, '0')}`, revenue: 0, orders: 0, prev: 0 }));
  const products = new Map<string, MonthReport['products'][number]>();
  const branches = new Map<string, MonthReport['branches'][number]>();
  const places = new Map<string, MonthReport['places'][number]>();
  const codes = new Map<string, MonthReport['codes'][number]>();
  const bump = (m: typeof branches, key: string, o: ReportOrder) => {
    const e = m.get(key) ?? { key, orders: 0, revenue: 0 };
    e.orders++;
    e.revenue = r2(e.revenue + (o.total ?? 0));
    m.set(key, e);
  };
  for (const { o, day } of cur) {
    if (o.status === 'cancelled') continue;
    const s = series[Number(day.slice(8)) - 1];
    if (s) { s.revenue = r2(s.revenue + (o.total ?? 0)); s.orders++; }
    bump(branches, branchOf(o), o);
    bump(places, placeOf(o), o);
    if (o.code) {
      const c = codes.get(o.code) ?? { code: o.code, orders: 0, discount: 0 };
      c.orders++;
      c.discount = r2(c.discount + (o.discount ?? 0));
      codes.set(o.code, c);
    }
    for (const l of o.lines ?? []) {
      const sku = l.sku ?? '';
      const e = products.get(sku) ?? { sku, name: { en: l.name?.en || l.name?.ar || sku, ar: l.name?.ar || l.name?.en || sku }, qty: 0, revenue: 0 };
      e.qty += l.qty ?? 0;
      e.revenue = r2(e.revenue + (l.lineTotal ?? 0));
      products.set(sku, e);
    }
  }
  for (const { o, day } of prev) {
    const s = o.status === 'cancelled' ? undefined : series[Number(day.slice(8)) - 1];
    if (s) s.prev = r2(s.prev + (o.total ?? 0));
  }
  const byMoney = <T extends { revenue: number }>(m: Map<string, T>) => [...m.values()].sort((a, b) => b.revenue - a.revenue);

  let ot: MonthReport['overtime'];
  if (overtime) {
    const live = overtime.filter((x) => x.status !== 'rejected');
    const total = none();
    const teams = new Map<string, { manager: string; ids: Set<string>; t: OvertimeTotals }>();
    const workers = new Map<string, { name: string; manager: string; t: OvertimeTotals }>();
    for (const x of live.filter((y) => y.date.startsWith(month))) {
      const manager = x.managerName || '—';
      const team = teams.get(manager) ?? { manager, ids: new Set<string>(), t: none() };
      const w = workers.get(x.workerId) ?? { name: x.workerName || '—', manager, t: none() };
      team.ids.add(x.workerId);
      [total, team.t, w.t].forEach((t) => addHours(t, x));
      teams.set(manager, team);
      workers.set(x.workerId, w);
    }
    const before = none();
    live.filter((x) => fair(x.date)).forEach((x) => addHours(before, x));
    const most = (a: OvertimeTotals, b: OvertimeTotals) => b.approved + b.waiting - (a.approved + a.waiting);
    ot = {
      total: tidy(total), previousApproved: r2(before.approved),
      teams: [...teams.values()].map((x) => ({ manager: x.manager, workers: x.ids.size, ...tidy(x.t) })).sort(most),
      workers: [...workers.values()].map((x) => ({ name: x.name, manager: x.manager, ...tidy(x.t) })).sort(most),
    };
  }
  return {
    month, running, days, previousMonth,
    sales: totals(cur.map((x) => x.o)), previous: totals(prev.map((x) => x.o)),
    series, products: byMoney(products), branches: byMoney(branches), places: byMoney(places),
    codes: [...codes.values()].sort((a, b) => b.discount - a.discount), overtime: ot,
  };
}
