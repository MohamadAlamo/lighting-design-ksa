import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AdminUserInput, AdminUserUpdate, LoginInput, WorkerInput } from '../src/store/schemas.js';

test('sign-in: by mobile number, written any common way', () => {
  assert.equal(LoginInput.parse({ phone: '056 840 6167', password: '12345678' }).phone, '+966568406167');
  assert.equal(LoginInput.parse({ phone: '+966568406167', password: '12345678' }).phone, '+966568406167');
  assert.equal(LoginInput.safeParse({ email: 'a@b.co', password: '12345678' }).success, false);
});

test('team edit: mobile is stored as +9665…, and cannot be cleared (it is how they sign in)', () => {
  assert.equal(AdminUserUpdate.parse({ phone: '0551234567' }).phone, '+966551234567');
  assert.equal(AdminUserUpdate.safeParse({ phone: '' }).success, false);
  assert.equal(AdminUserUpdate.safeParse({ phone: '0123' }).success, false);
});

test('team edit: branch must be a showroom, empty clears it', () => {
  assert.equal(AdminUserUpdate.parse({ branch: 'riyadh' }).branch, 'riyadh');
  assert.equal(AdminUserUpdate.parse({ branch: '' }).branch, null);
  assert.equal(AdminUserUpdate.safeParse({ branch: 'jeddah' }).success, false);
});

test('team edit: new password needs 10+ characters; email is no longer accepted', () => {
  assert.equal(AdminUserUpdate.safeParse({ password: 'short' }).success, false);
  assert.equal(AdminUserUpdate.safeParse({ password: 'long-enough-1' }).success, true);
  assert.equal('email' in AdminUserUpdate.parse({ email: 'fikri@example.com' }), false);
  assert.deepEqual(AdminUserUpdate.parse({}), {});
});

test('team add: mobile is required, branch is optional', () => {
  const base = { name: 'A', role: 'supervisor', password: '1234567890' };
  assert.equal(AdminUserInput.safeParse({ ...base, phone: '', branch: '' }).success, false); // mobile is required
  assert.equal(AdminUserInput.safeParse({ ...base, phone: '0551234567', branch: '' }).success, true);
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

test('customer sign-in code: 4 to 6 digits (a fixed 4-digit code is used until SMS is connected)', async () => {
  const { OtpVerifyInput } = await import('../src/store/schemas.js');
  assert.equal(OtpVerifyInput.safeParse({ phone: '0551234567', code: '1234' }).success, true);
  assert.equal(OtpVerifyInput.safeParse({ phone: '0551234567', code: '123456' }).success, true);
  assert.equal(OtpVerifyInput.safeParse({ phone: '0551234567', code: '123' }).success, false);
});
