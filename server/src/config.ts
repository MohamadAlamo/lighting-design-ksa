import { config as loadEnv } from 'dotenv';
import { randomBytes } from 'node:crypto';
import { dirname, isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** dist/ when built, src/ in dev — the app folder either way. */
const appDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * Load .env by absolute path. `import 'dotenv/config'` reads it relative to the
 * working directory, which under IIS is not the app folder — the API would then
 * start with no config at all and die on the first need() call.
 * Checked next to the app first, then one level up (dist/ builds keep .env in
 * the deploy root beside package.json).
 */
loadEnv({ path: resolve(appDir, '.env') });
loadEnv({ path: resolve(appDir, '..', '.env') });

const isProd = process.env.NODE_ENV === 'production';

function storePath(): string {
  const fromEnv = process.env.TOKEN_STORE;
  if (fromEnv) return isAbsolute(fromEnv) ? fromEnv : resolve(appDir, fromEnv);
  return resolve(appDir, 'data', 'tokens.json');
}

function need(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing env var: ${name}`);
  return value;
}

/**
 * Telegram + install-form settings. Required in production. In development
 * they may be left empty so the store can run without the bot: the install
 * form then fails at delivery, and the two secrets get a random throwaway
 * value so nobody can mint links or post fake webhook updates.
 */
const missingTelegram: string[] = [];
function telegram(name: string, secret = false): string {
  const value = process.env[name];
  if (value && value !== 'change-me-to-a-long-random-string') return value;
  if (isProd) throw new Error(`Missing env var: ${name}`);
  missingTelegram.push(name);
  return secret ? randomBytes(24).toString('hex') : '';
}

export const config = {
  botToken: telegram('BOT_TOKEN'),
  installChatId: telegram('INSTALL_CHAT_ID'),
  adminSecret: telegram('ADMIN_SECRET', true),
  publicOrigin: process.env.PUBLIC_ORIGIN ?? 'http://localhost:5173',
  redirectUrl: process.env.REDIRECT_URL ?? 'https://lightingdesign-ksa.com/',
  port: Number(process.env.PORT ?? 8080),
  tokenStore: storePath(),
  /**
   * Shared with Telegram via setWebhook; it echoes it back in the
   * X-Telegram-Bot-Api-Secret-Token header. Without it the webhook URL is the
   * only thing stopping anyone from posting fake updates, so it is required.
   */
  webhookSecret: telegram('TELEGRAM_WEBHOOK_SECRET', true),
  maxFileBytes: 20 * 1024 * 1024,
} as const;

if (missingTelegram.length) {
  console.warn(`⚠ Telegram not configured (${missingTelegram.join(', ')}). The store works; the install form cannot deliver until these are set in server/.env.`);
}

export { need };
export const telegramApi = `https://api.telegram.org/bot${config.botToken}`;
