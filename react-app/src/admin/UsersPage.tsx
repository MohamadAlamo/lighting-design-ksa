import { useEffect, useState } from 'react';
import { AdminUserInput, AdminUserUpdate, ROLES, STAFF_PLACE_KEYS, STAFF_PLACE_NAMES, type Role, type StaffPlace } from '@schemas';
import { useLang } from '@/i18n';
import { api, ApiError } from '@/shop/api';
import { Button, Field, Input, PageTitle, Panel, Select, useMe } from './ui';
import { PasswordPeek } from './Passwords';

interface U {
  _id: string;
  email: string;
  name: string;
  role: Role;
  active: boolean;
  lastLoginAt?: string;
  createdAt?: string;
  reportsTo?: string | null;
  phone?: string | null;
  branch?: StaffPlace | null;
}

/** +9665XXXXXXXX → 05XXXXXXXX, the way people type it */
const localPhone = (p?: string | null) => (p ? `0${p.slice(4)}` : '');

const blankAdd = { email: '', name: '', role: 'supervisor' as Role, password: '', reportsTo: '', phone: '', branch: '' };

export default function UsersPage() {
  const { t, lang } = useLang();
  const me = useMe();
  const [rows, setRows] = useState<U[]>([]);
  const [form, setForm] = useState(blankAdd);
  const [open, setOpen] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<string | null>(null);
  const [edit, setEdit] = useState({ name: '', email: '', phone: '', branch: '', password: '' });
  const [editErrors, setEditErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState('');

  const load = () => api<{ items: U[] }>('/admin/users').then((r) => setRows(r.items));
  useEffect(() => void load(), []);

  // friendly messages instead of the validator's English
  const fieldError = (field: string) =>
    ({ email: t('admin.badEmail'), phone: t('admin.badPhone'), password: t('admin.passwordMin'), name: t('admin.nameRequired') })[field] ?? t('admin.checkField');
  const issuesToErrors = (issues: { path: (string | number)[] }[]) => {
    const m: Record<string, string> = {};
    issues.forEach((i) => (m[String(i.path[0])] ||= fieldError(String(i.path[0]))));
    return m;
  };
  const serverError = (e: unknown): Record<string, string> => {
    const err = e as ApiError;
    return err.status === 409 ? { email: t('admin.emailTaken') } : { form: err.message };
  };

  const add = async () => {
    const p = AdminUserInput.safeParse(form);
    if (!p.success) return setErrors(issuesToErrors(p.error.issues));
    try {
      await api('/admin/users', { method: 'POST', json: p.data });
      setOpen(false);
      setForm(blankAdd);
      setErrors({});
      void load();
    } catch (e) {
      setErrors(serverError(e));
    }
  };

  const startEdit = (u: U) => {
    setEditing(u._id);
    setEdit({ name: u.name, email: u.email, phone: localPhone(u.phone), branch: u.branch ?? '', password: '' });
    setEditErrors({});
    setNotice('');
  };

  const saveEdit = async (u: U) => {
    // send only what changed; an empty password field means "keep the current one"
    const draft: Record<string, unknown> = {};
    if (edit.name.trim() !== u.name) draft.name = edit.name;
    if (edit.email.trim().toLowerCase() !== u.email) draft.email = edit.email;
    if (edit.phone.trim() !== localPhone(u.phone)) draft.phone = edit.phone;
    if (edit.branch !== (u.branch ?? '')) draft.branch = edit.branch;
    if (edit.password) draft.password = edit.password;
    if (!Object.keys(draft).length) return setEditing(null);
    const p = AdminUserUpdate.safeParse(draft);
    if (!p.success) return setEditErrors(issuesToErrors(p.error.issues));
    try {
      const r = await api<{ signedOut: boolean }>(`/admin/users/${u._id}`, { method: 'PATCH', json: p.data });
      setEditing(null);
      setNotice(r.signedOut ? t('admin.savedSignedOut', { name: edit.name || u.name }) : t('admin.saved'));
      void load();
    } catch (e) {
      setEditErrors(serverError(e));
    }
  };

  const people = rows.filter((x) => x.active);
  const ReportsTo = ({ value, onChange, self }: { value: string; onChange: (v: string) => void; self?: string }) => (
    <Select value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{t('admin.reportsToNone')}</option>
      {people.filter((x) => x._id !== self).map((x) => <option key={x._id} value={x._id}>{x.name}</option>)}
    </Select>
  );
  const BranchSelect = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
    <Select value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{t('admin.noBranch')}</option>
      {STAFF_PLACE_KEYS.map((k) => <option key={k} value={k}>{STAFF_PLACE_NAMES[k][lang]}</option>)}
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
      {notice ? <p className="mb-4 rounded-2xl border border-[rgba(210,171,110,0.3)] bg-[rgba(179,120,74,0.07)] px-4 py-3 text-[0.86rem] text-cream">{notice}</p> : null}
      {open ? (
        <div className="mb-6">
          <Panel actions={<div className="flex gap-3"><Button tone="ghost" onClick={() => setOpen(false)}>{t('admin.cancel')}</Button><Button onClick={add}>{t('admin.save')}</Button></div>}>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Field label={t('admin.name')} error={errors.name}><Input value={form.name} error={errors.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
              <Field label={t('admin.email')} error={errors.email}><Input dir="ltr" type="email" value={form.email} error={errors.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
              <Field label={t('admin.mobile')} error={errors.phone}><Input dir="ltr" inputMode="tel" placeholder="05XXXXXXXX" value={form.phone} error={errors.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
              <Field label={t('admin.branch')}><BranchSelect value={form.branch} onChange={(v) => setForm({ ...form, branch: v })} /></Field>
              <Field label={t('admin.role')}>
                <Select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>
                  {ROLES.map((r) => <option key={r} value={r}>{t(`admin.roles.${r}`)}</option>)}
                </Select>
              </Field>
              <Field label={t('admin.reportsTo')} hint={t('admin.reportsToHint')}>
                <ReportsTo value={form.reportsTo} onChange={(v) => setForm({ ...form, reportsTo: v })} />
              </Field>
              <Field label={t('admin.password')} error={errors.password} hint={t('admin.passwordMin')}>
                <Input dir="ltr" type="password" autoComplete="new-password" value={form.password} error={errors.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
              </Field>
            </div>
            {errors.form ? <p className="mt-3 text-[0.8rem] text-[#e08b77]">{errors.form}</p> : null}
          </Panel>
        </div>
      ) : null}
      <div className="overflow-x-auto rounded-2xl border border-[rgba(176,162,141,0.16)]">
        <table className="w-full min-w-[900px] table-fixed text-[0.86rem]">
          <colgroup>
            <col className="w-[22%]" /><col className="w-[13%]" /><col className="w-[15%]" /><col className="w-[15%]" /><col className="w-[16%]" /><col className="w-[19%]" />
          </colgroup>
          <thead>
            <tr className="border-b border-[rgba(176,162,141,0.16)] text-start text-[0.68rem] uppercase tracking-[0.12em] text-muted">
              <th className="p-3 text-start font-normal">{t('admin.name')}</th>
              <th className="p-3 text-start font-normal">{t('admin.branch')}</th>
              <th className="p-3 text-start font-normal">{t('admin.role')}</th>
              <th className="p-3 text-start font-normal">{t('admin.reportsTo')}</th>
              <th className="p-3 text-start font-normal">{t('admin.lastLogin')}</th>
              <th className="p-3" />
            </tr>
          </thead>
          <tbody>
            {rows.map((u) => {
              const self = u._id === me.id;
              return [
                <tr key={u._id} className={`align-middle border-b border-[rgba(176,162,141,0.1)] ${u.active ? '' : 'opacity-50'}`}>
                  <td className="p-3">
                    <span className="block text-cream">{u.name}{self ? <span className="ms-2 text-[0.72rem] text-gold">({t('admin.you')})</span> : null}</span>
                    <span className="block text-[0.75rem] text-muted" dir="ltr">{u.email}</span>
                    <span className="block text-[0.75rem] text-muted" dir="ltr">{localPhone(u.phone) || '—'}</span>
                  </td>
                  <td className="p-3">
                    <span className="text-cream">{u.branch ? STAFF_PLACE_NAMES[u.branch]?.[lang] ?? u.branch : '—'}</span>
                  </td>
                  <td className="p-3">
                    <Select value={u.role} disabled={self} onChange={(e) => void patch(u, { role: e.target.value as Role })}>
                      {ROLES.map((r) => <option key={r} value={r}>{t(`admin.roles.${r}`)}</option>)}
                    </Select>
                  </td>
                  <td className="p-3">
                    {self ? <span className="text-muted">—</span> : <ReportsTo value={u.reportsTo ?? ''} self={u._id} onChange={(v) => void patch(u, { reportsTo: v })} />}
                  </td>
                  <td className="p-3 text-[0.78rem] text-muted">
                    <span className="block whitespace-nowrap text-sand">{fmt(u.lastLoginAt)}</span>
                    <span className="block whitespace-nowrap text-[0.72rem]">{t('admin.addedOn')}: {fmt(u.createdAt)}</span>
                  </td>
                  <td className="p-3 text-end">
                    <div className="flex justify-end gap-2">
                      <Button tone="ghost" onClick={() => (editing === u._id ? setEditing(null) : startEdit(u))}>{t('admin.edit')}</Button>
                      {self ? null : (
                        <Button tone={u.active ? 'danger' : 'ghost'} onClick={() => void patch(u, { active: !u.active })}>
                          {u.active ? t('admin.disable') : t('admin.enable')}
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>,
                editing === u._id ? (
                  <tr key={`${u._id}-edit`} className="border-b border-[rgba(176,162,141,0.1)]">
                    <td colSpan={6} className="p-3">
                      <Panel actions={<div className="flex gap-3"><Button tone="ghost" onClick={() => setEditing(null)}>{t('admin.cancel')}</Button><Button onClick={() => void saveEdit(u)}>{t('admin.save')}</Button></div>}>
                        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                          <Field label={t('admin.name')} error={editErrors.name}><Input value={edit.name} error={editErrors.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
                          <Field label={t('admin.email')} error={editErrors.email}><Input dir="ltr" type="email" value={edit.email} error={editErrors.email} onChange={(e) => setEdit({ ...edit, email: e.target.value })} /></Field>
                          <Field label={t('admin.mobile')} error={editErrors.phone}><Input dir="ltr" inputMode="tel" placeholder="05XXXXXXXX" value={edit.phone} error={editErrors.phone} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} /></Field>
                          <Field label={t('admin.branch')}><BranchSelect value={edit.branch} onChange={(v) => setEdit({ ...edit, branch: v })} /></Field>
                          <Field label={t('admin.newPassword')} error={editErrors.password} hint={t('admin.newPasswordHint')}>
                            <Input dir="ltr" type="password" autoComplete="new-password" value={edit.password} error={editErrors.password} onChange={(e) => setEdit({ ...edit, password: e.target.value })} />
                          </Field>
                        </div>
                        {me.role === 'owner' && !self ? <div className="mt-4"><PasswordPeek key={u._id} url={`/admin/users/${u._id}/password`} /></div> : null}
                        <p className="mt-3 text-[0.78rem] text-muted">{self ? t('admin.editSelfNote') : t('admin.editSignOutNote')}</p>
                        {editErrors.form ? <p className="mt-2 text-[0.8rem] text-[#e08b77]">{editErrors.form}</p> : null}
                      </Panel>
                    </td>
                  </tr>
                ) : null,
              ];
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
