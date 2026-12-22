import { useEffect, useMemo, useState } from 'react';
import { BRANCH_KEYS, BRANCH_NAMES, SHIFT_TYPES, WORK_PLACES, WORK_PLACE_NAMES, dayOff, splitOvertime, type OvertimeView, type ShiftSettings, type ShiftType, type ShowroomKey, type WorkPlace, type WorkerView } from '@schemas';
import { useLang } from '@/i18n';
import { api, ApiError } from '@/shop/api';
import { time12 } from './time';
import { MyHours, thisMonth, type Me } from '@/team/MyHours';
import { PasswordPeek } from './Passwords';
import { Button, Field, Input, PageTitle, Panel, Select, Toggle, useCan, useMe } from './ui';

const riyadhToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh' }).format(new Date());
const hours = (min: number) => Math.round((min / 60) * 100) / 100;
const validTime = (x: string) => /^\d{2}:\d{2}$/.test(x);

/** Why these hours are overtime: before / after the working day, the midday break, or a day off. */
function Breakdown({ o }: { o: Pick<OvertimeView, 'before' | 'after' | 'gap' | 'offDay' | 'holiday'> }) {
  const { t } = useLang();
  if (o.holiday) return <span className="block text-[0.72rem] text-sand">{t('admin.otHoliday', { name: o.holiday })}</span>;
  if (o.offDay) return <span className="block text-[0.72rem] text-sand">{t('admin.otDayOff')}</span>;
  const parts = [
    o.before ? t('admin.otBefore', { h: hours(o.before) }) : '',
    o.after ? t('admin.otAfter', { h: hours(o.after) }) : '',
    o.gap ? t('admin.otGap', { h: hours(o.gap) }) : '',
  ].filter(Boolean);
  return parts.length ? <span className="block text-[0.72rem] text-muted">{parts.join(' · ')}</span> : null;
}

/** The owner sets each kind of working day, the weekly day off and public holidays; everyone else reads them. */
function HoursSettings({ settings, canEdit, onSaved }: { settings: ShiftSettings; canEdit: boolean; onSaved: (s: ShiftSettings) => void }) {
  const { t } = useLang();
  const [draft, setDraft] = useState<ShiftSettings>(settings);
  const [msg, setMsg] = useState('');
  useEffect(() => setDraft(settings), [settings]);
  const setWindow = (k: ShiftType, i: number, j: 0 | 1, v: string) =>
    setDraft({ ...draft, shifts: { ...draft.shifts, [k]: draft.shifts[k].map((w, x) => (x === i ? (j === 0 ? [v, w[1]] : [w[0], v]) : w)) } });
  const save = async () => {
    setMsg('');
    try {
      const saved = await api<ShiftSettings>('/admin/overtime/settings', { method: 'PUT', json: draft });
      onSaved(saved);
      setMsg(t('admin.otSettingsSaved'));
    } catch (e) {
      setMsg((e as Error).message);
    }
  };
  return (
    <Panel title={t('admin.otHoursTitle')}>
      <p className="mb-4 text-[0.82rem] text-muted">{t('admin.otHoursHint')}</p>
      <div className="grid gap-4 md:grid-cols-2">
        {SHIFT_TYPES.map((k) => (
          <div key={k} className="rounded-[18px] border border-[rgba(176,162,141,0.16)] p-4">
            <span className="mb-3 block text-[0.95rem] font-medium">{t(`admin.shift_${k}`)}</span>
            <div className="flex flex-col gap-2">
              {draft.shifts[k].map((w, i) => (
                <div key={i} className="flex flex-wrap items-center gap-2" dir="ltr">
                  {canEdit ? (
                    <>
                      <Input type="time" className="max-w-[9rem]" value={w[0]} onChange={(e) => setWindow(k, i, 0, e.target.value)} />
                      <span className="text-muted">–</span>
                      <Input type="time" className="max-w-[9rem]" value={w[1]} onChange={(e) => setWindow(k, i, 1, e.target.value)} />
                      {draft.shifts[k].length > 1 ? (
                        <button type="button" aria-label={t('admin.remove')} className="px-2 text-[#e08b77]" onClick={() => setDraft({ ...draft, shifts: { ...draft.shifts, [k]: draft.shifts[k].filter((_, x) => x !== i) } })}>✕</button>
                      ) : null}
                    </>
                  ) : (
                    <span className="text-sand">{time12(w[0], 'en')} – {time12(w[1], 'en')}</span>
                  )}
                </div>
              ))}
              {canEdit && draft.shifts[k].length < 3 ? (
                <button type="button" className="self-start text-[0.78rem] text-gold" onClick={() => setDraft({ ...draft, shifts: { ...draft.shifts, [k]: [...draft.shifts[k], ['16:00', '22:00']] } })}>+ {t('admin.otAddPeriod')}</button>
              ) : null}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-5">
        <span className="mb-2 block text-[0.9rem] font-medium">{t('admin.otWeekend')}</span>
        <div className="flex flex-wrap gap-2">
          {[0, 1, 2, 3, 4, 5, 6].map((d) => {
            const on = draft.weekend.includes(d);
            return (
              <button key={d} type="button" disabled={!canEdit} aria-pressed={on}
                onClick={() => setDraft({ ...draft, weekend: on ? draft.weekend.filter((x) => x !== d) : [...draft.weekend, d].sort() })}
                className={`rounded-full border px-3.5 py-1.5 text-[0.82rem] ${on ? 'border-gold bg-gold/[0.12] text-cream' : 'border-[rgba(176,162,141,0.28)] text-muted'} ${canEdit ? 'hover:text-cream' : 'cursor-default'}`}>
                {t(`admin.day_${d}`)}
              </button>
            );
          })}
        </div>
      </div>
      <div className="mt-5">
        <span className="mb-2 block text-[0.9rem] font-medium">{t('admin.otHolidays')}</span>
        {!draft.holidays.length ? <p className="text-[0.82rem] text-muted">{t('admin.otNoHolidays')}</p> : null}
        <div className="flex flex-col gap-2">
          {draft.holidays.map((h, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2">
              {canEdit ? (
                <>
                  <Input type="date" dir="ltr" className="max-w-[11rem]" value={h.date} onChange={(e) => setDraft({ ...draft, holidays: draft.holidays.map((x, j) => (j === i ? { ...x, date: e.target.value } : x)) })} />
                  <Input className="max-w-[16rem]" placeholder={t('admin.otHolidayName')} value={h.name} onChange={(e) => setDraft({ ...draft, holidays: draft.holidays.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} />
                  <button type="button" aria-label={t('admin.remove')} className="px-2 text-[#e08b77]" onClick={() => setDraft({ ...draft, holidays: draft.holidays.filter((_, j) => j !== i) })}>✕</button>
                </>
              ) : (
                <span className="text-sand"><span dir="ltr">{h.date}</span> — {h.name}</span>
              )}
            </div>
          ))}
          {canEdit ? (
            <button type="button" className="self-start text-[0.78rem] text-gold" onClick={() => setDraft({ ...draft, holidays: [...draft.holidays, { date: riyadhToday(), name: '' }] })}>+ {t('admin.otAddHoliday')}</button>
          ) : null}
        </div>
      </div>
      {canEdit ? (
        <div className="mt-5 flex items-center gap-3">
          <Button onClick={() => void save()}>{t('admin.save')}</Button>
          {msg ? <span className="text-[0.82rem] text-gold">{msg}</span> : null}
        </div>
      ) : null}
    </Panel>
  );
}
const tone: Record<string, string> = {
  pending: 'bg-gold text-ink',
  manager_ok: 'bg-[#6f4525] text-cream',
  approved: 'bg-[#3f5b45] text-cream',
  rejected: 'border border-[#c0614d]/60 text-[#e08b77]',
};

/** Staff who are also on a crew (the same mobile number on their team account and their worker card) see their own hours here. */
function MyOwnHours() {
  const { t } = useLang();
  const [month, setMonth] = useState(thisMonth());
  const [mine, setMine] = useState<Me | null>(null);
  useEffect(() => {
    void api<({ linked: false }) | ({ linked: true } & Me)>(`/admin/overtime/mine?month=${month}`)
      .then((r) => setMine(r.linked ? r : null))
      .catch(() => setMine(null));
  }, [month]);
  if (!mine) return null;
  return (
    <Panel title={t('admin.otMyHours')}>
      <div className="max-w-xl">
        <MyHours me={mine} month={month} setMonth={setMonth} heading={t('admin.otMyHours')} />
      </div>
    </Panel>
  );
}

function Workers({ workers, reload, managers, canEdit }: { workers: WorkerView[]; reload: () => void; managers: { id: string; name: string }[]; canEdit: boolean }) {
  const { t } = useLang();
  const isOwner = useMe().role === 'owner';
  const empty = { id: '', name: '', fullName: '', employeeNo: '', managerId: managers[0]?.id ?? '', shift: 'installation' as ShiftType, branch: BRANCH_KEYS[0] as ShowroomKey, active: true, phone: '', password: '' };
  const { bi } = useLang();
  const [edit, setEdit] = useState<typeof empty | null>(null);
  const [err, setErr] = useState('');
  const save = async () => {
    if (!edit) return;
    setErr('');
    if (!edit.managerId) return setErr(t('admin.otPickManager'));
    try {
      const body = { name: edit.name, fullName: edit.fullName, employeeNo: edit.employeeNo, managerId: edit.managerId, shift: edit.shift, branch: edit.branch, active: edit.active, phone: edit.phone, password: edit.password };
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
          <Field label={t('admin.otFullName')}><Input dir="ltr" value={edit.fullName} onChange={(e) => setEdit({ ...edit, fullName: e.target.value })} /></Field>
          <Field label={t('admin.otEmployeeNo')}><Input dir="ltr" value={edit.employeeNo} onChange={(e) => setEdit({ ...edit, employeeNo: e.target.value })} /></Field>
          <Field label={t('admin.otManager')}>
            <Select value={edit.managerId} onChange={(e) => setEdit({ ...edit, managerId: e.target.value })}>
              <option value="">{t('checkout.choose')}</option>
              {managers.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </Select>
          </Field>
          <Field label={t('admin.otShift')}>
            <Select value={edit.shift} onChange={(e) => setEdit({ ...edit, shift: e.target.value as ShiftType })}>
              {SHIFT_TYPES.map((k) => <option key={k} value={k}>{t(`admin.shift_${k}`)}</option>)}
            </Select>
          </Field>
          <Field label={t('admin.otBranch')}>
            <Select value={edit.branch} onChange={(e) => setEdit({ ...edit, branch: e.target.value as ShowroomKey })}>
              {BRANCH_KEYS.map((k) => <option key={k} value={k}>{bi(BRANCH_NAMES[k])}</option>)}
            </Select>
          </Field>
          <Field label={t('admin.otPhone')} hint={t('admin.otPhoneHint')}><Input dir="ltr" inputMode="tel" placeholder="05XXXXXXXX" value={edit.phone} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} /></Field>
          <Field label={edit.id ? t('admin.otNewPassword') : t('admin.otPassword')} hint={t('admin.otPasswordHint')}>
            <Input dir="ltr" value={edit.password} onChange={(e) => setEdit({ ...edit, password: e.target.value })} autoComplete="off" />
          </Field>
          <div className="flex items-end"><Toggle checked={edit.active} onChange={(v) => setEdit({ ...edit, active: v })} label={t('admin.active')} /></div>
          {edit.id && isOwner ? <div className="md:col-span-3"><PasswordPeek key={edit.id} url={`/admin/workers/${edit.id}/password`} /></div> : null}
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
                    {w.fullName ? <span className="block truncate text-[0.72rem] text-sand" dir="ltr">{w.fullName}</span> : null}
                    <span className="text-[0.72rem] text-muted">
                      {[t(`admin.shift_${w.shift}`), w.employeeNo, w.canLogin ? t('admin.otCanLogin') : t('admin.otNoLogin')].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  {canEdit ? (
                    <button type="button" className="text-[0.75rem] text-gold" onClick={() => setEdit({ id: w.id, name: w.name, fullName: w.fullName, employeeNo: w.employeeNo, managerId: w.managerId, shift: w.shift, branch: (w.branch || BRANCH_KEYS[0]) as ShowroomKey, active: w.active, phone: w.phone ? `0${w.phone.slice(4)}` : '', password: '' })}>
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

function LogForm({ workers, settings, onDone }: { workers: WorkerView[]; settings: ShiftSettings; onDone: () => void }) {
  const { t, bi } = useLang();
  // everything starts empty: the person logging fills in the real day, times and place
  const [date, setDate] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [note, setNote] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [place, setPlace] = useState<WorkPlace | ''>('');
  const [placeOther, setPlaceOther] = useState('');
  const [others, setOthers] = useState<WorkerView[] | null>(null);
  const [showOthers, setShowOthers] = useState(false);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const active = workers.filter((w) => w.active);
  const mine = new Set(active.map((w) => w.id));
  const otherTeams = (others ?? []).filter((w) => !mine.has(w.id));
  const everyone = [...active, ...otherTeams];
  const pickedWorkers = everyone.filter((w) => picked.includes(w.id));
  const where = place;
  const timesOk = !!date && validTime(from) && validTime(to);
  const off = timesOk ? dayOff(date, settings) : { off: false };
  // the overtime for each kind of working day among the picked workers (installation if none picked yet)
  const kinds = [...new Set((pickedWorkers.length ? pickedWorkers : [{ shift: 'installation' as ShiftType }]).map((w) => w.shift))];
  const preview = timesOk ? kinds.map((k) => ({ k, r: splitOvertime(from, to, settings.shifts[k], off.off) })) : [];
  const worked = preview[0]?.r.worked ?? 0;

  const toggleOthers = async () => {
    if (!others) setOthers((await api<{ items: WorkerView[] }>('/admin/workers?all=1')).items);
    setShowOthers(!showOthers);
  };
  const submit = async () => {
    setMsg('');
    if (!timesOk || !where) return setMsg(t('admin.otFillAll'));
    if (!picked.length) return setMsg(t('admin.otPickWorkers'));
    if (where === 'other' && placeOther.trim().length < 2) return setMsg(t('admin.otPlaceOtherNeeded'));
    setBusy(true);
    try {
      const r = await api<{ skipped: string[]; items: OvertimeView[] }>('/admin/overtime', { method: 'POST', json: { workerIds: picked, date, from, to, place: where, placeOther: where === 'other' ? placeOther : '', note } });
      setPicked([]);
      setNote('');
      setMsg([r.items?.length && r.items.every((o) => o.status === 'approved') ? t('admin.otSavedApproved') : t('admin.otSaved'), r.skipped?.length ? t('admin.otSkipped', { names: r.skipped.join('، ') }) : ''].filter(Boolean).join(' '));
      onDone();
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const chip = (w: WorkerView) => {
    const on = picked.includes(w.id);
    return (
      <button key={w.id} type="button" onClick={() => setPicked(on ? picked.filter((x) => x !== w.id) : [...picked, w.id])}
        className={`rounded-full border px-3.5 py-1.5 text-[0.82rem] ${on ? 'border-gold bg-copper/20 text-cream' : 'border-[rgba(176,162,141,0.28)] text-muted hover:text-cream'}`}>
        {on ? '✓ ' : ''}{w.name}
      </button>
    );
  };
  return (
    <Panel title={t('admin.otLog')}>
      <div className="grid gap-4 md:grid-cols-4">
        <Field label={t('admin.date')}><Input type="date" dir="ltr" value={date} max={riyadhToday()} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label={t('admin.otStarted')}><Input type="time" dir="ltr" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
        <Field label={t('admin.otFinished')} hint={worked && to <= from ? t('admin.otNextDay') : undefined}><Input type="time" dir="ltr" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
        <Field label={t('admin.otPlace')}>
          <Select value={where} onChange={(e) => setPlace(e.target.value as WorkPlace)}>
            <option value="" disabled>{t('admin.otChoosePlace')}</option>
            {WORK_PLACES.map((k) => <option key={k} value={k}>{bi(WORK_PLACE_NAMES[k])}</option>)}
          </Select>
          {where === 'other' ? <Input className="mt-2" placeholder={t('admin.otPlaceOther')} value={placeOther} onChange={(e) => setPlaceOther(e.target.value)} /> : null}
        </Field>
      </div>

      <div className="mt-4 flex flex-wrap gap-3">
        {preview.map(({ k, r }) => (
          <div key={k} className="min-w-[13rem] rounded-[18px] border border-[rgba(210,171,110,0.3)] bg-copper/[0.07] px-4 py-3">
            {kinds.length > 1 || pickedWorkers.length ? <span className="block text-[0.72rem] text-muted">{t(`admin.shift_${k}`)}</span> : null}
            <span className="block text-[0.85rem] text-sand">{t('admin.otWorked')}: {hours(r.worked)}</span>
            <span className="block font-display text-[1.6rem] leading-tight text-gold">{t('admin.otOvertime')}: {hours(r.overtime)}</span>
            {r.overtime ? <Breakdown o={{ ...r, holiday: 'holiday' in off ? off.holiday : undefined }} /> : <span className="block text-[0.72rem] text-muted">{t('admin.otNoOvertime')}</span>}
          </div>
        ))}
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
        <div className="flex flex-wrap gap-2">{active.map(chip)}</div>
        <button type="button" className="mt-3 text-[0.78rem] text-gold" aria-expanded={showOthers} onClick={() => void toggleOthers()}>
          {showOthers ? '−' : '+'} {t('admin.otOtherTeams')}
        </button>
        {showOthers ? (
          <div className="mt-2 flex flex-col gap-3">
            {[...new Set(otherTeams.map((w) => w.managerName))].map((m) => (
              <div key={m}>
                <span className="mb-1.5 block text-[0.72rem] text-copper">{m}</span>
                <div className="flex flex-wrap gap-2">{otherTeams.filter((w) => w.managerName === m).map(chip)}</div>
              </div>
            ))}
          </div>
        ) : null}
      </div>
      <div className="mt-5 flex flex-wrap items-end gap-3">
        <Field label={t('admin.note')}><Input className="min-w-[18rem]" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <Button onClick={() => void submit()} disabled={busy || !worked}>{t('admin.otSubmit', { count: picked.length })}</Button>
        {msg ? <span className="text-[0.82rem] text-gold">{msg}</span> : null}
      </div>
    </Panel>
  );
}

export default function OvertimePage() {
  const { t, lang, bi } = useLang();
  const can = useCan();
  const approver = can('overtime:approve');
  const me = useMe();
  const payer = can('overtime:pay');
  const logger = can('overtime:submit');
  const [workers, setWorkers] = useState<WorkerView[]>([]);
  const [settings, setSettings] = useState<ShiftSettings | null>(null);
  const [managers, setManagers] = useState<{ id: string; name: string }[]>([]);
  const [items, setItems] = useState<OvertimeView[] | null>(null);
  // everything waiting for my approval, whatever the month (a day logged late can be in last month)
  const [awaiting, setAwaiting] = useState<OvertimeView[]>([]);
  const [awaitingOnly, setAwaitingOnly] = useState(false);
  const [month, setMonth] = useState(riyadhToday().slice(0, 7));
  const [status, setStatus] = useState(payer && !approver ? 'approved' : '');
  const [manager, setManager] = useState('');
  const [paid, setPaid] = useState<'' | 'unpaid' | 'paid'>('');
  const [sel, setSel] = useState<string[]>([]);
  const [reviewNote, setReviewNote] = useState('');

  const loadWorkers = () => api<{ items: WorkerView[] }>('/admin/workers').then((r) => setWorkers(r.items));
  const loadItems = () => {
    void api<{ items: OvertimeView[] }>('/admin/overtime/awaiting').then((r) => {
      setAwaiting(r.items);
      if (!r.items.length) setAwaitingOnly(false);
    });
    return api<{ items: OvertimeView[] }>(`/admin/overtime?month=${month}&status=${status}&manager=${manager}&paid=${paid}`).then((r) => {
      setItems(r.items);
      setSel([]);
    });
  };
  useEffect(() => {
    void loadWorkers();
    void api<{ items: { id: string; name: string }[] }>('/admin/overtime/managers').then((r) => setManagers(r.items));
    void api<ShiftSettings>('/admin/overtime/settings').then(setSettings);
  }, []);
  useEffect(() => {
    void loadItems();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month, status, manager, paid]);

  const shown = awaitingOnly ? awaiting : items;
  const totals = useMemo(() => {
    const m = new Map<string, { name: string; minutes: number; approved: number }>();
    for (const o of shown ?? []) {
      if (o.status === 'rejected') continue;
      const e = m.get(o.workerId) ?? { name: o.workerName, minutes: 0, approved: 0 };
      e.minutes += o.minutes;
      if (o.status === 'approved') e.approved += o.minutes;
      m.set(o.workerId, e);
    }
    return [...m.values()].sort((a, b) => b.minutes - a.minutes);
  }, [shown]);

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
  // in order: the branch manager approves first, then Anas or the owner
  const canAct = (o: OvertimeView) => (o.status === 'pending' && !!o.branchManagerId && o.branchManagerId === me.id) || (o.status === 'manager_ok' && approver);
  const pendingIds = (shown ?? []).filter(canAct).map((o) => o.id);
  const stage = (o: OvertimeView) =>
    o.status === 'pending' ? t('admin.otWaitingFor', { name: o.branchManagerName ?? t('admin.otManager') })
    : o.status === 'manager_ok' ? (o.managerOkBy ? t('admin.otManagerOkBy', { name: o.managerOkBy }) : t('admin.otWaitingFinal'))
    : o.reviewedBy ? `${o.reviewedBy}${o.reviewNote ? ` — ${o.reviewNote}` : ''}` : '';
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
      <MyOwnHours />
      {logger && settings ? <LogForm workers={workers} settings={settings} onDone={() => { if (status || awaitingOnly) { setAwaitingOnly(false); setStatus(''); if (!status) void loadItems(); } else void loadItems(); }} /> : null}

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
              {(['pending', 'manager_ok', 'approved', 'rejected'] as const).map((s) => <option key={s} value={s}>{t(`admin.ot_${s}`)}</option>)}
            </Select>
          </Field>
          {payer ? (
            <Field label={t('admin.otPayment')}>
              <Select value={paid} onChange={(e) => setPaid(e.target.value as typeof paid)}>
                <option value="">{t('admin.allOrders')}</option>
                <option value="unpaid">{t('admin.otNotPaid')}</option>
                <option value="paid">{t('admin.otPaid')}</option>
              </Select>
            </Field>
          ) : null}
          {managers.length > 1 ? (
            <Field label={t('admin.otManager')}>
              <Select value={manager} onChange={(e) => setManager(e.target.value)}>
                <option value="">{t('admin.allOrders')}</option>
                {managers.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </Select>
            </Field>
          ) : null}
        </div>

        {awaiting.length ? (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[18px] border border-gold/60 bg-gold/[0.1] px-4 py-3">
            <span className="text-[0.9rem] text-cream">{t('admin.otAwaitingYou', { count: awaiting.length })}</span>
            <button type="button" className="text-[0.82rem] text-gold" onClick={() => { setAwaitingOnly(!awaitingOnly); setSel([]); }}>
              {awaitingOnly ? t('admin.otShowMonth') : t('admin.otShowAwaiting')}
            </button>
          </div>
        ) : null}
        {pendingIds.length ? (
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
                <div key={w.id} className="overflow-hidden rounded-[18px] border border-[rgba(176,162,141,0.16)]">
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
                              <td className="px-3 py-2"><span className="text-gold">{t('team.hoursN', { h: hours(o.minutes) })}</span><Breakdown o={o} /></td>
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
            {items && !byWorker.length ? <p className="py-6 text-center text-muted">{paid === 'unpaid' ? t('admin.otNothingUnpaid') : t('admin.otEmpty')}</p> : null}
          </div>
        ) : (
        <>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-[0.85rem]">
            <thead>
              <tr className="text-[0.7rem] uppercase tracking-[0.12em] text-muted">
                {pendingIds.length ? <th className="w-8 p-2" /> : null}
                <th className="p-2 text-start font-normal">{t('admin.date')}</th>
                <th className="p-2 text-start font-normal">{t('admin.otWorker')}</th>
                <th className="p-2 text-start font-normal">{t('admin.otTime')}</th>
                <th className="p-2 text-start font-normal">{t('admin.otOvertime')}</th>
                {managers.length > 1 ? <th className="p-2 text-start font-normal">{t('admin.otManager')}</th> : null}
                <th className="p-2 text-start font-normal">{t('admin.otLoggedByCol')}</th>
                <th className="p-2 text-start font-normal">{t('order.status')}</th>
                <th className="p-2" />
              </tr>
            </thead>
            <tbody>
              {(shown ?? []).map((o) => (
                <tr key={o.id} className="border-t border-[rgba(176,162,141,0.1)] align-top">
                  {pendingIds.length ? (
                    <td className="p-2">
                      {canAct(o) ? (
                        <input type="checkbox" className="accent-[#b07a45]" checked={sel.includes(o.id)} onChange={(e) => setSel(e.target.checked ? [...sel, o.id] : sel.filter((x) => x !== o.id))} />
                      ) : null}
                    </td>
                  ) : null}
                  <td className="whitespace-nowrap p-2">{fmtDate(o.date)}</td>
                  <td className="p-2">{o.workerName}{o.employeeNo ? <span className="block text-[0.72rem] text-muted" dir="ltr">{o.employeeNo}</span> : null}{o.note ? <span className="block text-[0.75rem] text-sand">“{o.note}”</span> : null}</td>
                  <td className="whitespace-nowrap p-2">
                    {time12(o.from, lang)} – {time12(o.to, lang)}
                    {o.workedMinutes ? <span className="block text-[0.72rem] text-muted">{t('admin.otWorked')}: {hours(o.workedMinutes)}</span> : null}
                    {o.place ? <span className="block text-[0.72rem] text-muted">{o.place === 'other' ? o.placeOther : bi(WORK_PLACE_NAMES[o.place])}</span> : null}
                  </td>
                  <td className="p-2"><span className="text-gold">{hours(o.minutes)}</span><Breakdown o={o} /></td>
                  {managers.length > 1 ? <td className="p-2 text-muted">{o.managerName}</td> : null}
                  <td className="p-2 text-muted">{o.loggedBy ?? '—'}</td>
                  <td className="p-2">
                    <span className={`rounded-full px-2.5 py-0.5 text-[0.68rem] ${tone[o.status]}`}>{t(`admin.ot_${o.status}`)}</span>
                    {stage(o) ? <span className="block text-[0.7rem] text-muted">{stage(o)}</span> : null}
                    {o.paidAt ? <span className="mt-1 block text-[0.7rem] text-[#9cc5a4]">✓ {t('admin.otPaid')} · {o.paidBy}</span> : null}
                  </td>
                  <td className="p-2 text-end">
                    {(o.status === 'pending' || o.status === 'manager_ok') && o.loggedById === me.id ? <button type="button" className="text-[0.75rem] text-[#e08b77]" onClick={() => void remove(o.id)}>{t('admin.remove')}</button> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {shown && !shown.length ? <p className="py-6 text-center text-muted">{t('admin.otEmpty')}</p> : null}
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
      {settings ? <HoursSettings settings={settings} canEdit={can('users:manage')} onSaved={setSettings} /> : null}
    </div>
  );
}
