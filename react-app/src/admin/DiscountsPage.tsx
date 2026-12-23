import { useEffect, useState } from 'react';
import { DiscountInput } from '@schemas';
import { useLang } from '@/i18n';
import { api, ApiError } from '@/shop/api';
import { Button, Field, Input, PageTitle, Panel, Toggle } from './ui';
import { DateInput } from './Pickers';

/** Discount codes the customer types at checkout. A sale on one piece is set on the product itself. */
interface Row {
  _id?: string;
  name: string;
  code: string;
  value: number | string;
  endsAt?: string; // YYYY-MM-DD in the form; an ISO time from the server
  used?: number;
  active: boolean;
}
const blank: Row = { name: '', code: '', value: '', endsAt: '', active: true };
const saudiDay = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' }) : '');
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });

export default function DiscountsPage() {
  const { t } = useLang();
  const [rows, setRows] = useState<Row[]>([]);
  const [edit, setEdit] = useState<Row | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const load = () => api<{ items: Row[] }>('/admin/discounts').then((r) => setRows(r.items));
  useEffect(() => void load(), []);

  const friendly = (field: string) =>
    ({ name: t('admin.codeNameRequired'), code: t('admin.codeFormat'), value: t('admin.codePercentRange') })[field] ?? t('admin.checkField');

  const save = async () => {
    if (!edit) return;
    // a code works until the end of its last day, Saudi time
    const body = { name: edit.name, code: edit.code, value: edit.value, active: edit.active, endsAt: edit.endsAt ? `${edit.endsAt}T23:59:59+03:00` : undefined };
    const parsed = DiscountInput.safeParse(body);
    if (!parsed.success) {
      const m: Record<string, string> = {};
      parsed.error.issues.forEach((i) => (m[String(i.path[0])] ||= friendly(String(i.path[0]))));
      return setErrors(m);
    }
    try {
      await api(edit._id ? `/admin/discounts/${edit._id}` : '/admin/discounts', { method: edit._id ? 'PUT' : 'POST', json: parsed.data });
      setEdit(null);
      setErrors({});
      void load();
    } catch (e) {
      const err = e as ApiError;
      setErrors({ code: err.status === 409 ? t('admin.codeTaken') : err.message });
    }
  };
  const remove = async (r: Row) => {
    if (!window.confirm(t('admin.confirmDelete'))) return;
    await api(`/admin/discounts/${r._id}`, { method: 'DELETE' });
    void load();
  };
  const ended = (r: Row) => !!r.endsAt && new Date(r.endsAt).getTime() <= Date.now();

  return (
    <>
      <PageTitle actions={<Button onClick={() => { setEdit({ ...blank }); setErrors({}); }}>{t('admin.newCode')}</Button>}>{t('admin.discounts')}</PageTitle>
      <p className="-mt-4 mb-6 text-[0.84rem] text-muted">{t('admin.codesHint')}</p>

      {edit ? (
        <div className="mb-6">
          <Panel title={edit._id ? edit.code : t('admin.newCode')} actions={<div className="flex gap-3"><Button tone="ghost" onClick={() => setEdit(null)}>{t('admin.cancel')}</Button><Button onClick={save}>{t('admin.save')}</Button></div>}>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Field label={t('admin.discountName')} error={errors.name} hint={t('admin.codeNameHint')}><Input value={edit.name} error={errors.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
              <Field label={t('admin.code')} error={errors.code}><Input dir="ltr" placeholder="RAMADAN10" value={edit.code} error={errors.code} onChange={(e) => setEdit({ ...edit, code: e.target.value.toUpperCase().replace(/\s/g, '') })} /></Field>
              <Field label={t('admin.salePercent')} error={errors.value}><Input dir="ltr" type="number" min="1" max="90" step="1" value={edit.value} error={errors.value} onChange={(e) => setEdit({ ...edit, value: e.target.value })} /></Field>
              <Field label={t('admin.saleEnds')} hint={t('admin.saleEndsHint')}><DateInput min={today()} value={edit.endsAt ?? ''} onChange={(v) => setEdit({ ...edit, endsAt: v })} /></Field>
            </div>
            <div className="mt-5"><Toggle checked={edit.active} onChange={(v) => setEdit({ ...edit, active: v })} label={edit.active ? t('admin.active') : t('admin.inactive')} /></div>
          </Panel>
        </div>
      ) : null}

      {rows.length ? (
        <div className="overflow-x-auto rounded-2xl border border-[rgba(176,162,141,0.16)]">
          <table className="ld-stack w-full min-w-[640px] text-[0.86rem]">
            <tbody>
              {rows.map((r) => (
                <tr key={r._id} className="border-b border-[rgba(176,162,141,0.1)]">
                  <td className="p-3"><span className="block text-[1rem] text-gold" dir="ltr">{r.code}</span><span className="text-[0.78rem] text-muted">{r.name}</span></td>
                  <td className="p-3"><span className="ld-sale">−{r.value}%</span></td>
                  <td className="p-3 text-muted">{r.endsAt ? t('admin.codeUntil', { date: saudiDay(r.endsAt) }) : t('admin.codeNoEnd')}</td>
                  <td className="p-3 text-muted">{t('admin.used')}: {r.used ?? 0}</td>
                  <td className="p-3">
                    {ended(r) ? <span className="text-muted">{t('admin.saleEnded')}</span> : r.active ? <span className="text-gold">{t('admin.active')}</span> : <span className="text-muted">{t('admin.inactive')}</span>}
                  </td>
                  <td className="whitespace-nowrap p-3 text-end">
                    <button type="button" className="me-4 text-[0.8rem] text-gold" onClick={() => { setEdit({ ...r, endsAt: saudiDay(r.endsAt) }); setErrors({}); }}>{t('admin.edit')}</button>
                    <button type="button" className="text-[0.8rem] text-[#e08b77]" onClick={() => void remove(r)}>{t('admin.delete')}</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="rounded-2xl border border-[rgba(176,162,141,0.16)] px-4 py-6 text-center text-[0.86rem] text-muted">{t('admin.noCodes')}</p>
      )}
    </>
  );
}
