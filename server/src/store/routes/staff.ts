import { Router, type Request, type Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { storeConfig } from '../env.js';
import { ZodError, type ZodTypeAny } from 'zod';
import { AdminUserModel, OrderModel, OvertimeModel, SettingModel, WorkerModel } from '../models.js';
import { DEFAULT_SHIFT_SETTINGS, WORK_PLACE_NAMES, OvertimeInput, OvertimeReviewInput, PERMISSIONS, SHOWROOMS, ShiftSettingsInput, WorkerChangePasswordInput, WorkerInput, WorkerLoginInput, type DashboardView, type PasswordView, type OvertimeView, type ShiftSettings, type ShiftType, type ShowroomKey, type WorkPlace, type WorkerView } from '../schemas.js';
import { loginLimiter, requireAdmin, requirePerm, resetLimiter } from '../auth.js';
import { audit } from '../audit.js';
import { openPassword, sealPassword } from '../secret-box.js';
import { branchManagerOf, dayOff, minutesBetween, removalCheck, reviewStep, splitOvertime, stretchesOverlap, teamBelow } from '../overtime-rules.js';
import { toView } from './orders.js';

export const staffRouter = Router();

function parse<S extends ZodTypeAny>(schema: S, req: Request, res: Response): S['_output'] | undefined {
  try {
    return schema.parse(req.body);
  } catch (e) {
    if (e instanceof ZodError) res.status(400).json({ error: 'invalid input', issues: e.flatten() });
    else throw e;
  }
}
const has = (req: Request, perm: string) => (PERMISSIONS[req.admin!.role] as readonly string[]).includes(perm);
const isApprover = (req: Request) => has(req, 'overtime:approve');
/** Logging overtime, or reading all of it (accountant). */
const canSeeOvertime = (req: Request, res: Response, next: () => void) =>
  has(req, 'overtime:submit') || has(req, 'overtime:read') ? next() : res.status(403).json({ error: 'not allowed' });
const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * The managers whose workers this person may see and log overtime for: themselves and everyone
 * below them through "reports to" (e.g. Fikri → Ayman → Ayman's team). Approvers see everyone.
 */
async function teamScope(req: Request): Promise<Set<string> | null> {
  if (isApprover(req) || has(req, 'overtime:read')) return null;
  const users = await AdminUserModel.find({ active: true }, { reportsTo: 1 }).lean();
  return teamBelow(users.map((u) => ({ id: String(u._id), reportsTo: u.reportsTo })), req.admin!.id);
}

// ======================= overtime =======================
async function managerNames(ids: string[]) {
  const users = await AdminUserModel.find({ _id: { $in: [...new Set(ids)].filter((x) => /^[a-f0-9]{24}$/.test(x)) } }, { name: 1 }).lean();
  return new Map(users.map((u) => [String(u._id), u.name]));
}
const workerView = (
  w: { _id: unknown; name: string; fullName?: string | null; employeeNo?: string | null; managerId: string; active?: boolean | null; phone?: string | null; passwordHash?: string | null; shift?: string | null; branch?: string | null },
  names: Map<string, string>,
): WorkerView => ({
  id: String(w._id), name: w.name, fullName: w.fullName ?? '', employeeNo: w.employeeNo ?? '', managerId: w.managerId, managerName: names.get(w.managerId) ?? '—', active: w.active !== false,
  phone: w.phone ?? undefined, canLogin: !!(w.phone && w.passwordHash),
  shift: (w.shift ?? 'installation') as ShiftType, branch: (w.branch ?? '') as ShowroomKey | '',
});
const otView = (o: Record<string, any>): OvertimeView => ({ // eslint-disable-line @typescript-eslint/no-explicit-any
  id: String(o._id), workerId: o.workerId, workerName: o.workerName, employeeNo: o.employeeNo ?? '', managerId: o.managerId, managerName: o.managerName,
  date: o.date, from: o.from, to: o.to, minutes: o.minutes, note: o.note ?? '', status: o.status,
  reviewedBy: o.reviewedBy ?? undefined, reviewedAt: o.reviewedAt ? new Date(o.reviewedAt).toISOString() : undefined, reviewNote: o.reviewNote ?? undefined,
  createdAt: new Date(o.createdAt).toISOString(),
  paidAt: o.paidAt ? new Date(o.paidAt).toISOString() : undefined, paidBy: o.paidBy ?? undefined, loggedBy: o.loggedBy ?? undefined, loggedById: o.loggedById ?? undefined,
  workedMinutes: o.workedMinutes ?? undefined, before: o.before ?? undefined, after: o.after ?? undefined, gap: o.gap ?? undefined,
  branchManagerId: o.branchManagerId ?? undefined, branchManagerName: o.branchManagerName ?? undefined,
  managerOkBy: o.managerOkBy ?? undefined, managerOkAt: o.managerOkAt ? new Date(o.managerOkAt).toISOString() : undefined,
  offDay: o.offDay ?? undefined, holiday: o.holiday ?? undefined, place: o.place ?? undefined, placeOther: o.placeOther ?? undefined, shift: o.shift ?? undefined,
});

// ----- who approves first: the branch manager above the worker's manager -----
async function approvalPeople() {
  const staff = await AdminUserModel.find({ active: true }, { reportsTo: 1, role: 1, name: 1 }).lean();
  const people = staff.map((u) => ({ id: String(u._id), reportsTo: u.reportsTo, final: (PERMISSIONS[u.role as keyof typeof PERMISSIONS] as readonly string[]).includes('overtime:approve') }));
  return { people, name: new Map(staff.map((u) => [String(u._id), u.name])) };
}
/** Entries logged before the two-step approval existed have no branch manager yet: fill it in. */
async function backfillBranchManagers() {
  const old = await OvertimeModel.find({ status: 'pending', branchManagerId: { $exists: false } });
  if (!old.length) return;
  const { people, name } = await approvalPeople();
  for (const o of old) {
    const bm = branchManagerOf(o.managerId, people);
    if (bm) o.set({ branchManagerId: bm, branchManagerName: name.get(bm) });
    else o.set({ status: 'manager_ok', branchManagerId: '' });
    await o.save();
  }
}

// ----- working hours used to work out overtime -----
async function shiftSettings(): Promise<ShiftSettings> {
  const doc = await SettingModel.findOne({ key: 'shifts' }).lean();
  const parsed = ShiftSettingsInput.safeParse(doc?.value);
  return parsed.success ? parsed.data : DEFAULT_SHIFT_SETTINGS;
}
export { minutesBetween };

staffRouter.get('/admin/overtime/settings', requireAdmin, canSeeOvertime, async (_req, res) => {
  res.json(await shiftSettings());
});

/** Only the owner sets the working hours, the weekly day off and the public holidays. */
staffRouter.put('/admin/overtime/settings', requireAdmin, requirePerm('users:manage'), async (req, res) => {
  const body = parse(ShiftSettingsInput, req, res);
  if (!body) return;
  body.holidays.sort((a, b) => a.date.localeCompare(b.date));
  await SettingModel.updateOne({ key: 'shifts' }, { value: body }, { upsert: true });
  await audit(req, 'overtime.settings', 'setting', 'shifts', 'Updated working hours and days off for overtime');
  res.json(body);
});

/** Managers who can be put in charge of workers (everyone who can submit overtime). */
staffRouter.get('/admin/overtime/managers', requireAdmin, canSeeOvertime, async (_req, res) => {
  const roles = Object.entries(PERMISSIONS).filter(([, p]) => (p as readonly string[]).includes('overtime:submit')).map(([r]) => r);
  const users = await AdminUserModel.find({ role: { $in: roles }, active: true }, { name: 1, role: 1 }).sort({ name: 1 }).lean();
  const scope = await teamScope(_req);
  res.json({ items: users.filter((u) => !scope || scope.has(String(u._id))).map((u) => ({ id: String(u._id), name: u.name, role: u.role })) });
});

staffRouter.get('/admin/workers', requireAdmin, canSeeOvertime, async (req, res) => {
  // ?all=1: every active worker, so a branch manager can log hours for a crew that came from another branch
  const all = req.query.all === '1' && has(req, 'overtime:submit');
  const scope = all ? null : await teamScope(req);
  const filter = all ? { active: true } : scope ? { managerId: { $in: [...scope] } } : {};
  const list = await WorkerModel.find(filter).select('+passwordHash').sort({ active: -1, name: 1 }).lean();
  const names = await managerNames(list.map((w) => w.managerId));
  res.json({ items: list.map((w) => workerView(w, names)) });
});

/** Only the owner creates and edits workers (users:manage). */
staffRouter.post('/admin/workers', requireAdmin, requirePerm('users:manage'), async (req, res) => {
  const body = parse(WorkerInput, req, res);
  if (!body) return;
  try {
    const w = await WorkerModel.create({
      name: body.name, fullName: body.fullName, employeeNo: body.employeeNo, managerId: body.managerId, shift: body.shift, branch: body.branch, active: body.active, phone: body.phone,
      passwordHash: body.password ? await bcrypt.hash(body.password, 10) : undefined,
      passwordEnc: body.password ? sealPassword(body.password) : undefined,
      mustChangePassword: !!body.password,
      passwordChangedAt: body.password ? new Date() : undefined,
    });
    await audit(req, 'worker.create', 'worker', String(w._id), `Added worker ${w.name}`);
    res.status(201).json(workerView(w.toObject(), await managerNames([w.managerId])));
  } catch (e) {
    if ((e as { code?: number }).code === 11000) return res.status(409).json({ error: 'this mobile number is already used by another worker' });
    throw e;
  }
});

/** The owner, and only the owner, can look up a worker's password. Every look-up is logged. */
staffRouter.get('/admin/workers/:id/password', requireAdmin, async (req, res) => {
  if (req.admin!.role !== 'owner') return res.status(403).json({ error: 'owner only' });
  const w = await WorkerModel.findById(req.params.id).select('+passwordEnc name mustChangePassword passwordChangedAt').lean().catch(() => null);
  if (!w) return res.status(404).json({ error: 'not found' });
  await audit(req, 'worker.viewPassword', 'worker', req.params.id, `Viewed the password of worker ${w.name}`);
  const view: PasswordView = { password: openPassword(w.passwordEnc), ownChoice: !w.mustChangePassword && !!w.passwordChangedAt, changedAt: w.passwordChangedAt ? new Date(w.passwordChangedAt).toISOString() : null };
  res.json(view);
});

staffRouter.put('/admin/workers/:id', requireAdmin, requirePerm('users:manage'), async (req, res) => {
  const body = parse(WorkerInput, req, res);
  if (!body) return;
  const w = await WorkerModel.findById(req.params.id).select('+passwordHash').catch(() => null);
  if (!w) return res.status(404).json({ error: 'not found' });
  w.set({ name: body.name, fullName: body.fullName, employeeNo: body.employeeNo, active: body.active, managerId: body.managerId, shift: body.shift, branch: body.branch, phone: body.phone ?? undefined });
  if (body.password) w.set({ passwordHash: await bcrypt.hash(body.password, 10), passwordEnc: sealPassword(body.password), mustChangePassword: true, passwordChangedAt: new Date() });
  try {
    await w.save();
  } catch (e) {
    if ((e as { code?: number }).code === 11000) return res.status(409).json({ error: 'this mobile number is already used by another worker' });
    throw e;
  }
  // keep the overtime log readable: entries show the worker's current name and manager
  const mgrName = (await managerNames([w.managerId])).get(w.managerId);
  await OvertimeModel.updateMany({ workerId: String(w._id) }, { workerName: w.name, employeeNo: w.employeeNo ?? '', ...(mgrName ? { managerName: mgrName } : {}) });
  await audit(req, 'worker.update', 'worker', String(w._id), `Updated worker ${w.name}${body.password ? ' (new password)' : ''}`);
  res.json(workerView(w.toObject(), await managerNames([w.managerId])));
});

staffRouter.get('/admin/overtime', requireAdmin, canSeeOvertime, async (req, res) => {
  await backfillBranchManagers();
  const q: Record<string, unknown> = {};
  const scope = await teamScope(req);
  const pick = typeof req.query.manager === 'string' && req.query.manager ? req.query.manager : '';
  // a manager sees their teams' hours, plus hours they logged for crews from other branches
  if (scope) {
    if (pick && scope.has(pick)) q.managerId = pick;
    else q.$or = [{ managerId: { $in: [...scope] } }, { loggedById: req.admin!.id }];
  } else if (pick) q.managerId = pick;
  if (typeof req.query.status === 'string' && req.query.status) q.status = req.query.status;
  if (typeof req.query.worker === 'string' && req.query.worker) q.workerId = req.query.worker;
  const month = typeof req.query.month === 'string' && /^\d{4}-\d{2}$/.test(req.query.month) ? req.query.month : '';
  // payment filter for the accountant, within the chosen month
  const paid = req.query.paid === 'unpaid' || req.query.paid === 'paid' ? req.query.paid : '';
  if (paid === 'unpaid') Object.assign(q, { status: 'approved', paidAt: null });
  else if (paid === 'paid') Object.assign(q, { status: 'approved', paidAt: { $ne: null } });
  if (month) q.date = { $gte: `${month}-01`, $lte: `${month}-31` };
  const list = await OvertimeModel.find(q).sort({ date: -1, createdAt: -1 }).limit(1000).lean();
  res.json({ items: list.map(otView) });
});

/** Everything waiting for this person's approval, whatever the month: the branch manager's step or the final one. */
staffRouter.get('/admin/overtime/awaiting', requireAdmin, canSeeOvertime, async (req, res) => {
  await backfillBranchManagers();
  const or: Record<string, unknown>[] = [{ status: 'pending', branchManagerId: req.admin!.id }];
  if (has(req, 'overtime:approve')) or.push({ status: 'manager_ok' });
  const list = await OvertimeModel.find({ $or: or }).sort({ date: -1, createdAt: -1 }).limit(500).lean();
  res.json({ items: list.map(otView) });
});

staffRouter.post('/admin/overtime', requireAdmin, requirePerm('overtime:submit'), async (req, res) => {
  const body = parse(OvertimeInput, req, res);
  if (!body) return;
  // Any manager may log any active worker: crews travel between branches, and the manager where they
  // worked that day logs them. The entry stays in the worker's own team and names who logged it.
  const allowed = await WorkerModel.find({ _id: { $in: body.workerIds.filter((x) => /^[a-f0-9]{24}$/.test(x)) }, active: true }).lean();
  if (!allowed.length) return res.status(400).json({ error: 'no workers' });
  if (minutesBetween(body.from, body.to) > 18 * 60) return res.status(400).json({ error: 'more than 18 hours' });
  const settings = await shiftSettings();
  const off = dayOff(body.date, settings);

  // the same worker cannot be paid twice for the same time
  const prev = new Date(Date.parse(`${body.date}T00:00:00Z`) - 864e5).toISOString().slice(0, 10);
  const existing = await OvertimeModel.find({ workerId: { $in: allowed.map((w) => String(w._id)) }, date: { $in: [prev, body.date] }, status: { $ne: 'rejected' } }).lean();
  const clash = allowed.filter((w) => existing.some((o) => o.workerId === String(w._id) && o.from && o.to && stretchesOverlap(o as { date: string; from: string; to: string }, body)));
  if (clash.length) return res.status(409).json({ error: `already logged for this time: ${clash.map((w) => w.name).join(', ')}`, workers: clash.map((w) => w.name) });

  const rows = allowed.map((w) => {
    const shift = (w.shift ?? 'installation') as ShiftType;
    return { w, shift, split: splitOvertime(body.from, body.to, settings.shifts[shift], off.off) };
  });
  const none = rows.filter((r) => r.split.overtime <= 0);
  if (none.length === rows.length) return res.status(400).json({ error: 'no overtime in this time: it is all within normal working hours' });
  const names = await managerNames(allowed.map((w) => w.managerId));
  // two-step approval: the branch manager first, then Anas or the owner. A branch manager's own entries
  // (and the owner's warehouse workers, who have no branch manager) go straight to the final step.
  const { people, name: staffName } = await approvalPeople();
  const firstStep = (managerId: string) => {
    // the owner's own entries need nobody else's approval
    if (req.admin!.role === 'owner') {
      const now = new Date();
      return { status: 'approved' as const, managerOkBy: req.admin!.name, managerOkAt: now, reviewedBy: req.admin!.name, reviewedAt: now };
    }
    const bm = branchManagerOf(managerId, people);
    if (!bm) return { status: 'manager_ok' as const };
    const base = { branchManagerId: bm, branchManagerName: staffName.get(bm) };
    return bm === req.admin!.id
      ? { ...base, status: 'manager_ok' as const, managerOkBy: req.admin!.name, managerOkAt: new Date() }
      : { ...base, status: 'pending' as const };
  };
  const docs = await OvertimeModel.insertMany(
    rows.filter((r) => r.split.overtime > 0).map(({ w, shift, split }) => ({
      workerId: String(w._id), workerName: w.name, employeeNo: w.employeeNo, managerId: w.managerId, managerName: names.get(w.managerId) ?? req.admin!.name,
      date: body.date, from: body.from, to: body.to, minutes: split.overtime, workedMinutes: split.worked,
      before: split.before, after: split.after, gap: split.gap, offDay: split.offDay, holiday: off.holiday, shift, place: body.place, placeOther: body.place === 'other' ? body.placeOther : undefined,
      note: body.note, loggedBy: req.admin!.name, loggedById: req.admin!.id, ...firstStep(w.managerId),
    })),
  );
  await audit(req, 'overtime.submit', 'overtime', '', `${req.admin!.name} logged ${body.from}–${body.to} on ${body.date} at ${body.place === 'other' ? body.placeOther : WORK_PLACE_NAMES[body.place].en} for ${docs.map((d) => `${d.workerName} (${round2((d.minutes ?? 0) / 60)}h)`).join(', ')}`);
  res.status(201).json({ items: docs.map((d) => otView(d.toObject())), skipped: none.map((r) => r.w.name) });
});

/** For transparency, anyone — owner included — can remove only the entries they logged themselves, while still pending. */
staffRouter.delete('/admin/overtime/:id', requireAdmin, requirePerm('overtime:submit'), async (req, res) => {
  const o = await OvertimeModel.findById(req.params.id).catch(() => null);
  const check = removalCheck(o, req.admin!.id);
  if (!o || check === 'not_found') return res.status(404).json({ error: 'not found' });
  if (check === 'not_pending') return res.status(400).json({ error: 'only entries not yet approved can be removed' });
  await o.deleteOne();
  await audit(req, 'overtime.delete', 'overtime', String(o._id), `Removed ${o.workerName} ${o.date} ${o.from}–${o.to}`);
  res.json({ ok: true });
});

/**
 * Two steps, in order: the branch manager (Fikri, Mahmoud, Saad…) approves his teams' hours, then Anas or the
 * owner gives the final approval. Each entry is checked on its own; entries this person cannot act on are skipped.
 */
staffRouter.post('/admin/overtime/review', requireAdmin, async (req, res) => {
  if (!has(req, 'overtime:submit') && !has(req, 'overtime:approve')) return res.status(403).json({ error: 'forbidden' });
  const body = parse(OvertimeReviewInput, req, res);
  if (!body) return;
  const list = await OvertimeModel.find({ _id: { $in: body.ids.filter((x) => /^[a-f0-9]{24}$/.test(x)) } });
  const final = has(req, 'overtime:approve');
  let updated = 0;
  for (const o of list) {
    const step = reviewStep(o, req.admin!.id, final);
    if (!step) continue;
    if (body.status === 'rejected') o.set({ status: 'rejected', reviewedBy: req.admin!.name, reviewedAt: new Date(), reviewNote: body.note });
    else if (step === 'manager') o.set({ status: 'manager_ok', managerOkBy: req.admin!.name, managerOkAt: new Date(), ...(body.note ? { reviewNote: body.note } : {}) });
    else o.set({ status: 'approved', reviewedBy: req.admin!.name, reviewedAt: new Date(), ...(body.note ? { reviewNote: body.note } : {}) });
    await o.save();
    updated++;
  }
  const what = body.status === 'rejected' ? 'Rejected' : final ? 'Approved' : 'Approved (branch manager)';
  await audit(req, `overtime.${body.status}`, 'overtime', '', `${what} ${updated} overtime entr${updated === 1 ? 'y' : 'ies'}`);
  res.json({ updated, skipped: list.length - updated });
});

/** Accountant: mark approved hours as paid. */
staffRouter.post('/admin/overtime/pay', requireAdmin, requirePerm('overtime:pay'), async (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.filter((x: unknown) => typeof x === 'string' && /^[a-f0-9]{24}$/.test(x)).slice(0, 500) : [];
  if (!ids.length) return res.status(400).json({ error: 'nothing selected' });
  const r = await OvertimeModel.updateMany({ _id: { $in: ids }, status: 'approved', paidAt: null }, { paidAt: new Date(), paidBy: req.admin!.name });
  await audit(req, 'overtime.paid', 'overtime', '', `Marked ${r.modifiedCount} approved overtime entr${r.modifiedCount === 1 ? 'y' : 'ies'} as paid`);
  res.json({ updated: r.modifiedCount });
});

/** One month as Excel: every entry plus a totals sheet per worker. */
staffRouter.get('/admin/overtime/export', requireAdmin, canSeeOvertime, async (req, res) => {
  const month = typeof req.query.month === 'string' && /^\d{4}-\d{2}$/.test(req.query.month) ? req.query.month : riyadhDay(new Date()).slice(0, 7);
  const scope = await teamScope(req);
  const q: Record<string, unknown> = { date: { $gte: `${month}-01`, $lte: `${month}-31` }, status: { $ne: 'rejected' } };
  if (scope) q.managerId = { $in: [...scope] };
  const list = await OvertimeModel.find(q).sort({ workerName: 1, date: 1 }).lean();
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  const head = (ws: import('exceljs').Worksheet) => {
    ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2B241D' } };
  };
  const sum = wb.addWorksheet('المجموع | Totals', { views: [{ rightToLeft: true, state: 'frozen', ySplit: 1 }] });
  sum.columns = [
    { header: 'العامل | Worker', key: 'w', width: 22 }, { header: 'رقم الإقامة | Iqama no.', key: 'no', width: 14 },
    { header: 'المسؤول | Manager', key: 'm', width: 18 }, { header: 'ساعات معتمدة | Approved h', key: 'a', width: 18 },
    { header: 'بانتظار الموافقة | Pending h', key: 'p', width: 18 }, { header: 'مدفوع | Paid h', key: 'paid', width: 14 },
  ];
  head(sum);
  const by = new Map<string, { w: string; no: string; m: string; a: number; p: number; paid: number }>();
  for (const o of list) {
    const e = by.get(o.workerId) ?? { w: o.workerName ?? '', no: o.employeeNo ?? '', m: o.managerName ?? '', a: 0, p: 0, paid: 0 };
    const h = (o.minutes ?? 0) / 60;
    if (o.status === 'approved') e.a += h; else e.p += h;
    if (o.paidAt) e.paid += h;
    by.set(o.workerId, e);
  }
  for (const e of by.values()) sum.addRow({ ...e, a: round2(e.a), p: round2(e.p), paid: round2(e.paid) });
  const det = wb.addWorksheet('التفاصيل | Entries', { views: [{ rightToLeft: true, state: 'frozen', ySplit: 1 }] });
  det.columns = [
    { header: 'التاريخ | Date', key: 'd', width: 14 }, { header: 'العامل | Worker', key: 'w', width: 22 }, { header: 'من | From', key: 'f', width: 14 },
    { header: 'إلى | To', key: 't', width: 14 }, { header: 'ساعات العمل | Worked h', key: 'wk', width: 14 }, { header: 'الإضافي | Overtime h', key: 'h', width: 14 },
    { header: 'نوع اليوم | Day', key: 'day', width: 16 }, { header: 'مكان العمل | Place', key: 'pl', width: 18 }, { header: 'الحالة | Status', key: 's', width: 14 },
    { header: 'سجّلها | Logged by', key: 'lb', width: 16 }, { header: 'اعتمد | Approved by', key: 'by', width: 16 }, { header: 'مدفوع | Paid', key: 'paid', width: 14 }, { header: 'ملاحظة | Note', key: 'n', width: 30 },
  ];
  head(det);
  for (const o of list) det.addRow({
    d: o.date, w: o.workerName, f: ar12(o.from), t: ar12(o.to), lb: o.loggedBy ?? '', h: round2((o.minutes ?? 0) / 60), s: o.status === 'approved' ? 'معتمد' : o.status === 'manager_ok' ? `وافق ${o.managerOkBy ?? 'المدير'} — بانتظار الاعتماد` : `بانتظار ${o.branchManagerName ?? 'المدير'}`,
    wk: o.workedMinutes ? round2(o.workedMinutes / 60) : '', day: o.holiday ? `عطلة: ${o.holiday}` : o.offDay ? 'يوم عطلة' : 'يوم عمل',
    pl: o.place === 'other' ? o.placeOther ?? '' : o.place && o.place in WORK_PLACE_NAMES ? WORK_PLACE_NAMES[o.place as WorkPlace].ar : '',
    by: o.reviewedBy ?? '', paid: o.paidAt ? riyadhDay(new Date(o.paidAt)) : '', n: o.note ?? '',
  });
  await audit(req, 'overtime.export', 'overtime', '', `Exported overtime for ${month}`);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="overtime-${month}.xlsx"`);
  res.send(Buffer.from(await wb.xlsx.writeBuffer()));
});

// ======================= worker sign-in: see your own overtime =======================
const WORKER_COOKIE = 'ld_worker';
function readWorker(req: Request): string | null {
  const token = req.cookies?.[WORKER_COOKIE];
  if (!token) return null;
  try {
    const p = jwt.verify(token, storeConfig.jwtSecret) as { sub: string; kind?: string };
    return p.kind === 'worker' ? p.sub : null;
  } catch {
    return null;
  }
}

staffRouter.post('/worker/login', loginLimiter, async (req, res) => {
  const body = parse(WorkerLoginInput, req, res);
  if (!body) return;
  const w = await WorkerModel.findOne({ phone: body.phone, active: true }).select('+passwordHash');
  const ok = w?.passwordHash && (await bcrypt.compare(body.password, w.passwordHash));
  if (!ok) return res.status(401).json({ error: 'wrong mobile number or password' });
  resetLimiter(req);
  const token = jwt.sign({ sub: String(w!._id), kind: 'worker' }, storeConfig.jwtSecret, { expiresIn: '60d' });
  res.cookie(WORKER_COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: storeConfig.isProd, maxAge: 60 * 864e5, path: '/' });
  res.json({ name: w!.name });
});

staffRouter.post('/worker/logout', (_req, res) => {
  res.clearCookie(WORKER_COOKIE, { path: '/' });
  res.json({ ok: true });
});

staffRouter.get('/worker/me', async (req, res) => {
  const id = readWorker(req);
  const w = id ? await WorkerModel.findOne({ _id: id, active: true }).lean().catch(() => null) : null;
  if (!w) return res.status(401).json({ error: 'not signed in' });
  const month = typeof req.query.month === 'string' && /^\d{4}-\d{2}$/.test(req.query.month) ? req.query.month : riyadhDay(new Date()).slice(0, 7);
  const items = await OvertimeModel.find({ workerId: String(w._id), date: { $gte: `${month}-01`, $lte: `${month}-31` } }).sort({ date: -1 }).lean();
  res.json({ name: w.name, employeeNo: w.employeeNo ?? '', month, items: items.map(otView), mustChangePassword: !!w.mustChangePassword });
});

/** A worker changes their own password (and must, after the owner set it). */
staffRouter.post('/worker/password', loginLimiter, async (req, res) => {
  const id = readWorker(req);
  const w = id ? await WorkerModel.findOne({ _id: id, active: true }).select('+passwordHash').catch(() => null) : null;
  if (!w) return res.status(401).json({ error: 'not signed in' });
  const body = parse(WorkerChangePasswordInput, req, res);
  if (!body) return;
  if (!w.passwordHash || !(await bcrypt.compare(body.current, w.passwordHash))) return res.status(400).json({ error: 'current password is wrong' });
  if (body.current === body.next) return res.status(400).json({ error: 'choose a different password' });
  resetLimiter(req);
  w.set({ passwordHash: await bcrypt.hash(body.next, 10), passwordEnc: sealPassword(body.next), mustChangePassword: false, passwordChangedAt: new Date() });
  await w.save();
  res.json({ ok: true });
});

/** A team member who is also on a crew (the same mobile number on both) sees their own hours in the admin panel,
 *  so they need no separate worker sign-in. */
staffRouter.get('/admin/overtime/mine', requireAdmin, async (req, res) => {
  const u = await AdminUserModel.findById(req.admin!.id).lean().catch(() => null);
  const w = u?.phone ? await WorkerModel.findOne({ phone: u.phone, active: true }).lean() : null;
  if (!w) return res.json({ linked: false });
  const month = typeof req.query.month === 'string' && /^\d{4}-\d{2}$/.test(req.query.month) ? req.query.month : riyadhDay(new Date()).slice(0, 7);
  const items = await OvertimeModel.find({ workerId: String(w._id), date: { $gte: `${month}-01`, $lte: `${month}-31` } }).sort({ date: -1 }).lean();
  res.json({ linked: true, name: w.name, employeeNo: w.employeeNo ?? '', month, items: items.map(otView) });
});

// ======================= sales dashboard =======================
/** 24h "HH:mm" → "6:00 م" style for the Excel sheet (staff read Arabic). */
const ar12 = (hhmm?: string | null) => {
  if (!hhmm) return '';
  const h = Number(hhmm.slice(0, 2)), m = hhmm.slice(3, 5);
  return `${h % 12 || 12}:${m} ${h < 12 ? 'صباحاً' : 'مساءً'}`;
};
const riyadhDay = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh' }).format(d); // YYYY-MM-DD

staffRouter.get('/admin/dashboard', requireAdmin, requirePerm('dashboard:read'), async (req, res) => {
  const now = new Date();
  const key = (['7', '30', '90', 'year'] as const).find((k) => k === req.query.period) ?? '30';
  const today = riyadhDay(now);
  const yesterday = riyadhDay(new Date(now.getTime() - 864e5));
  const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
  const between = (a: string, b: string) => Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 864e5);
  // the period on screen and the one just before it: 7 or 30 days by day, 3 months (13 weeks) by week, this year by month
  const bucket: DashboardView['period']['bucket'] = key === 'year' ? 'month' : key === '90' ? 'week' : 'day';
  const len = key === '7' ? 7 : key === '30' ? 30 : 91;
  const year = Number(today.slice(0, 4));
  const from = key === 'year' ? `${year}-01-01` : addDays(today, -(len - 1));
  const prevFrom = key === 'year' ? `${year - 1}-01-01` : addDays(from, -len);
  const prevTo = key === 'year' ? `${year - 1}${today.slice(4)}` : addDays(from, -1); // last year up to the same day
  const all = await OrderModel.find({ createdAt: { $gte: new Date(`${prevFrom}T00:00:00+03:00`) } }).sort({ createdAt: -1 }).lean();
  const sum = (list: typeof all) => {
    const revenue = round2(list.reduce((s, o) => s + (o.total ?? 0), 0));
    const vat = round2(list.reduce((s, o) => s + (o.vat ?? 0), 0));
    return { orders: list.length, revenue, vat, net: round2(revenue - vat) };
  };
  const dayOf = (o: { createdAt?: Date }) => riyadhDay(new Date(o.createdAt!));
  const sold = all.filter((o) => o.status !== 'cancelled');
  const live = sold.filter((o) => dayOf(o) >= from); // this period
  const before = sold.filter((o) => dayOf(o) >= prevFrom && dayOf(o) <= prevTo);
  const p = sum(live);
  const prev = sum(before);
  const t = sum(sold.filter((o) => dayOf(o) === today));
  const y = sum(sold.filter((o) => dayOf(o) === yesterday));

  // one point per day, week or month; `prev` is the same point in the period before
  const months = Number(today.slice(5, 7));
  const count = bucket === 'month' ? months : bucket === 'week' ? 13 : len;
  const series: DashboardView['series'] = Array.from({ length: count }, (_, i) => ({
    start: bucket === 'month' ? `${year}-${String(i + 1).padStart(2, '0')}-01` : addDays(from, bucket === 'week' ? i * 7 : i),
    revenue: 0, orders: 0, prev: 0,
  }));
  const indexOf = (day: string, start: string) => {
    if (bucket === 'month') return Number(day.slice(5, 7)) - 1 + 0;
    const n = between(day, start);
    return bucket === 'week' ? Math.floor(n / 7) : n;
  };
  for (const o of live) {
    const s2 = series[indexOf(dayOf(o), from)];
    if (s2) { s2.revenue = round2(s2.revenue + (o.total ?? 0)); s2.orders++; }
  }
  for (const o of before) {
    const s2 = series[indexOf(dayOf(o), prevFrom)];
    if (s2) s2.prev = round2(s2.prev + (o.total ?? 0));
  }

  const top = new Map<string, { sku: string; name: { en: string; ar: string }; qty: number; revenue: number }>();
  const branch = new Map<string, { key: string; orders: number; revenue: number }>();
  const city = new Map<string, { city: string; orders: number; revenue: number }>();
  for (const o of live) {
    for (const l of o.lines ?? []) {
      const k = l.sku ?? '';
      const e = top.get(k) ?? { sku: k, name: { en: l.name?.en ?? k, ar: l.name?.ar ?? k }, qty: 0, revenue: 0 };
      e.qty += l.qty ?? 0;
      e.revenue = round2(e.revenue + (l.lineTotal ?? 0));
      top.set(k, e);
    }
    const bk = o.servedBy ?? (o.fulfilment === 'pickup' ? o.showroom ?? '' : 'arranged');
    const b = branch.get(bk) ?? { key: bk || 'arranged', orders: 0, revenue: 0 };
    b.orders++; b.revenue = round2(b.revenue + (o.total ?? 0)); branch.set(bk, b);
    // a known delivery city is grouped by its key (shown in the reader's language); another city by its typed name
    const cityKey = o.address?.cityKey;
    const ck = o.fulfilment === 'pickup' ? `pickup:${o.showroom ?? ''}` : cityKey && cityKey !== 'other' ? `city:${cityKey}` : o.address?.city || '—';
    const c = city.get(ck) ?? { city: ck, orders: 0, revenue: 0 };
    c.orders++; c.revenue = round2(c.revenue + (o.total ?? 0)); city.set(ck, c);
  }

  const statusCounts = await OrderModel.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]);
  const byStatus = Object.fromEntries(statusCounts.map((c) => [c._id, c.n])) as Record<string, number>;
  const view: DashboardView = {
    today: t,
    yesterday: { orders: y.orders, revenue: y.revenue },
    period: { key, bucket, from, ...p, avg: p.orders ? round2(p.revenue / p.orders) : 0 },
    previous: { orders: prev.orders, revenue: prev.revenue },
    series,
    // orders as they stand now (not limited to the period)
    statusNow: {
      new: byStatus.new ?? 0,
      inProgress: (byStatus.confirmed ?? 0) + (byStatus.preparing ?? 0) + (byStatus.out_for_delivery ?? 0),
      ready: byStatus.ready_for_pickup ?? 0,
      completed: live.filter((o) => o.status === 'completed').length,
    },
    topProducts: [...top.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 6),
    byBranch: [...branch.values()].filter((b) => b.key in SHOWROOMS || b.key === 'arranged').sort((a, b) => b.revenue - a.revenue),
    byCity: [...city.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 8),
    recent: (await OrderModel.find().sort({ createdAt: -1 }).limit(6).lean()).map((o) => toView({ toObject: () => o })),
  };
  res.json(view);
});
