import { Router, type Request, type Response } from 'express';
import { ZodError, type ZodTypeAny } from 'zod';
import { CustomerModel, OrderModel } from '../models.js';
import { OtpRequestInput, OtpVerifyInput, ProfileInput, type CustomerMe } from '../schemas.js';
import { checkOtp, issueOtp, otpDemo } from '../otp.js';
import { clearCustomerSession, issueCustomerSession, requireCustomer } from '../auth.js';
import { toView } from './orders.js';

export const accountRouter = Router();

function parse<S extends ZodTypeAny>(schema: S, req: Request, res: Response): S['_output'] | undefined {
  try {
    return schema.parse(req.body);
  } catch (e) {
    if (e instanceof ZodError) res.status(400).json({ error: 'invalid input', issues: e.flatten() });
    else throw e;
  }
}

/** At most 10 code requests per IP per hour (each phone is also limited to one per minute in otp.ts). */
const hits = new Map<string, number[]>();
function otpLimiter(req: Request, res: Response, next: () => void) {
  const key = req.ip ?? 'unknown';
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < 60 * 60 * 1000);
  if (recent.length >= 10) return res.status(429).json({ error: 'too_many' });
  recent.push(now);
  hits.set(key, recent);
  next();
}

const me = (c: { phone: string; name?: string | null; email?: string | null }): CustomerMe => ({ phone: c.phone, name: c.name ?? '', email: c.email ?? '' });

accountRouter.post('/auth/otp/request', otpLimiter, async (req, res) => {
  const body = parse(OtpRequestInput, req, res);
  if (!body) return;
  const r = await issueOtp(body.phone);
  if (!r.ok) return res.status(r.reason === 'wait' ? 429 : 503).json({ error: r.reason, retryIn: r.retryIn });
  res.json({ phone: body.phone, demo: otpDemo, demoCode: r.demoCode, resendIn: r.resendIn });
});

accountRouter.post('/auth/otp/verify', async (req, res) => {
  const body = parse(OtpVerifyInput, req, res);
  if (!body) return;
  const result = await checkOtp(body.phone, body.code);
  if (result !== 'ok') return res.status(result === 'wrong' ? 400 : 410).json({ error: result });
  const c = await CustomerModel.findOneAndUpdate(
    { phone: body.phone },
    { $set: { lastLoginAt: new Date() }, $setOnInsert: { phone: body.phone } },
    { upsert: true, new: true },
  );
  // a first-time customer who already ordered as a guest: take name/email from their latest order
  if (!c.name) {
    const last = await OrderModel.findOne({ 'customer.phone': body.phone }).sort({ createdAt: -1 });
    if (last?.customer?.name) {
      c.name = last.customer.name;
      c.email = last.customer.email ?? '';
      await c.save();
    }
  }
  issueCustomerSession(res, { id: String(c._id), phone: c.phone });
  res.json(me(c));
});

accountRouter.post('/auth/logout', (_req, res) => {
  clearCustomerSession(res);
  res.json({ ok: true });
});

accountRouter.get('/auth/me', requireCustomer, async (req, res) => {
  const c = await CustomerModel.findById(req.customer!.id);
  if (!c) {
    clearCustomerSession(res);
    return res.status(401).json({ error: 'not signed in' });
  }
  res.json(me(c));
});

accountRouter.patch('/auth/me', requireCustomer, async (req, res) => {
  const body = parse(ProfileInput, req, res);
  if (!body) return;
  const c = await CustomerModel.findByIdAndUpdate(req.customer!.id, { name: body.name, email: body.email ?? '' }, { new: true });
  if (!c) return res.status(401).json({ error: 'not signed in' });
  res.json(me(c));
});

/** Every order placed with this mobile number — including ones placed before the customer signed in. */
accountRouter.get('/my/orders', requireCustomer, async (req, res) => {
  const list = await OrderModel.find({ 'customer.phone': req.customer!.phone }).sort({ createdAt: -1 }).limit(100);
  res.json({ items: list.map((o) => toView(o)) });
});

accountRouter.get('/my/orders/:number', requireCustomer, async (req, res) => {
  const o = await OrderModel.findOne({ number: req.params.number, 'customer.phone': req.customer!.phone });
  if (!o) return res.status(404).json({ error: 'not found' });
  res.json(toView(o));
});
