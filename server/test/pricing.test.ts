import { test, beforeEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { DiscountModel, ProductModel } from '../src/store/models.js';
import { available, lineKey, priceCart } from '../src/store/pricing.js';

// The database is replaced with in-memory lists: priceCart only reads products and discounts.
let products: Record<string, unknown>[] = [];
let discounts: Record<string, unknown>[] = [];
const lean = (rows: () => unknown[]) => ({ lean: async () => rows() }) as never;

beforeEach(() => {
  mock.restoreAll();
  mock.method(ProductModel, 'find', () => lean(() => products));
  // a code is looked up by its text; the filter's other conditions are the database's job
  mock.method(DiscountModel, 'findOne', (f: { code: string }) => ({ lean: async () => discounts.find((d) => d.code === f.code) ?? null }) as never);
  products = [product()];
  discounts = [];
});

function product(over: Record<string, unknown> = {}) {
  return {
    _id: 'p1', slug: 'pendant', type: 'pendant', published: true, stockMode: 'manual', needsInstallation: true,
    name: { en: 'Pendant', ar: 'معلقة' },
    addons: { bulbs: { enabled: true, price: 50 }, dimmer: { enabled: true, price: 120 } },
    variants: [{ sku: 'LD-1', price: 1000, stock: 5, name: { en: '', ar: '' }, images: [] }],
    ...over,
  };
}

test('prices come from the database, and VAT is the 15% inside the total', async () => {
  const q = await priceCart([{ sku: 'LD-1', qty: 2 }]);
  assert.equal(q.subtotal, 2000);
  assert.equal(q.total, 2000);
  assert.equal(q.vat, 260.87); // 2000 − 2000 / 1.15
  assert.equal(q.ok, true);
});

test('bulbs and dimmer add their price to each unit', async () => {
  const q = await priceCart([{ sku: 'LD-1', qty: 2, bulbs: true, dimmer: true }]);
  assert.equal(q.lines[0].unitPrice, 1170);
  assert.equal(q.lines[0].addonsPrice, 170);
  assert.equal(q.total, 2340);
});

test('an add-on the product does not offer is ignored', async () => {
  products = [product({ addons: { bulbs: { enabled: false, price: 50 } } })];
  const q = await priceCart([{ sku: 'LD-1', qty: 1, bulbs: true }]);
  assert.equal(q.lines[0].unitPrice, 1000);
  assert.equal(q.lines[0].bulbs, undefined);
});

test('the same piece with and without extras shares one stock count', async () => {
  const q = await priceCart([{ sku: 'LD-1', qty: 3 }, { sku: 'LD-1', qty: 3, dimmer: true }]);
  assert.equal(q.ok, false);
  assert.ok(q.lines.some((l) => l.issue === 'not_enough'));
});

test('duplicate lines are merged', async () => {
  const q = await priceCart([{ sku: 'LD-1', qty: 1 }, { sku: 'LD-1', qty: 2 }]);
  assert.equal(q.lines.length, 1);
  assert.equal(q.lines[0].qty, 3);
});

test('unpublished, unknown and unpriced pieces cannot be bought', async () => {
  products = [product({ published: false })];
  assert.equal((await priceCart([{ sku: 'LD-1', qty: 1 }])).lines[0].issue, 'unavailable');
  products = [];
  assert.equal((await priceCart([{ sku: 'NOPE', qty: 1 }])).lines[0].issue, 'unavailable');
  products = [product({ variants: [{ sku: 'LD-1', price: 0, stock: 5 }] })];
  assert.equal((await priceCart([{ sku: 'LD-1', qty: 1 }])).lines[0].issue, 'no_price');
});

test('a product sale lowers the piece price (not the extras) and shows the old price', async () => {
  products = [product({ discount: { percent: 20 } })];
  const q = await priceCart([{ sku: 'LD-1', qty: 2, bulbs: true }]);
  const l = q.lines[0];
  assert.equal(l.unitPrice, 850); // 1000 − 20% + 50 bulbs
  assert.equal(l.wasUnitPrice, 1050);
  assert.equal(l.discountPct, 20);
  assert.equal(q.subtotal, 1700);
  assert.equal(q.discount, 0);
});

test('an ended sale no longer applies', async () => {
  products = [product({ discount: { percent: 20, endsAt: new Date(Date.now() - 60_000) } })];
  const q = await priceCart([{ sku: 'LD-1', qty: 1 }]);
  assert.equal(q.lines[0].unitPrice, 1000);
  assert.equal(q.lines[0].wasUnitPrice, undefined);
});

test('a code and a sale never stack: each piece gets the better of the two', async () => {
  discounts = [{ _id: 'd1', name: 'Ramadan', code: 'RAMADAN', value: 15 }];
  // no sale: the code takes 15%
  let q = await priceCart([{ sku: 'LD-1', qty: 2 }], 'RAMADAN');
  assert.equal(q.codeStatus, 'applied');
  assert.equal(q.discount, 300);
  assert.equal(q.total, 1700);
  // a 10% sale: the code only tops it up to 15%
  products = [product({ discount: { percent: 10 } })];
  q = await priceCart([{ sku: 'LD-1', qty: 2 }], 'RAMADAN');
  assert.equal(q.subtotal, 1800);
  assert.equal(q.discount, 100);
  assert.equal(q.total, 1700);
  // a 20% sale is already better: the code adds nothing
  products = [product({ discount: { percent: 20 } })];
  q = await priceCart([{ sku: 'LD-1', qty: 2 }], 'RAMADAN');
  assert.equal(q.codeStatus, 'not_applicable');
  assert.equal(q.total, 1600);
  assert.equal((await priceCart([{ sku: 'LD-1', qty: 1 }], 'WRONG')).codeStatus, 'invalid');
});

test('stock rules', () => {
  assert.equal(available({ stockMode: 'on_order' }, 0), Infinity);
  assert.equal(available({ stockMode: 'qoyod' }, undefined), Infinity); // not synced yet
  assert.equal(available({ stockMode: 'qoyod' }, -2), 0);
  assert.equal(available({ stockMode: 'manual' }, 4), 4);
  assert.equal(lineKey({ sku: 'A', bulbs: true, dimmer: true }), 'A|bulbs|dimmer');
});
