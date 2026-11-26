import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { storeConfig } from './env.js';
import { AdminUserModel } from './models.js';
import { can, type Permission, type Role } from './schemas.js';

export const COOKIE = 'ld_admin';
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export interface AdminPrincipal {
  id: string;
  name: string;
  email: string;
  role: Role;
}

declare module 'express-serve-static-core' {
  interface Request {
    admin?: AdminPrincipal;
  }
}

export function issueSession(res: Response, admin: AdminPrincipal) {
  const token = jwt.sign({ sub: admin.id }, storeConfig.jwtSecret, { expiresIn: '7d' });
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: storeConfig.isProd,
    maxAge: MAX_AGE_MS,
    path: '/',
  });
}

export function clearSession(res: Response) {
  res.clearCookie(COOKIE, { path: '/' });
}

/** Loads the admin from the session cookie on every request — a disabled account loses access immediately. */
export async function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const token = req.cookies?.[COOKIE];
  if (!token) return res.status(401).json({ error: 'not signed in' });
  try {
    const { sub } = jwt.verify(token, storeConfig.jwtSecret) as { sub: string };
    const user = await AdminUserModel.findById(sub).lean();
    if (!user || !user.active) return res.status(401).json({ error: 'account disabled' });
    req.admin = { id: String(user._id), name: user.name, email: user.email, role: user.role as Role };
    next();
  } catch {
    clearSession(res);
    res.status(401).json({ error: 'session expired' });
  }
}

export const requirePerm = (perm: Permission) => (req: Request, res: Response, next: NextFunction) => {
  if (!req.admin || !can(req.admin.role, perm)) return res.status(403).json({ error: 'not allowed' });
  next();
};

/** Tiny in-memory limiter for the login route: 5 attempts per IP per 10 minutes. */
const attempts = new Map<string, { n: number; until: number }>();
export function loginLimiter(req: Request, res: Response, next: NextFunction) {
  const key = req.ip ?? 'unknown';
  const now = Date.now();
  const a = attempts.get(key);
  if (a && a.until > now && a.n >= 5) {
    return res.status(429).json({ error: 'too many attempts, try again in a few minutes' });
  }
  if (!a || a.until <= now) attempts.set(key, { n: 1, until: now + 10 * 60 * 1000 });
  else a.n++;
  next();
}
export const resetLimiter = (req: Request) => attempts.delete(req.ip ?? 'unknown');
