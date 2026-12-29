import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildMonthReport, daysIn, monthBefore, type ReportOrder, type ReportOvertime } from '../src/store/month-report.js';

const order = (createdAt: string, total: number, over: Partial<ReportOrder> = {}): ReportOrder => ({
  number: 'LD', createdAt, status: 'confirmed', total, vat: Math.round((total - total / 1.15) * 100) / 100, discount: 0, fulfilment: 'pickup', showroom: 'riyadh', servedBy: 'riyadh',
  payment: { status: 'pending' }, lines: [{ sku: 'A', name: { en: 'Lamp', ar: 'لمبة' }, qty: 2, lineTotal: total }], ...over,
});
const later = new Date('2027-06-01T09:00:00Z');

test('report: months are Saudi months, and cancelled orders are kept apart', () => {
  const r = buildMonthReport('2027-02', [
    order('2027-01-31T21:30:00Z', 1150), // 00:30 on 1 February in Riyadh
    order('2027-02-28T20:59:00Z', 2300, { payment: { status: 'paid' }, servedBy: 'khobar-north' }),
    order('2027-02-28T21:01:00Z', 9999), // already March
    order('2027-02-10T10:00:00Z', 500, { status: 'cancelled' }),
    order('2027-01-10T10:00:00Z', 1000),
  ], null, later);
  assert.equal(r.sales.revenue, 3450);
  assert.equal(r.sales.vat, 450);
  assert.equal(r.sales.net, 3000);
  assert.equal(r.sales.paid, 2300);
  assert.deepEqual([r.sales.orders, r.sales.pieces, r.sales.cancelled, r.sales.cancelledValue], [2, 4, 1, 500]);
  assert.equal(r.previous.revenue, 1000);
  assert.equal(r.series.length, 28);
  assert.equal(r.series[0].revenue, 1150);
  assert.equal(r.series[9].prev, 1000);
  // every breakdown adds up to the same total
  for (const list of [r.series, r.branches, r.places, r.products]) assert.equal(list.reduce((s, x) => s + x.revenue, 0), 3450);
  assert.equal(r.overtime, undefined);
});

test('report: a running month is compared with the same days of the month before', () => {
  const r = buildMonthReport('2027-03', [order('2027-03-02T10:00:00Z', 100), order('2027-02-05T10:00:00Z', 40), order('2027-02-20T10:00:00Z', 900)], null, new Date('2027-03-10T09:00:00Z'));
  assert.equal(r.running, true);
  assert.equal(r.days, 10);
  assert.equal(r.previous.revenue, 40);
});

test('report: overtime by team and worker, without rejected hours', () => {
  const e = (date: string, workerId: string, managerName: string, minutes: number, status: string, paidAt?: string): ReportOvertime => ({ date, workerId, workerName: workerId, managerName, minutes, status, paidAt });
  const r = buildMonthReport('2027-02', [], [
    e('2027-02-01', 'w1', 'Ayman', 90, 'approved', '2027-03-01'), e('2027-02-02', 'w1', 'Ayman', 60, 'pending'), e('2027-02-02', 'w2', 'Ayman', 30, 'manager_ok'),
    e('2027-02-03', 'w3', 'Basel', 600, 'rejected'), e('2027-01-05', 'w3', 'Basel', 120, 'approved'),
  ], later);
  assert.deepEqual(r.overtime!.total, { approved: 1.5, waiting: 1.5, paid: 1.5 });
  assert.equal(r.overtime!.previousApproved, 2);
  assert.equal(r.overtime!.teams.length, 1);
  assert.equal(r.overtime!.teams[0].workers, 2);
});

test('report: month arithmetic and the Excel file', async () => {
  assert.equal(monthBefore('2027-01'), '2026-12');
  assert.equal(daysIn('2028-02'), 29);
  process.env.JWT_SECRET ??= 'test-secret';
  const { reportWorkbook } = await import('../src/store/routes/reports.js');
  const orders = [order('2027-02-03T10:00:00Z', 1150), order('2027-01-03T10:00:00Z', 5)];
  const file = await reportWorkbook(buildMonthReport('2027-02', orders, [], later), orders);
  const wb = new (await import('exceljs')).default.Workbook();
  await wb.xlsx.load(file as never);
  assert.equal(wb.worksheets.length, 6);
  assert.equal(wb.worksheets[4].rowCount, 2, 'only the orders of the month');
  assert.equal(wb.worksheets[0].getRow(2).getCell(2).value, 1150);
});
