import type { Request } from 'express';
import { AuditModel } from './models.js';

export async function audit(
  req: Request,
  action: string,
  entity: string,
  entityId: string,
  summary: string,
  before?: unknown,
  after?: unknown,
) {
  const a = req.admin;
  await AuditModel.create({
    actor: a ? { id: a.id, name: a.name, role: a.role } : undefined,
    action,
    entity,
    entityId,
    summary,
    before,
    after,
  });
}

/** Lists every variant price that changed between two product versions. */
export function priceDiff(
  before: { variants: { sku: string; price: number }[] } | null,
  after: { variants: { sku: string; price: number }[] },
) {
  if (!before) return [];
  const old = new Map(before.variants.map((v) => [v.sku, v.price]));
  return after.variants
    .filter((v) => old.has(v.sku) && old.get(v.sku) !== v.price)
    .map((v) => ({ sku: v.sku, from: old.get(v.sku)!, to: v.price }));
}
