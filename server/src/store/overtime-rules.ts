/**
 * Overtime rules with no database or HTTP in them, so they can be tested on their own.
 * The hour-splitting rules live in schemas.ts so the admin page can show the same numbers before saving.
 */
export { dayOff, splitOvertime, stretchesOverlap } from './schemas.js';

/** Minutes between two HH:mm times; an end earlier than the start means the shift ran past midnight. */
export function minutesBetween(from: string, to: string) {
  const m = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  const d = m(to) - m(from);
  return d > 0 ? d : d + 24 * 60;
}

/** The person and everyone below them through "reports to", at any depth (e.g. Fikri → Ayman → Ayman's team). */
export function teamBelow(users: { id: string; reportsTo?: string | null }[], rootId: string): Set<string> {
  const below = new Map<string, string[]>();
  for (const u of users) if (u.reportsTo) below.set(u.reportsTo, [...(below.get(u.reportsTo) ?? []), u.id]);
  const scope = new Set([rootId]);
  const queue = [rootId];
  while (queue.length) for (const id of below.get(queue.shift()!) ?? []) if (!scope.has(id)) (scope.add(id), queue.push(id));
  return scope;
}

/** For transparency, anyone — owner included — can remove only an entry they logged themselves, and only while pending. */
export function removalCheck(entry: { loggedById?: string | null; status: string } | null, adminId: string): 'ok' | 'not_found' | 'not_pending' {
  if (!entry || entry.loggedById !== adminId) return 'not_found';
  if (entry.status !== 'pending') return 'not_pending';
  return 'ok';
}
