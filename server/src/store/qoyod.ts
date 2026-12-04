/**
 * Qoyod API client (read-only): selling price and stock per item number.
 * Docs: https://apidoc.qoyod.com — base https://api.qoyod.com/2.0, every request needs the `API-KEY` header
 * (Qoyod › Settings › General Settings › GENERATE API). Search uses ransack, e.g. ?q[sku_eq]=B6302.
 *
 * The public docs do not list the response field names, so the reader below accepts the usual spellings.
 * Run `npm --workspace server run qoyod:probe -- <item>` once with a real key to see the raw response.
 */
const BASE = (process.env.QOYOD_API_URL ?? 'https://api.qoyod.com/2.0').replace(/\/$/, '');

export interface QoyodItem { sku: string; price?: number; quantity?: number; raw: unknown }

export const qoyodConfigured = () => Boolean(process.env.QOYOD_API_KEY);

export async function qoyodGet(path: string): Promise<unknown> {
  const key = process.env.QOYOD_API_KEY;
  if (!key) throw new Error('QOYOD_API_KEY is not set in server/.env');
  const res = await fetch(`${BASE}${path}`, { headers: { 'API-KEY': key, Accept: 'application/json' } });
  const body = await res.text();
  if (!res.ok) throw new Error(`Qoyod ${res.status} on ${path}: ${body.slice(0, 300)}`);
  try { return JSON.parse(body); } catch { throw new Error(`Qoyod returned non-JSON on ${path}`); }
}

const first = (o: Record<string, unknown>, keys: string[]) => keys.map((k) => o[k]).find((v) => v !== undefined && v !== null && v !== '');
const toNum = (v: unknown) => (v === undefined || v === null || v === '' || Number.isNaN(Number(v)) ? undefined : Number(v));

/** Reads one product object from a Qoyod response, whatever the exact field spelling. */
export function readItem(o: Record<string, unknown>): QoyodItem {
  const sku = String(first(o, ['sku', 'product_code', 'code', 'item_number']) ?? '');
  const price = toNum(first(o, ['selling_price', 'sale_price', 'sales_price', 'price', 'unit_price']));
  let quantity = toNum(first(o, ['quantity', 'available_quantity', 'stock', 'qty', 'total_quantity']));
  const inv = first(o, ['inventories', 'inventory', 'stocks', 'warehouses']);
  if (quantity === undefined && Array.isArray(inv)) {
    quantity = inv.reduce((sum: number, w) => sum + (toNum(first(w as Record<string, unknown>, ['stock', 'quantity', 'qty', 'available_quantity'])) ?? 0), 0);
  }
  return { sku, price, quantity, raw: o };
}

const list = (data: unknown): Record<string, unknown>[] => {
  if (Array.isArray(data)) return data as Record<string, unknown>[];
  const d = data as Record<string, unknown>;
  const inner = d?.products ?? d?.data ?? d?.product;
  return Array.isArray(inner) ? (inner as Record<string, unknown>[]) : inner ? [inner as Record<string, unknown>] : [];
};

/** Exact item-number lookup. Qoyod codes may contain spaces and *, so they are URL-encoded as-is. */
export async function fetchItem(sku: string): Promise<QoyodItem | null> {
  const data = await qoyodGet(`/products?q[sku_eq]=${encodeURIComponent(sku)}`);
  const hit = list(data).map(readItem).find((i) => i.sku.trim() === sku.trim());
  return hit ?? null;
}
