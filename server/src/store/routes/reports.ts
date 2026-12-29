import { Router, type Request, type Response } from 'express';
import { OrderModel, OvertimeModel } from '../models.js';
import { DELIVERY_CITIES, SHOWROOMS, can, type CityKey, type MonthReport, type ShowroomKey } from '../schemas.js';
import { requireAdmin, requirePerm } from '../auth.js';
import { audit } from '../audit.js';
import { branchOf, buildMonthReport, daysIn, monthBefore, placeOf, riyadhDay, type ReportOrder, type ReportOvertime } from '../month-report.js';

export const reportsRouter = Router();
const guard = [requireAdmin, requirePerm('dashboard:read')];

const monthOf = (req: Request) => {
  const now = riyadhDay(new Date()).slice(0, 7);
  const m = req.query.month;
  return typeof m === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(m) && m <= now ? m : now;
};
async function load(req: Request) {
  const month = monthOf(req);
  const from = monthBefore(month);
  const last = `${month}-${daysIn(month)}`;
  const orders = (await OrderModel.find({
    createdAt: { $gte: new Date(`${from}-01T00:00:00+03:00`), $lte: new Date(`${last}T23:59:59.999+03:00`) },
  }).sort({ createdAt: 1 }).lean()) as unknown as ReportOrder[];
  // overtime of every team: only for people who may already see all of it
  const overtime = can(req.admin!.role, 'overtime:read')
    ? ((await OvertimeModel.find({ date: { $gte: `${from}-01`, $lte: last } }).lean()) as unknown as ReportOvertime[])
    : null;
  return { month, orders, report: buildMonthReport(month, orders, overtime) };
}

reportsRouter.get('/admin/reports/month', guard, async (req: Request, res: Response) => {
  res.json((await load(req)).report);
});

const STATUS_AR: Record<string, string> = { new: 'جديد', confirmed: 'مؤكد', preparing: 'قيد التجهيز', out_for_delivery: 'في الطريق', ready_for_pickup: 'جاهز للاستلام', completed: 'مكتمل', cancelled: 'ملغي' };
const PAY_AR: Record<string, string> = { paid: 'مدفوع', pending: 'غير مدفوع', refunded: 'مسترد' };
const branchName = (k: string) => (k in SHOWROOMS ? SHOWROOMS[k as ShowroomKey].name.ar : 'شحن بالتنسيق');
const placeName = (k: string) => {
  const [kind, id = ''] = k.split(':');
  if (kind === 'pickup') return `استلام من ${branchName(id)}`;
  if (kind === 'city') return id in DELIVERY_CITIES ? DELIVERY_CITIES[id as CityKey].name.ar : id;
  return k;
};

/** The same report as an Excel file, plus every order of the month (for the accountant). No customer names or numbers in it. */
export async function reportWorkbook(r: MonthReport, orders: ReportOrder[]): Promise<Buffer> {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Lighting Design';
  const MONEY = '#,##0.00', HOURS = '0.##';
  const sheet = (name: string, cols: [string, string, number, string?][]) => {
    const ws = wb.addWorksheet(name, { views: [{ rightToLeft: true, state: 'frozen', ySplit: 1 }] });
    ws.columns = cols.map(([header, key, width, numFmt]) => ({ header, key, width, style: numFmt ? { numFmt } : {} }));
    const h = ws.getRow(1);
    h.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    h.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2B241D' } };
    return ws;
  };
  const s = r.sales, p = r.previous;
  const sum = sheet('الملخص | Summary', [['البند | Item', 'k', 44], [r.month, 'a', 18, MONEY], [r.running ? `${r.previousMonth} (لنفس اليوم)` : r.previousMonth, 'b', 24, MONEY]]);
  const row = (k: string, a: number, b: number, fmt = MONEY) => { const x = sum.addRow({ k, a, b }); x.getCell('a').numFmt = fmt; x.getCell('b').numFmt = fmt; };
  row('المبيعات شاملة الضريبة | Sales incl. VAT', s.revenue, p.revenue);
  row('المبيعات قبل الضريبة | Sales before VAT', s.net, p.net);
  row('ضريبة القيمة المضافة | VAT', s.vat, p.vat);
  row('المدفوع منها | Paid so far', s.paid, p.paid);
  row('عدد الطلبات | Orders', s.orders, p.orders, '0');
  row('عدد القطع | Pieces', s.pieces, p.pieces, '0');
  row('متوسط الطلب | Average order', s.avg, p.avg);
  row('الخصومات | Discounts', s.discount, p.discount);
  row('طلبات ملغية | Cancelled orders', s.cancelled, p.cancelled, '0');
  row('قيمة الملغي | Cancelled value', s.cancelledValue, p.cancelledValue);
  if (r.overtime) row('ساعات إضافية معتمدة | Approved overtime (h)', r.overtime.total.approved, r.overtime.previousApproved, HOURS);
  sum.addRow({});
  sum.addRow({ k: 'المبيعات حسب تاريخ الطلب، بدون الملغي، وتشمل طلبات لم تُدفع بعد.' });

  const days = sheet('الأيام | Days', [['التاريخ | Date', 'd', 14], ['الطلبات | Orders', 'o', 12, '0'], ['المبيعات | Sales incl. VAT', 'r', 20, MONEY]]);
  r.series.forEach((x) => days.addRow({ d: x.start, o: x.orders, r: x.revenue }));
  const prod = sheet('المنتجات | Products', [['المنتج', 'ar', 34], ['Product', 'en', 34], ['الرمز | Code', 'sku', 18], ['الكمية | Qty', 'q', 12, '0'], ['المبيعات | Sales incl. VAT', 'r', 20, MONEY]]);
  r.products.forEach((x) => prod.addRow({ ar: x.name.ar, en: x.name.en, sku: x.sku, q: x.qty, r: x.revenue }));
  const br = sheet('الفروع والمدن | Branches', [['الفرع أو المدينة | Branch or city', 'k', 36], ['الطلبات | Orders', 'o', 12, '0'], ['المبيعات | Sales incl. VAT', 'r', 20, MONEY]]);
  r.branches.forEach((x) => br.addRow({ k: branchName(x.key), o: x.orders, r: x.revenue }));
  br.addRow({});
  r.places.forEach((x) => br.addRow({ k: placeName(x.key), o: x.orders, r: x.revenue }));

  const ord = sheet('الطلبات | Orders', [['رقم الطلب | Order', 'n', 18], ['التاريخ | Date', 'd', 14], ['الحالة | Status', 's', 16], ['الدفع | Payment', 'pay', 14], ['الفرع | Branch', 'b', 26], ['التوصيل إلى | To', 'c', 28],
    ['قبل الضريبة | Before VAT', 'net', 18, MONEY], ['الضريبة | VAT', 'vat', 14, MONEY], ['الخصم | Discount', 'dis', 14, MONEY], ['الإجمالي | Total', 't', 16, MONEY]]);
  orders.filter((o) => riyadhDay(o.createdAt!).startsWith(r.month)).forEach((o) => ord.addRow({
    n: o.number, d: riyadhDay(o.createdAt!), s: STATUS_AR[o.status ?? ''] ?? o.status, pay: PAY_AR[o.payment?.status ?? 'pending'] ?? '', b: branchName(branchOf(o)), c: placeName(placeOf(o)),
    net: Math.round(((o.total ?? 0) - (o.vat ?? 0)) * 100) / 100, vat: o.vat ?? 0, dis: o.discount ?? 0, t: o.total ?? 0,
  }));
  if (r.overtime) {
    const ot = sheet('الأوفرتايم | Overtime', [['العامل | Worker', 'w', 26], ['المسؤول | Manager', 'm', 24], ['معتمد | Approved h', 'a', 16, HOURS], ['بانتظار | Waiting h', 'p', 16, HOURS], ['مدفوع | Paid h', 'paid', 14, HOURS]]);
    r.overtime.workers.forEach((x) => ot.addRow({ w: x.name, m: x.manager, a: x.approved, p: x.waiting, paid: x.paid }));
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

reportsRouter.get('/admin/reports/month/export', guard, async (req: Request, res: Response) => {
  const { month, orders, report } = await load(req);
  const file = await reportWorkbook(report, orders);
  await audit(req, 'report.export', 'report', month, `Exported the report for ${month}`);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="report-${month}.xlsx"`);
  res.send(file);
});
