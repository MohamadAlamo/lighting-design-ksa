import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CheckoutInput, saPhone } from '../src/store/schemas.js';

test('Saudi mobile numbers in any common form', () => {
  for (const p of ['0551234567', '551234567', '+966551234567', '00966551234567', '055 123 4567', '٠٥٥١٢٣٤٥٦٧'])
    assert.equal(saPhone.parse(p), '+966551234567', p);
  for (const p of ['0451234567', '05512345', '+971551234567']) assert.ok(!saPhone.safeParse(p).success, p);
});

const base = {
  lines: [{ sku: 'LD-1', qty: 1 }],
  customer: { name: 'Test', phone: '0551234567' },
  agree: true,
};
const address = { cityKey: 'khobar', district: 'Al Olaya', street: 'King Fahd' };

test('pickup needs a showroom', () => {
  assert.ok(!CheckoutInput.safeParse({ ...base, fulfilment: 'pickup' }).success);
  assert.ok(CheckoutInput.safeParse({ ...base, fulfilment: 'pickup', showroom: 'riyadh' }).success);
});

test('delivery needs the short national address or a map location', () => {
  assert.ok(!CheckoutInput.safeParse({ ...base, fulfilment: 'delivery', address }).success);
  assert.ok(CheckoutInput.safeParse({ ...base, fulfilment: 'delivery', address: { ...address, shortAddress: 'rrrd 2929' } }).success);
  assert.ok(CheckoutInput.safeParse({ ...base, fulfilment: 'delivery', address: { ...address, mapUrl: 'https://maps.google.com/?q=26.3,50.2' } }).success);
  assert.ok(!CheckoutInput.safeParse({ ...base, fulfilment: 'delivery', address: { ...address, shortAddress: '12AB' } }).success);
});

test('another city must be named', () => {
  const a = { ...address, cityKey: 'other', mapUrl: 'https://maps.google.com/?q=1,1' };
  assert.ok(!CheckoutInput.safeParse({ ...base, fulfilment: 'delivery', address: a }).success);
  assert.ok(CheckoutInput.safeParse({ ...base, fulfilment: 'delivery', address: { ...a, city: 'Jeddah' } }).success);
});

test('the terms must be accepted', () => {
  assert.ok(!CheckoutInput.safeParse({ ...base, agree: false, fulfilment: 'pickup', showroom: 'riyadh' }).success);
});
