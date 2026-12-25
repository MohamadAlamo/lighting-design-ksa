import test from 'node:test';
import assert from 'node:assert/strict';

process.env.JWT_SECRET ??= 'test-secret';
const html = '<html><head><title>Lighting Design</title><meta name="description" content="General" /></head><body></body></html>';

test('link preview: the piece replaces the general title and gets its photo', async () => {
  const { withMeta } = await import('../src/store/share.js');
  const out = withMeta(html, { title: 'Round Chandelier', description: 'Marble', url: 'https://x.sa/shop/a', image: 'https://x.sa/i.jpg', lang: 'en' });
  assert.match(out, /<title>Round Chandelier \| Lighting Design<\/title>/);
  assert.match(out, /property="og:image" content="https:\/\/x\.sa\/i\.jpg"/);
  assert.ok(!out.includes('General'));
});

test('link preview: product text cannot break out of the tags, and $ stays $', async () => {
  const { withMeta } = await import('../src/store/share.js');
  const out = withMeta(html, { title: '"><script>x</script> $& $1', description: '', url: 'https://x.sa', lang: 'ar' });
  assert.ok(!out.includes('<script>x'));
  assert.ok(out.includes('$&amp; $1'));
  assert.ok(out.includes('content="General"'));
});
