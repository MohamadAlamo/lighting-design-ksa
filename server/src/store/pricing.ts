/**
 * Cart pricing — the only place prices, discounts and stock are decided.
 * The browser sends SKUs and quantities only; every amount is recomputed here
 * from the database, so a tampered cart can never change what a customer pays.
 */
import { DiscountModel, ProductModel, type Product } from './models.js';
import { VAT_RATE, liveSalePercent, salePrice, type Quote, type QuoteLine } from './schemas.js';

type Lean = Product & { _id: unknown };
type Discount = { _id: unknown; name: string; code?: string | null; value: number };
export type PricedLine = QuoteLine & { stockMode: string; productId: string; productType: string; trackedStock: boolean };
export type PricedQuote = Omit<Quote, 'lines'> & { lines: PricedLine[]; discountId?: string };

const round = (n: number) => Math.round(n * 100) / 100;

/** Units that can be sold right now, or Infinity when the piece is made to order / not tracked. */
export function available(p: Pick<Product, 'stockMode'>, stock: number | null | undefined): number {
  if (p.stockMode === 'on_order') return Infinity;
  if (p.stockMode === 'qoyod' && (stock === undefined || stock === null)) return Infinity; // not synced yet
  return Math.max(0, stock ?? 0);
}

/** Discount codes that can be used right now. Only percentage codes count (older fixed-amount ones are ignored). */
function liveCodeFilter(code: string, now = new Date()) {
  return {
    code,
    active: true,
    $and: [
      { $or: [{ kind: 'percent' }, { kind: null }, { kind: { $exists: false } }] },
      { $or: [{ endsAt: null }, { endsAt: { $exists: false } }, { endsAt: { $gt: now } }] },
    ],
  };
}

/**
 * What a code adds on top of each line, so that every line ends up with the better of the two:
 * the product's own sale or the code. They never stack.
 */
export function codeExtra(percent: number, lines: Pick<PricedLine, 'issue' | 'qty' | 'lineTotal' | 'wasUnitPrice'>[]): number {
  let extra = 0;
  for (const l of lines) {
    if (l.issue) continue;
    const full = (l.wasUnitPrice ?? l.lineTotal / l.qty) * l.qty; // the line before any sale
    const withCode = round((full * percent) / 100);
    const saleSaving = round(full - l.lineTotal);
    if (withCode > saleSaving) extra += withCode - saleSaving;
  }
  return round(extra);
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
    const pct = v.price > 0 ? liveSalePercent((p as { discount?: { percent?: number | null; endsAt?: Date | null } }).discount) : 0;
    const unitPrice = round(salePrice(v.price, pct) + addonsPrice);
    const wasUnitPrice = pct ? round(v.price + addonsPrice) : undefined;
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
      wasUnitPrice,
      discountPct: pct || undefined,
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

  // A discount code the customer typed: it only adds what the product sales don't already give.
  let best: { d: Discount; amount: number } | undefined;
  let codeStatus: Quote['codeStatus'];
  if (code) {
    const d = (await DiscountModel.findOne(liveCodeFilter(code)).lean()) as unknown as Discount | null;
    if (!d) codeStatus = 'invalid';
    else {
      const amount = codeExtra(d.value, lines);
      if (!amount) codeStatus = 'not_applicable';
      else {
        codeStatus = 'applied';
        best = { d, amount };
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
