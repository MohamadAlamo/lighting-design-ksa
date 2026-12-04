/** One-off sync from Qoyod:  npm --workspace server run qoyod:sync */
import mongoose from 'mongoose';
import { connectDb } from '../db.js';
import { syncFromQoyod } from '../qoyod-sync.js';

await connectDb();
try {
  const r = await syncFromQoyod('Qoyod sync (manual run)');
  console.log(`Products: ${r.products} · items: ${r.items} · price changes: ${r.priceChanges} · stock changes: ${r.stockChanges}`);
  if (r.missing.length) console.log('Not found in Qoyod:', r.missing.join(', '));
  if (r.unpriced.length) console.log('No selling price in Qoyod (kept as is):', r.unpriced.join(', '));
} finally {
  await mongoose.disconnect();
}
