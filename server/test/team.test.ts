import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AdminUserInput, AdminUserUpdate } from '../src/store/schemas.js';

test('team edit: mobile is stored as +9665…, and an empty field clears it', () => {
  assert.equal(AdminUserUpdate.parse({ phone: '0551234567' }).phone, '+966551234567');
  assert.equal(AdminUserUpdate.parse({ phone: '' }).phone, null);
  assert.equal(AdminUserUpdate.safeParse({ phone: '0123' }).success, false);
});

test('team edit: branch must be a showroom, empty clears it', () => {
  assert.equal(AdminUserUpdate.parse({ branch: 'riyadh' }).branch, 'riyadh');
  assert.equal(AdminUserUpdate.parse({ branch: '' }).branch, null);
  assert.equal(AdminUserUpdate.safeParse({ branch: 'jeddah' }).success, false);
});

test('team edit: new password needs 10+ characters, email is normalised', () => {
  assert.equal(AdminUserUpdate.safeParse({ password: 'short' }).success, false);
  assert.equal(AdminUserUpdate.safeParse({ password: 'long-enough-1' }).success, true);
  assert.equal(AdminUserUpdate.parse({ email: '  Fikri@Example.COM ' }).email, 'fikri@example.com');
  assert.deepEqual(AdminUserUpdate.parse({}), {});
});

test('team add: mobile and branch are optional', () => {
  const base = { email: 'a@b.co', name: 'A', role: 'supervisor', password: '1234567890' };
  assert.equal(AdminUserInput.safeParse({ ...base, phone: '', branch: '' }).success, true);
  assert.equal(AdminUserInput.parse({ ...base, phone: '0551234567', branch: 'khobar-north' }).phone, '+966551234567');
});
