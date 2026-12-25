import { config as loadEnv } from 'dotenv';
import { dirname, isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** server/ — two levels up from src/store (or dist/store when built). */
const appDir = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

// Load .env by absolute path, independently of the Telegram config, so the
// seed and admin scripts run without the bot settings filled in.
loadEnv({ path: resolve(appDir, '.env') });
loadEnv({ path: resolve(appDir, '..', '.env') });

function need(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing env var: ${name}`);
  return value;
}

const uploadsFromEnv = process.env.UPLOAD_DIR;

export const storeConfig = {
  appDir,
  mongoUri: process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/lighting-design',
  jwtSecret: need('JWT_SECRET'),
  uploadDir: uploadsFromEnv ? (isAbsolute(uploadsFromEnv) ? uploadsFromEnv : resolve(appDir, uploadsFromEnv)) : resolve(appDir, 'uploads'),
  // client designs live outside the public uploads folder: they are only served through their own links
  designDir: process.env.DESIGN_DIR ? resolve(appDir, process.env.DESIGN_DIR) : resolve(uploadsFromEnv ? (isAbsolute(uploadsFromEnv) ? uploadsFromEnv : resolve(appDir, uploadsFromEnv)) : resolve(appDir, 'uploads'), '..', 'client-designs'),
  isProd: process.env.NODE_ENV === 'production',
  maxImageBytes: 8 * 1024 * 1024,
} as const;
