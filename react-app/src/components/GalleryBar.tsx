import { useEffect, useRef, useState } from 'react';
import { MATERIAL_FILTERS, TYPE_FILTERS } from '@/data/gallery';

/** What each material looks like, as a small disc. */
const DISC: Record<string, string> = {
  all: 'conic-gradient(#dfe7ea 25%, #ecd9b8 0 50%, #c59a4e 0 75%, #77736d 0)',
  crystal: 'linear-gradient(135deg, #f7fbfc, #a9bcc4 55%, #eef5f7)',
  alab: 'radial-gradient(circle at 35% 35%, #fff4dd, #e0c08c)',
  brass: 'linear-gradient(135deg, #f0d28c, #a87730)',
  steel: 'linear-gradient(135deg, #a7a39c, #4b4742)',
};
const Disc = ({ id }: { id: string }) => <span aria-hidden="true" className="h-[18px] w-[18px] flex-none rounded-full shadow-[inset_0_0_0_1px_rgba(255,255,255,0.18)]" style={{ background: DISC[id] }} />;

// the bar and the list are one material: dark glass, lit softly along the top edge, no drawn outline
const GLASS = 'bg-[rgba(30,24,18,0.94)] backdrop-blur-xl shadow-[inset_0_1px_0_rgba(241,233,219,0.13),inset_0_0_0_1px_rgba(241,233,219,0.06),0_20px_50px_-8px_rgba(0,0,0,0.75)]';

interface Props {
  type: string;
  mat: string;
  /** how many photos a pair of choices would show */
  count: (type: string, mat: string) => number;
  onType: (id: string) => void;
  onMat: (id: string) => void;
  /** true while the footer is on screen and the bar is gone */
  onAway: (away: boolean) => void;
}

/** The gallery filters: a bar that stays at the bottom of the screen and leaves when the footer arrives. */
export default function GalleryBar({ type, mat, count, onType, onMat, onAway }: Props) {
  const [open, setOpen] = useState(false);
  const [away, setAway] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const types = useRef<HTMLDivElement>(null);

  // on a narrow phone the types scroll sideways: keep the chosen one in view
  useEffect(() => {
    const row = types.current;
    const on = row?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (row && on) row.scrollTo({ left: on.offsetLeft - row.offsetLeft - (row.clientWidth - on.offsetWidth) / 2, behavior: 'smooth' });
  }, [type]);

  useEffect(() => {
    const footer = document.querySelector('footer');
    if (!footer) return;
    const io = new IntersectionObserver(([e]) => {
      setAway(!!e?.isIntersecting);
      onAway(!!e?.isIntersecting);
      if (e?.isIntersecting) setOpen(false);
    });
    io.observe(footer);
    return () => io.disconnect();
  }, [onAway]);

  useEffect(() => {
    if (!open) return;
    box.current?.querySelector<HTMLButtonElement>('[data-list] [aria-pressed="true"]')?.focus({ preventScroll: true });
    const outside = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        trigger.current?.focus({ preventScroll: true });
      }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      const list = [...(box.current?.querySelectorAll<HTMLButtonElement>('[data-list] button:not(:disabled)') ?? [])];
      const at = list.indexOf(document.activeElement as HTMLButtonElement);
      e.preventDefault();
      list[(at + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length]?.focus({ preventScroll: true });
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', key);
    };
  }, [open]);

  const chosen = MATERIAL_FILTERS.find((m) => m.id === mat);
  return (
    <div
      ref={box}
      {...(away ? { inert: '' } : {})}
      className={`fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 z-[61] w-max max-w-[calc(100vw-1.25rem)] -translate-x-1/2 transition-[opacity,transform] duration-500 ease-cine sm:bottom-6 ${away ? 'pointer-events-none translate-y-6 opacity-0' : ''}`}
    >
      <div
        data-list
        role="group"
        aria-label="Material"
        className={`absolute bottom-[calc(100%+10px)] right-0 w-[236px] origin-bottom-right rounded-[22px] p-2 transition-[opacity,transform,visibility] duration-300 ease-cine ${GLASS} ${open ? 'visible scale-100 opacity-100' : 'invisible translate-y-2 scale-[0.97] opacity-0'}`}
      >
        {MATERIAL_FILTERS.map((m) => {
          const on = mat === m.id;
          return (
            <button
              key={m.id}
              type="button"
              aria-pressed={on}
              disabled={!count(type, m.id)}
              onClick={() => {
                onMat(m.id);
                setOpen(false);
                trigger.current?.focus({ preventScroll: true });
              }}
              className={`flex min-h-[46px] w-full items-center gap-3 rounded-[15px] px-3 text-left font-sans text-[0.96rem] transition-colors disabled:opacity-30 ${on ? 'bg-[rgba(210,171,110,0.14)] text-cream' : 'text-sand enabled:hover:bg-[rgba(241,233,219,0.06)] enabled:hover:text-cream'}`}
            >
              <Disc id={m.id} />
              <span className="flex-1">{m.id === 'all' ? 'Any material' : m.label}</span>
              {on ? (
                <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#d2ab6e" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
              ) : null}
            </button>
          );
        })}
      </div>

      <div className={`flex items-center rounded-full p-[5px] ${GLASS}`}>
        <div ref={types} role="group" aria-label="Type" className="flex min-w-0 overflow-x-auto rounded-full [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {TYPE_FILTERS.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={type === t.id}
              disabled={!count(t.id, mat)}
              onClick={() => onType(t.id)}
              className={`relative min-h-[44px] flex-none whitespace-nowrap rounded-full px-[clamp(0.5rem,2.1vw,1.25rem)] font-sans text-[clamp(0.84rem,3.6vw,0.98rem)] transition-colors duration-300 disabled:opacity-30 ${type === t.id ? 'bg-gold font-normal text-ink' : 'text-sand enabled:hover:text-cream'}`}
            >
              {t.id === 'wall' ? <>Wall<span className="max-sm:sr-only"> lights</span></> : t.short}
            </button>
          ))}
        </div>
        <span aria-hidden="true" className="mx-0.5 h-5 w-px flex-none bg-[rgba(241,233,219,0.14)] sm:mx-2" />
        <button
          ref={trigger}
          type="button"
          aria-expanded={open}
          aria-label={`Material: ${mat === 'all' ? 'any' : chosen?.label}`}
          onClick={() => setOpen(!open)}
          className={`flex min-h-[44px] flex-none items-center gap-2 whitespace-nowrap rounded-full px-[clamp(0.45rem,2vw,0.75rem)] font-sans text-[0.98rem] transition-colors duration-300 sm:px-4 ${open || mat !== 'all' ? 'text-cream' : 'text-sand hover:text-cream'} ${open ? 'bg-[rgba(241,233,219,0.07)]' : ''}`}
        >
          <Disc id={mat} />
          <span className="hidden sm:inline">{mat === 'all' ? 'Material' : chosen?.label}</span>
          <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#d2ab6e" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className={`transition-transform duration-300 ${open ? '' : 'rotate-180'}`}><path d="M5 9l7 7 7-7" /></svg>
        </button>
      </div>
    </div>
  );
}
