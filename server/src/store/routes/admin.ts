import { Router, type Request, type Response } from 'express';
import bcrypt from 'bcryptjs';
import multer from 'multer';
import { mkdirSync } from 'node:fs';
import { unlink } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { randomBytes } from 'node:crypto';
import { ZodError, type ZodTypeAny } from 'zod';
import { storeConfig } from '../env.js';
import { AdminUserModel, AuditModel, DiscountModel, OvertimeModel, ProductModel } from '../models.js';
import { AdminUserInput, AdminUserUpdate, ChangePasswordInput, DiscountInput, LoginInput, PERMISSIONS, ProductInput, ROLES, can, type PasswordView, type Role } from '../schemas.js';
import { clearSession, issueSession, loginLimiter, requireAdmin, requirePerm, resetLimiter } from '../auth.js';
import { openPassword, sealPassword } from '../secret-box.js';
import { audit, priceDiff, saleDiff } from '../audit.js';
import { syncFromQoyod } from '../qoyod-sync.js';
import { exportProducts } from '../export-products.js';
import { config } from '../../config.js';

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
  const user = await AdminUserModel.findOne({ phone: body.phone }).select('+passwordHash');
  const ok = user && user.active && (await bcrypt.compare(body.password, user.passwordHash));
  if (!ok) return res.status(401).json({ error: 'wrong mobile number or password' });
  resetLimiter(req);
  user.lastLoginAt = new Date();
  await user.save();
  issueSession(res, { id: String(user._id), name: user.name, phone: user.phone ?? '', role: user.role as Role }, user.sessionVersion ?? 0);
  res.json({ ok: true });
});

adminRouter.post('/admin/auth/logout', (_req, res) => {
  clearSession(res);
  res.json({ ok: true });
});

adminRouter.get('/admin/auth/me', requireAdmin, async (req, res) => {
  const a = req.admin!;
  const u = await AdminUserModel.findById(a.id).select('mustChangePassword').lean().catch(() => null);
  res.json({ ...a, permissions: PERMISSIONS[a.role], mustChangePassword: !!u?.mustChangePassword });
});

/** Anyone signed in changes their own password (and must, after someone else set it). */
adminRouter.post('/admin/auth/password', requireAdmin, loginLimiter, async (req, res) => {
  const body = parse(ChangePasswordInput, req, res);
  if (!body) return;
  const u = await AdminUserModel.findById(req.admin!.id).select('+passwordHash');
  if (!u || !(await bcrypt.compare(body.current, u.passwordHash))) return res.status(400).json({ error: 'current password is wrong' });
  if (body.current === body.next) return res.status(400).json({ error: 'choose a different password' });
  resetLimiter(req);
  u.set({ passwordHash: await bcrypt.hash(body.next, 12), passwordEnc: sealPassword(body.next), mustChangePassword: false, passwordChangedAt: new Date(), sessionVersion: (u.sessionVersion ?? 0) + 1 });
  await u.save();
  issueSession(res, { id: String(u._id), name: u.name, phone: u.phone ?? '', role: u.role as Role }, u.sessionVersion ?? 0);
  await audit(req, 'user.password', 'admin', String(u._id), `${u.name} changed their own password`);
  res.json({ ok: true });
});

// ---------- products ----------
adminRouter.get('/admin/products', requireAdmin, requirePerm('products:read'), async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const filter = q ? { $or: [{ sku: new RegExp(q, 'i') }, { 'name.en': new RegExp(q, 'i') }, { 'name.ar': new RegExp(q, 'i') }] } : {};
  const items = await ProductModel.find(filter, { description: 0 }).sort({ updatedAt: -1 }).lean();
  res.json({ items });
});

adminRouter.get('/admin/products/export', requireAdmin, requirePerm('products:read'), async (req, res) => {
  const buf = await exportProducts(config.publicOrigin);
  const day = new Date().toISOString().slice(0, 10);
  await audit(req, 'product.export', 'product', '', 'Exported the product list to Excel');
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="lighting-design-products-${day}.xlsx"`);
  res.send(buf);
});

adminRouter.get('/admin/products/:id', requireAdmin, requirePerm('products:read'), async (req, res) => {
  const p = await ProductModel.findById(req.params.id).lean().catch(() => null);
  if (!p) return res.status(404).json({ error: 'not found' });
  res.json({ product: p });
});

const canPublish = (req: Request) => (PERMISSIONS[req.admin!.role] as readonly string[]).includes('products:publish');
const pendingReview = (req: Request) => ({ status: 'pending', submittedBy: req.admin!.name, submittedAt: new Date(), reviewedBy: undefined, reviewedAt: undefined, note: undefined });

adminRouter.post('/admin/products', requireAdmin, requirePerm('products:write'), async (req, res) => {
  const body = parse(ProductInput, req, res);
  if (!body) return;
  try {
    // only the owner publishes; anyone else's new product waits for approval as a draft
    const doc = canPublish(req) ? body : { ...body, published: false, review: pendingReview(req) };
    const p = await ProductModel.create(doc);
    await audit(req, 'product.create', 'product', String(p._id), `Created ${p.sku}${canPublish(req) ? '' : ' (waiting for approval)'}`, undefined, body);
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
  const sale = saleDiff(before as never, body);
  if ((changes.length || sale) && !PERMISSIONS[req.admin!.role].includes('prices:write' as never)) {
    return res.status(403).json({ error: 'you cannot change prices' });
  }
  try {
    if (!canPublish(req)) {
      if (before.published) {
        // the live product stays as it is; the new version waits for the owner
        const p = await ProductModel.findByIdAndUpdate(req.params.id, { pendingChanges: { ...body, published: true }, review: pendingReview(req) }, { new: true });
        await audit(req, 'product.submit', 'product', req.params.id, `Submitted changes to ${body.sku} for approval`);
        return res.json({ product: p, pending: true });
      }
      const p = await ProductModel.findByIdAndUpdate(req.params.id, { ...body, published: false, review: pendingReview(req), pendingChanges: null }, { new: true, runValidators: true });
      await audit(req, 'product.submit', 'product', req.params.id, `Updated draft ${body.sku} (waiting for approval)`);
      return res.json({ product: p, pending: true });
    }
    const p = await ProductModel.findByIdAndUpdate(req.params.id, { ...body, review: null, pendingChanges: null }, { new: true, runValidators: true });
    await audit(req, 'product.update', 'product', req.params.id, `Updated ${body.sku}`);
    for (const c of changes) {
      await audit(req, 'price.change', 'product', req.params.id, `${c.sku}: \u20C1 ${c.from} → \u20C1 ${c.to}`, { price: c.from }, { price: c.to });
    }
    if (sale) await audit(req, 'price.sale', 'product', req.params.id, `${body.sku} sale: ${sale}`);
    res.json({ product: p });
  } catch (e) {
    if (duplicate(e)) return res.status(409).json({ error: 'SKU or slug already in use' });
    throw e;
  }
});

adminRouter.patch('/admin/products/:id/publish', requireAdmin, requirePerm('products:publish'), async (req, res) => {
  const published = Boolean(req.body?.published);
  const p = await ProductModel.findByIdAndUpdate(req.params.id, published ? { published, review: null } : { published }, { new: true }).catch(() => null);
  if (!p) return res.status(404).json({ error: 'not found' });
  await audit(req, published ? 'product.publish' : 'product.unpublish', 'product', req.params.id, `${published ? 'Published' : 'Unpublished'} ${p.sku}`);
  res.json({ product: p });
});

adminRouter.delete('/admin/products/:id', requireAdmin, requirePerm('products:publish'), async (req, res) => {
  const p = await ProductModel.findByIdAndDelete(req.params.id).lean().catch(() => null);
  if (!p) return res.status(404).json({ error: 'not found' });
  await audit(req, 'product.delete', 'product', req.params.id, `Deleted ${p.sku}`, p);
  res.json({ ok: true });
});

// ---------- approvals (owner) ----------
adminRouter.get('/admin/approvals', requireAdmin, requirePerm('products:publish'), async (_req, res) => {
  const items = await ProductModel.find({ 'review.status': 'pending' }).sort({ 'review.submittedAt': 1 }).lean();
  res.json({ items });
});

adminRouter.post('/admin/products/:id/approve', requireAdmin, requirePerm('products:publish'), async (req, res) => {
  const p = await ProductModel.findById(req.params.id);
  if (!p) return res.status(404).json({ error: 'not found' });
  const next = p.pendingChanges ? ProductInput.safeParse(p.pendingChanges) : null;
  if (next && !next.success) return res.status(400).json({ error: 'the submitted version is no longer valid', issues: next.error.flatten() });
  const before = p.toObject();
  const by = p.review?.submittedBy ?? '';
  if (next?.success) p.set({ ...next.data, published: true });
  else p.published = true;
  p.set({ pendingChanges: null, review: { status: null, submittedBy: by, reviewedBy: req.admin!.name, reviewedAt: new Date(), note: '' } });
  try {
    await p.save();
  } catch (e) {
    if (duplicate(e)) return res.status(409).json({ error: 'SKU or slug already in use' });
    throw e;
  }
  await audit(req, 'product.approve', 'product', String(p._id), `Approved ${p.sku} (by ${by || '—'})`);
  for (const c of priceDiff(before as never, p.toObject() as never)) {
    await audit(req, 'price.change', 'product', String(p._id), `${c.sku}: \u20C1 ${c.from} → \u20C1 ${c.to}`, { price: c.from }, { price: c.to });
  }
  const sale = saleDiff(before as never, p.toObject() as never);
  if (sale) await audit(req, 'price.sale', 'product', String(p._id), `${p.sku} sale: ${sale}`);
  res.json({ product: p });
});

adminRouter.post('/admin/products/:id/reject', requireAdmin, requirePerm('products:publish'), async (req, res) => {
  const note = String(req.body?.note ?? '').trim().slice(0, 500);
  const p = await ProductModel.findByIdAndUpdate(
    req.params.id,
    { 'review.status': 'rejected', 'review.reviewedBy': req.admin!.name, 'review.reviewedAt': new Date(), 'review.note': note },
    { new: true },
  );
  if (!p) return res.status(404).json({ error: 'not found' });
  await audit(req, 'product.reject', 'product', String(p._id), `Sent back ${p.sku}${note ? `: ${note}` : ''}`);
  res.json({ product: p });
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
  // only discount codes are managed now; older automatic discounts (no code) are left out
  res.json({ items: await DiscountModel.find({ code: { $nin: [null, ''] } }).sort({ createdAt: -1 }).lean() });
});

adminRouter.post('/admin/discounts', requireAdmin, requirePerm('discounts:write'), async (req, res) => {
  const body = parse(DiscountInput, req, res);
  if (!body) return;
  try {
    const d = await DiscountModel.create({ ...body, kind: 'percent', scope: 'all' });
    await audit(req, 'discount.create', 'discount', String(d._id), `Created code ${d.code} (${d.value}%)`, undefined, body);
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
  let d;
  try {
    d = await DiscountModel.findByIdAndUpdate(req.params.id, { ...body, kind: 'percent', scope: 'all', targets: [], endsAt: body.endsAt ?? null }, { new: true });
  } catch (e) {
    if (duplicate(e)) return res.status(409).json({ error: 'code already in use' });
    throw e;
  }
  await audit(req, 'discount.update', 'discount', req.params.id, `Updated code ${body.code} (${body.value}%)`, before, body);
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
  res.json({ items: await AdminUserModel.find().select('-sessionVersion').sort({ createdAt: 1 }).lean() });
});

adminRouter.post('/admin/users', requireAdmin, requirePerm('users:manage'), async (req, res) => {
  const body = parse(AdminUserInput, req, res);
  if (!body) return;
  try {
    const u = await AdminUserModel.create({ ...body, passwordHash: await bcrypt.hash(body.password, 12), passwordEnc: sealPassword(body.password), mustChangePassword: true });
    await audit(req, 'user.create', 'admin', String(u._id), `Added ${u.name} (${u.phone}) as ${u.role}`);
    res.status(201).json({ user: { id: u._id, phone: u.phone, name: u.name, role: u.role, active: u.active } });
  } catch (e) {
    if (duplicate(e)) return res.status(409).json({ error: 'this mobile number is already used by another team member' });
    throw e;
  }
});

/** The owner, and only the owner, can look up a team member's password. Every look-up is logged. */
adminRouter.get('/admin/users/:id/password', requireAdmin, async (req, res) => {
  if (req.admin!.role !== 'owner') return res.status(403).json({ error: 'owner only' });
  const u = await AdminUserModel.findById(req.params.id).select('+passwordEnc name mustChangePassword passwordChangedAt').lean().catch(() => null);
  if (!u) return res.status(404).json({ error: 'not found' });
  await audit(req, 'user.viewPassword', 'admin', req.params.id, `Viewed the password of ${u.name}`);
  const view: PasswordView = { password: openPassword(u.passwordEnc), ownChoice: !u.mustChangePassword && !!u.passwordChangedAt, changedAt: u.passwordChangedAt ? new Date(u.passwordChangedAt).toISOString() : null };
  res.json(view);
});

adminRouter.patch('/admin/users/:id', requireAdmin, requirePerm('users:manage'), async (req, res) => {
  const body = parse(AdminUserUpdate, req, res);
  if (!body) return;
  const self = req.params.id === req.admin!.id;
  // you can edit your own details and password, but not your own role, status or manager
  if (self && (body.role !== undefined || body.active !== undefined || body.reportsTo !== undefined)) {
    return res.status(400).json({ error: 'you cannot change your own access' });
  }
  const set: Record<string, unknown> = {};
  const changed: string[] = [];
  for (const k of ['name', 'phone', 'branch', 'role', 'active'] as const) {
    if (body[k] !== undefined) {
      set[k] = body[k];
      changed.push(`${k}: ${JSON.stringify(body[k])}`);
    }
  }
  if (body.reportsTo !== undefined) {
    if (body.reportsTo === req.params.id) return res.status(400).json({ error: 'a person cannot report to themselves' });
    set.reportsTo = /^[a-f0-9]{24}$/.test(body.reportsTo) ? body.reportsTo : null;
    changed.push(`reportsTo: ${JSON.stringify(set.reportsTo)}`);
  }
  if (body.password) {
    set.passwordHash = await bcrypt.hash(body.password, 12);
    set.passwordEnc = sealPassword(body.password);
    // a password set by the owner for someone else is temporary: they choose their own at next sign-in
    set.mustChangePassword = !self;
    set.passwordChangedAt = new Date();
    changed.push('password changed');
  }
  const before = await AdminUserModel.findById(req.params.id).lean().catch(() => null);
  if (!before) return res.status(404).json({ error: 'not found' });
  const signOut = Boolean(body.password) || (body.phone !== undefined && body.phone !== before.phone);
  let u;
  try {
    u = await AdminUserModel.findByIdAndUpdate(req.params.id, { $set: set, ...(signOut ? { $inc: { sessionVersion: 1 } } : {}) }, { new: true }).lean();
  } catch (e) {
    if (duplicate(e)) return res.status(409).json({ error: 'this mobile number is already used by another team member' });
    throw e;
  }
  if (!u) return res.status(404).json({ error: 'not found' });
  if (body.name) await OvertimeModel.updateMany({ managerId: req.params.id }, { managerName: body.name });
  // keep yourself signed in on this device after changing your own mobile or password
  if (self && signOut) issueSession(res, { id: String(u._id), name: u.name, phone: u.phone ?? '', role: u.role as Role }, u.sessionVersion ?? 0);
  await audit(req, 'user.update', 'admin', req.params.id, `${u.name}: ${changed.join(', ') || 'no change'}`);
  const { sessionVersion: _v, ...user } = u;
  res.json({ user, signedOut: signOut && !self });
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
/** What each filter on the activity log covers. */
const AUDIT_GROUPS: Record<string, RegExp> = {
  products: /^product\./,
  prices: /^price\./,
  codes: /^discount\./,
  orders: /^order\./,
  overtime: /^overtime\./,
  team: /^(user|worker)\./,
};
const escapeRe = (v: string) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

adminRouter.get('/admin/audit', requireAdmin, requirePerm('audit:read'), async (req, res) => {
  const str = (k: string) => (typeof req.query[k] === 'string' ? (req.query[k] as string).trim().slice(0, 80) : '');
  const filter: Record<string, unknown> = {};
  const group = AUDIT_GROUPS[str('group')];
  if (group) filter.action = group;
  // client designs are the owner's own business: nobody else sees them in the log
  if (!can(req.admin!.role, 'designs:manage')) filter.entity = { $ne: 'design' };
  if (str('actor')) filter['actor.id'] = str('actor');
  // days are Saudi days: from the start of `from` to the end of `to`
  const day = /^\d{4}-\d{2}-\d{2}$/;
  const at: Record<string, Date> = {};
  if (day.test(str('from'))) at.$gte = new Date(`${str('from')}T00:00:00+03:00`);
  if (day.test(str('to'))) at.$lte = new Date(`${str('to')}T23:59:59.999+03:00`);
  const before = str('before') ? new Date(str('before')) : null; // "show more": entries older than the last one shown
  if (before && !Number.isNaN(before.getTime())) at.$lt = before;
  if (Object.keys(at).length) filter.at = at;
  if (str('q')) {
    const re = new RegExp(escapeRe(str('q')), 'i');
    filter.$or = [{ summary: re }, { entityId: re }, { 'actor.name': re }];
  }
  const PAGE = 100;
  const rows = await AuditModel.find(filter, { before: 0, after: 0 }).sort({ at: -1 }).limit(PAGE + 1).lean();
  // everyone who appears in the log, for the person filter
  const actors = await AuditModel.aggregate([
    { $match: { 'actor.id': { $exists: true } } },
    { $group: { _id: '$actor.id', name: { $last: '$actor.name' }, role: { $last: '$actor.role' } } },
    { $sort: { name: 1 } },
  ]);
  res.json({ items: rows.slice(0, PAGE), more: rows.length > PAGE, actors: actors.map((a) => ({ id: a._id, name: a.name, role: a.role })) });
});
