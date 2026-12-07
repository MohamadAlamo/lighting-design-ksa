import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AdminUserInput, AdminUserUpdate, WorkerInput } from '../src/store/schemas.js';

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

test('team: installation teams are a valid place, and a crew member is matched by the same mobile', () => {
  assert.equal(AdminUserUpdate.parse({ branch: 'install-khobar' }).branch, 'install-khobar');
  assert.equal(AdminUserUpdate.parse({ branch: 'install-riyadh' }).branch, 'install-riyadh');
  // the team account and the worker card store the mobile the same way, so "My hours" can find the card
  const admin = AdminUserUpdate.parse({ phone: '053 891 8338' }).phone;
  const worker = WorkerInput.parse({ name: 'Ayman', managerId: 'x', shift: 'installation', branch: 'khobar-gate', phone: '+966538918338' }).phone;
  assert.equal(admin, worker);
});
