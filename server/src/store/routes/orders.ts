import { Router, type Request, type Response } from 'express';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { ZodError, type ZodTypeAny } from 'zod';
import { CounterModel, DiscountModel, OrderModel, ProductModel } from '../models.js';
import { CheckoutInput, DELIVERY_CITIES, OrderStatusInput, QuoteInput, SHOWROOMS, type CityKey, type OrderView } from '../schemas.js';
import { priceCart, publicQuote, type PricedLine } from '../pricing.js';
import { readCustomer, requireAdmin, requirePerm } from '../auth.js';
import { audit } from '../audit.js';
import { config } from '../../config.js';
import { sendMessage } from '../../telegram.js';

export const ordersRouter = Router();

function parse<S extends ZodTypeAny>(schema: S, req: Request, res: Response): S['_output'] | undefined {
  try {
    return schema.parse(req.body);
  } catch (e) {
    if (e instanceof ZodError) res.status(400).json({ error: 'invalid input', issues: e.flatten() });
    else throw e;
  }
}

/** 8 orders per IP per 10 minutes — enough for real customers, stops scripted spam. */
const hits = new Map<string, number[]>();
function checkoutLimiter(req: Request, res: Response, next: () => void) {
  const key = req.ip ?? 'unknown';
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < 10 * 60 * 1000);
  if (recent.length >= 8) return res.status(429).json({ error: 'too many orders, please try again later' });
  recent.push(now);
  hits.set(key, recent);
  next();
}

export function toView(o: { toObject(): unknown }, withHistory = false): OrderView {
  const j = o.toObject() as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  return {
    number: j.number,
    status: j.status,
    createdAt: new Date(j.createdAt).toISOString(),
    customer: j.customer,
    fulfilment: j.fulfilment,
    showroom: j.showroom ?? undefined,
    address: j.fulfilment === 'delivery' ? j.address : undefined,
    deliveryArea: j.deliveryArea ?? undefined,
    servedBy: j.servedBy ?? undefined,
    installation: !!j.installation,
    notes: j.notes ?? '',
    lines: (j.lines ?? []).map(({ reserved, ...l }: Record<string, unknown>) => (void reserved, { ...l, issue: null })),
    subtotal: j.subtotal,
    discount: j.discount ?? 0,
    discountLabel: j.discountLabel ?? undefined,
    code: j.code ?? undefined,
    total: j.total,
    vat: j.vat,
    payment: j.payment,
    history: withHistory ? (j.history ?? []).map((h: Record<string, unknown>) => ({ ...h, at: new Date(h.at as Date).toISOString() })) : undefined,
  };
}

/** LD-YYMMDD-NN: the date of the order (Saudi time) and its place in that day, e.g. LD-261130-01. */
async function nextNumber() {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Riyadh', year: '2-digit', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)!.value;
  const day = `${get('year')}${get('month')}${get('day')}`;
  const c = await CounterModel.findOneAndUpdate({ _id: `order-${day}` }, { $inc: { seq: 1 } }, { upsert: true, new: true });
  return `LD-${day}-${String(c.seq).padStart(2, '0')}`;
}

/** Takes stock off each tracked variant atomically; undoes everything if one line no longer fits. */
async function reserve(lines: PricedLine[]): Promise<boolean> {
  const done: PricedLine[] = [];
  for (const l of lines.filter((x) => x.trackedStock)) {
    const r = await ProductModel.updateOne(
      { _id: l.productId, variants: { $elemMatch: { sku: l.sku, stock: { $gte: l.qty } } } },
      { $inc: { 'variants.$[v].stock': -l.qty } },
      { arrayFilters: [{ 'v.sku': l.sku }] },
    );
    if (r.modifiedCount !== 1) {
      await release(done.map((d) => ({ sku: d.sku, qty: d.qty, reserved: true })));
      return false;
    }
    done.push(l);
  }
  return true;
}
async function release(lines: { sku?: string | null; qty?: number | null; reserved?: boolean | null }[]) {
  for (const l of lines.filter((x) => x.reserved && x.sku && x.qty)) {
    await ProductModel.updateOne({ 'variants.sku': l.sku }, { $inc: { 'variants.$[v].stock': l.qty! } }, { arrayFilters: [{ 'v.sku': l.sku }] });
  }
}

const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);
async function notifyTeam(o: OrderView) {
  if (!config.botToken || !config.installChatId) return;
  const sar = (n: number) => `SAR ${n.toLocaleString('en-US')}`;
  const where =
    o.fulfilment === 'pickup'
      ? `Pickup: ${SHOWROOMS[o.showroom!].name.en}`
      : `${o.deliveryArea === 'arranged' ? '🚚 SHIPPING BY ARRANGEMENT (outside our cities) — ' : ''}Delivery: ${[o.address?.city, o.address?.district, o.address?.street, o.address?.building].filter(Boolean).join(', ')}${o.address?.shortAddress ? ` (${o.address.shortAddress})` : ''}`;
  const text = [
    `🛒 <b>New order ${o.number}</b>`,
    `${esc(o.customer.name)} · ${o.customer.phone}${o.customer.email ? ` · ${esc(o.customer.email)}` : ''}`,
    esc(where) + (o.address?.mapUrl ? `\n${esc(o.address.mapUrl)}` : ''),
    o.servedBy ? `Branch: ${SHOWROOMS[o.servedBy].name.en}` : '',
    o.installation ? '🔧 Installation requested' : '',
    '',
    ...o.lines.map((l) => `• ${l.qty} × ${esc(l.name.en)}${l.variant.en ? ` — ${esc(l.variant.en)}` : ''} [${esc(l.sku)}]${l.bulbs ? ' + bulbs' : ''}${l.dimmer ? ' + dimmer' : ''} = ${sar(l.lineTotal)}`),
    '',
    o.discount ? `Discount (${esc(o.discountLabel ?? '')}): −${sar(o.discount)}` : '',
    `Before VAT ${sar(Math.round((o.total - o.vat) * 100) / 100)} · VAT ${sar(o.vat)}`,
    `<b>Total ${sar(o.total)}</b> incl. VAT · payment to arrange`,
    o.notes ? `Note: ${esc(o.notes)}` : '',
  ].filter((x, i, a) => x !== '' || a[i - 1] !== '');
  try {
    await sendMessage(text.join('\n'));
  } catch (e) {
    console.error('[order notify]', (e as Error).message);
  }
}

// ---------- public ----------
ordersRouter.post('/cart/quote', async (req, res) => {
  const body = parse(QuoteInput, req, res);
  if (!body) return;
  res.json(publicQuote(await priceCart(body.lines, body.code)));
});

ordersRouter.post('/checkout', checkoutLimiter, readCustomer, async (req, res) => {
  const body = parse(CheckoutInput, req, res);
  if (!body) return;
  if (req.customer) body.customer.phone = req.customer.phone; // signed in: the order belongs to the verified number
  const quote = await priceCart(body.lines, body.code);
  if (!quote.ok || quote.total <= 0) return res.status(409).json({ error: 'cart changed', quote: publicQuote(quote) });
  if (body.code && quote.codeStatus !== 'applied') return res.status(409).json({ error: 'code', quote: publicQuote(quote) });
  if (!(await reserve(quote.lines))) {
    return res.status(409).json({ error: 'cart changed', quote: publicQuote(await priceCart(body.lines, body.code)) });
  }

  // delivery area: our van for the listed cities, otherwise shipping by arrangement (no installation there)
  const local = body.fulfilment === 'delivery' && body.address.cityKey && body.address.cityKey !== 'other' ? DELIVERY_CITIES[body.address.cityKey as CityKey] : undefined;
  const deliveryArea = body.fulfilment === 'delivery' ? (local ? 'local' : 'arranged') : undefined;
  if (local) body.address.city = local.name[body.lang];
  const servedBy = body.fulfilment === 'pickup' ? body.showroom : local?.showroom;

  const token = randomBytes(18).toString('base64url');
  const order = await OrderModel.create({
    number: await nextNumber(),
    token,
    customer: body.customer,
    fulfilment: body.fulfilment,
    showroom: body.fulfilment === 'pickup' ? body.showroom : undefined,
    address: body.fulfilment === 'delivery' ? body.address : undefined,
    deliveryArea,
    servedBy,
    installation: body.installation && quote.needsInstallation && deliveryArea !== 'arranged',
    notes: body.notes,
    lang: body.lang,
    customerId: req.customer?.id,
    lines: quote.lines.map(({ stockMode, productId, productType, trackedStock, issue, maxQty, ...l }) => (void stockMode, void productId, void productType, void issue, void maxQty, { ...l, reserved: trackedStock })),
    subtotal: quote.subtotal,
    discount: quote.discount,
    discountId: quote.discountId,
    discountLabel: quote.discountLabel,
    code: quote.code,
    total: quote.total,
    vat: quote.vat,
    history: [{ status: 'new', by: 'customer' }],
  });
  if (quote.discountId) await DiscountModel.updateOne({ _id: quote.discountId }, { $inc: { used: 1 } });
  const view = toView(order);
  void notifyTeam(view);
  res.status(201).json({ number: view.number, token });
});

ordersRouter.get('/orders/:number', async (req, res) => {
  const o = await OrderModel.findOne({ number: req.params.number }).select('+token');
  const given = Buffer.from(String(req.query.t ?? ''));
  const real = Buffer.from(o?.token ?? '');
  if (!o || given.length !== real.length || !timingSafeEqual(given, real)) return res.status(404).json({ error: 'not found' });
  res.json(toView(o));
});

// ---------- admin ----------
ordersRouter.get('/admin/orders', requireAdmin, requirePerm('orders:read'), async (req, res) => {
  const q: Record<string, unknown> = {};
  if (typeof req.query.status === 'string' && req.query.status) q.status = req.query.status;
  const s = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 40) : '';
  if (s) {
    const rx = new RegExp(s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    q.$or = [{ number: rx }, { 'customer.name': rx }, { 'customer.phone': rx }];
  }
  const list = await OrderModel.find(q).sort({ createdAt: -1 }).limit(300);
  const counts = await OrderModel.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]);
  res.json({ items: list.map((o) => toView(o)), counts: Object.fromEntries(counts.map((c) => [c._id, c.n])) });
});

ordersRouter.get('/admin/orders/:number', requireAdmin, requirePerm('orders:read'), async (req, res) => {
  const o = await OrderModel.findOne({ number: req.params.number });
  if (!o) return res.status(404).json({ error: 'not found' });
  res.json(toView(o, true));
});

ordersRouter.patch('/admin/orders/:number/status', requireAdmin, requirePerm('orders:write'), async (req, res) => {
  const body = parse(OrderStatusInput, req, res);
  if (!body) return;
  const o = await OrderModel.findOne({ number: req.params.number });
  if (!o) return res.status(404).json({ error: 'not found' });
  const from = o.status;
  if (from === body.status && !body.note) return res.json(toView(o, true));
  if (from === 'cancelled' && body.status !== 'cancelled') return res.status(400).json({ error: 'a cancelled order cannot be reopened' });
  if (body.status === 'cancelled' && from !== 'cancelled') {
    await release(o.lines);
    o.lines.forEach((l) => (l.reserved = false));
  }
  o.status = body.status;
  o.history.push({ status: body.status, by: req.admin!.name, note: body.note, at: new Date() });
  await o.save();
  await audit(req, 'order.status', 'order', o.number, `${o.number}: ${from} → ${body.status}${body.note ? ` (${body.note})` : ''}`);
  res.json(toView(o, true));
});
