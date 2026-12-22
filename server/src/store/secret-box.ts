/**
 * Keeps a readable copy of a password so the OWNER can look it up later (the owner asked for this).
 * Sign-in never uses it: that still goes through the bcrypt hash. The copy is AES-256-GCM encrypted
 * with PASSWORD_VIEW_KEY (64 hex characters) from the server's .env, which never leaves the server.
 * Without the key nothing is kept and the owner sees «not available».
 */
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import './env.js';

const key = () => {
  const raw = process.env.PASSWORD_VIEW_KEY ?? '';
  return /^[0-9a-f]{64}$/i.test(raw) ? Buffer.from(raw, 'hex') : null;
};

export function sealPassword(plain: string): string | undefined {
  const k = key();
  if (!k) return undefined;
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', k, iv);
  const enc = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return ['v1', iv.toString('base64'), c.getAuthTag().toString('base64'), enc.toString('base64')].join(':');
}

export function openPassword(sealed?: string | null): string | null {
  const k = key();
  if (!k || !sealed) return null;
  try {
    const [v, iv, tag, enc] = sealed.split(':');
    if (v !== 'v1') return null;
    const d = createDecipheriv('aes-256-gcm', k, Buffer.from(iv, 'base64'));
    d.setAuthTag(Buffer.from(tag, 'base64'));
    return Buffer.concat([d.update(Buffer.from(enc, 'base64')), d.final()]).toString('utf8');
  } catch {
    return null;
  }
}
