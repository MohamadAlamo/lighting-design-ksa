import { test } from 'node:test';
import assert from 'node:assert/strict';

test('owner password view: sealed copy opens with the key, fails without it or when tampered', async () => {
  process.env.PASSWORD_VIEW_KEY = 'a'.repeat(64);
  const { sealPassword, openPassword } = await import('../src/store/secret-box.js');
  const sealed = sealPassword('Mada-2026-تجربة')!;
  assert.ok(sealed.startsWith('v1:'));
  assert.ok(!sealed.includes('Mada'));
  assert.equal(openPassword(sealed), 'Mada-2026-تجربة');
  assert.notEqual(sealPassword('same'), sealPassword('same')); // a fresh IV every time
  const parts = sealed.split(':');
  parts[3] = Buffer.from('xxxx').toString('base64');
  assert.equal(openPassword(parts.join(':')), null);
  process.env.PASSWORD_VIEW_KEY = 'b'.repeat(64);
  assert.equal(openPassword(sealed), null); // another key cannot read it
  delete process.env.PASSWORD_VIEW_KEY;
  assert.equal(sealPassword('x'), undefined);
});
