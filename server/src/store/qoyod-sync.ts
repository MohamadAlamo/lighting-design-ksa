import { ProductModel, AuditModel } from './models.js';
import { fetchItem, qoyodConfigured } from './qoyod.js';

/**
 * Pulls stock from Qoyod for products whose stock comes from Qoyod (stockMode = 'qoyod'), and the selling price
 * only for products whose price source is Qoyod (priceSource = 'qoyod'). Prices are entered by hand by default.
 * Qoyod's selling price is taken as VAT-inclusive unless QOYOD_PRICES_INCLUDE_VAT=false (then 15% is added).
 * A price of 0 or 1 in Qoyod means "not entered" and is ignored. Every price change is written to the activity log.
 */
export async function syncFromQoyod(actor = 'Qoyod sync') {
  if (!qoyodConfigured()) throw new Error('QOYOD_API_KEY is not set in server/.env');
  const addVat = process.env.QOYOD_PRICES_INCLUDE_VAT === 'false';
  const report = { products: 0, items: 0, priceChanges: 0, stockChanges: 0, missing: [] as string[], unpriced: [] as string[] };
  for (const p of await ProductModel.find({ $or: [{ stockMode: 'qoyod' }, { priceSource: 'qoyod' }] })) {
    const takeStock = p.stockMode === 'qoyod';
    const takePrice = p.priceSource === 'qoyod';
    report.products++;
    let changed = false;
    for (const v of p.variants) {
      report.items++;
      const q = await fetchItem(v.sku).catch(() => null);
      if (!q) { report.missing.push(v.sku); continue; }
      if (takeStock && q.quantity !== undefined && q.quantity !== v.stock) { v.stock = Math.max(0, Math.floor(q.quantity)); report.stockChanges++; changed = true; }
      if (!takePrice) continue;
      if (q.price === undefined || q.price <= 1) { report.unpriced.push(v.sku); continue; }
      const price = Math.round((addVat ? q.price * 1.15 : q.price) * 100) / 100;
      if (price !== v.price) {
        await AuditModel.create({ actor: { name: actor, role: 'system' }, action: 'price.change', entity: 'product', entityId: String(p._id),
          summary: `${v.sku}: \u20C1 ${v.price} → \u20C1 ${price} (Qoyod)`, before: { price: v.price }, after: { price } });
        v.price = price; report.priceChanges++; changed = true;
      }
    }
    if (changed) await p.save();
  }
  return report;
}

/** Optional background sync: set QOYOD_SYNC_MINUTES (e.g. 30) in server/.env. */
export function scheduleQoyodSync() {
  const minutes = Number(process.env.QOYOD_SYNC_MINUTES ?? 0);
  if (!minutes || !qoyodConfigured()) return;
  const run = () => syncFromQoyod().then((r) => console.log(`[qoyod] ${r.items} items, ${r.priceChanges} price and ${r.stockChanges} stock changes, ${r.missing.length} not found`)).catch((e) => console.error('[qoyod]', e.message));
  setTimeout(run, 10_000);
  setInterval(run, minutes * 60_000);
}
