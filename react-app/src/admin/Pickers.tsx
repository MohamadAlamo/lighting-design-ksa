import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useLang } from '@/i18n';
import { time12 } from './time';
import { Chevron } from './ui';

/**
 * Date, time and month fields that open a small panel with an explicit OK / Cancel,
 * instead of the browser's own picker (which differs on every phone and has no clear "done").
 * Values stay the same strings as before: 'YYYY-MM-DD', 'HH:mm', 'YYYY-MM'.
 */

const field = 'flex w-full items-center justify-between gap-3 border bg-inkDeep px-3 py-2.5 text-start text-[0.88rem] outline-none transition-colors focus-visible:border-gold disabled:opacity-60 rounded-[12px]';
const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const riyadhToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh' }).format(new Date());
const locale = (lang: string) => (lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB');

function Sheet({ title, onCancel, onOk, okDisabled, children }: { title: string; onCancel: () => void; onOk: () => void; okDisabled?: boolean; children: ReactNode }) {
  const { t, dir } = useLang();
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onCancel();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onCancel]);
  return createPortal(
    <div dir={dir} className="ld-store fixed inset-0 z-[300]" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label={t('admin.cancel')} className="absolute inset-0 bg-black/60" onClick={onCancel} />
      <div className="absolute inset-x-0 bottom-0 rounded-t-[24px] border-t border-[rgba(176,162,141,0.2)] bg-ink p-5 text-cream shadow-2xl sm:inset-auto sm:left-1/2 sm:top-1/2 sm:w-[360px] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-[24px] sm:border">
        <span className="mb-4 block text-[0.72rem] uppercase tracking-[0.16em] text-muted">{title}</span>
        {children}
        <div className="mt-5 grid grid-cols-2 gap-3">
          <button type="button" onClick={onCancel} className="ld-btn border border-[rgba(210,171,110,0.45)] text-[0.85rem] text-cream">{t('admin.cancel')}</button>
          <button type="button" onClick={onOk} disabled={okDisabled} className="ld-btn ld-btn-primary text-[0.85rem] disabled:opacity-40">{t('admin.pickOk')}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

const cell = (on: boolean, off = false) =>
  `grid h-10 place-items-center rounded-full text-[0.88rem] ${off ? 'text-muted/40' : on ? 'bg-gold text-ink' : 'text-cream hover:bg-copper/20'}`;

export function DateInput({ value, onChange, min, max, disabled, placeholder, title }: { value: string; onChange: (v: string) => void; min?: string; max?: string; disabled?: boolean; placeholder?: string; title?: string }) {
  const { t, lang } = useLang();
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState(value);
  const [view, setView] = useState(() => (value || riyadhToday()).slice(0, 7));
  const start = () => { setPick(value); setView((value || riyadhToday()).slice(0, 7)); setOpen(true); };
  const days = useMemo(() => {
    const [y, m] = view.split('-').map(Number);
    const first = new Date(y, m - 1, 1);
    const lead = first.getDay(); // Sunday first, as in Saudi calendars
    const n = new Date(y, m, 0).getDate();
    return [...Array(lead).fill(null), ...Array.from({ length: n }, (_, i) => ymd(new Date(y, m - 1, i + 1)))] as (string | null)[];
  }, [view]);
  const shift = (k: number) => { const [y, m] = view.split('-').map(Number); const d = new Date(y, m - 1 + k, 1); setView(`${d.getFullYear()}-${pad(d.getMonth() + 1)}`); };
  const week = Array.from({ length: 7 }, (_, i) => new Date(2026, 1, 1 + i).toLocaleDateString(locale(lang), { weekday: 'narrow' })); // 1 Feb 2026 is a Sunday
  const shown = value ? new Date(`${value}T12:00:00`).toLocaleDateString(locale(lang), { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : '';
  const blocked = (d: string) => (!!min && d < min) || (!!max && d > max);
  return (
    <>
      <button type="button" disabled={disabled} onClick={start} className={`${field} border-[rgba(176,162,141,0.28)]`}>
        <span className={shown ? 'text-cream' : 'text-muted/70'}>{shown || placeholder || t('admin.pickDate')}</span>
        <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="shrink-0 text-muted"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>
      </button>
      {open ? (
        <Sheet title={title ?? t('admin.pickDate')} onCancel={() => setOpen(false)} onOk={() => { if (pick) onChange(pick); setOpen(false); }} okDisabled={!pick}>
          <div className="mb-3 flex items-center justify-between">
            <button type="button" onClick={() => shift(-1)} className="grid h-9 w-9 place-items-center rounded-full border border-[rgba(176,162,141,0.28)]" aria-label="‹"><Chevron to="back" /></button>
            <span className="text-[0.95rem]">{new Date(`${view}-01T12:00:00`).toLocaleDateString(locale(lang), { month: 'long', year: 'numeric' })}</span>
            <button type="button" onClick={() => shift(1)} className="grid h-9 w-9 place-items-center rounded-full border border-[rgba(176,162,141,0.28)]" aria-label="›"><Chevron to="next" /></button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-[0.7rem] text-muted">{week.map((w, i) => <span key={i}>{w}</span>)}</div>
          <div className="mt-1 grid grid-cols-7 gap-1">
            {days.map((d, i) => (d ? (
              <button key={d} type="button" disabled={blocked(d)} onClick={() => setPick(d)} className={`${cell(pick === d, blocked(d))} ${d === riyadhToday() && pick !== d ? 'ring-1 ring-gold/60' : ''}`}>{Number(d.slice(8))}</button>
            ) : <span key={`e${i}`} />))}
          </div>
          <button type="button" className="mt-3 text-[0.8rem] text-gold" onClick={() => { const d = riyadhToday(); if (!blocked(d)) { setPick(d); setView(d.slice(0, 7)); } }}>{t('admin.pickToday')}</button>
        </Sheet>
      ) : null}
    </>
  );
}

export function TimeInput({ value, onChange, disabled, placeholder, title }: { value: string; onChange: (v: string) => void; disabled?: boolean; placeholder?: string; title?: string }) {
  const { t, lang } = useLang();
  const [open, setOpen] = useState(false);
  const parse = (v: string) => (v ? { h: Number(v.slice(0, 2)) % 12 || 12, m: Number(v.slice(3, 5)), pm: Number(v.slice(0, 2)) >= 12 } : { h: 0, m: -1, pm: false });
  const [p, setP] = useState(parse(value));
  const start = () => { setP(value ? parse(value) : { h: 0, m: 0, pm: false }); setOpen(true); };
  const result = p.h ? `${pad((p.h % 12) + (p.pm ? 12 : 0))}:${pad(Math.max(p.m, 0))}` : '';
  const ampm = (pm: boolean) => (lang === 'ar' ? (pm ? 'مساءً' : 'صباحاً') : pm ? 'PM' : 'AM');
  return (
    <>
      <button type="button" disabled={disabled} onClick={start} className={`${field} border-[rgba(176,162,141,0.28)]`}>
        <span className={value ? 'text-cream' : 'text-muted/70'}>{value ? time12(value, lang) : placeholder || t('admin.pickTime')}</span>
        <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="shrink-0 text-muted"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
      </button>
      {open ? (
        <Sheet title={title ?? t('admin.pickTime')} onCancel={() => setOpen(false)} onOk={() => { if (result) onChange(result); setOpen(false); }} okDisabled={!result}>
          <div className="mb-3 text-center font-display text-[2rem] font-light" dir="ltr">{result ? time12(result, lang) : '–:–'}</div>
          <div className="mb-3 grid grid-cols-2 gap-2">
            {[false, true].map((pm) => <button key={String(pm)} type="button" onClick={() => setP({ ...p, pm })} className={`rounded-full border py-2 text-[0.85rem] ${p.pm === pm ? 'border-gold bg-gold text-ink' : 'border-[rgba(176,162,141,0.28)]'}`}>{ampm(pm)}</button>)}
          </div>
          <span className="mb-1.5 block text-[0.7rem] text-muted">{t('admin.pickHour')}</span>
          <div className="grid grid-cols-6 gap-1" dir="ltr">
            {Array.from({ length: 12 }, (_, i) => i + 1).map((h) => <button key={h} type="button" onClick={() => setP({ ...p, h, m: p.m < 0 ? 0 : p.m })} className={cell(p.h === h)}>{h}</button>)}
          </div>
          <span className="mb-1.5 mt-3 block text-[0.7rem] text-muted">{t('admin.pickMinute')}</span>
          <div className="grid grid-cols-6 gap-1" dir="ltr">
            {Array.from({ length: 12 }, (_, i) => i * 5).map((m) => <button key={m} type="button" onClick={() => setP({ ...p, m })} className={cell(p.m === m)}>{pad(m)}</button>)}
          </div>
        </Sheet>
      ) : null}
    </>
  );
}

export function MonthInput({ value, onChange, max, title }: { value: string; onChange: (v: string) => void; max?: string; title?: string }) {
  const { t, lang } = useLang();
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState(value);
  const [year, setYear] = useState(Number((value || riyadhToday()).slice(0, 4)));
  const shown = value ? new Date(`${value}-01T12:00:00`).toLocaleDateString(locale(lang), { month: 'long', year: 'numeric' }) : '';
  return (
    <>
      <button type="button" onClick={() => { setPick(value); setYear(Number((value || riyadhToday()).slice(0, 4))); setOpen(true); }} className={`${field} border-[rgba(176,162,141,0.28)]`}>
        <span className="text-cream">{shown || t('admin.pickMonth')}</span>
        <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="shrink-0 text-muted"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>
      </button>
      {open ? (
        <Sheet title={title ?? t('admin.pickMonth')} onCancel={() => setOpen(false)} onOk={() => { if (pick) onChange(pick); setOpen(false); }} okDisabled={!pick}>
          <div className="mb-3 flex items-center justify-between">
            <button type="button" onClick={() => setYear(year - 1)} className="grid h-9 w-9 place-items-center rounded-full border border-[rgba(176,162,141,0.28)]"><Chevron to="back" /></button>
            <span className="text-[1rem]">{year}</span>
            <button type="button" onClick={() => setYear(year + 1)} className="grid h-9 w-9 place-items-center rounded-full border border-[rgba(176,162,141,0.28)]"><Chevron to="next" /></button>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {Array.from({ length: 12 }, (_, i) => `${year}-${pad(i + 1)}`).map((m) => {
              const off = !!max && m > max;
              return <button key={m} type="button" disabled={off} onClick={() => setPick(m)} className={`rounded-full py-2.5 text-[0.85rem] ${off ? 'text-muted/40' : pick === m ? 'bg-gold text-ink' : 'border border-[rgba(176,162,141,0.2)] text-cream'}`}>{new Date(`${m}-01T12:00:00`).toLocaleDateString(locale(lang), { month: 'short' })}</button>;
            })}
          </div>
        </Sheet>
      ) : null}
    </>
  );
}
