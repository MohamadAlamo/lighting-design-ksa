import { test, before, after, mock } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';

process.env.JWT_SECRET ??= 'test-secret';
const dir = mkdtempSync(join(tmpdir(), 'ld-designs-'));
process.env.DESIGN_DIR = dir;

/* The database is replaced with a list of real (unsaved) documents: only the few queries the routes use. */
type Doc = Record<string, any>;
let rows: Doc[] = [];
let role = 'owner';
let base = '';
let server: Server;
const get = (d: Doc, path: string) => (path === 'versions.file' ? d.versions.map((v: Doc) => v.file) : d.get(path));
const hit = (d: Doc, f: Doc) => Object.entries(f).every(([k, v]) => {
  const x = k === '_id' ? String(d._id) : get(d, k);
  return v === null ? x == null : Array.isArray(x) ? x.includes(v) : k === '_id' ? x === String(v) : x === v;
});
const query = (value: unknown) => Object.assign(Promise.resolve(value), { sort: () => Promise.resolve(value), select: () => Promise.resolve(value), lean: () => Promise.resolve(value) });

before(async () => {
  const { ClientDesignModel: M, AdminUserModel, AuditModel } = await import('../src/store/models.js');
  const { designsRouter } = await import('../src/store/routes/designs.js');
  const { storeConfig } = await import('../src/store/env.js');
  const express = (await import('express')).default;
  const cookieParser = (await import('cookie-parser')).default;
  const wire = (d: Doc) => {
    d.save = async () => { await d.validate(); return d; };
    d.deleteOne = async () => { rows = rows.filter((x) => x !== d); };
    return d;
  };
  mock.method(M, 'create', async (x: Doc) => { const d = wire(new M(x)); await d.validate(); d.set('createdAt', new Date()); rows.push(d); return d; });
  mock.method(M, 'findById', (id: string) => query(rows.find((d) => String(d._id) === id) ?? null) as never);
  mock.method(M, 'findOne', (f: Doc) => query(rows.find((d) => hit(d, f)) ?? null) as never);
  mock.method(M, 'find', (f: Doc = {}) => query(rows.filter((d) => hit(d, f))) as never);
  mock.method(M, 'updateOne', async (f: Doc, u: Doc) => {
    const d = rows.find((x) => hit(x, f));
    if (!d) return { modifiedCount: 0 };
    for (const [k, v] of Object.entries(u.$inc ?? {})) d.set(k, (d.get(k) ?? 0) + (v as number));
    for (const [k, v] of Object.entries(u.$set ?? {})) d.set(k, v);
    return { modifiedCount: 1 };
  });
  mock.method(AdminUserModel, 'findById', () => query({ _id: 'a', name: 'Test', phone: '', role, active: true, sessionVersion: 0 }) as never);
  mock.method(AuditModel, 'create', async () => ({}));
  const jwt = (await import('jsonwebtoken')).default;
  cookie = `ld_admin=${jwt.sign({ sub: 'a', v: 0 }, storeConfig.jwtSecret)}`;
  const app = express();
  app.use(express.json(), cookieParser());
  app.use('/api', designsRouter);
  server = app.listen(0);
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
after(() => {
  server.close();
  rmSync(dir, { recursive: true, force: true });
});
let cookie = '';

const page = (text: string, name = 'room.html', fields: Record<string, string> = {}) => {
  const f = new FormData();
  Object.entries({ name: 'Dining room', client: 'Secret Client', phone: '0551234567', lang: 'ar', ...fields }).forEach(([k, v]) => f.append(k, v));
  f.append('file', new Blob([text], { type: 'text/html' }), name);
  return f;
};
const call = (path: string, init: RequestInit = {}, staff = true) => fetch(base + path, { ...init, headers: { ...(staff ? { cookie } : {}), ...(init.headers as Record<string, string>) } });
const json = (method: string, body: unknown) => ({ method, body: JSON.stringify(body), headers: { 'content-type': 'application/json' } });

test('client designs: only the owner can upload', async () => {
  for (const r of ['general_manager', 'manager', 'supervisor']) {
    role = r;
    assert.equal((await call('/admin/designs', { method: 'POST', body: page('<html></html>') })).status, 403, r);
  }
  role = 'owner';
  assert.equal((await call('/admin/designs', {}, false)).status, 401);
  assert.deepEqual(readdirSync(dir), [], 'a refused upload leaves no file behind');
});

test('client designs: a file that is not a web page is refused and removed', async () => {
  assert.equal((await call('/admin/designs', { method: 'POST', body: page('just text') })).status, 400);
  assert.equal((await call('/admin/designs', { method: 'POST', body: page('<html></html>', 'a.exe') })).status, 400);
  assert.equal((await call('/admin/designs', { method: 'POST', body: page('<html></html>', 'a.html', { phone: '12' }) })).status, 400);
  assert.deepEqual(readdirSync(dir), []);
});

test('client designs: link, sandbox, visits, approval, new version on the same link, stop, delete', async () => {
  const made = await (await call('/admin/designs', { method: 'POST', body: page('<!doctype html><html>ONE</html>') })).json() as { design: Doc };
  const { id, token } = made.design;
  const link = `/designs/link/${token}`;
  const shared = await (await call(link, {}, false)).json() as Doc;
  assert.equal(shared.name, 'Dining room');
  assert.ok(!JSON.stringify(shared).includes('Secret') && !JSON.stringify(shared).includes('551234567'), 'the client page never carries who the client is');

  const file = await call(shared.file.replace('/api', ''), {}, false);
  assert.match(await file.text(), /ONE/);
  assert.match(file.headers.get('content-security-policy') ?? '', /^sandbox allow-scripts(?!.*same-origin)/);

  await call(`${link}/open`, { method: 'POST' }); // staff: not counted
  await call(`${link}/open`, { method: 'POST' }, false);
  await call(`${link}/open`, { method: 'POST' }, false); // same visit
  assert.equal(rows[0].views, 1);

  await call(`${link}/like`, { method: 'POST' }, false);
  assert.equal(((await (await call(link, {}, false)).json()) as Doc).liked, true);

  const f = new FormData();
  f.append('file', new Blob(['<html>TWO</html>']), 'b.html');
  const v2 = await (await call(`/admin/designs/${id}/version`, { method: 'POST', body: f })).json() as { design: Doc };
  assert.equal(v2.design.token, token);
  const again = await (await call(link, {}, false)).json() as Doc;
  assert.equal(again.version, 2);
  assert.equal(again.liked, false, 'approval belongs to the version the client saw');
  assert.match(await (await call(again.file.replace('/api', ''), {}, false)).text(), /TWO/);

  assert.equal((await call(`/admin/designs/${id}`, json('PATCH', { site: { show: true, title: 'Room', text: '' } }))).status, 400, 'the website needs a photo');
  await call(`/admin/designs/${id}`, json('PATCH', { active: false }));
  assert.equal(rows[0].client, 'Secret Client', 'fields that were not sent stay as they are');
  assert.equal((await call(link, {}, false)).status, 404);
  assert.equal((await call(again.file.replace('/api', ''), {}, false)).status, 404);

  await call(`/admin/designs/${id}`, { method: 'DELETE' });
  assert.equal(rows.length, 0);
  assert.deepEqual(readdirSync(dir), []);
});

test('client designs: on the website under its own address, without the client link or name', async () => {
  const { design } = await (await call('/admin/designs', { method: 'POST', body: page('<html>X</html>') })).json() as { design: Doc };
  const sharp = (await import('sharp')).default;
  const f = new FormData();
  f.append('photo', new Blob([await sharp({ create: { width: 90, height: 60, channels: 3, background: '#a80' } }).png().toBuffer() as never], { type: 'image/png' }), 'p.png');
  assert.equal((await call(`/admin/designs/${design.id}/photo`, { method: 'POST', body: f })).status, 200);
  assert.equal((await call(`/admin/designs/${design.id}`, json('PATCH', { site: { show: true, title: 'Entrance', text: 'Hall' } }))).status, 200);
  const list = await (await call('/designs/site', {}, false)).json() as { items: Doc[] };
  assert.equal(list.items.length, 1);
  assert.equal(list.items[0].title, 'Entrance');
  const raw = JSON.stringify(list);
  assert.ok(!raw.includes(design.token) && !raw.includes('Secret') && !raw.includes('Dining'));
  assert.equal((await call(list.items[0].photo.replace('/api', ''), {}, false)).headers.get('content-type'), 'image/jpeg');
});
