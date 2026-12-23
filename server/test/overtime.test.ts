import { test } from 'node:test';
import assert from 'node:assert/strict';
import { branchManagerOf, dayOff, minutesBetween, removalCheck, reviewStep, splitOvertime, stretchesOverlap, teamBelow } from '../src/store/overtime-rules.js';
import { DEFAULT_SHIFT_SETTINGS, can } from '../src/store/schemas.js';
import { time12 } from '../../react-app/src/admin/time.js';

test('hours between two times, including past midnight', () => {
  assert.equal(minutesBetween('17:00', '20:30'), 210);
  assert.equal(minutesBetween('22:00', '02:00'), 240);
});

test('a manager sees their own team and every team below them', () => {
  const users = [
    { id: 'mohamad' },
    { id: 'fikri', reportsTo: 'mohamad' },
    { id: 'ayman', reportsTo: 'fikri' },
    { id: 'basel', reportsTo: 'fikri' },
    { id: 'mahmoud', reportsTo: 'mohamad' },
  ];
  assert.deepEqual([...teamBelow(users, 'fikri')].sort(), ['ayman', 'basel', 'fikri']);
  assert.deepEqual([...teamBelow(users, 'ayman')], ['ayman']);
  assert.equal(teamBelow(users, 'mohamad').size, 5);
});

test('a loop in "reports to" does not hang', () => {
  const users = [{ id: 'a', reportsTo: 'b' }, { id: 'b', reportsTo: 'a' }];
  assert.deepEqual([...teamBelow(users, 'a')].sort(), ['a', 'b']);
});

test('only the person who logged an entry can remove it, and only before the final approval', () => {
  assert.equal(removalCheck({ loggedById: 'ayman', status: 'pending' }, 'ayman'), 'ok');
  assert.equal(removalCheck({ loggedById: 'ayman', status: 'manager_ok' }, 'ayman'), 'ok');
  assert.equal(removalCheck({ loggedById: 'ayman', status: 'pending' }, 'owner'), 'not_found');
  assert.equal(removalCheck({ loggedById: 'ayman', status: 'approved' }, 'ayman'), 'not_pending');
  assert.equal(removalCheck({ loggedById: 'ayman', status: 'rejected' }, 'ayman'), 'not_pending');
  assert.equal(removalCheck(null, 'ayman'), 'not_found');
});

// the company as set up: Anas and the owner give the final approval
const people = [
  { id: 'mohamad', final: true }, { id: 'anas', final: true },
  { id: 'fikri', reportsTo: 'anas', final: false }, { id: 'ayman', reportsTo: 'fikri', final: false },
  { id: 'mahmoud', reportsTo: 'anas', final: false }, { id: 'basel', reportsTo: 'mahmoud', final: false },
  { id: 'saad', reportsTo: 'anas', final: false },
];

test('the branch manager approves first: Fikri for Ayman’s crew, Mahmoud for Basel’s, Saad for his own', () => {
  assert.equal(branchManagerOf('ayman', people), 'fikri');
  assert.equal(branchManagerOf('fikri', people), 'fikri'); // Shakeel, Fikri's own worker
  assert.equal(branchManagerOf('basel', people), 'mahmoud');
  assert.equal(branchManagerOf('mahmoud', people), 'mahmoud');
  assert.equal(branchManagerOf('saad', people), 'saad');
  assert.equal(branchManagerOf('mohamad', people), null); // the owner's warehouse workers: final approval only
});

test('approval goes in order: branch manager, then Anas or the owner', () => {
  const e = { status: 'pending', branchManagerId: 'fikri' };
  assert.equal(reviewStep(e, 'fikri', false), 'manager');
  assert.equal(reviewStep(e, 'mahmoud', false), null);
  assert.equal(reviewStep(e, 'anas', true), null); // not before Fikri
  const ok = { status: 'manager_ok', branchManagerId: 'fikri' };
  assert.equal(reviewStep(ok, 'fikri', false), null);
  assert.equal(reviewStep(ok, 'anas', true), 'final');
  assert.equal(reviewStep(ok, 'mohamad', true), 'final');
  assert.equal(reviewStep({ status: 'approved' }, 'mohamad', true), null);
});

test('permissions', () => {
  assert.ok(can('owner', 'products:publish'));
  // the general manager runs the shop like the owner, but does not manage the team
  for (const p of ['products:write', 'products:publish', 'prices:write', 'discounts:write', 'orders:write'] as const) assert.ok(can('general_manager', p), p);
  assert.ok(!can('general_manager', 'users:manage'));
  for (const r of ['manager', 'data_entry'] as const) assert.ok(!can(r, 'products:publish'), r);
  // the store manager sees neither overtime nor the activity log
  for (const p of ['overtime:submit', 'overtime:read', 'overtime:approve', 'audit:read'] as const) assert.ok(!can('manager', p), p);
  assert.ok(can('accountant', 'overtime:pay'));
  assert.ok(!can('owner', 'overtime:pay'));
  assert.ok(!can('accountant', 'overtime:submit'));
  assert.ok(!can('accountant', 'overtime:approve'));
  assert.ok(can('general_manager', 'overtime:approve'));
  assert.ok(!can('supervisor', 'overtime:approve'));
});

test('12-hour times', () => {
  assert.equal(time12('18:30', 'en'), '6:30 PM');
  assert.equal(time12('00:05', 'en'), '12:05 AM');
  assert.equal(time12('12:00', 'ar'), '12:00 مساءً');
  assert.equal(time12('09:15', 'ar'), '9:15 صباحاً');
});

// ----- overtime worked out from normal working hours -----
const { installation, split } = DEFAULT_SHIFT_SETTINGS.shifts;

test('installation day 9–7: only the hours outside it are overtime', () => {
  const r = splitOvertime('07:00', '22:00', installation, false);
  assert.deepEqual(r, { worked: 900, overtime: 300, before: 120, after: 180, gap: 0, offDay: false });
  assert.equal(splitOvertime('09:00', '19:00', installation, false).overtime, 0);
  assert.equal(splitOvertime('17:00', '20:30', installation, false).overtime, 90);
});

test('a day off counts every hour, lunch included', () => {
  assert.equal(splitOvertime('09:00', '19:00', installation, true).overtime, 600);
});

test('showroom and warehouse: the midday break is overtime when worked', () => {
  const r = splitOvertime('09:00', '22:00', split, false);
  assert.equal(r.overtime, 240);
  assert.equal(r.gap, 240);
  assert.equal(splitOvertime('21:00', '23:30', split, false).after, 90);
});

test('work past midnight is overtime', () => {
  const r = splitOvertime('18:00', '02:00', installation, false);
  assert.equal(r.worked, 480);
  assert.equal(r.overtime, 420);
});

test('Friday and public holidays are days off', () => {
  const s = { weekend: [5], holidays: [{ date: '2026-12-08', name: 'Test holiday' }] };
  assert.equal(dayOff('2026-12-04', s).off, true); // a Friday
  assert.equal(dayOff('2026-12-06', s).off, false); // a Sunday
  assert.deepEqual(dayOff('2026-12-08', s), { off: true, holiday: 'Test holiday' });
});

test('the same worker cannot be logged twice for overlapping time', () => {
  assert.ok(stretchesOverlap({ date: '2026-12-06', from: '17:00', to: '20:00' }, { date: '2026-12-06', from: '19:00', to: '22:00' }));
  assert.ok(!stretchesOverlap({ date: '2026-12-06', from: '07:00', to: '09:00' }, { date: '2026-12-06', from: '19:00', to: '22:00' }));
  assert.ok(stretchesOverlap({ date: '2026-12-06', from: '22:00', to: '02:00' }, { date: '2026-12-07', from: '01:00', to: '03:00' }));
});

test('place of work: another place must be typed in', async () => {
  const { OvertimeInput } = await import('../src/store/schemas.js');
  const base = { workerIds: ['a'], date: '2026-12-06', from: '17:00', to: '20:00' };
  assert.ok(OvertimeInput.safeParse({ ...base, place: 'dammam' }).success);
  assert.ok(!OvertimeInput.safeParse({ ...base, place: 'other' }).success);
  assert.ok(OvertimeInput.safeParse({ ...base, place: 'other', placeOther: 'Jubail' }).success);
  assert.ok(!OvertimeInput.safeParse({ ...base, place: 'jeddah' }).success);
});
