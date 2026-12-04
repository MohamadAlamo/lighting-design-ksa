import { useEffect, useState } from 'react';
import { DiscountInput, PRODUCT_TYPES } from '@schemas';
import { useLang } from '@/i18n';
import { api, ApiError, type StoreProduct } from '@/shop/api';
import { Button, Field, Input, PageTitle, Panel, Select, Toggle } from './ui';

interface Row {
  _id?: string;
  name: string;
  code?: string;
  kind: 'percent' | 'fixed';
  value: number | string;
  scope: 'all' | 'type' | 'product';
  targets: string[];
  startsAt?: string;
  endsAt?: string;
  usageLimit?: number | string;
  used?: number;
  active: boolean;
}
const blank: Row = { name: '', code: '', kind: 'percent', value: '', scope: 'all', targets: [], active: true };
const day = (s?: string) => (s ? s.slice(0, 10) : '');

export default function DiscountsPage() {
  const { t, bi, label, money } = useLang();
  const [rows, setRows] = useState<Row[]>([]);
  const [products, setProducts] = useState<(StoreProduct & { _id: string })[]>([]);
  const [edit, setEdit] = useState<Row | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const load = () => api<{ items: Row[] }>('/admin/discounts').then((r) => setRows(r.items));
  useEffect(() => {
    void load();
    void api<{ items: (StoreProduct & { _id: string })[] }>('/admin/products').then((r) => setProducts(r.items));
  }, []);

  const save = async () => {
    if (!edit) return;
    const body = { ...edit, code: edit.code || undefined, usageLimit: edit.usageLimit || undefined, startsAt: edit.startsAt || undefined, endsAt: edit.endsAt || undefined };
    const parsed = DiscountInput.safeParse(body);
    if (!parsed.success) {
      const m: Record<string, string> = {};
      parsed.error.issues.forEach((i) => (m[i.path.join('.')] ||= i.message));
      return setErrors(m);
    }
    try {
      await api(edit._id ? `/admin/discounts/${edit._id}` : '/admin/discounts', { method: edit._id ? 'PUT' : 'POST', json: parsed.data });
      setEdit(null);
      setErrors({});
      void load();
    } catch (e) {
      setErrors({ code: (e as ApiError).message });
    }
  };
  const remove = async (r: Row) => {
    if (!window.confirm(t('admin.confirmDelete'))) return;
    await api(`/admin/discounts/${r._id}`, { method: 'DELETE' });
    void load();
  };

  const targetOptions = edit?.scope === 'type'
    ? PRODUCT_TYPES.map((k) => ({ id: k, name: label('type', k) }))
    : products.map((p) => ({ id: p._id, name: bi(p.name) }));

  return (
    <>
      <PageTitle actions={<Button onClick={() => { setEdit({ ...blank }); setErrors({}); }}>{t('admin.newDiscount')}</Button>}>{t('admin.discounts')}</PageTitle>

      {edit ? (
        <div className="mb-6">
          <Panel title={edit._id ? edit.name : t('admin.newDiscount')} actions={<div className="flex gap-3"><Button tone="ghost" onClick={() => setEdit(null)}>{t('admin.cancel')}</Button><Button onClick={save}>{t('admin.save')}</Button></div>}>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Field label={t('admin.discountName')} error={errors.name}><Input value={edit.name} error={errors.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
              <Field label={t('admin.code')} error={errors.code}><Input dir="ltr" value={edit.code ?? ''} error={errors.code} onChange={(e) => setEdit({ ...edit, code: e.target.value.toUpperCase() })} /></Field>
              <Field label={t('admin.kind')}>
                <Select value={edit.kind} onChange={(e) => setEdit({ ...edit, kind: e.target.value as Row['kind'] })}>
                  <option value="percent">{t('admin.percent')}</option><option value="fixed">{t('admin.fixed')}</option>
                </Select>
              </Field>
              <Field label={t('admin.value')} error={errors.value}><Input type="number" min="0" value={edit.value} error={errors.value} onChange={(e) => setEdit({ ...edit, value: e.target.value })} /></Field>
              <Field label={t('admin.scope')}>
                <Select value={edit.scope} onChange={(e) => setEdit({ ...edit, scope: e.target.value as Row['scope'], targets: [] })}>
                  <option value="all">{t('admin.scopeAll')}</option><option value="type">{t('admin.scopeType')}</option><option value="product">{t('admin.scopeProduct')}</option>
                </Select>
              </Field>
              <Field label={t('admin.starts')}><Input type="date" value={day(edit.startsAt)} onChange={(e) => setEdit({ ...edit, startsAt: e.target.value })} /></Field>
              <Field label={t('admin.ends')} error={errors.endsAt}><Input type="date" value={day(edit.endsAt)} error={errors.endsAt} onChange={(e) => setEdit({ ...edit, endsAt: e.target.value })} /></Field>
              <Field label={t('admin.usageLimit')}><Input type="number" min="0" value={edit.usageLimit ?? ''} onChange={(e) => setEdit({ ...edit, usageLimit: e.target.value })} /></Field>
            </div>
            {edit.scope !== 'all' ? (
              <div className="mt-5">
                {errors.targets ? <p className="mb-2 text-[0.78rem] text-[#e08b77]">{errors.targets}</p> : null}
                <div className="flex max-h-48 flex-wrap gap-2 overflow-y-auto">
                  {targetOptions.map((o) => {
                    const on = edit.targets.includes(o.id);
                    return (
                      <button key={o.id} type="button" onClick={() => setEdit({ ...edit, targets: on ? edit.targets.filter((x) => x !== o.id) : [...edit.targets, o.id] })}
                        className={`rounded-full border px-3.5 py-1.5 text-[0.78rem] ${on ? 'border-gold bg-copper/20 text-cream' : 'border-[rgba(176,162,141,0.28)] text-muted'}`}>
                        {o.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}
            <div className="mt-5"><Toggle checked={edit.active} onChange={(v) => setEdit({ ...edit, active: v })} label={edit.active ? t('admin.active') : t('admin.inactive')} /></div>
          </Panel>
        </div>
      ) : null}

      <div className="overflow-x-auto border border-[rgba(176,162,141,0.16)]">
        <table className="w-full min-w-[640px] text-[0.86rem]">
          <tbody>
            {rows.map((r) => (
              <tr key={r._id} className="border-b border-[rgba(176,162,141,0.1)]">
                <td className="p-3"><span className="block text-cream">{r.name}</span><span className="text-[0.75rem] text-gold" dir="ltr">{r.code || '—'}</span></td>
                <td className="p-3 text-gold">{r.kind === 'percent' ? `${r.value}%` : money(Number(r.value))}</td>
                <td className="p-3 text-muted">{r.scope === 'all' ? t('admin.scopeAll') : r.scope === 'type' ? r.targets.map((x) => label('type', x)).join('، ') : `${r.targets.length} ×`}</td>
                <td className="p-3 text-muted" dir="ltr">{day(r.startsAt) || '…'} → {day(r.endsAt) || '…'}</td>
                <td className="p-3 text-muted">{t('admin.used')}: {r.used ?? 0}{r.usageLimit ? ` / ${r.usageLimit}` : ''}</td>
                <td className="p-3">{r.active ? <span className="text-gold">{t('admin.active')}</span> : <span className="text-muted">{t('admin.inactive')}</span>}</td>
                <td className="whitespace-nowrap p-3 text-end">
                  <button type="button" className="me-4 text-[0.8rem] text-gold" onClick={() => { setEdit({ ...r }); setErrors({}); }}>{t('admin.edit')}</button>
                  <button type="button" className="text-[0.8rem] text-[#e08b77]" onClick={() => void remove(r)}>{t('admin.delete')}</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
