import { Router, type Request, type Response } from 'express';
import bcrypt from 'bcryptjs';
import multer from 'multer';
import { mkdirSync } from 'node:fs';
import { unlink } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { randomBytes } from 'node:crypto';
import { ZodError, type ZodTypeAny } from 'zod';
import { storeConfig } from '../env.js';
import { AdminUserModel, AuditModel, DiscountModel, ProductModel } from '../models.js';
import { AdminUserInput, DiscountInput, LoginInput, PERMISSIONS, ProductInput, type Role } from '../schemas.js';
import { clearSession, issueSession, loginLimiter, requireAdmin, requirePerm, resetLimiter } from '../auth.js';
import { audit, priceDiff } from '../audit.js';
import { syncFromQoyod } from '../qoyod-sync.js';

export const adminRouter = Router();

const productDir = resolve(storeConfig.uploadDir, 'products');
mkdirSync(productDir, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: productDir,
    filename: (_req, file, cb) => cb(null, `${Date.now()}-${randomBytes(4).toString('hex')}${extname(file.originalname).toLowerCase() || '.jpg'}`),
  }),
  limits: { fileSize: storeConfig.maxImageBytes, files: 12 },
  fileFilter: (_req, file, cb) => cb(null, /^image\/(jpeg|png|webp)$/.test(file.mimetype)),
});

/** Validates the body with a Zod schema; responds 400 with field errors on failure. */
function parse<S extends ZodTypeAny>(schema: S, req: Request, res: Response): S['_output'] | undefined {
  try {
    return schema.parse(req.body);
  } catch (e) {
    if (e instanceof ZodError) res.status(400).json({ error: 'invalid input', issues: e.flatten() });
    else throw e;
  }
}

const duplicate = (e: unknown) => (e as { code?: number }).code === 11000;

// ---------- auth ----------
adminRouter.post('/admin/auth/login', loginLimiter, async (req, res) => {
  const body = parse(LoginInput, req, res);
  if (!body) return;
  const user = await AdminUserModel.findOne({ email: body.email }).select('+passwordHash');
  const ok = user && user.active && (await bcrypt.compare(body.password, user.passwordHash));
  if (!ok) return res.status(401).json({ error: 'wrong email or password' });
  resetLimiter(req);
  user.lastLoginAt = new Date();
  await user.save();
  issueSession(res, { id: String(user._id), name: user.name, email: user.email, role: user.role as Role });
  res.json({ ok: true });
});

adminRouter.post('/admin/auth/logout', (_req, res) => {
  clearSession(res);
  res.json({ ok: true });
});

adminRouter.get('/admin/auth/me', requireAdmin, (req, res) => {
  const a = req.admin!;
  res.json({ ...a, permissions: PERMISSIONS[a.role] });
});

// ---------- products ----------
adminRouter.get('/admin/products', requireAdmin, requirePerm('products:read'), async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const filter = q ? { $or: [{ sku: new RegExp(q, 'i') }, { 'name.en': new RegExp(q, 'i') }, { 'name.ar': new RegExp(q, 'i') }] } : {};
  const items = await ProductModel.find(filter, { description: 0 }).sort({ updatedAt: -1 }).lean();
  res.json({ items });
});

adminRouter.get('/admin/products/:id', requireAdmin, requirePerm('products:read'), async (req, res) => {
  const p = await ProductModel.findById(req.params.id).lean().catch(() => null);
  if (!p) return res.status(404).json({ error: 'not found' });
  res.json({ product: p });
});

adminRouter.post('/admin/products', requireAdmin, requirePerm('products:write'), async (req, res) => {
  const body = parse(ProductInput, req, res);
  if (!body) return;
  try {
    const p = await ProductModel.create(body);
    await audit(req, 'product.create', 'product', String(p._id), `Created ${p.sku}`, undefined, body);
    res.status(201).json({ product: p });
  } catch (e) {
    if (duplicate(e)) return res.status(409).json({ error: 'SKU or slug already in use' });
    throw e;
  }
});

adminRouter.put('/admin/products/:id', requireAdmin, requirePerm('products:write'), async (req, res) => {
  const body = parse(ProductInput, req, res);
  if (!body) return;
  const before = await ProductModel.findById(req.params.id).lean().catch(() => null);
  if (!before) return res.status(404).json({ error: 'not found' });
  const changes = priceDiff(before as never, body);
  if (changes.length && !PERMISSIONS[req.admin!.role].includes('prices:write' as never)) {
    return res.status(403).json({ error: 'you cannot change prices' });
  }
  try {
    const p = await ProductModel.findByIdAndUpdate(req.params.id, body, { new: true, runValidators: true });
    await audit(req, 'product.update', 'product', req.params.id, `Updated ${body.sku}`);
    for (const c of changes) {
      await audit(req, 'price.change', 'product', req.params.id, `${c.sku}: ${c.from} → ${c.to} SAR`, { price: c.from }, { price: c.to });
    }
    res.json({ product: p });
  } catch (e) {
    if (duplicate(e)) return res.status(409).json({ error: 'SKU or slug already in use' });
    throw e;
  }
});

adminRouter.patch('/admin/products/:id/publish', requireAdmin, requirePerm('products:write'), async (req, res) => {
  const published = Boolean(req.body?.published);
  const p = await ProductModel.findByIdAndUpdate(req.params.id, { published }, { new: true }).catch(() => null);
  if (!p) return res.status(404).json({ error: 'not found' });
  await audit(req, published ? 'product.publish' : 'product.unpublish', 'product', req.params.id, `${published ? 'Published' : 'Unpublished'} ${p.sku}`);
  res.json({ product: p });
});

adminRouter.delete('/admin/products/:id', requireAdmin, requirePerm('products:write'), async (req, res) => {
  const p = await ProductModel.findByIdAndDelete(req.params.id).lean().catch(() => null);
  if (!p) return res.status(404).json({ error: 'not found' });
  await audit(req, 'product.delete', 'product', req.params.id, `Deleted ${p.sku}`, p);
  res.json({ ok: true });
});

adminRouter.post('/admin/uploads', requireAdmin, requirePerm('products:write'), upload.array('images', 12), (req, res) => {
  const files = (req.files as Express.Multer.File[] | undefined) ?? [];
  if (!files.length) return res.status(400).json({ error: 'JPEG, PNG or WebP up to 8 MB' });
  res.json({ urls: files.map((f) => `/uploads/products/${f.filename}`) });
});

adminRouter.delete('/admin/uploads', requireAdmin, requirePerm('products:write'), async (req, res) => {
  const url = String(req.body?.url ?? '');
  const m = url.match(/^\/uploads\/products\/([\w.-]+)$/);
  if (!m) return res.status(400).json({ error: 'bad url' });
  const inUse = await ProductModel.exists({ $or: [{ images: url }, { 'variants.images': url }] });
  if (!inUse) await unlink(resolve(productDir, m[1])).catch(() => undefined);
  res.json({ ok: true });
});

// ---------- discounts ----------
adminRouter.get('/admin/discounts', requireAdmin, requirePerm('discounts:write'), async (_req, res) => {
  res.json({ items: await DiscountModel.find().sort({ createdAt: -1 }).lean() });
});

adminRouter.post('/admin/discounts', requireAdmin, requirePerm('discounts:write'), async (req, res) => {
  const body = parse(DiscountInput, req, res);
  if (!body) return;
  try {
    const d = await DiscountModel.create(body);
    await audit(req, 'discount.create', 'discount', String(d._id), `Created discount “${d.name}”`, undefined, body);
    res.status(201).json({ discount: d });
  } catch (e) {
    if (duplicate(e)) return res.status(409).json({ error: 'code already in use' });
    throw e;
  }
});

adminRouter.put('/admin/discounts/:id', requireAdmin, requirePerm('discounts:write'), async (req, res) => {
  const body = parse(DiscountInput, req, res);
  if (!body) return;
  const before = await DiscountModel.findById(req.params.id).lean().catch(() => null);
  if (!before) return res.status(404).json({ error: 'not found' });
  const d = await DiscountModel.findByIdAndUpdate(req.params.id, { ...body, code: body.code ?? null }, { new: true });
  await audit(req, 'discount.update', 'discount', req.params.id, `Updated discount “${body.name}”`, before, body);
  res.json({ discount: d });
});

adminRouter.delete('/admin/discounts/:id', requireAdmin, requirePerm('discounts:write'), async (req, res) => {
  const d = await DiscountModel.findByIdAndDelete(req.params.id).lean().catch(() => null);
  if (!d) return res.status(404).json({ error: 'not found' });
  await audit(req, 'discount.delete', 'discount', req.params.id, `Deleted discount “${d.name}”`, d);
  res.json({ ok: true });
});

// ---------- admin users (owner only) ----------
adminRouter.get('/admin/users', requireAdmin, requirePerm('users:manage'), async (_req, res) => {
  res.json({ items: await AdminUserModel.find().sort({ createdAt: 1 }).lean() });
});

adminRouter.post('/admin/users', requireAdmin, requirePerm('users:manage'), async (req, res) => {
  const body = parse(AdminUserInput, req, res);
  if (!body) return;
  try {
    const u = await AdminUserModel.create({ ...body, passwordHash: await bcrypt.hash(body.password, 12) });
    await audit(req, 'user.create', 'admin', String(u._id), `Added ${u.email} as ${u.role}`);
    res.status(201).json({ user: { id: u._id, email: u.email, name: u.name, role: u.role, active: u.active } });
  } catch (e) {
    if (duplicate(e)) return res.status(409).json({ error: 'email already in use' });
    throw e;
  }
});

adminRouter.patch('/admin/users/:id', requireAdmin, requirePerm('users:manage'), async (req, res) => {
  if (req.params.id === req.admin!.id) return res.status(400).json({ error: 'you cannot change your own access' });
  const update: Record<string, unknown> = {};
  if (typeof req.body?.active === 'boolean') update.active = req.body.active;
  if (['owner', 'manager', 'operations'].includes(req.body?.role)) update.role = req.body.role;
  const u = await AdminUserModel.findByIdAndUpdate(req.params.id, update, { new: true }).lean().catch(() => null);
  if (!u) return res.status(404).json({ error: 'not found' });
  await audit(req, 'user.update', 'admin', req.params.id, `${u.email}: ${JSON.stringify(update)}`);
  res.json({ user: u });
});

// ---------- Qoyod ----------
adminRouter.post('/admin/qoyod/sync', requireAdmin, requirePerm('prices:write'), async (req, res) => {
  try {
    res.json(await syncFromQoyod(`Qoyod sync (${req.admin!.name})`));
  } catch (e) {
    res.status(502).json({ error: (e as Error).message });
  }
});

// ---------- audit log ----------
adminRouter.get('/admin/audit', requireAdmin, requirePerm('audit:read'), async (_req, res) => {
  res.json({ items: await AuditModel.find().sort({ at: -1 }).limit(300).lean() });
});
