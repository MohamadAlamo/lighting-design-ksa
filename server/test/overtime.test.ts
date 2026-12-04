import { test } from 'node:test';
import assert from 'node:assert/strict';
import { minutesBetween, removalCheck, teamBelow } from '../src/store/overtime-rules.js';
import { can } from '../src/store/schemas.js';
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

test('only the person who logged an entry can remove it, and only while pending', () => {
  assert.equal(removalCheck({ loggedById: 'ayman', status: 'pending' }, 'ayman'), 'ok');
  assert.equal(removalCheck({ loggedById: 'ayman', status: 'pending' }, 'owner'), 'not_found');
  assert.equal(removalCheck({ loggedById: 'ayman', status: 'approved' }, 'ayman'), 'not_pending');
  assert.equal(removalCheck(null, 'ayman'), 'not_found');
});

test('permissions', () => {
  assert.ok(can('owner', 'products:publish'));
  for (const r of ['general_manager', 'manager', 'data_entry'] as const) assert.ok(!can(r, 'products:publish'), r);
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
