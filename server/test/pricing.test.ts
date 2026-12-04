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
  mock.method(DiscountModel, 'find', () => lean(() => discounts));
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

test('discounts do not stack: the bigger of automatic and code wins', async () => {
  discounts = [
    { _id: 'd1', name: 'Auto 10%', kind: 'percent', value: 10, scope: 'all', targets: [] },
    { _id: 'd2', name: 'Code 300', code: 'SAVE300', kind: 'fixed', value: 300, scope: 'all', targets: [] },
  ];
  const auto = await priceCart([{ sku: 'LD-1', qty: 2 }]);
  assert.equal(auto.discount, 200);
  const withCode = await priceCart([{ sku: 'LD-1', qty: 2 }], 'SAVE300');
  assert.equal(withCode.discount, 300);
  assert.equal(withCode.total, 1700);
  assert.equal((await priceCart([{ sku: 'LD-1', qty: 1 }], 'WRONG')).codeStatus, 'invalid');
});

test('stock rules', () => {
  assert.equal(available({ stockMode: 'on_order' }, 0), Infinity);
  assert.equal(available({ stockMode: 'qoyod' }, undefined), Infinity); // not synced yet
  assert.equal(available({ stockMode: 'qoyod' }, -2), 0);
  assert.equal(available({ stockMode: 'manual' }, 4), 4);
  assert.equal(lineKey({ sku: 'A', bulbs: true, dimmer: true }), 'A|bulbs|dimmer');
});
