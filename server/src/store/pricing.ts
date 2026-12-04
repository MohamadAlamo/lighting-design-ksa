/**
 * Cart pricing — the only place prices, discounts and stock are decided.
 * The browser sends SKUs and quantities only; every amount is recomputed here
 * from the database, so a tampered cart can never change what a customer pays.
 */
import { DiscountModel, ProductModel, type Product } from './models.js';
import { VAT_RATE, type Quote, type QuoteLine } from './schemas.js';

type Lean = Product & { _id: unknown };
type Discount = { _id: unknown; name: string; code?: string | null; kind: string; value: number; scope: string; targets: string[] };
export type PricedLine = QuoteLine & { stockMode: string; productId: string; productType: string; trackedStock: boolean };
export type PricedQuote = Omit<Quote, 'lines'> & { lines: PricedLine[]; discountId?: string };

const round = (n: number) => Math.round(n * 100) / 100;

/** Units that can be sold right now, or Infinity when the piece is made to order / not tracked. */
export function available(p: Pick<Product, 'stockMode'>, stock: number | null | undefined): number {
  if (p.stockMode === 'on_order') return Infinity;
  if (p.stockMode === 'qoyod' && (stock === undefined || stock === null)) return Infinity; // not synced yet
  return Math.max(0, stock ?? 0);
}

function liveFilter(now = new Date()) {
  return {
    active: true,
    $and: [
      { $or: [{ startsAt: null }, { startsAt: { $exists: false } }, { startsAt: { $lte: now } }] },
      { $or: [{ endsAt: null }, { endsAt: { $exists: false } }, { endsAt: { $gt: now } }] },
      { $or: [{ usageLimit: null }, { usageLimit: { $exists: false } }, { $expr: { $lt: ['$used', '$usageLimit'] } }] },
    ],
  };
}

function discountAmount(d: Discount, lines: PricedLine[]): number {
  const eligible = lines.filter((l) =>
    !l.issue && (d.scope === 'all' || (d.scope === 'type' && d.targets.includes(l.productType)) || (d.scope === 'product' && d.targets.includes(l.productId))),
  );
  const base = eligible.reduce((s, l) => s + l.lineTotal, 0);
  if (!base) return 0;
  return round(Math.min(base, d.kind === 'percent' ? (base * d.value) / 100 : d.value));
}

export const lineKey = (l: { sku: string; bulbs?: boolean; dimmer?: boolean }) => [l.sku, l.bulbs ? 'bulbs' : '', l.dimmer ? 'dimmer' : ''].filter(Boolean).join('|');

export async function priceCart(input: { sku: string; qty: number; bulbs?: boolean; dimmer?: boolean }[], code?: string): Promise<PricedQuote> {
  // merge duplicate lines (same piece with the same extras)
  const wanted = new Map<string, { sku: string; qty: number; bulbs: boolean; dimmer: boolean }>();
  for (const l of input) {
    const key = lineKey(l);
    const prev = wanted.get(key);
    wanted.set(key, { sku: l.sku, qty: (prev?.qty ?? 0) + l.qty, bulbs: !!l.bulbs, dimmer: !!l.dimmer });
  }
  const skus = [...new Set([...wanted.values()].map((w) => w.sku))];
  const docs = (await ProductModel.find({ 'variants.sku': { $in: skus } }).lean()) as unknown as Lean[];
  // the same piece can sit on several lines (with / without extras): stock is checked on their total
  const totalBySku = new Map<string, number>();
  for (const w of wanted.values()) totalBySku.set(w.sku, (totalBySku.get(w.sku) ?? 0) + w.qty);

  const lines: PricedLine[] = [];
  for (const [key, w] of wanted) {
    const { sku, qty } = w;
    const p = docs.find((d) => d.variants.some((v) => v.sku === sku));
    const v = p?.variants.find((x) => x.sku === sku);
    if (!p || !v || !p.published) {
      lines.push({ key, sku, slug: p?.slug ?? '', name: { en: p?.name?.en ?? sku, ar: p?.name?.ar ?? sku }, variant: { en: '', ar: '' }, unitPrice: 0, qty, lineTotal: 0,
        needsInstallation: false, issue: 'unavailable', stockMode: 'manual', productId: '', productType: '', trackedStock: false });
      continue;
    }
    const addons = (p as { addons?: { bulbs?: { enabled?: boolean; price?: number }; dimmer?: { enabled?: boolean; price?: number } } }).addons ?? {};
    const bulbs = w.bulbs && !!addons.bulbs?.enabled;
    const dimmer = w.dimmer && !!addons.dimmer?.enabled;
    const addonsPrice = round((bulbs ? addons.bulbs?.price ?? 0 : 0) + (dimmer ? addons.dimmer?.price ?? 0 : 0));
    const max = available(p, v.stock);
    const others = (totalBySku.get(sku) ?? qty) - qty;
    const room = max - others;
    const issue: QuoteLine['issue'] = !(v.price > 0) ? 'no_price' : max <= 0 ? 'unavailable' : qty > room ? 'not_enough' : null;
    const unitPrice = round(v.price + addonsPrice);
    lines.push({
      key, sku, slug: p.slug, // key = the line as the customer added it
      bulbs: bulbs || undefined,
      dimmer: dimmer || undefined,
      addonsPrice: addonsPrice || undefined,
      name: { en: p.name?.en ?? '', ar: p.name?.ar ?? '' },
      variant: { en: v.name?.en ?? '', ar: v.name?.ar ?? '' },
      color: (v.color ?? undefined) as QuoteLine['color'],
      finish: (v.finish ?? undefined) as QuoteLine['finish'],
      image: v.images?.[0] ?? p.images?.[0],
      unitPrice,
      qty,
      lineTotal: round(unitPrice * qty),
      needsInstallation: !!p.needsInstallation,
      issue,
      maxQty: Number.isFinite(max) ? Math.max(0, room) : undefined,
      stockMode: p.stockMode ?? 'manual',
      productId: String(p._id),
      productType: p.type,
      trackedStock: Number.isFinite(max),
    });
  }

  const subtotal = round(lines.filter((l) => !l.issue).reduce((s, l) => s + l.lineTotal, 0));

  // Best automatic discount, or the customer's code if it saves more. Discounts do not stack.
  const live = (await DiscountModel.find(liveFilter()).lean()) as unknown as Discount[];
  let best: { d: Discount; amount: number } | undefined;
  for (const d of live.filter((x) => !x.code)) {
    const amount = discountAmount(d, lines);
    if (amount > (best?.amount ?? 0)) best = { d, amount };
  }
  let codeStatus: Quote['codeStatus'];
  if (code) {
    const d = live.find((x) => x.code === code);
    if (!d) codeStatus = 'invalid';
    else {
      const amount = discountAmount(d, lines);
      if (!amount) codeStatus = 'not_applicable';
      else {
        codeStatus = 'applied';
        if (amount >= (best?.amount ?? 0)) best = { d, amount };
      }
    }
  }

  const discount = best?.amount ?? 0;
  const total = round(subtotal - discount);
  return {
    lines,
    subtotal,
    discount,
    discountLabel: best?.d.name,
    discountId: best ? String(best.d._id) : undefined,
    code: codeStatus === 'applied' ? code : undefined,
    codeStatus,
    total,
    vat: round(total - total / (1 + VAT_RATE)),
    needsInstallation: lines.some((l) => !l.issue && l.needsInstallation),
    ok: lines.length > 0 && lines.every((l) => !l.issue),
  };
}

/** Strips internal fields before a quote leaves the server. */
export function publicQuote(q: PricedQuote): Quote {
  const { discountId, ...rest } = q;
  void discountId;
  return { ...rest, lines: q.lines.map(({ stockMode, productId, productType, trackedStock, ...l }) => (void stockMode, void productId, void productType, void trackedStock, l)) };
}
