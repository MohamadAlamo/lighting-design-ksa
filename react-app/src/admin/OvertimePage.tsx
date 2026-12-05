import { useEffect, useMemo, useState } from 'react';
import type { OvertimeView, WorkerView } from '@schemas';
import { useLang } from '@/i18n';
import { api, ApiError } from '@/shop/api';
import { time12 } from './time';
import { Button, Field, Input, PageTitle, Panel, Select, Toggle, useCan, useMe } from './ui';

const riyadhToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh' }).format(new Date());
const hours = (min: number) => Math.round((min / 60) * 100) / 100;
function minutesBetween(from: string, to: string) {
  if (!/^\d{2}:\d{2}$/.test(from) || !/^\d{2}:\d{2}$/.test(to)) return 0;
  const m = (x: string) => Number(x.slice(0, 2)) * 60 + Number(x.slice(3, 5));
  const d = m(to) - m(from);
  return d > 0 ? d : d + 1440;
}
const tone: Record<string, string> = {
  pending: 'bg-gold text-ink',
  approved: 'bg-[#3f5b45] text-cream',
  rejected: 'border border-[#c0614d]/60 text-[#e08b77]',
};

function Workers({ workers, reload, managers, canEdit }: { workers: WorkerView[]; reload: () => void; managers: { id: string; name: string }[]; canEdit: boolean }) {
  const { t } = useLang();
  const empty = { id: '', name: '', employeeNo: '', managerId: managers[0]?.id ?? '', active: true, phone: '', password: '' };
  const [edit, setEdit] = useState<typeof empty | null>(null);
  const [err, setErr] = useState('');
  const save = async () => {
    if (!edit) return;
    setErr('');
    if (!edit.managerId) return setErr(t('admin.otPickManager'));
    try {
      const body = { name: edit.name, employeeNo: edit.employeeNo, managerId: edit.managerId, active: edit.active, phone: edit.phone, password: edit.password };
      await api(edit.id ? `/admin/workers/${edit.id}` : '/admin/workers', { method: edit.id ? 'PUT' : 'POST', json: body });
      setEdit(null);
      reload();
    } catch (e) {
      const ae = e as ApiError;
      setErr(ae.status === 400 ? t('admin.otWorkerInvalid') : ae.message);
    }
  };
  const byManager = new Map<string, WorkerView[]>();
  for (const w of workers) byManager.set(w.managerName, [...(byManager.get(w.managerName) ?? []), w]);
  return (
    <Panel title={t('admin.otWorkers')} actions={canEdit ? <Button tone="ghost" onClick={() => setEdit(empty)}>{t('admin.otAddWorker')}</Button> : null}>
      {!canEdit ? <p className="mb-3 text-[0.8rem] text-muted">{t('admin.otOwnerAdds')}</p> : null}
      {edit ? (
        <div className="mb-5 grid gap-3 rounded-[18px] border border-[rgba(176,162,141,0.16)] p-4 md:grid-cols-3">
          <Field label={t('admin.name')}><Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
          <Field label={t('admin.otEmployeeNo')}><Input dir="ltr" value={edit.employeeNo} onChange={(e) => setEdit({ ...edit, employeeNo: e.target.value })} /></Field>
          <Field label={t('admin.otManager')}>
            <Select value={edit.managerId} onChange={(e) => setEdit({ ...edit, managerId: e.target.value })}>
              <option value="">{t('checkout.choose')}</option>
              {managers.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </Select>
          </Field>
          <Field label={t('admin.otPhone')} hint={t('admin.otPhoneHint')}><Input dir="ltr" inputMode="tel" placeholder="05XXXXXXXX" value={edit.phone} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} /></Field>
          <Field label={edit.id ? t('admin.otNewPassword') : t('admin.otPassword')} hint={t('admin.otPasswordHint')}>
            <Input dir="ltr" value={edit.password} onChange={(e) => setEdit({ ...edit, password: e.target.value })} autoComplete="off" />
          </Field>
          <div className="flex items-end"><Toggle checked={edit.active} onChange={(v) => setEdit({ ...edit, active: v })} label={t('admin.active')} /></div>
          <div className="flex gap-2 md:col-span-3">
            <Button onClick={() => void save()}>{t('admin.save')}</Button>
            <Button tone="ghost" onClick={() => setEdit(null)}>{t('admin.cancel')}</Button>
            {err ? <span className="self-center text-[0.8rem] text-[#e08b77]">{err}</span> : null}
          </div>
        </div>
      ) : null}
      {!workers.length ? <p className="text-[0.85rem] text-muted">{t('admin.otNoWorkers')}</p> : null}
      <div className="flex flex-col gap-4">
        {[...byManager.entries()].map(([mgr, list]) => (
          <div key={mgr}>
            <span className="mb-2 block text-[0.7rem] uppercase tracking-[0.14em] text-copper">{mgr}</span>
            <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {list.map((w) => (
                <li key={w.id} className={`flex items-center justify-between gap-3 rounded-[12px] border border-[rgba(176,162,141,0.14)] px-3.5 py-2 ${w.active ? '' : 'opacity-50'}`}>
                  <span className="min-w-0">
                    <span className="block truncate">{w.name}</span>
                    <span className="text-[0.72rem] text-muted">
                      {[w.employeeNo, w.canLogin ? t('admin.otCanLogin') : t('admin.otNoLogin')].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  {canEdit ? (
                    <button type="button" className="text-[0.75rem] text-gold" onClick={() => setEdit({ id: w.id, name: w.name, employeeNo: w.employeeNo, managerId: w.managerId, active: w.active, phone: w.phone ? `0${w.phone.slice(4)}` : '', password: '' })}>
                      {t('admin.edit')}
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Panel>
  );
}

function LogForm({ workers, onDone }: { workers: WorkerView[]; onDone: () => void }) {
  const { t } = useLang();
  const [date, setDate] = useState(riyadhToday());
  const [from, setFrom] = useState('17:00');
  const [to, setTo] = useState('20:00');
  const [note, setNote] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const active = workers.filter((w) => w.active);
  const mins = minutesBetween(from, to);
  const submit = async () => {
    setMsg('');
    if (!picked.length) return setMsg(t('admin.otPickWorkers'));
    setBusy(true);
    try {
      await api('/admin/overtime', { method: 'POST', json: { workerIds: picked, date, from, to, note } });
      setPicked([]);
      setNote('');
      setMsg(t('admin.otSaved'));
      onDone();
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Panel title={t('admin.otLog')}>
      <div className="grid gap-4 md:grid-cols-4">
        <Field label={t('admin.date')}><Input type="date" dir="ltr" value={date} max={riyadhToday()} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label={t('admin.otFrom')}><Input type="time" dir="ltr" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
        <Field label={t('admin.otTo')} hint={mins && to <= from ? t('admin.otNextDay') : undefined}><Input type="time" dir="ltr" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
        <div className="flex flex-col justify-end">
          <span className="text-[0.7rem] uppercase tracking-[0.16em] text-muted">{t('admin.otHours')}</span>
          <span className="py-2 font-display text-[1.8rem] leading-none text-gold">{hours(mins)}</span>
        </div>
      </div>
      <div className="mt-5">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[0.7rem] uppercase tracking-[0.16em] text-muted">{t('admin.otWhichWorkers')}</span>
          {active.length ? (
            <button type="button" className="text-[0.75rem] text-gold" onClick={() => setPicked(picked.length === active.length ? [] : active.map((w) => w.id))}>
              {picked.length === active.length ? t('admin.otNone') : t('admin.otAll')}
            </button>
          ) : null}
        </div>
        {!active.length ? <p className="text-[0.85rem] text-muted">{t('admin.otNoWorkers')}</p> : null}
        <div className="flex flex-wrap gap-2">
          {active.map((w) => {
            const on = picked.includes(w.id);
            return (
              <button key={w.id} type="button" onClick={() => setPicked(on ? picked.filter((x) => x !== w.id) : [...picked, w.id])}
                className={`rounded-full border px-3.5 py-1.5 text-[0.82rem] ${on ? 'border-gold bg-copper/20 text-cream' : 'border-[rgba(176,162,141,0.28)] text-muted hover:text-cream'}`}>
                {on ? '✓ ' : ''}{w.name}
              </button>
            );
          })}
        </div>
      </div>
      <div className="mt-5 flex flex-wrap items-end gap-3">
        <Field label={t('admin.note')}><Input className="min-w-[18rem]" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <Button onClick={() => void submit()} disabled={busy || !mins}>{t('admin.otSubmit', { count: picked.length })}</Button>
        {msg ? <span className="text-[0.82rem] text-gold">{msg}</span> : null}
      </div>
    </Panel>
  );
}

export default function OvertimePage() {
  const { t, lang } = useLang();
  const can = useCan();
  const approver = can('overtime:approve');
  const me = useMe();
  const payer = can('overtime:pay');
  const logger = can('overtime:submit');
  const [workers, setWorkers] = useState<WorkerView[]>([]);
  const [managers, setManagers] = useState<{ id: string; name: string }[]>([]);
  const [items, setItems] = useState<OvertimeView[] | null>(null);
  const [month, setMonth] = useState(riyadhToday().slice(0, 7));
  const [status, setStatus] = useState(approver ? 'pending' : payer ? 'approved' : '');
  const [manager, setManager] = useState('');
  const [sel, setSel] = useState<string[]>([]);
  const [reviewNote, setReviewNote] = useState('');

  const loadWorkers = () => api<{ items: WorkerView[] }>('/admin/workers').then((r) => setWorkers(r.items));
  const loadItems = () =>
    api<{ items: OvertimeView[] }>(`/admin/overtime?month=${month}&status=${status}&manager=${manager}`).then((r) => {
      setItems(r.items);
      setSel([]);
    });
  useEffect(() => {
    void loadWorkers();
    void api<{ items: { id: string; name: string }[] }>('/admin/overtime/managers').then((r) => setManagers(r.items));
  }, []);
  useEffect(() => {
    void loadItems();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month, status, manager]);

  const totals = useMemo(() => {
    const m = new Map<string, { name: string; minutes: number; approved: number }>();
    for (const o of items ?? []) {
      if (o.status === 'rejected') continue;
      const e = m.get(o.workerId) ?? { name: o.workerName, minutes: 0, approved: 0 };
      e.minutes += o.minutes;
      if (o.status === 'approved') e.approved += o.minutes;
      m.set(o.workerId, e);
    }
    return [...m.values()].sort((a, b) => b.minutes - a.minutes);
  }, [items]);

  const review = async (s: 'approved' | 'rejected') => {
    if (!sel.length) return;
    await api('/admin/overtime/review', { method: 'POST', json: { ids: sel, status: s, note: reviewNote } });
    setReviewNote('');
    void loadItems();
  };
  const remove = async (id: string) => {
    if (!window.confirm(t('admin.confirmDelete'))) return;
    await api(`/admin/overtime/${id}`, { method: 'DELETE' });
    void loadItems();
  };
  const pendingIds = (items ?? []).filter((o) => o.status === 'pending').map((o) => o.id);
  const [paying, setPaying] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const payWorker = async (name: string, ids: string[], minutes: number) => {
    if (!ids.length || !window.confirm(t('admin.otConfirmPaidWorker', { name, h: hours(minutes) }))) return;
    setPaying(name);
    await api('/admin/overtime/pay', { method: 'POST', json: { ids } }).finally(() => setPaying(''));
    void loadItems();
  };
  /** Accountant view: one row per worker; open it to see the days and pay that worker. */
  const byWorker = useMemo(() => {
    const m = new Map<string, { id: string; name: string; employeeNo: string; manager: string; entries: OvertimeView[]; approved: number; unpaid: number; paid: number }>();
    for (const o of items ?? []) {
      if (o.status === 'rejected') continue;
      const e = m.get(o.workerId) ?? { id: o.workerId, name: o.workerName, employeeNo: o.employeeNo, manager: o.managerName, entries: [], approved: 0, unpaid: 0, paid: 0 };
      e.entries.push(o);
      if (o.status === 'approved') {
        e.approved += o.minutes;
        if (o.paidAt) e.paid += o.minutes;
        else e.unpaid += o.minutes;
      }
      m.set(o.workerId, e);
    }
    return [...m.values()].sort((a, b) => b.unpaid - a.unpaid || a.name.localeCompare(b.name));
  }, [items]);
  const fmtDate = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

  return (
    <div className="flex flex-col gap-6 pb-16">
      <PageTitle>{t('admin.overtime')}</PageTitle>
      {logger ? <LogForm workers={workers} onDone={() => void loadItems()} /> : null}

      <Panel
        title={t('admin.otEntries')}
        actions={
          <a href={`/api/admin/overtime/export?month=${month}`} download className="ld-btn ld-btn-sm border border-[rgba(210,171,110,0.45)] px-4 text-[0.72rem] uppercase tracking-[0.14em] text-cream hover:bg-copper/15">
            {t('admin.otExport')}
          </a>
        }
      >
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <Field label={t('admin.otMonth')}><Input type="month" dir="ltr" value={month} onChange={(e) => setMonth(e.target.value)} /></Field>
          <Field label={t('order.status')}>
            <Select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">{t('admin.allOrders')}</option>
              {(['pending', 'approved', 'rejected'] as const).map((s) => <option key={s} value={s}>{t(`admin.ot_${s}`)}</option>)}
            </Select>
          </Field>
          {managers.length > 1 ? (
            <Field label={t('admin.otManager')}>
              <Select value={manager} onChange={(e) => setManager(e.target.value)}>
                <option value="">{t('admin.allOrders')}</option>
                {managers.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </Select>
            </Field>
          ) : null}
        </div>

        {approver && pendingIds.length ? (
          <div className="mb-4 flex flex-wrap items-center gap-3 rounded-[18px] border border-[rgba(210,171,110,0.3)] bg-copper/[0.07] p-3">
            <button type="button" className="text-[0.8rem] text-gold" onClick={() => setSel(sel.length === pendingIds.length ? [] : pendingIds)}>
              {sel.length === pendingIds.length ? t('admin.otNone') : t('admin.otSelectPending', { count: pendingIds.length })}
            </button>
            <Input className="max-w-xs" placeholder={t('admin.note')} value={reviewNote} onChange={(e) => setReviewNote(e.target.value)} />
            <Button onClick={() => void review('approved')} disabled={!sel.length}>{t('admin.otApprove', { count: sel.length })}</Button>
            <Button tone="danger" onClick={() => void review('rejected')} disabled={!sel.length}>{t('admin.reject')}</Button>
          </div>
        ) : null}

        {payer ? (
          <div className="flex flex-col gap-2">
            {byWorker.map((w) => {
              const isOpen = open === w.id;
              const unpaidIds = w.entries.filter((o) => o.status === 'approved' && !o.paidAt).map((o) => o.id);
              return (
                <div key={w.id} className="border border-[rgba(176,162,141,0.16)]">
                  <button type="button" onClick={() => setOpen(isOpen ? null : w.id)} aria-expanded={isOpen}
                    className="flex w-full flex-wrap items-center justify-between gap-3 px-4 py-3 text-start hover:bg-copper/[0.05]">
                    <span className="min-w-0">
                      <span className="block text-[1rem]">{w.name}</span>
                      <span className="text-[0.75rem] text-muted">{[w.employeeNo, w.manager].filter(Boolean).join(' · ')}</span>
                    </span>
                    <span className="flex items-center gap-5 text-[0.82rem]">
                      <span><span className="block text-[0.65rem] uppercase tracking-[0.12em] text-muted">{t('admin.ot_approved')}</span><span className="text-cream">{hours(w.approved)}</span></span>
                      <span><span className="block text-[0.65rem] uppercase tracking-[0.12em] text-muted">{t('admin.otNotPaid')}</span><span className={w.unpaid ? 'text-gold' : 'text-muted'}>{hours(w.unpaid)}</span></span>
                      <span><span className="block text-[0.65rem] uppercase tracking-[0.12em] text-muted">{t('admin.otPaid')}</span><span className="text-[#9cc5a4]">{hours(w.paid)}</span></span>
                      <span className={`text-muted transition-transform ${isOpen ? 'rotate-180' : ''}`}>▾</span>
                    </span>
                  </button>
                  {isOpen ? (
                    <div className="border-t border-[rgba(176,162,141,0.12)] px-4 py-3">
                      <table className="w-full text-[0.84rem]">
                        <tbody>
                          {w.entries.map((o) => (
                            <tr key={o.id} className="border-b border-[rgba(176,162,141,0.08)] last:border-0">
                              <td className="whitespace-nowrap py-2 pe-3">{fmtDate(o.date)}</td>
                              <td className="whitespace-nowrap px-3 py-2">{time12(o.from, lang)} – {time12(o.to, lang)}{o.loggedBy ? <span className="block text-[0.7rem] text-muted">{t('admin.otLoggedBy', { name: o.loggedBy })}</span> : null}</td>
                              <td className="px-3 py-2 text-gold">{t('team.hoursN', { h: hours(o.minutes) })}</td>
                              <td className="py-2 pe-3">
                                <span className={`rounded-full px-2.5 py-0.5 text-[0.66rem] ${tone[o.status]}`}>{t(`admin.ot_${o.status}`)}</span>
                                {o.note ? <span className="block text-[0.72rem] text-sand">“{o.note}”</span> : null}
                              </td>
                              <td className="py-2 text-end text-[0.72rem]">
                                {o.paidAt ? <span className="text-[#9cc5a4]">✓ {t('admin.otPaid')} · {o.paidBy} · {fmtDate(o.paidAt.slice(0, 10))}</span> : o.status === 'approved' ? <span className="text-gold">{t('admin.otNotPaid')}</span> : null}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      {unpaidIds.length ? (
                        <div className="mt-3 flex flex-wrap items-center justify-end gap-3">
                          <span className="text-[0.8rem] text-sand">{t('admin.otToPay', { h: hours(w.unpaid) })}</span>
                          <Button onClick={() => void payWorker(w.name, unpaidIds, w.unpaid)} disabled={paying === w.name}>{t('admin.otMarkPaidWorker', { name: w.name })}</Button>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              );
            })}
            {items && !byWorker.length ? <p className="py-6 text-center text-muted">{t('admin.otEmpty')}</p> : null}
          </div>
        ) : (
        <>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-[0.85rem]">
            <thead>
              <tr className="text-[0.7rem] uppercase tracking-[0.12em] text-muted">
                {approver ? <th className="w-8 p-2" /> : null}
                <th className="p-2 text-start font-normal">{t('admin.date')}</th>
                <th className="p-2 text-start font-normal">{t('admin.otWorker')}</th>
                <th className="p-2 text-start font-normal">{t('admin.otTime')}</th>
                <th className="p-2 text-start font-normal">{t('admin.otHours')}</th>
                {managers.length > 1 ? <th className="p-2 text-start font-normal">{t('admin.otManager')}</th> : null}
                <th className="p-2 text-start font-normal">{t('admin.otLoggedByCol')}</th>
                <th className="p-2 text-start font-normal">{t('order.status')}</th>
                <th className="p-2" />
              </tr>
            </thead>
            <tbody>
              {(items ?? []).map((o) => (
                <tr key={o.id} className="border-t border-[rgba(176,162,141,0.1)] align-top">
                  {approver ? (
                    <td className="p-2">
                      {o.status === 'pending' ? (
                        <input type="checkbox" className="accent-[#b07a45]" checked={sel.includes(o.id)} onChange={(e) => setSel(e.target.checked ? [...sel, o.id] : sel.filter((x) => x !== o.id))} />
                      ) : null}
                    </td>
                  ) : null}
                  <td className="whitespace-nowrap p-2">{fmtDate(o.date)}</td>
                  <td className="p-2">{o.workerName}{o.employeeNo ? <span className="block text-[0.72rem] text-muted" dir="ltr">{o.employeeNo}</span> : null}{o.note ? <span className="block text-[0.75rem] text-sand">“{o.note}”</span> : null}</td>
                  <td className="whitespace-nowrap p-2">{time12(o.from, lang)} – {time12(o.to, lang)}</td>
                  <td className="p-2 text-gold">{hours(o.minutes)}</td>
                  {managers.length > 1 ? <td className="p-2 text-muted">{o.managerName}</td> : null}
                  <td className="p-2 text-muted">{o.loggedBy ?? '—'}</td>
                  <td className="p-2">
                    <span className={`rounded-full px-2.5 py-0.5 text-[0.68rem] ${tone[o.status]}`}>{t(`admin.ot_${o.status}`)}</span>
                    {o.reviewedBy ? <span className="block text-[0.7rem] text-muted">{o.reviewedBy}{o.reviewNote ? ` — ${o.reviewNote}` : ''}</span> : null}
                    {o.paidAt ? <span className="mt-1 block text-[0.7rem] text-[#9cc5a4]">✓ {t('admin.otPaid')} · {o.paidBy}</span> : null}
                  </td>
                  <td className="p-2 text-end">
                    {o.status === 'pending' && o.loggedById === me.id ? <button type="button" className="text-[0.75rem] text-[#e08b77]" onClick={() => void remove(o.id)}>{t('admin.remove')}</button> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {items && !items.length ? <p className="py-6 text-center text-muted">{t('admin.otEmpty')}</p> : null}
        </div>

        {totals.length ? (
          <div className="mt-6 border-t border-[rgba(176,162,141,0.14)] pt-4">
            <h3 className="mb-3 text-[0.72rem] uppercase tracking-[0.16em] text-muted">{t('admin.otTotals')}</h3>
            <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {totals.map((x) => (
                <li key={x.name} className="flex justify-between rounded-[12px] border border-[rgba(176,162,141,0.12)] px-3.5 py-2 text-[0.85rem]">
                  <span>{x.name}</span>
                  <span><span className="text-gold">{hours(x.minutes)}</span> <span className="text-[0.72rem] text-muted">({t('admin.otApprovedHours', { h: hours(x.approved) })})</span></span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        </>
        )}
      </Panel>

      <Workers workers={workers} reload={() => void loadWorkers()} managers={managers} canEdit={can('users:manage')} />
    </div>
  );
}
