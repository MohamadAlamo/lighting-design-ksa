/** Builds an .xlsx of every product option with its picture — a full offline copy of the catalogue. */
import ExcelJS from 'exceljs';
import { existsSync, readFileSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { ProductModel } from './models.js';
import { LABELS, VAT_RATE } from './schemas.js';
import { storeConfig } from './env.js';

const lbl = (group: keyof typeof LABELS, key?: string | null) =>
  key ? ((LABELS[group] as Record<string, { en: string; ar: string }>)[key] ? `${(LABELS[group] as Record<string, { ar: string }>)[key].ar} | ${(LABELS[group] as Record<string, { en: string }>)[key].en}` : key) : '';

export async function exportProducts(publicOrigin: string): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Lighting Design store';
  const ws = wb.addWorksheet('المنتجات | Products', { views: [{ state: 'frozen', ySplit: 1, rightToLeft: true }] });
  ws.columns = [
    { header: 'الصورة | Photo', key: 'photo', width: 16 },
    { header: 'رمز المنتج | Code', key: 'code', width: 18 },
    { header: 'رقم الصنف في قيود | Item number', key: 'item', width: 22 },
    { header: 'الاسم (عربي)', key: 'nameAr', width: 30 },
    { header: 'Name (English)', key: 'nameEn', width: 30 },
    { header: 'الفئة | Category', key: 'type', width: 22 },
    { header: 'الخامات | Materials', key: 'materials', width: 30 },
    { header: 'الخيار | Option', key: 'option', width: 18 },
    { header: 'اللون | Colour', key: 'color', width: 16 },
    { header: 'التشطيب | Finish', key: 'finish', width: 20 },
    { header: 'السعر شامل الضريبة | Price incl. VAT', key: 'price', width: 16 },
    { header: 'السعر قبل الضريبة | Before VAT', key: 'net', width: 16 },
    { header: 'الضريبة | VAT', key: 'vat', width: 12 },
    { header: 'مصدر السعر | Price source', key: 'priceSource', width: 16 },
    { header: 'الكمية | Stock', key: 'stock', width: 10 },
    { header: 'مصدر الكمية | Stock source', key: 'stockMode', width: 16 },
    { header: 'الارتفاع سم | Height', key: 'h', width: 10 },
    { header: 'العرض/القطر سم | Width', key: 'w', width: 10 },
    { header: 'اللمبة | Bulb', key: 'bulb', width: 16 },
    { header: 'سعر اللمبات | Bulbs add-on', key: 'bulbsAddon', width: 14 },
    { header: 'سعر الديمر | Dimmer add-on', key: 'dimmerAddon', width: 14 },
    { header: 'الحالة | Status', key: 'status', width: 18 },
    { header: 'الرابط | Link', key: 'link', width: 40 },
  ];
  ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2B241D' } };
  ws.getRow(1).alignment = { wrapText: true, vertical: 'middle' };
  ws.getRow(1).height = 34;

  const products = await ProductModel.find().sort({ type: 1, 'name.en': 1 }).lean();
  for (const p of products) {
    const addons = (p as { addons?: { bulbs?: { enabled?: boolean; price?: number }; dimmer?: { enabled?: boolean; price?: number } } }).addons;
    const status = p.review?.status === 'pending' ? 'بانتظار الموافقة | Pending' : p.published ? 'منشور | Live' : 'مسودة | Draft';
    for (const v of p.variants) {
      const row = ws.addRow({
        code: p.sku,
        item: v.sku,
        nameAr: p.name?.ar,
        nameEn: p.name?.en,
        type: lbl('type', p.type),
        materials: (p.materials ?? []).map((m) => lbl('material', m)).join('، '),
        option: [v.name?.ar, v.name?.en].filter(Boolean).join(' | '),
        color: lbl('color', v.color),
        finish: v.finish && v.finish !== 'none' ? lbl('finish', v.finish) : '',
        price: v.price || null,
        net: v.price ? Math.round((v.price / (1 + VAT_RATE)) * 100) / 100 : null,
        vat: v.price ? Math.round((v.price - v.price / (1 + VAT_RATE)) * 100) / 100 : null,
        priceSource: (p as { priceSource?: string }).priceSource === 'qoyod' ? 'قيود | Qoyod' : 'يدوي | Manual',
        stock: v.stock ?? null,
        stockMode: p.stockMode === 'qoyod' ? 'قيود | Qoyod' : p.stockMode === 'on_order' ? 'حسب الطلب | On order' : 'يدوي | Manual',
        h: v.dims?.height === 'adjustable' ? 'قابل للتعديل' : (v.dims?.height ?? null),
        w: v.dims?.width ?? null,
        bulb: v.bulb?.type ? `${v.bulb.count ?? 1} × ${v.bulb.type}${v.bulb.watt ? ` ${v.bulb.watt}W` : ''}` : '',
        bulbsAddon: addons?.bulbs?.enabled ? addons.bulbs.price : null,
        dimmerAddon: addons?.dimmer?.enabled ? addons.dimmer.price : null,
        status,
        link: p.published ? { text: `${publicOrigin}/shop/${p.slug}`, hyperlink: `${publicOrigin}/shop/${p.slug}` } : '',
      });
      row.height = 82;
      row.alignment = { vertical: 'middle', wrapText: true };
      for (const k of ['price', 'net', 'vat', 'bulbsAddon', 'dimmerAddon']) row.getCell(k).numFmt = '#,##0.00';
      const url = v.images?.[0] ?? p.images?.[0];
      const file = url?.startsWith('/uploads/') ? resolve(storeConfig.uploadDir, url.replace(/^\/uploads\//, '')) : '';
      const ext = extname(file).slice(1).toLowerCase().replace('jpg', 'jpeg');
      if (file && existsSync(file) && (ext === 'jpeg' || ext === 'png')) {
        const id = wb.addImage({ buffer: readFileSync(file) as unknown as ExcelJS.Buffer, extension: ext as 'jpeg' | 'png' });
        ws.addImage(id, { tl: { col: 0.08, row: row.number - 1 + 0.06 }, ext: { width: 104, height: 104 } });
      }
    }
  }
  ws.autoFilter = { from: 'A1', to: { row: 1, column: ws.columnCount } };
  return Buffer.from(await wb.xlsx.writeBuffer());
}
