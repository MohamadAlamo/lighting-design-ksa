import { test, before, after, mock } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, rmSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';

process.env.JWT_SECRET ??= 'test-secret';
const dir = mkdtempSync(join(tmpdir(), 'ld-site-'));
process.env.UPLOAD_DIR = dir;

/* The database is a list of real (unsaved) documents: only the few queries the routes use. */
type Doc = Record<string, any>;
let rows: Doc[] = [];
let role = 'manager';
let base = '';
let cookie = '';
let server: Server;
const hit = (d: Doc, f: Doc) => Object.entries(f).every(([k, v]) => {
  const x = k === '_id' ? String(d._id) : d.get(k);
  if (v && typeof v === 'object') return x != null && x < v.$lt;
  return v === null ? x == null : x === v;
});
const sorted = (l: Doc[]) => [...l].sort((a, b) => a.order - b.order);
const query = (l: Doc[]) => Object.assign(Promise.resolve(l), { sort: () => Promise.resolve(sorted(l)) });

before(async () => {
  const { SiteItemModel: M, AdminUserModel, AuditModel } = await import('../src/store/models.js');
  const { siteRouter } = await import('../src/store/routes/site.js');
  const { storeConfig } = await import('../src/store/env.js');
  const express = (await import('express')).default;
  const cookieParser = (await import('cookie-parser')).default;
  const add = async (x: Doc) => { const d = new M(x) as Doc; d.save = async () => { await d.validate(); return d; }; await d.validate(); rows.push(d); return d; };
  mock.method(M, 'create', add as never);
  mock.method(M, 'insertMany', (async (l: Doc[]) => { for (const x of l) await add(x); }) as never);
  mock.method(M, 'countDocuments', (async (f: Doc) => rows.filter((d) => hit(d, f)).length) as never);
  mock.method(M, 'find', ((f: Doc) => query(rows.filter((d) => hit(d, f)))) as never);
  mock.method(M, 'findById', (async (id: string) => rows.find((d) => String(d._id) === id) ?? null) as never);
  mock.method(M, 'deleteMany', (async (f: Doc) => { rows = rows.filter((d) => !hit(d, f)); }) as never);
  mock.method(M, 'updateMany', (async (f: Doc, u: Doc) => {
    const key = 'data.cat' in f ? 'cat' : 'text';
    for (const d of rows) if (f.seed.$in.includes(d.seed) && d.data[key] === f[`data.${key}`] && !d.updatedBy) d.data = { ...d.data, [key]: u.$set[`data.${key}`] };
  }) as never);
  // the server as it was before pendant lights: one untouched photo, and one a person has saved as a chandelier
  const { SITE_SEED, COLLECTIONS_TEXT_BEFORE } = await import('../src/store/site-content.js');
  for (const [order, { id, ...s }] of SITE_SEED.filter((x) => x.kind === 'family' && x.id !== 'family-pendants').entries()) await add({ ...s, seed: id, order });
  const { id: textId, ...words } = SITE_SEED.find((x) => x.kind === 'text')!;
  await add({ ...words, seed: textId, order: 0, data: { text: COLLECTIONS_TEXT_BEFORE } });
  for (const [order, s] of SITE_SEED.filter((x) => x.kind === 'gallery').entries()) {
    const { id, ...rest } = s;
    await add({ ...rest, seed: id, order, data: { ...rest.data, cat: rest.data.cat === 'pendant' ? 'chand' : rest.data.cat }, updatedBy: id === 'gallery-04' ? 'Sara' : undefined });
  }
  mock.method(M, 'updateOne', (async (f: Doc, u: Doc) => { rows.find((d) => hit(d, f))?.set(u.$set); }) as never);
  mock.method(AdminUserModel, 'findById', (() => { const v = { _id: 'a', name: 'Sara', phone: '', role, active: true, sessionVersion: 0 }; return Object.assign(Promise.resolve(v), { select: () => Object.assign(Promise.resolve(v), { lean: () => Promise.resolve(v) }), lean: () => Promise.resolve(v) }); }) as never);
  mock.method(AuditModel, 'create', (async () => ({})) as never);
  const jwt = (await import('jsonwebtoken')).default;
  cookie = `ld_admin=${jwt.sign({ sub: 'a', v: 0 }, storeConfig.jwtSecret)}`;
  const app = express();
  app.use(express.json(), cookieParser());
  app.use('/api', siteRouter);
  server = app.listen(0);
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
after(() => { server.close(); rmSync(dir, { recursive: true, force: true }); });

const call = async (path: string, method = 'GET', body?: unknown, staff = true) => {
  const form = body instanceof FormData;
  const r = await fetch(base + path, { method, body: form ? body : body === undefined ? undefined : JSON.stringify(body), headers: { ...(staff ? { cookie } : {}), ...(form || body === undefined ? {} : { 'content-type': 'application/json' }) } });
  return { status: r.status, body: (await r.json()) as Doc };
};
const picture = async (w: number, h: number) => {
  const sharp = (await import('sharp')).default;
  const f = new FormData();
  f.append('photo', new Blob([await sharp({ create: { width: w, height: h, channels: 3, background: '#a80' } }).jpeg().withExif({ IFD0: { Copyright: 'SECRET-PLACE' } }).toBuffer() as never]), 'p.jpg');
  return f;
};
const site = async () => (await call('/site/content', 'GET', undefined, false)).body;

test('website: what it already showed is there from the start, once', async () => {
  const { DEFAULT_CONTENT } = await import('../src/store/site-content.js');
  const strip = (c: Doc) => JSON.stringify(c).replace(/"id":"[^"]*",/g, '');
  const [a] = await Promise.all([site(), site(), site()]);
  const leaf = a.gallery.find((x: Doc) => x.title === 'The gold leaf');
  assert.equal(leaf.data.cat, 'chand', 'what a person chose stays');
  leaf.data.cat = 'pendant';
  assert.equal(strip(a), strip(DEFAULT_CONTENT));
  assert.deepEqual([a.gallery.length, a.projects.length, a.families.length, a.pieces.length], [22, 6, 5, 8]);
});

test('website: only the owner, the general manager and the store manager can change it', async () => {
  for (const [r, status] of [['owner', 200], ['general_manager', 200], ['manager', 200], ['data_entry', 403], ['operations', 403], ['supervisor', 403], ['accountant', 403]] as const) {
    role = r;
    assert.equal((await call('/admin/site')).status, status, r);
    if (status === 403) assert.equal((await call('/admin/site/photo', 'POST', await picture(700, 700))).status, 403, r);
  }
  role = 'manager';
  assert.equal((await call('/admin/site', 'GET', undefined, false)).status, 401);
});

test('website: a photo loses the camera data; a small one or another file is refused', async () => {
  const { body, status } = await call('/admin/site/photo', 'POST', await picture(3000, 1500));
  assert.equal(status, 201);
  assert.deepEqual([body.image.w, body.image.h], [2000, 1000]);
  const { readFileSync } = await import('node:fs');
  assert.ok(!readFileSync(join(dir, body.image.src.replace('/uploads/', ''))).includes('SECRET-PLACE'));
  assert.equal((await call('/admin/site/photo', 'POST', await picture(300, 200))).body.error, 'small_photo');
  const f = new FormData();
  f.append('photo', new Blob(['<script>']), 'a.jpg');
  assert.equal((await call('/admin/site/photo', 'POST', f)).body.error, 'bad_photo');
});

test('website: add, change, order, hide, delete and bring back a gallery photo', async () => {
  const { image } = (await call('/admin/site/photo', 'POST', await picture(900, 1200))).body;
  const draft = { title: 'New lamp', images: [image], data: { cat: 'lamp', mat: 'brass' } };
  assert.equal((await call('/admin/site/gallery', 'POST', { ...draft, title: 'لمبة' })).body.issues.title, 'english');
  assert.ok((await call('/admin/site/gallery', 'POST', { ...draft, images: [{ ...image, src: 'https://elsewhere.test/x.jpg' }] })).body.issues.images);
  const { item } = (await call('/admin/site/gallery', 'POST', draft)).body;
  assert.equal((await site()).gallery[0].title, 'New lamp');

  await call(`/admin/site/item/${item.id}`, 'PATCH', { ...draft, title: 'Lamp two' });
  const ids = (await call('/admin/site')).body.items.filter((x: Doc) => x.kind === 'gallery').map((x: Doc) => x.id);
  await call('/admin/site/gallery/order', 'PUT', { ids: [...ids.slice(1), ids[0]] });
  assert.equal((await site()).gallery.at(-1).title, 'Lamp two');

  await call(`/admin/site/item/${item.id}/hidden`, 'POST', { hidden: true });
  assert.ok(!(await site()).gallery.some((x: Doc) => x.id === item.id));
  await call(`/admin/site/item/${item.id}/hidden`, 'POST', { hidden: false });
  await call(`/admin/site/item/${item.id}`, 'DELETE');
  assert.equal((await site()).gallery.length, 22);
  assert.equal((await call('/admin/site')).body.bin[0].deletedBy, 'Sara');
  await call(`/admin/site/item/${item.id}/restore`, 'POST');
  assert.equal((await site()).gallery.length, 23);
});

test('website: a full section keeps new things hidden; the last one and the collections stay', async () => {
  const one = (await site()).pieces[0];
  const { item } = (await call('/admin/site/piece', 'POST', { title: 'Ninth', images: one.images, data: { label: 'Lamp', spec: '' } })).body;
  assert.equal(item.hidden, true);
  assert.equal((await site()).pieces.length, 8);
  assert.equal((await call(`/admin/site/item/${item.id}/hidden`, 'POST', { hidden: false })).body.error, 'full');
  await call(`/admin/site/item/${one.id}/hidden`, 'POST', { hidden: true });
  assert.equal((await call(`/admin/site/item/${item.id}/hidden`, 'POST', { hidden: false })).status, 200);

  const projects = (await site()).projects;
  for (const p of projects.slice(1)) assert.equal((await call(`/admin/site/item/${p.id}`, 'DELETE')).status, 200);
  assert.equal((await call(`/admin/site/item/${projects[0].id}`, 'DELETE')).body.error, 'last');
  assert.equal((await call(`/admin/site/item/${projects[0].id}/hidden`, 'POST', { hidden: true })).body.error, 'last');

  const family = (await site()).families[0];
  assert.equal((await call(`/admin/site/item/${family.id}`, 'DELETE')).body.error, 'fixed');
  assert.equal((await call('/admin/site/family', 'POST', family)).status, 404);
  assert.equal((await call(`/admin/site/item/${family.id}`, 'PATCH', { ...family, title: 'Big lights' })).status, 200);
  assert.equal((await site()).families[0].title, 'Big lights');
});

test('website: the bin empties after 30 days and unused photos go with it', async () => {
  const files = () => readdirSync(join(dir, 'site')).length;
  const old = new Date(Date.now() - 31 * 864e5);
  for (const f of readdirSync(join(dir, 'site'))) utimesSync(join(dir, 'site', f), old, old);
  const before = files();
  rows.find((d) => d.deletedAt)!.deletedAt = old;
  const binned = rows.filter((d) => d.deletedAt).length;
  await call('/admin/site');
  assert.equal(rows.filter((d) => d.deletedAt).length, binned - 1);
  assert.ok(files() < before && files() >= 1, 'the photo in use stays');
});

test('website: one Telegram message for many changes', async () => {
  const { newsText } = await import('../src/store/routes/site.js');
  const text = newsText('Sara <b>', ['Added the project "A & B"', 'Added the project "A & B"']);
  assert.equal(text.match(/•/g)!.length, 1);
  assert.ok(text.includes('Sara &lt;b&gt;') && text.includes('A &amp; B'));
});
