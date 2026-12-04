/**
 * Fills the store from the product workbook (the Excel file the team maintains).
 *
 *   npm --workspace server run import:excel -- seed/products.xlsx            # import / update
 *   npm --workspace server run import:excel -- seed/products.xlsx --dry-run  # check only, writes nothing
 *   options:  --photos <folder>   professional photos named by Qoyod item number (default: seed/photos)
 *
 * Sheet «المنتجات»       one row per product page.
 * Sheet «خيارات المنتج»  one row per Qoyod item (size / colour) of a product.
 * Columns are found by their header text, so moving a column does not break the import.
 * Safe to re-run: products are matched by their product code and replaced.
 */
import ExcelJS from 'exceljs';
import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { resolve, extname } from 'node:path';
import mongoose from 'mongoose';
import { storeConfig } from '../env.js';
import { ProductInput, type ProductInput as TProduct } from '../schemas.js';

const args = process.argv.slice(2);
const photosAt = args.indexOf('--photos');
const file = args.find((a, i) => !a.startsWith('--') && !(photosAt >= 0 && i === photosAt + 1));
const dryRun = args.includes('--dry-run');
const photosDir = resolve(storeConfig.appDir, photosAt >= 0 ? args[photosAt + 1] : 'seed/photos');
const legacyFile = resolve(photosDir, 'legacy-photos.json');
const legacyPhotos: Record<string, string[]> = existsSync(legacyFile) ? JSON.parse(readFileSync(legacyFile, 'utf8')) : {};
if (!file) {
  console.log('Usage: import:excel -- <file.xlsx> [--dry-run] [--photos <folder>]');
  process.exit(1);
}

// ---------- vocabularies: the English half of «عربي | English» -> stored key ----------
const en = (v: string) => (v.includes('|') ? v.split('|').pop()! : v).trim().toLowerCase();
const TYPE: Record<string, string> = {
  chandeliers: 'chandelier', 'pendant lights': 'pendant', 'wall lights': 'wall', 'ceiling lights': 'ceiling', 'table lamps': 'table',
  'floor lamps': 'floor', 'illuminated décor': 'lit_decor', 'décor objects': 'decor', vases: 'vase',
};
const MATERIAL: Record<string, string> = {
  'natural marble': 'marble', 'spanish marble': 'spanish_marble', 'natural stone': 'stone', alabaster: 'alabaster', 'natural quartz': 'quartz',
  crystal: 'crystal', glass: 'glass', 'hand-blown glass': 'blown_glass', brass: 'brass', steel: 'steel', 'stainless steel': 'stainless_steel',
  ceramic: 'ceramic', leather: 'leather', 'natural horsehair': 'horsehair', fabric: 'fabric', wood: 'wood', 'swarovski crystal': 'swarovski',
};
const COLOR: Record<string, string> = {
  white: 'white', beige: 'beige', grey: 'grey', black: 'black', green: 'green', purple: 'purple', 'yellow gradient': 'yellow', gold: 'gold',
  clear: 'clear', amber: 'amber', honey: 'honey', coffee: 'coffee', pink: 'pink', tea: 'tea', multicolour: 'multi',
};
const FINISH: Record<string, string> = {
  'antique brass': 'aged_brass', 'polished brass': 'polished_brass', 'brushed brass': 'brushed_brass', gold: 'gold',
  'matte black': 'matte_black', chrome: 'chrome', silver: 'silver', none: 'none',
};
const BULB: Record<string, string> = { e27: 'E27', e14: 'E14', g9: 'G9', gu10: 'GU10', 'integrated led': 'LED', other: 'other' };

// ---------- cell helpers ----------
function text(v: ExcelJS.CellValue): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') {
    if ('richText' in v) return v.richText.map((r) => r.text).join('');
    if ('result' in v) return text(v.result as ExcelJS.CellValue);
    if ('text' in v) return String(v.text);
    if (v instanceof Date) return v.toISOString();
  }
  return String(v);
}
const clean = (v: ExcelJS.CellValue) => text(v).replace(/\s+/g, ' ').trim();
const num = (v: ExcelJS.CellValue) => {
  const t = clean(v);
  return t === '' || Number.isNaN(Number(t)) ? undefined : Number(t);
};
const yes = (v: ExcelJS.CellValue) => (clean(v) === '' ? undefined : clean(v) === 'نعم');
const bi = (v: ExcelJS.CellValue) => {
  const t = clean(v);
  if (!t) return { en: '', ar: '' };
  const [ar, eng] = t.includes('|') ? t.split('|').map((s) => s.trim()) : [t, t];
  return { ar, en: eng };
};
const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 70);
const safeName = (s: string) => s.trim().replace(/[\\/:*?"<>|]/g, 'x');

function columns(ws: ExcelJS.Worksheet) {
  const map = new Map<string, number>();
  ws.getRow(1).eachCell((cell, col) => map.set(text(cell.value).split('\n')[0].trim(), col));
  return (header: string) => {
    for (const [h, c] of map) if (h.startsWith(header)) return c;
    throw new Error(`Column «${header}» not found in sheet «${ws.name}»`);
  };
}
const ref = (o: { cells: (h: string) => ExcelJS.CellValue }, h: string) => {
  try { return num(o.cells(h)); } catch { return undefined; } // reference columns are optional
};
const lookup = (dict: Record<string, string>, v: ExcelJS.CellValue, what: string, problems: string[]) => {
  const t = clean(v);
  if (!t) return undefined;
  const key = dict[en(t)];
  if (!key) problems.push(`${what}: «${t}» is not a known value`);
  return key;
};

async function main() {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(resolve(storeConfig.appDir, file!));
  const ps = wb.getWorksheet('المنتجات');
  const vs = wb.getWorksheet('خيارات المنتج');
  if (!ps || !vs) throw new Error('The workbook needs the sheets «المنتجات» and «خيارات المنتج».');
  const P = columns(ps);
  const V = columns(vs);

  // ---------- pictures embedded in «المنتجات» (used until the professional photos exist) ----------
  const embedded = new Map<number, { buffer: Buffer; ext: string }>();
  for (const img of ps.getImages()) {
    const { tl, br } = img.range as unknown as { tl: { nativeRow: number; nativeRowOff: number }; br?: { nativeRow: number } };
    const rowPts = ps.getRow(tl.nativeRow + 1).height ?? 15;
    let row = tl.nativeRow + 1; // excel row where the picture starts
    if (tl.nativeRowOff / 12700 > rowPts / 2 || (br && br.nativeRow > tl.nativeRow + 1)) row += 1; // mostly sits in the next row
    const media = wb.getImage(Number(img.imageId));
    if (media?.buffer) embedded.set(row, { buffer: Buffer.from(media.buffer as ArrayBuffer), ext: media.extension || 'jpeg' });
  }

  // ---------- options, grouped by product code ----------
  type Opt = { row: number; cells: (h: string) => ExcelJS.CellValue };
  const options = new Map<string, Opt[]>();
  vs.eachRow((r, rn) => {
    if (rn === 1) return;
    const code = clean(r.getCell(V('رمز المنتج')).value);
    if (!code) return;
    const list = options.get(code) ?? [];
    list.push({ row: rn, cells: (h) => r.getCell(V(h)).value });
    options.set(code, list);
  });

  const outDir = resolve(storeConfig.uploadDir, 'products');
  if (!dryRun) await mkdir(outDir, { recursive: true });
  const products: { row: number; input: TProduct }[] = [];
  const report: string[] = [];
  const slugs = new Set<string>();
  let n = 0;

  for (let rn = 2; rn <= ps.rowCount; rn++) {
    const r = ps.getRow(rn);
    const cell = (h: string) => r.getCell(P(h)).value;
    const code = text(cell('رمز المنتج')).trim();
    if (!code) continue;
    const problems: string[] = [];
    const type = lookup(TYPE, cell('الفئة'), 'category', problems);
    const materials = [cell('الخامة الرئيسية'), r.getCell(P('الخامة الرئيسية') + 1).value, r.getCell(P('الخامة الرئيسية') + 2).value]
      .map((v) => lookup(MATERIAL, v, 'material', problems))
      .filter(Boolean) as string[];
    const source = clean(cell('مصدر السعر'));
    const onOrder = en(clean(cell('حالة التوفر'))) === 'made to order';
    const stockMode = onOrder ? 'on_order' : source === 'قيود' ? 'qoyod' : 'manual';

    const productImages: string[] = [];
    // Earlier (better) photos the owner supplied replace the workbook picture; see seed/photos/legacy-photos.json.
    const legacy = (legacyPhotos[code] ?? []).filter((f) => existsSync(resolve(photosDir, f)));
    for (const f of legacy) {
      const dest = safeName(f).replace(/\s+/g, '_');
      if (!dryRun) await copyFile(resolve(photosDir, f), resolve(outDir, dest));
      productImages.push(`/uploads/products/${dest}`);
    }
    const pic = legacy.length ? undefined : embedded.get(rn);
    if (pic) {
      const name = `excel-${safeName(code).replace(/\s+/g, '_')}.${pic.ext === 'jpeg' ? 'jpg' : pic.ext}`;
      if (!dryRun) await writeFile(resolve(outDir, name), pic.buffer);
      productImages.push(`/uploads/products/${name}`);
    }

    const variants = [];
    for (const o of options.get(code.replace(/\s+/g, ' ')) ?? []) {
      const item = text(o.cells('رقم الصنف في قيود')); // kept exactly as in Qoyod
      const height = clean(o.cells('الارتفاع'));
      const photos: string[] = [];
      for (const f of clean(o.cells('أسماء ملفات الصور')).split(',').map((s) => s.trim()).filter(Boolean)) {
        if (!existsSync(resolve(photosDir, f))) continue; // professional photo not delivered yet
        const dest = safeName(f).replace(/\s+/g, '_');
        if (!dryRun) await copyFile(resolve(photosDir, f), resolve(outDir, dest));
        photos.push(`/uploads/products/${dest}`);
      }
      const temp = clean(o.cells('درجة حرارة اللون'));
      variants.push({
        sku: item || `${code}-${variants.length + 1}`,
        name: bi(o.cells('اسم الخيار')),
        color: lookup(COLOR, o.cells('اللون'), `option row ${o.row} colour`, problems),
        finish: lookup(FINISH, o.cells('التشطيب'), `option row ${o.row} finish`, problems),
        // Qoyod products: until the live sync runs, start from the reference price/quantity copied from Qoyod
        // (a Qoyod price of 1 or less means "not entered" there, so it is ignored).
        price: num(o.cells('السعر شامل الضريبة')) ?? (stockMode === 'qoyod' && (ref(o, 'سعر البيع في قيود') ?? 0) > 1 ? ref(o, 'سعر البيع في قيود')! : 0),
        compareAtPrice: num(o.cells('السعر قبل الخصم')),
        stock: num(o.cells('الكمية المتوفرة')) ?? (stockMode === 'qoyod' ? ref(o, 'الكمية في قيود') : undefined),
        images: photos,
        dims: {
          height: /adjustable|قابل/i.test(height) ? 'adjustable' : num(o.cells('الارتفاع')),
          width: num(o.cells('العرض / القطر')), shade: num(o.cells('قطر غطاء الإضاءة')), canopy: num(o.cells('قطر قاعدة التثبيت')),
          projection: num(o.cells('البروز عن الجدار')), cable: num(o.cells('طول السلك')), weight: num(o.cells('الوزن')),
        },
        bulb: type === 'decor' || type === 'vase' ? {} : {
          type: lookup(BULB, o.cells('نوع قاعدة اللمبة'), `option row ${o.row} bulb`, problems),
          included: yes(o.cells('اللمبة مشمولة')), count: num(o.cells('عدد اللمبات')), watt: num(o.cells('القدرة لكل لمبة')),
          colorTemp: /tunable|قابل/i.test(temp) ? 'tunable' : num(o.cells('درجة حرارة اللون')),
          voltage: clean(o.cells('الجهد الكهربائي')) || undefined, dimmable: yes(o.cells('قابل للتعتيم')),
        },
      });
      if (!item) problems.push(`option row ${o.row}: no Qoyod item number`);
    }
    if (!variants.length) problems.push('no rows in «خيارات المنتج»');

    let slug = slugify(clean(cell('اسم المنتج (إنجليزي)')) || code) || slugify(code) || `product-${rn}`;
    while (slugs.has(slug)) slug += '-2';
    slugs.add(slug);

    const parsed = ProductInput.safeParse({
      sku: code, slug,
      name: { ar: clean(cell('اسم المنتج (عربي)')), en: clean(cell('اسم المنتج (إنجليزي)')) },
      description: { ar: clean(cell('وصف المنتج (عربي)')), en: clean(cell('وصف المنتج (إنجليزي)')) },
      type, materials, images: productImages, published: true, featured: n < 6, stockMode,
      needsInstallation: yes(cell('يتطلب تركيب')) ?? !['table', 'floor', 'decor', 'lit_decor', 'vase'].includes(type ?? ''),
      variants,
    });
    if (!parsed.success) {
      const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
      report.push(`✗ row ${rn} ${code}: ${[...problems, ...issues].join(' · ')}`);
      continue;
    }
    if (problems.length) report.push(`! row ${rn} ${code}: ${problems.join(' · ')}`);
    products.push({ row: rn, input: parsed.data });
    n++;
  }

  const priced = products.filter((p) => p.input.variants.every((v) => v.price > 0 || p.input.stockMode === 'qoyod')).length;
  console.log(`Products ready: ${products.length} · options: ${products.reduce((a, p) => a + p.input.variants.length, 0)} · with a picture: ${products.filter((p) => p.input.images.length).length} (earlier photos: ${products.filter((p) => p.input.images.some((i) => !i.includes('/excel-'))).length}) · priced or from Qoyod: ${priced}`);
  for (const line of report) console.log(line);
  if (dryRun) {
    console.log('Dry run: nothing was written.');
    return;
  }
  await import('../db.js').then((m) => m.connectDb());
  const { ProductModel } = await import('../models.js');
  // The workbook is the source of truth. A product that was stored before under another code (e.g. the trial
  // codes LD-WL-001…) but has the same page address is the same product: the old record is replaced.
  let replaced = 0;
  for (const { input } of products) {
    const old = await ProductModel.deleteMany({ slug: input.slug, sku: { $ne: input.sku } });
    replaced += old.deletedCount ?? 0;
    // keep what is managed in the admin panel (extras, price source, approval state) when re-importing
    const { addons, priceSource, ...fromSheet } = input;
    await ProductModel.findOneAndUpdate(
      { sku: input.sku },
      { $set: fromSheet, $setOnInsert: { addons, priceSource } },
      { upsert: true, runValidators: true, new: true },
    );
  }
  // Anything still in the store but no longer in the workbook is hidden (not deleted), so nothing is lost.
  const codes = products.map((p) => p.input.sku);
  const hidden = await ProductModel.find({ sku: { $nin: codes }, published: true }, { sku: 1 }).lean();
  if (hidden.length) await ProductModel.updateMany({ sku: { $nin: codes } }, { published: false });
  console.log(`Imported ${products.length} products.${replaced ? ` Replaced ${replaced} older record(s) of the same products.` : ''}`);
  if (hidden.length) console.log(`Hidden (not in the workbook any more): ${hidden.map((h) => h.sku).join(', ')}`);
  await mongoose.disconnect();
}

main().catch(async (e) => {
  console.error(e instanceof Error ? e.message : e);
  await mongoose.disconnect().catch(() => undefined);
  process.exit(1);
});
