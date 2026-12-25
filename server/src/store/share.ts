/**
 * Link previews for product pages. WhatsApp and other apps read a page's meta tags without running
 * JavaScript, so nginx sends /shop/<slug> here: the same index.html, with the piece's name and photo in its tags.
 * If this server is down nginx falls back to the plain page, so the shop never depends on it.
 */
import { Router } from 'express';
import { readFile, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { config } from '../config.js';
import { ClientDesignModel, ProductModel } from './models.js';
import { storeConfig } from './env.js';

export const shareRouter = Router();
const indexFile = resolve(storeConfig.appDir, '..', 'react-app', 'dist', 'index.html');

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export interface ShareMeta { title: string; description: string; url: string; image?: string; lang: 'en' | 'ar'; type?: 'product' | 'website'; hidden?: boolean }

/** Puts the piece's tags into index.html, replacing the general title and description. */
export function withMeta(html: string, m: ShareMeta): string {
  const tag = (p: string, v: string) => `<meta property="${p}" content="${esc(v)}" />`;
  const tags = [
    m.hidden ? '<meta name="robots" content="noindex" />' : '', // a client's private link stays out of Google
    tag('og:type', m.type ?? 'product'),
    tag('og:site_name', 'Lighting Design'),
    tag('og:locale', m.lang === 'ar' ? 'ar_SA' : 'en_US'),
    tag('og:title', m.title),
    m.description ? tag('og:description', m.description) : '',
    tag('og:url', m.url),
    m.image ? tag('og:image', m.image) : '',
    m.image ? '<meta name="twitter:card" content="summary_large_image" />' : '',
  ].filter(Boolean).join('\n    ');
  // replacer functions: a "$" in a product's name must stay a "$"
  return html
    .replace(/<title>[^<]*<\/title>/, () => `<title>${esc(m.title)} | Lighting Design</title>`)
    .replace(/<meta name="description"[^>]*>/, (d) => (m.description ? `<meta name="description" content="${esc(m.description)}" />` : d))
    .replace('</head>', () => `  ${tags}\n  </head>`);
}

shareRouter.get('/shop/:slug', async (req, res, next) => {
  let html: string;
  try {
    html = await readFile(indexFile, 'utf8');
  } catch {
    return next(); // 404: nginx serves the plain page
  }
  res.setHeader('Cache-Control', 'no-cache');
  const { slug } = req.params;
  const p = /^[a-z0-9-]{2,80}$/.test(slug) ? await ProductModel.findOne({ slug, published: true }).lean() : null;
  if (!p) return res.type('html').send(html);
  const lang = req.query.lang === 'ar' ? 'ar' : 'en';
  const say = (b?: { en?: string | null; ar?: string | null } | null) => (lang === 'ar' ? b?.ar || b?.en : b?.en || b?.ar) || '';
  const n = Number(req.query.v);
  const variant = p.variants[Number.isInteger(n) && n > 0 && n <= p.variants.length ? n - 1 : 0];
  const photo = variant?.images?.[0] ?? p.images?.[0];
  const origin = config.publicOrigin.replace(/\/$/, '');
  res.type('html').send(withMeta(html, {
    title: say(p.name),
    description: say(p.description).slice(0, 200),
    url: `${origin}/shop/${slug}`,
    image: photo ? `${origin}/api/share-image/${encodeURIComponent(photo.split('/').pop()!)}` : undefined,
    lang,
  }));
});

/** A client's 3D design link (/d/<token>): its name in the WhatsApp card, never the client's. */
shareRouter.get('/d/:token', async (req, res, next) => {
  let html: string;
  try {
    html = await readFile(indexFile, 'utf8');
  } catch {
    return next();
  }
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('X-Robots-Tag', 'noindex');
  const { token } = req.params;
  const d = /^[a-z0-9]{14}$/.test(token) ? await ClientDesignModel.findOne({ token, active: true }).lean() : null;
  if (!d) return res.type('html').send(html);
  const origin = config.publicOrigin.replace(/\/$/, '');
  const ar = d.lang !== 'en';
  res.type('html').send(withMeta(html, {
    title: d.name,
    description: ar ? 'تصميم ثلاثي الأبعاد من لايتنق ديزاين. افتحه وحرّك الغرفة بإصبعك.' : 'A 3D design from Lighting Design. Open it and look around the room.',
    url: `${origin}/d/${token}`,
    image: d.photo ? `${origin}/api/design-photo/${d.photo}` : undefined,
    lang: ar ? 'ar' : 'en',
    type: 'website',
    hidden: true,
  }));
});

/** A small square copy of a product photo (WhatsApp ignores heavy ones). The original is never touched. */
const small = new Map<string, Buffer>();
shareRouter.get('/api/share-image/:file', async (req, res) => {
  const { file } = req.params;
  if (!/^[\w-]+(\.[\w-]+)*\.(jpe?g|png|webp)$/i.test(file)) return res.status(404).json({ error: 'not found' });
  const path = resolve(storeConfig.uploadDir, 'products', file);
  let out = small.get(file);
  if (!out) {
    try {
      await stat(path);
    } catch {
      return res.status(404).json({ error: 'not found' });
    }
    try {
      const { default: sharp } = await import('sharp');
      out = await sharp(path).rotate().resize(800, 800, { fit: 'cover' }).flatten({ background: '#14100c' }).jpeg({ quality: 80 }).toBuffer();
    } catch (e) {
      console.error('[share image]', (e as Error).message);
      return res.redirect(302, `/uploads/products/${encodeURIComponent(file)}`);
    }
    if (small.size >= 200) small.delete(small.keys().next().value!);
    small.set(file, out);
  }
  res.setHeader('Cache-Control', 'public, max-age=2592000');
  res.type('jpeg').send(out);
});
