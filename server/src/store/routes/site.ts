import { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { mkdirSync } from 'node:fs';
import { readdir, stat, unlink, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { randomBytes } from 'node:crypto';
import { ZodError } from 'zod';
import { config } from '../../config.js';
import { sendMessage } from '../../telegram.js';
import { storeConfig } from '../env.js';
import { SiteItemModel, type SiteItemDoc } from '../models.js';
import { COLLECTIONS_TEXT_BEFORE, NOW_PENDANT, SITE_BIN_DAYS, SITE_FIXED, SITE_INPUT, SITE_KINDS, SITE_MAX, SITE_SEED, toContent, type SiteItemView, type SiteKind } from '../site-content.js';
import { requireAdmin, requirePerm } from '../auth.js';
import { audit } from '../audit.js';

/** The website sections staff can change. Reading is public; everything under /admin needs site:manage. */
export const siteRouter = Router();
const dir = resolve(storeConfig.uploadDir, 'site');
const staff = [requireAdmin, requirePerm('site:manage')];
const DAY = 864e5;

// ---------- first fill: what the website already showed ----------
let seeding: Promise<void> | null = null;
/** Each kind is filled once, when it has never had anything (deleted things count, so nothing comes back by itself). */
export function ensureSeeded(): Promise<void> {
  seeding ??= (async () => {
    for (const kind of SITE_KINDS) {
      if (await SiteItemModel.countDocuments({ kind })) continue;
      const rows = SITE_SEED.filter((s) => s.kind === kind).map(({ id, ...s }, order) => ({ ...s, seed: id, order }));
      await SiteItemModel.insertMany(rows);
    }
    // only the ones nobody has changed in the admin panel: a person's own choice always stays
    await SiteItemModel.updateMany({ seed: { $in: NOW_PENDANT }, 'data.cat': 'chand', updatedBy: null }, { $set: { 'data.cat': 'pendant' } }, { timestamps: false });
    // pendants joined the collections later: a server filled before that gets them once, in second place
    if (!(await SiteItemModel.countDocuments({ seed: 'family-pendants' }))) {
      const { id, ...fresh } = SITE_SEED.find((s) => s.id === 'family-pendants')!;
      await SiteItemModel.insertMany([{ ...fresh, seed: id, order: 0.5 }]);
      const text = SITE_SEED.find((s) => s.id === 'text-collections')!.data.text;
      await SiteItemModel.updateMany({ seed: { $in: ['text-collections'] }, 'data.text': COLLECTIONS_TEXT_BEFORE, updatedBy: null }, { $set: { 'data.text': text } }, { timestamps: false });
    }
  })().catch((e) => { seeding = null; throw e; });
  return seeding;
}

const view = (d: SiteItemDoc): SiteItemView => ({
  id: String(d._id), kind: d.kind as SiteKind, title: d.title ?? '', hidden: !!d.hidden,
  images: d.images.map((i) => ({ src: i.src!, w: i.w ?? 1, h: i.h ?? 1 })), focus: { x: d.focus?.x ?? 50, y: d.focus?.y ?? 50 }, data: (d.data ?? {}) as Record<string, string>,
  updatedAt: d.updatedAt?.toISOString(), updatedBy: d.updatedBy ?? undefined, deletedAt: d.deletedAt?.toISOString(), deletedBy: d.deletedBy ?? undefined,
});
const list = (filter: Record<string, unknown>) => SiteItemModel.find(filter).sort({ order: 1, _id: 1 });

// ---------- the website ----------
siteRouter.get('/site/content', async (_req, res) => {
  await ensureSeeded();
  res.setHeader('Cache-Control', 'no-cache'); // a change shows on the next visit
  res.json(toContent((await list({ deletedAt: null, hidden: false })).map(view)));
});

// ---------- Telegram: one message for a burst of changes ----------
const QUIET_MS = 3 * 60 * 1000;
const waiting = new Map<string, { lines: string[]; timer: NodeJS.Timeout }>();
const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);
export const newsText = (who: string, lines: string[]) =>
  `🖼 <b>Website changed by ${esc(who)}</b>\n${[...new Set(lines)].slice(0, 12).map((l) => `• ${esc(l)}`).join('\n')}${new Set(lines).size > 12 ? `\n… ${new Set(lines).size - 12} more` : ''}\n${config.publicOrigin.replace(/\/$/, '')}`;
function tell(req: Request, line: string) {
  const who = req.admin!;
  if (who.role === 'owner' || !config.botToken || !config.installChatId) return; // the owner knows what he changed
  const w = waiting.get(who.id);
  if (w) clearTimeout(w.timer);
  const lines = [...(w?.lines ?? []), line];
  const timer = setTimeout(() => {
    waiting.delete(who.id);
    void sendMessage(newsText(who.name, lines)).catch((e) => console.error('[site news]', (e as Error).message));
  }, QUIET_MS);
  timer.unref();
  waiting.set(who.id, { lines, timer });
}

const WORD: Record<SiteKind, string> = { gallery: 'gallery photo', project: 'project', family: 'collection', piece: 'piece of the current collection', text: 'Collections text' };
async function done(req: Request, action: string, d: SiteItemDoc, verb: string) {
  const line = `${verb} the ${WORD[d.kind as SiteKind]} "${d.title}"`;
  await audit(req, `site.${action}`, 'site', String(d._id), line);
  tell(req, line);
}

// ---------- staff ----------
const find = (id: string) => (/^[a-f0-9]{24}$/.test(id) ? SiteItemModel.findById(id) : null);
const kindOf = (s: string) => SITE_KINDS.find((k) => k === s);
const showing = (kind: string) => SiteItemModel.countDocuments({ kind, deletedAt: null, hidden: false });
/** The website must always have something to show in each section. */
const isLast = async (d: SiteItemDoc) => !d.hidden && (await showing(d.kind!)) <= 1;

/** Empties the bin after 30 days, and removes photos nothing uses any more. */
async function cleanUp(now = Date.now()) {
  const old = new Date(now - SITE_BIN_DAYS * DAY);
  await SiteItemModel.deleteMany({ deletedAt: { $ne: null, $lt: old } });
  const files = await readdir(dir).catch(() => [] as string[]);
  if (!files.length) return;
  const used = new Set((await SiteItemModel.find({})).flatMap((d) => d.images.map((i) => i.src?.split('/').pop())));
  for (const f of files) {
    if (used.has(f) || !/^[a-f0-9]{32}\.jpg$/.test(f)) continue;
    const s = await stat(resolve(dir, f)).catch(() => null);
    if (s && s.mtimeMs < old.getTime()) await unlink(resolve(dir, f)).catch(() => undefined);
  }
}

siteRouter.get('/admin/site', staff, async (_req: Request, res: Response) => {
  await ensureSeeded();
  await cleanUp().catch((e) => console.error('[site clean-up]', (e as Error).message));
  const all = (await list({})).map(view);
  res.json({ items: all.filter((x) => !x.deletedAt), bin: all.filter((x) => x.deletedAt).sort((a, b) => b.deletedAt!.localeCompare(a.deletedAt!)) });
});

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024, files: 1 } }).single('photo');
siteRouter.post('/admin/site/photo', staff, (req: Request, res: Response, next: NextFunction) =>
  upload(req, res, (e: unknown) => {
    if (!e) return next();
    if (e instanceof multer.MulterError) return res.status(400).json({ error: e.code === 'LIMIT_FILE_SIZE' ? 'too_big' : 'bad_photo' });
    next(e);
  }), async (req: Request, res: Response) => {
  if (!req.file) return res.status(400).json({ error: 'bad_photo' });
  const { default: sharp } = await import('sharp');
  // turned the right way up, large enough for a full screen, and without the camera's data (place, phone)
  const out = await sharp(req.file.buffer).rotate().resize(2000, 2000, { fit: 'inside', withoutEnlargement: true }).flatten({ background: '#14100c' }).jpeg({ quality: 82, mozjpeg: true })
    .toBuffer({ resolveWithObject: true }).catch(() => null);
  if (!out) return res.status(400).json({ error: 'bad_photo' });
  if (Math.max(out.info.width, out.info.height) < 600) return res.status(400).json({ error: 'small_photo' });
  mkdirSync(dir, { recursive: true });
  const file = `${randomBytes(16).toString('hex')}.jpg`;
  await writeFile(resolve(dir, file), out.data);
  res.status(201).json({ image: { src: `/uploads/site/${file}`, w: out.info.width, h: out.info.height } });
});

/** zod's path → message, e.g. { "data.year": "year" }, so the form can mark the field. */
function read(kind: SiteKind, body: unknown, res: Response) {
  const r = SITE_INPUT[kind].safeParse(body);
  if (r.success) return r.data;
  const fields = Object.fromEntries((r.error as ZodError).issues.map((i) => [i.path.slice(0, 2).join('.').replace(/^images\..*/, 'images'), i.message]));
  res.status(400).json({ error: 'invalid input', issues: fields });
}

siteRouter.post('/admin/site/:kind', staff, async (req: Request, res: Response) => {
  const kind = kindOf(req.params.kind);
  if (!kind || SITE_FIXED.includes(kind)) return res.status(404).json({ error: 'not found' });
  const body = read(kind, req.body, res);
  if (!body) return;
  await ensureSeeded();
  const first = (await list({ kind, deletedAt: null }))[0];
  const full = (await showing(kind)) >= SITE_MAX[kind];
  const d = await SiteItemModel.create({ ...body, kind, hidden: full, order: (first?.order ?? 0) - 1, updatedBy: req.admin!.name }); // new things come first
  await done(req, 'add', d, 'Added');
  res.status(201).json({ item: view(d) });
});

siteRouter.put('/admin/site/:kind/order', staff, async (req: Request, res: Response) => {
  const kind = kindOf(req.params.kind);
  const ids: unknown = req.body?.ids;
  if (!kind || !Array.isArray(ids)) return res.status(400).json({ error: 'invalid input' });
  const have = await list({ kind, deletedAt: null });
  const known = new Map(have.map((d) => [String(d._id), d]));
  const next = [...new Set(ids.filter((x): x is string => typeof x === 'string' && known.has(x)))];
  next.push(...[...known.keys()].filter((id) => !next.includes(id))); // something a colleague added meanwhile
  await Promise.all(next.map((id, order) => (known.get(id)!.order === order ? null : SiteItemModel.updateOne({ _id: id }, { $set: { order } }, { timestamps: false }))));
  const line = `Changed the order of ${{ gallery: 'the gallery', project: 'the projects', family: 'the collections', piece: 'the current collection', text: 'the text' }[kind]}`;
  await audit(req, 'site.order', 'site', kind, line);
  tell(req, line);
  res.json({ ok: true });
});

const live = async (req: Request, res: Response) => {
  const d = await find(req.params.id);
  if (d && !d.deletedAt) return d;
  res.status(404).json({ error: 'not found' });
};

siteRouter.patch('/admin/site/item/:id', staff, async (req: Request, res: Response) => {
  const d = await live(req, res);
  if (!d) return;
  const body = read(d.kind as SiteKind, req.body, res);
  if (!body) return;
  d.set({ title: body.title, images: body.images, data: body.data, updatedBy: req.admin!.name });
  if (body.focus) d.set('focus', body.focus);
  d.markModified('data');
  await d.save();
  await done(req, 'update', d, 'Changed');
  res.json({ item: view(d) });
});

siteRouter.post('/admin/site/item/:id/hidden', staff, async (req: Request, res: Response) => {
  const d = await live(req, res);
  if (!d) return;
  const hidden = req.body?.hidden === true;
  if (SITE_FIXED.includes(d.kind as SiteKind)) return res.status(400).json({ error: 'fixed' });
  if (hidden !== !!d.hidden) {
    if (hidden && (await isLast(d))) return res.status(400).json({ error: 'last' });
    if (!hidden && (await showing(d.kind!)) >= SITE_MAX[d.kind as SiteKind]) return res.status(400).json({ error: 'full' });
    d.hidden = hidden;
    d.updatedBy = req.admin!.name;
    await d.save();
    await done(req, hidden ? 'hide' : 'show', d, hidden ? 'Hid' : 'Showed');
  }
  res.json({ item: view(d) });
});

siteRouter.delete('/admin/site/item/:id', staff, async (req: Request, res: Response) => {
  const d = await live(req, res);
  if (!d) return;
  if (SITE_FIXED.includes(d.kind as SiteKind)) return res.status(400).json({ error: 'fixed' });
  if (await isLast(d)) return res.status(400).json({ error: 'last' });
  d.deletedAt = new Date();
  d.deletedBy = req.admin!.name;
  await d.save();
  await done(req, 'delete', d, 'Deleted');
  res.json({ item: view(d) });
});

siteRouter.post('/admin/site/item/:id/restore', staff, async (req: Request, res: Response) => {
  const d = await find(req.params.id);
  if (!d?.deletedAt) return res.status(404).json({ error: 'not found' });
  const full = !d.hidden && (await showing(d.kind!)) >= SITE_MAX[d.kind as SiteKind];
  d.set({ deletedAt: null, deletedBy: null, hidden: d.hidden || full, updatedBy: req.admin!.name });
  await d.save();
  await done(req, 'restore', d, 'Brought back');
  res.json({ item: view(d) });
});
