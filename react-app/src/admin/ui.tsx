import { createContext, useContext, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import type { AdminMe, Permission } from '@schemas';

export const MeContext = createContext<AdminMe | null>(null);
export const useMe = () => useContext(MeContext)!;
export const useCan = () => {
  const me = useMe();
  return (perm: Permission) => me.permissions.includes(perm);
};

const base = 'w-full border bg-inkDeep px-3 py-2.5 text-[0.88rem] text-cream outline-none transition-colors focus:border-gold disabled:opacity-60';
const border = (err?: string) => (err ? 'border-[#c0614d]' : 'border-[rgba(176,162,141,0.28)]');

export function Field({ label, error, children, hint }: { label: string; error?: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[0.7rem] uppercase tracking-[0.16em] text-muted">{label}</span>
      {children}
      {error ? <span className="text-[0.75rem] text-[#e08b77]">{error}</span> : hint ? <span className="text-[0.72rem] text-muted/70">{hint}</span> : null}
    </label>
  );
}

export const Input = ({ error, className = '', ...p }: InputHTMLAttributes<HTMLInputElement> & { error?: string }) => (
  <input {...p} className={`${base} ${border(error)} ${className}`} />
);
export const Textarea = ({ error, className = '', ...p }: TextareaHTMLAttributes<HTMLTextAreaElement> & { error?: string }) => (
  <textarea {...p} className={`${base} ${border(error)} min-h-[110px] leading-[1.7] ${className}`} />
);
export const Select = ({ error, className = '', ...p }: SelectHTMLAttributes<HTMLSelectElement> & { error?: string }) => (
  <select {...p} className={`${base} ${border(error)} pe-9 ${className}`} />
);

export function Button({ tone = 'primary', className = '', ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: 'primary' | 'ghost' | 'danger' }) {
  const tones = {
    primary: 'ld-btn-primary',
    ghost: 'border border-[rgba(210,171,110,0.45)] text-cream hover:bg-copper/15',
    danger: 'border border-[#c0614d]/60 text-[#e08b77] hover:bg-[#c0614d]/15',
  };
  return (
    <button
      type="button"
      {...p}
      className={`ld-btn ld-btn-sm px-5 text-[0.74rem] uppercase tracking-[0.16em] disabled:cursor-not-allowed disabled:opacity-50 ${tones[tone]} ${className}`}
    />
  );
}

export function Toggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <label className={`flex items-center gap-3 text-[0.85rem] ${disabled ? 'opacity-60' : 'cursor-pointer'}`}>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative h-6 w-11 rounded-full transition-colors ${checked ? 'bg-gold' : 'bg-[rgba(176,162,141,0.25)]'}`}
      >
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-cream transition-all ${checked ? 'start-[22px]' : 'start-0.5'}`} />
      </button>
      {label}
    </label>
  );
}

export function Panel({ title, children, actions }: { title?: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <section className="rounded-[24px] border border-[rgba(176,162,141,0.16)] bg-ink2/50 p-5 sm:p-6">
      {title || actions ? (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          {title ? <h2 className="font-display text-[1.45rem]">{title}</h2> : <span />}
          {actions}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export const PageTitle = ({ children, actions }: { children: ReactNode; actions?: ReactNode }) => (
  <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
    <h1 className="font-display text-[2.2rem] font-light leading-none">{children}</h1>
    {actions}
  </div>
);

/** ‹ and › as drawings: browsers already flip those characters in Arabic text, so rotating them as well points them the wrong way. */
export const Chevron = ({ to }: { to: 'back' | 'next' }) => (
  <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="rtl:rotate-180">
    <path d={to === 'back' ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} />
  </svg>
);

/** Zod flatten() → { 'variants.0.price': 'msg' } so nested fields can look up their error. */
export function flatIssues(issues: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  const fe = (issues as { fieldErrors?: Record<string, string[]> })?.fieldErrors ?? {};
  for (const [k, v] of Object.entries(fe)) if (v?.[0]) out[k] = v[0];
  return out;
}
