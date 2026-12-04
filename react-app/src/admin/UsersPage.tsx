import { useEffect, useState } from 'react';
import { AdminUserInput, ROLES, type Role } from '@schemas';
import { useLang } from '@/i18n';
import { api, ApiError } from '@/shop/api';
import { Button, Field, Input, PageTitle, Panel, Select, useMe } from './ui';

interface U { _id: string; email: string; name: string; role: Role; active: boolean; lastLoginAt?: string; reportsTo?: string | null }

export default function UsersPage() {
  const { t, lang } = useLang();
  const me = useMe();
  const [rows, setRows] = useState<U[]>([]);
  const [form, setForm] = useState({ email: '', name: '', role: 'supervisor' as Role, password: '', reportsTo: '' });
  const [open, setOpen] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const load = () => api<{ items: U[] }>('/admin/users').then((r) => setRows(r.items));
  useEffect(() => void load(), []);

  const add = async () => {
    const p = AdminUserInput.safeParse(form);
    if (!p.success) {
      const m: Record<string, string> = {};
      p.error.issues.forEach((i) => (m[String(i.path[0])] ||= i.message));
      return setErrors(m);
    }
    try {
      await api('/admin/users', { method: 'POST', json: p.data });
      setOpen(false);
      setForm({ email: '', name: '', role: 'supervisor', password: '', reportsTo: '' });
      setErrors({});
      void load();
    } catch (e) {
      setErrors({ email: (e as ApiError).message });
    }
  };
  const people = rows.filter((x) => x.active);
  const ReportsTo = ({ value, onChange, self }: { value: string; onChange: (v: string) => void; self?: string }) => (
    <Select value={value} onChange={(e) => onChange(e.target.value)} className="max-w-[12rem]">
      <option value="">{t('admin.reportsToNone')}</option>
      {people.filter((x) => x._id !== self).map((x) => <option key={x._id} value={x._id}>{x.name}</option>)}
    </Select>
  );
  const patch = async (u: U, body: Partial<U>) => {
    await api(`/admin/users/${u._id}`, { method: 'PATCH', json: body });
    void load();
  };
  const fmt = (s?: string) => (s ? new Date(s).toLocaleString(lang === 'ar' ? 'ar-SA-u-nu-latn' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '—');

  return (
    <>
      <PageTitle actions={<Button onClick={() => setOpen(!open)}>{t('admin.addUser')}</Button>}>{t('admin.users')}</PageTitle>
      {open ? (
        <div className="mb-6">
          <Panel actions={<div className="flex gap-3"><Button tone="ghost" onClick={() => setOpen(false)}>{t('admin.cancel')}</Button><Button onClick={add}>{t('admin.save')}</Button></div>}>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <Field label={t('admin.name')} error={errors.name}><Input value={form.name} error={errors.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
              <Field label={t('admin.email')} error={errors.email}><Input dir="ltr" type="email" value={form.email} error={errors.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
              <Field label={t('admin.role')}>
                <Select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>
                  {ROLES.map((r) => <option key={r} value={r}>{t(`admin.roles.${r}`)}</option>)}
                </Select>
              </Field>
              <Field label={t('admin.reportsTo')} hint={t('admin.reportsToHint')}>
                <ReportsTo value={form.reportsTo} onChange={(v) => setForm({ ...form, reportsTo: v })} />
              </Field>
              <Field label={t('admin.password')} error={errors.password} hint="10+">
                <Input dir="ltr" type="password" autoComplete="new-password" value={form.password} error={errors.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
              </Field>
            </div>
          </Panel>
        </div>
      ) : null}
      <div className="overflow-x-auto border border-[rgba(176,162,141,0.16)]">
        <table className="w-full min-w-[640px] text-[0.86rem]">
          <tbody>
            {rows.map((u) => {
              const self = u._id === me.id;
              return (
                <tr key={u._id} className={`border-b border-[rgba(176,162,141,0.1)] ${u.active ? '' : 'opacity-50'}`}>
                  <td className="p-3"><span className="block text-cream">{u.name}</span><span className="text-[0.75rem] text-muted" dir="ltr">{u.email}</span></td>
                  <td className="p-3">
                    <Select value={u.role} disabled={self} onChange={(e) => void patch(u, { role: e.target.value as Role })} className="max-w-[11rem]">
                      {ROLES.map((r) => <option key={r} value={r}>{t(`admin.roles.${r}`)}</option>)}
                    </Select>
                  </td>
                  <td className="p-3">
                    <span className="mb-1 block text-[0.68rem] uppercase tracking-[0.12em] text-muted">{t('admin.reportsTo')}</span>
                    <ReportsTo value={u.reportsTo ?? ''} self={u._id} onChange={(v) => void patch(u, { reportsTo: v })} />
                  </td>
                  <td className="p-3 text-muted">{t('admin.lastLogin')}: {fmt(u.lastLoginAt)}</td>
                  <td className="p-3 text-end">
                    {self ? null : (
                      <Button tone={u.active ? 'danger' : 'ghost'} onClick={() => void patch(u, { active: !u.active })}>
                        {u.active ? t('admin.disable') : t('admin.enable')}
                      </Button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
