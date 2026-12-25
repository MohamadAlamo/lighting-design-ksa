import { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { mkdirSync } from 'node:fs';
import { open, readFile, unlink, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { randomBytes, randomInt } from 'node:crypto';
import { ZodError } from 'zod';
import { config } from '../../config.js';
import { sendMessage } from '../../telegram.js';
import { storeConfig } from '../env.js';
import { ClientDesignModel, type ClientDesignDoc } from '../models.js';
import { ClientDesignInput, ClientDesignUpdate, MAX_DESIGN_MB, type ClientDesignView, type SharedDesign, type SiteDesign } from '../schemas.js';
import { COOKIE, requireAdmin, requirePerm } from '../auth.js';
import { audit } from '../audit.js';

/**
 * 3D pages the owner uploads for clients. The link never changes: a new version replaces what it shows.
 * An uploaded page is someone's code running on our address, so it is always served in a sandbox:
 * it cannot read cookies, call the API as the person looking at it, or touch the rest of the site.
 */
export const designsRouter = Router();
const dir = storeConfig.designDir;
const KEEP_VERSIONS = 3; // a client who has the old version open can still finish loading it

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      try {
        mkdirSync(dir, { recursive: true });
        cb(null, dir);
      } catch (e) {
        cb(e as Error, dir);
      }
    },
    filename: (_req, _file, cb) => cb(null, `${randomBytes(16).toString('hex')}.html`),
  }),
  limits: { fileSize: MAX_DESIGN_MB * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => cb(null, /\.html?$/i.test(file.originalname)),
}).single('file');
const photoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: storeConfig.maxImageBytes, files: 1 },
  fileFilter: (_req, file, cb) => cb(null, /^image\/(jpeg|png|webp)$/.test(file.mimetype)),
}).single('photo');

/** multer's own errors (too big, wrong field) become a clear 400 instead of "server error". */
const accept = (mw: typeof upload) => (req: Request, res: Response, next: NextFunction) =>
  mw(req, res, (e: unknown) => {
    if (!e) return next();
    if (e instanceof multer.MulterError) return res.status(400).json({ error: e.code === 'LIMIT_FILE_SIZE' ? 'too_big' : 'bad_file' });
    next(e);
  });
const owner = [requireAdmin, requirePerm('designs:manage')];

const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'; // no look-alikes (0/o, 1/l/i)
export const newToken = (n = 14) => Array.from({ length: n }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
const mb = (bytes?: number | null) => Math.max(1, Math.round((bytes ?? 0) / 1048576));
const remove = (file?: string | null) => (file ? unlink(resolve(dir, file)).catch(() => undefined) : undefined);
const current = (d: ClientDesignDoc) => d.versions[d.versions.length - 1]!;

async function looksLikeHtml(path: string) {
  const f = await open(path);
  try {
    const { buffer, bytesRead } = await f.read(Buffer.alloc(4096), 0, 4096, 0);
    return /<!doctype html|<html/i.test(buffer.subarray(0, bytesRead).toString('utf8'));
  } finally {
    await f.close();
  }
}

export const toView = (d: ClientDesignDoc): ClientDesignView => ({
  id: String(d._id), token: d.token, name: d.name, client: d.client ?? '', phone: d.phone ?? '', lang: d.lang === 'en' ? 'en' : 'ar', active: d.active !== false,
  version: current(d).n ?? 1, sizeMb: mb(current(d).bytes),
  createdAt: d.createdAt.toISOString(), updatedAt: (current(d).at ?? d.createdAt).toISOString(),
  views: d.views ?? 0, lastViewAt: d.lastViewAt?.toISOString(), likedAt: d.likedAt?.toISOString(),
  photo: d.photo ? `/api/design-photo/${d.photo}` : undefined,
  site: { show: !!d.site?.show, title: d.site?.title ?? '', text: d.site?.text ?? '' },
});

const badInput = (res: Response, e: unknown) => {
  if (!(e instanceof ZodError)) throw e;
  res.status(400).json({ error: 'invalid input', issues: e.flatten() });
};

// ---------- owner ----------
designsRouter.get('/admin/designs', owner, async (_req: Request, res: Response) => {
  const list = await ClientDesignModel.find().sort({ createdAt: -1 });
  res.json({ items: list.map(toView) });
});

designsRouter.post('/admin/designs', owner, accept(upload), async (req: Request, res: Response) => {
  if (!req.file) return res.status(400).json({ error: 'bad_file' });
  let body: ClientDesignInput;
  try {
    if (!(await looksLikeHtml(req.file.path))) {
      await remove(req.file.filename);
      return res.status(400).json({ error: 'bad_file' });
    }
    body = ClientDesignInput.parse(req.body);
  } catch (e) {
    await remove(req.file.filename);
    return badInput(res, e);
  }
  const d = await ClientDesignModel.create({ ...body, token: newToken(), versions: [{ n: 1, file: req.file.filename, bytes: req.file.size }] });
  await audit(req, 'design.create', 'design', String(d._id), `Uploaded the 3D design "${d.name}"`);
  res.status(201).json({ design: toView(d) });
});

const find = (id: string) => (/^[a-f0-9]{24}$/.test(id) ? ClientDesignModel.findById(id) : null);

designsRouter.post('/admin/designs/:id/version', owner, accept(upload), async (req: Request, res: Response) => {
  if (!req.file) return res.status(400).json({ error: 'bad_file' });
  const d = await find(req.params.id);
  if (!d || !(await looksLikeHtml(req.file.path))) {
    await remove(req.file.filename);
    return d ? res.status(400).json({ error: 'bad_file' }) : res.status(404).json({ error: 'not found' });
  }
  const n = (current(d).n ?? 0) + 1;
  d.versions.push({ n, file: req.file.filename, bytes: req.file.size, at: new Date() });
  const old = d.versions.splice(0, Math.max(0, d.versions.length - KEEP_VERSIONS));
  d.likedAt = undefined; // they liked the version before this one
  await d.save();
  await Promise.all(old.map((v) => remove(v.file)));
  await audit(req, 'design.version', 'design', String(d._id), `Uploaded version ${n} of "${d.name}"`);
  res.json({ design: toView(d) });
});

designsRouter.post('/admin/designs/:id/photo', owner, accept(photoUpload), async (req: Request, res: Response) => {
  const d = await find(req.params.id);
  if (!d) return res.status(404).json({ error: 'not found' });
  if (!req.file) return res.status(400).json({ error: 'bad_photo' });
  const { default: sharp } = await import('sharp');
  const out = await sharp(req.file.buffer).rotate().resize(1280, 800, { fit: 'cover' }).flatten({ background: '#14100c' }).jpeg({ quality: 82 }).toBuffer().catch(() => null);
  if (!out) return res.status(400).json({ error: 'bad_photo' });
  mkdirSync(dir, { recursive: true });
  const file = `${randomBytes(16).toString('hex')}.jpg`;
  await writeFile(resolve(dir, file), out);
  const before = d.photo;
  d.photo = file;
  await d.save();
  await remove(before);
  res.json({ design: toView(d) });
});

designsRouter.patch('/admin/designs/:id', owner, async (req: Request, res: Response) => {
  const d = await find(req.params.id);
  if (!d) return res.status(404).json({ error: 'not found' });
  let body: ReturnType<typeof ClientDesignUpdate.parse>;
  try {
    body = ClientDesignUpdate.parse(req.body);
  } catch (e) {
    return badInput(res, e);
  }
  const { site, phone, ...rest } = body;
  if (site?.show && (!site.title || !d.photo)) return res.status(400).json({ error: 'site_needs' });
  // zod fills the defaults of fields that were not sent: change only what was
  for (const k of ['name', 'client', 'lang', 'active'] as const) if (k in req.body && rest[k] !== undefined) d.set(k, rest[k]);
  if ('phone' in req.body) d.phone = phone ?? undefined;
  if (site) {
    d.set('site.show', site.show);
    d.set('site.title', site.title);
    d.set('site.text', site.text);
    if (site.show && !d.site?.id) d.set('site.id', newToken(8));
  }
  await d.save();
  await audit(req, 'design.update', 'design', String(d._id),
    body.active === false ? `Stopped the link of "${d.name}"` : site ? `${site.show ? 'Shows' : 'Does not show'} "${d.name}" on the website` : `Changed "${d.name}"`);
  res.json({ design: toView(d) });
});

designsRouter.delete('/admin/designs/:id', owner, async (req: Request, res: Response) => {
  const d = await find(req.params.id);
  if (!d) return res.status(404).json({ error: 'not found' });
  await d.deleteOne();
  await Promise.all([...d.versions.map((v) => remove(v.file)), remove(d.photo)]);
  await audit(req, 'design.delete', 'design', String(d._id), `Deleted the 3D design "${d.name}"`);
  res.json({ ok: true });
});

// ---------- the website's /3d page ----------
const onSite = { active: true, 'site.show': true };
const toSite = (d: ClientDesignDoc): SiteDesign => ({
  id: d.site!.id!, title: d.site!.title ?? '', text: d.site!.text ?? '', photo: `/api/design-photo/${d.photo}`, file: `/api/design-file/${current(d).file}`, sizeMb: mb(current(d).bytes),
});
designsRouter.get('/designs/site', async (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ items: (await ClientDesignModel.find(onSite).sort({ createdAt: -1 })).map(toSite) });
});

// ---------- the client's link ----------
const byToken = (t: string) => (/^[a-z0-9]{14}$/.test(t) ? ClientDesignModel.findOne({ token: t, active: true }) : null);

designsRouter.get('/designs/link/:token', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store'); // the page always learns about a new version
  const d = await byToken(req.params.token);
  if (!d) return res.status(404).json({ error: 'not found' });
  const out: SharedDesign = { name: d.name, lang: d.lang === 'en' ? 'en' : 'ar', version: current(d).n ?? 1, file: `/api/design-file/${current(d).file}`, sizeMb: mb(current(d).bytes), liked: !!d.likedAt };
  res.json(out);
});

/** The same person looking again within half an hour is one visit; staff looking at it are not counted. */
const seen = new Map<string, number>();
const VISIT_MS = 30 * 60 * 1000;
designsRouter.post('/designs/link/:token/open', async (req, res) => {
  const d = await byToken(req.params.token);
  if (!d) return res.status(404).json({ error: 'not found' });
  const key = `${req.ip}|${d.token}`;
  const now = Date.now();
  if (!req.cookies?.[COOKIE] && now - (seen.get(key) ?? 0) > VISIT_MS) {
    if (seen.size > 5000) seen.clear();
    seen.set(key, now);
    await ClientDesignModel.updateOne({ _id: d._id }, { $inc: { views: 1 }, $set: { lastViewAt: new Date() } });
  }
  res.json({ ok: true });
});

const escHtml = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);
designsRouter.post('/designs/link/:token/like', async (req, res) => {
  const d = await byToken(req.params.token);
  if (!d) return res.status(404).json({ error: 'not found' });
  // only the first press counts and sends a message, however many times the button is pressed
  const first = await ClientDesignModel.updateOne({ _id: d._id, likedAt: null }, { $set: { likedAt: new Date() } });
  if (first.modifiedCount && config.botToken && config.installChatId) {
    void sendMessage(`👍 <b>The client likes the 3D design</b>\n${escHtml(d.name)} · version ${current(d).n}\n${config.publicOrigin.replace(/\/$/, '')}/admin/designs`)
      .catch((e) => console.error('[design like]', (e as Error).message));
  }
  res.json({ ok: true });
});

// ---------- files ----------
designsRouter.get('/design-file/:file', async (req, res) => {
  const { file } = req.params;
  const d = /^[a-f0-9]{32}\.html$/.test(file) ? await ClientDesignModel.findOne({ 'versions.file': file, active: true }).select('_id') : null;
  if (!d) return res.status(404).json({ error: 'not found' });
  res.setHeader('Content-Security-Policy', 'sandbox allow-scripts allow-pointer-lock');
  res.setHeader('X-Robots-Tag', 'noindex');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, max-age=86400');
  res.type('html');
  res.sendFile(resolve(dir, file), { cacheControl: false });
});
designsRouter.get('/design-photo/:file', async (req, res) => {
  const { file } = req.params;
  const buf = /^[a-f0-9]{32}\.jpg$/.test(file) ? await readFile(resolve(dir, file)).catch(() => null) : null;
  if (!buf) return res.status(404).json({ error: 'not found' });
  res.setHeader('Cache-Control', 'public, max-age=2592000');
  res.type('jpeg').send(buf);
});
