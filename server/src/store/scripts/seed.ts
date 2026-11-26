/**
 * Seeds the catalogue from seed/products.json + seed/photos/.
 * Safe to re-run: existing products (matched by SKU) are replaced.
 *   npm --workspace server run seed
 */
import { copyFile, mkdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import mongoose from 'mongoose';
import { connectDb } from '../db.js';
import { storeConfig } from '../env.js';
import { ProductModel } from '../models.js';
import { ProductInput } from '../schemas.js';

const SEED = resolve(storeConfig.appDir, 'seed');
const TYPE: Record<string, string> = { chand: 'chandelier', pend: 'pendant', wall: 'wall', ceil: 'ceiling', table: 'table', floor: 'floor', ldecor: 'lit_decor', decor: 'decor' };
const MAT: Record<string, string> = { spm: 'spanish_marble', hair: 'horsehair', blown: 'blown_glass', alab: 'alabaster' };
const FIN: Record<string, string> = { aged: 'aged_brass', polished: 'polished_brass', brushed: 'brushed_brass', black: 'matte_black' };

interface SeedVariant {
  name?: string; color?: string; finish?: string; price: number; qty?: number; ph: string[];
  h?: number; w?: number; shade?: number; can?: number; proj?: number; cable?: number; kg?: number;
  bulb?: string; inc?: string; count?: number; watt?: number; temp?: number; dim?: string;
}
interface SeedProduct { sku: string; ar: string; en: string; type: string; mats: string[]; dar?: string; den?: string; v: SeedVariant[] }

const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 70);

async function main() {
  await connectDb();
  const { products } = JSON.parse(await readFile(resolve(SEED, 'products.json'), 'utf8')) as { products: SeedProduct[] };
  const outDir = resolve(storeConfig.uploadDir, 'products');
  await mkdir(outDir, { recursive: true });
  const slugs = new Set<string>();
  let n = 0;

  for (const p of products) {
    const copyPhotos = async (files: string[]) => {
      const urls: string[] = [];
      for (const f of files) {
        await copyFile(resolve(SEED, 'photos', f), resolve(outDir, f));
        urls.push(`/uploads/products/${f}`);
      }
      return urls;
    };
    const variants = [];
    for (const [i, v] of p.v.entries()) {
      const [en = '', ar = ''] = (v.name ?? '').split('|').map((s) => s.trim()).reverse();
      variants.push({
        sku: `${p.sku}-0${i + 1}`,
        name: { en, ar },
        color: v.color,
        finish: v.finish ? FIN[v.finish] ?? v.finish : undefined,
        price: v.price,
        stock: v.qty,
        images: await copyPhotos(v.ph),
        dims: { height: v.h, width: v.w, shade: v.shade, canopy: v.can, projection: v.proj, cable: v.cable, weight: v.kg },
        bulb: p.type === 'decor' ? {} : {
          type: v.bulb, included: v.inc ? v.inc === 'نعم' : undefined, count: v.count, watt: v.watt,
          colorTemp: v.temp, voltage: '220', dimmable: v.dim ? v.dim === 'نعم' : undefined,
        },
      });
    }
    let slug = slugify(p.en || p.sku);
    while (slugs.has(slug)) slug += '-2';
    slugs.add(slug);

    const input = ProductInput.parse({
      sku: p.sku,
      slug,
      name: { en: p.en || p.sku, ar: p.ar },
      description: { en: p.den ?? '', ar: p.dar ?? '' },
      type: TYPE[p.type] ?? p.type,
      materials: p.mats.map((m) => MAT[m] ?? m),
      images: [...new Set(variants.flatMap((v) => v.images))],
      published: true,
      featured: n < 6,
      stockMode: 'manual',
      needsInstallation: !['table', 'floor', 'decor', 'lit_decor'].includes(TYPE[p.type] ?? p.type),
      variants,
    });
    await ProductModel.findOneAndReplace({ sku: input.sku }, input, { upsert: true, runValidators: true });
    n++;
  }
  console.log(`Seeded ${n} products.`);
  await mongoose.disconnect();
}

main().catch(async (e) => {
  console.error(e);
  await mongoose.disconnect();
  process.exit(1);
});
