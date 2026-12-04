/** Shows Qoyod's raw answer for one item number, and how the store reads it.
 *    npm --workspace server run qoyod:probe -- B6302 */
import '../env.js';
import { fetchItem, qoyodGet } from '../qoyod.js';

const sku = process.argv.slice(2).join(' ').trim();
if (!sku) { console.log('Usage: qoyod:probe -- <item number>'); process.exit(1); }
const raw = await qoyodGet(`/products?q[sku_eq]=${encodeURIComponent(sku)}`);
console.log('Raw response:\n', JSON.stringify(raw, null, 2).slice(0, 4000));
const item = await fetchItem(sku);
console.log('\nRead by the store:', item ? { sku: item.sku, price: item.price, quantity: item.quantity } : 'not found');
