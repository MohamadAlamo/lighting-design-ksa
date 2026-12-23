/**
 * One-time codes for customer sign-in.
 *
 * SMS is NOT connected yet. Until an SMS provider is added (see sendSms below),
 * the store runs in demo mode: the code is printed in the server log and, when
 * OTP_DEMO is on, returned to the browser so it can be shown on screen.
 * OTP_DEMO defaults to on during development and must be set explicitly in
 * production — never leave it on once real customers can sign in.
 */
import { createHash, randomInt, timingSafeEqual } from 'node:crypto';
import { OtpModel } from './models.js';
import { storeConfig } from './env.js';

export const OTP_TTL_MS = 5 * 60 * 1000;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_RESEND_MS = 60 * 1000;

export const otpDemo = process.env.OTP_DEMO ? process.env.OTP_DEMO === 'true' : !storeConfig.isProd;
const smsReady = false; // flip when sendSms talks to a real provider
/**
 * TEMPORARY, until the SMS provider is connected: every customer signs in with this same code
 * (OTP_FIXED_CODE in .env, 4–6 digits). Nothing is sent and the code is never shown on screen.
 * Anyone who knows it can sign in as any mobile number, so remove it once SMS works.
 */
const fixedCode = /^\d{4,6}$/.test(process.env.OTP_FIXED_CODE ?? '') ? process.env.OTP_FIXED_CODE! : null;

const hash = (phone: string, code: string) => createHash('sha256').update(`${storeConfig.jwtSecret}:${phone}:${code}`).digest('hex');

async function sendSms(phone: string, text: string) {
  // TODO: connect an SMS provider (e.g. Unifonic, Taqnyat, Msegat) here.
  console.log(`[otp demo] SMS to ${phone}: ${text}`);
}

export type OtpIssue = { ok: true; demoCode?: string; resendIn: number } | { ok: false; reason: 'wait' | 'unavailable'; retryIn?: number };

export async function issueOtp(phone: string): Promise<OtpIssue> {
  if (!smsReady && !otpDemo && !fixedCode) return { ok: false, reason: 'unavailable' };
  const last = await OtpModel.findOne({ phone }).sort({ expiresAt: -1 });
  if (last) {
    const sentAt = last.expiresAt.getTime() - OTP_TTL_MS;
    const wait = sentAt + OTP_RESEND_MS - Date.now();
    if (wait > 0) return { ok: false, reason: 'wait', retryIn: Math.ceil(wait / 1000) };
  }
  const code = fixedCode ?? String(randomInt(0, 1_000_000)).padStart(6, '0');
  await OtpModel.deleteMany({ phone });
  await OtpModel.create({ phone, codeHash: hash(phone, code), expiresAt: new Date(Date.now() + OTP_TTL_MS) });
  if (fixedCode) return { ok: true, resendIn: OTP_RESEND_MS / 1000 };
  await sendSms(phone, `Lighting Design: your code is ${code}`);
  return { ok: true, demoCode: otpDemo ? code : undefined, resendIn: OTP_RESEND_MS / 1000 };
}

export async function checkOtp(phone: string, code: string): Promise<'ok' | 'wrong' | 'expired' | 'locked'> {
  const otp = await OtpModel.findOne({ phone, expiresAt: { $gt: new Date() } });
  if (!otp) return 'expired';
  if (otp.attempts >= OTP_MAX_ATTEMPTS) return 'locked';
  const a = Buffer.from(otp.codeHash);
  const b = Buffer.from(hash(phone, code));
  if (a.length === b.length && timingSafeEqual(a, b)) {
    await otp.deleteOne();
    return 'ok';
  }
  otp.attempts += 1;
  await otp.save();
  return otp.attempts >= OTP_MAX_ATTEMPTS ? 'locked' : 'wrong';
}
