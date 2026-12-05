import { Router } from 'express';
import { ProductModel, type Product } from '../models.js';
import { available } from '../pricing.js';
import { COLORS, FINISHES, MATERIALS, PRODUCT_TYPES, liveSalePercent, salePrice, type Facets, type ProductCard } from '../schemas.js';

export const catalogRouter = Router();

const NEW_DAYS = 45;
const pick = <T extends string>(v: unknown, allowed: readonly T[]) =>
  typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : undefined;

type Lean = Product & { _id: unknown; createdAt?: Date };

function toCard(p: Lean): ProductCard {
  const priced = p.variants.map((v) => v.price).filter((x) => x > 0);
  const listFrom = priced.length ? Math.min(...priced) : 0; // 0 = price on request
  const pct = listFrom > 0 ? liveSalePercent(p.discount) : 0;
  const anyStock = p.variants.some((v) => available(p, v.stock) > 0);
  return {
    slug: p.slug,
    sku: p.sku,
    name: { en: p.name?.en ?? '', ar: p.name?.ar ?? '' },
    type: p.type as ProductCard['type'],
    materials: (p.materials ?? []) as ProductCard['materials'],
    image: p.images?.[0] ?? p.variants[0]?.images?.[0],
    priceFrom: salePrice(listFrom, pct),
    compareAt: pct ? listFrom : undefined,
    discountPct: pct || undefined,
    colors: [...new Set(p.variants.map((v) => v.color).filter(Boolean))] as ProductCard['colors'],
    availability: p.stockMode === 'on_order' ? 'on_order' : anyStock ? 'in_stock' : 'sold_out',
    isNew: !!p.createdAt && Date.now() - new Date(p.createdAt).getTime() < NEW_DAYS * 864e5,
  };
}

catalogRouter.get('/catalog/products', async (req, res) => {
  const q: Record<string, unknown> = { published: true };
  const type = pick(req.query.type, PRODUCT_TYPES);
  const material = pick(req.query.material, MATERIALS);
  const color = pick(req.query.color, COLORS);
  const finish = pick(req.query.finish, FINISHES);
  if (type) q.type = type;
  if (material) q.materials = material;
  if (color) q['variants.color'] = color;
  if (finish) q['variants.finish'] = finish;
  const min = Number(req.query.min), max = Number(req.query.max);
  if (min || max) q['variants.price'] = { ...(min ? { $gte: min } : {}), ...(max ? { $lte: max } : {}) };
  const search = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 60) : '';
  if (search) q.$text = { $search: search };

  const docs = (await ProductModel.find(q).lean()) as unknown as Lean[];
  const cards = docs.map(toCard);
  const sort = String(req.query.sort ?? 'featured');
  const featured = new Set(docs.filter((d) => d.featured).map((d) => d.slug));
  cards.sort((a, b) => {
    if (sort === 'price_asc') return a.priceFrom - b.priceFrom;
    if (sort === 'price_desc') return b.priceFrom - a.priceFrom;
    if (sort === 'newest') return Number(b.isNew) - Number(a.isNew);
    return Number(featured.has(b.slug)) - Number(featured.has(a.slug));
  });
  res.json({ items: cards });
});

catalogRouter.get('/catalog/facets', async (_req, res) => {
  const docs = (await ProductModel.find({ published: true }, { type: 1, materials: 1, 'variants.color': 1, 'variants.finish': 1 }).lean()) as unknown as Lean[];
  const f: Facets = { types: {}, materials: {}, colors: {}, finishes: {}, total: docs.length };
  const bump = (o: Record<string, number>, k?: string | null) => k && (o[k] = (o[k] ?? 0) + 1);
  for (const d of docs) {
    bump(f.types, d.type);
    (d.materials ?? []).forEach((m) => bump(f.materials, m));
    new Set(d.variants.map((v) => v.color)).forEach((c) => bump(f.colors, c));
    new Set(d.variants.map((v) => v.finish)).forEach((c) => c !== 'none' && bump(f.finishes, c));
  }
  res.json(f);
});

catalogRouter.get('/catalog/products/:slug', async (req, res) => {
  const p = await ProductModel.findOne({ slug: req.params.slug, published: true }).lean();
  if (!p) return res.status(404).json({ error: 'not found' });
  const related = (await ProductModel.find({ published: true, type: p.type, _id: { $ne: p._id } }).limit(3).lean()) as unknown as Lean[];
  const { _id, __v, review, pendingChanges, discount, ...rest } = p as typeof p & { __v?: number };
  void _id; void __v; void review; void pendingChanges; // internal approval data never reaches shoppers
  // only a sale that is running now is sent; an ended one looks like no sale
  const pct = liveSalePercent(discount);
  res.json({ product: { ...rest, discount: pct ? { percent: pct, endsAt: discount?.endsAt ?? undefined } : { percent: 0 } }, related: related.map(toCard) });
});
