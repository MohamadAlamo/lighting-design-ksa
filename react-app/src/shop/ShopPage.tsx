import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { COLORS, FINISHES, LABELS, MATERIALS, PRODUCT_TYPES, type Facets, type ProductCard } from '@schemas';
import { useLang } from '@/i18n';
import { shopApi } from './api';

const SORTS = ['featured', 'price_asc', 'price_desc', 'newest'] as const;
const SORT_KEY = { featured: 'sortFeatured', price_asc: 'sortPriceAsc', price_desc: 'sortPriceDesc', newest: 'sortNewest' } as const;

function Badge({ card }: { card: ProductCard }) {
  const { t } = useLang();
  // only what helps the decision: sold out, on order, or new
  if (card.availability === 'in_stock' && !card.isNew) return null;
  const text = card.availability === 'sold_out' ? t('shop.soldOut') : card.availability === 'on_order' ? t('shop.onOrder') : t('shop.new');
  const muted = card.availability === 'sold_out';
  return <span className={`absolute end-2.5 top-2.5 rounded-full px-2.5 py-1 text-[0.62rem] uppercase tracking-[0.14em] ${muted ? 'bg-ink/85 text-muted' : 'bg-gold text-ink'}`}>{text}</span>;
}

function Card({ card }: { card: ProductCard }) {
  const { t, bi, label, money } = useLang();
  return (
    <Link to={`/shop/${card.slug}`} className="group flex min-w-0 flex-col">
      <div className="relative aspect-square overflow-hidden rounded-[14px] bg-ink2">
        {card.image ? (
          <img src={card.image} alt={bi(card.name)} loading="lazy" className="h-full w-full object-cover transition-transform duration-[1100ms] ease-cine group-hover:scale-[1.04]" />
        ) : null}
        {card.discountPct ? <span className="absolute start-2.5 top-2.5 rounded-full bg-ink/90 px-2.5 py-1 text-[0.7rem] text-cream" dir="ltr">−{card.discountPct}%</span> : null}
        <Badge card={card} />
      </div>
      <span className="mt-3 block truncate text-[0.92rem] text-cream sm:text-[0.98rem]">{bi(card.name)}</span>
      <span className="mt-0.5 block truncate text-[0.74rem] text-muted">{[label('type', card.type), ...card.materials.slice(0, 1).map((m) => label('material', m))].join(' · ')}</span>
      <span className="mt-1 flex flex-wrap items-baseline gap-x-2 text-[0.88rem] text-gold">
        {card.priceFrom > 0 ? <span>{t('shop.from')} {money(card.priceFrom)}</span> : <span>{t('product.onRequest')}</span>}
        {card.compareAt ? <s className="text-[0.78rem] text-muted">{money(card.compareAt)}</s> : null}
      </span>
      {card.colors.length > 1 ? (
        <span className="mt-2 flex gap-1.5">
          {card.colors.map((c) => (
            <span key={c} title={label('color', c)} className="h-3 w-3 rounded-full border border-[rgba(241,233,219,0.25)]" style={{ background: LABELS.color[c].hex }} />
          ))}
        </span>
      ) : null}
    </Link>
  );
}

/** One group of filter choices in the filter panel, as tappable chips. */
function ChipGroup({ title, value, options, onChange }: { title: string; value: string; options: { key: string; label: string }[]; onChange: (v: string) => void }) {
  const { t } = useLang();
  if (!options.length) return null;
  const chip = (on: boolean) => `rounded-full border px-3.5 py-2 text-[0.82rem] ${on ? 'border-gold bg-gold text-ink' : 'border-[rgba(176,162,141,0.3)] text-sand'}`;
  return (
    <div>
      <span className="mb-2.5 block text-[0.7rem] uppercase tracking-[0.16em] text-muted">{title}</span>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={chip(!value)} onClick={() => onChange('')}>{t('shop.any')}</button>
        {options.map((o) => <button key={o.key} type="button" className={chip(value === o.key)} onClick={() => onChange(value === o.key ? '' : o.key)}>{o.label}</button>)}
      </div>
    </div>
  );
}

export default function ShopPage() {
  const { t, label } = useLang();
  const [params, setParams] = useSearchParams();
  const [items, setItems] = useState<ProductCard[] | null>(null);
  const [facets, setFacets] = useState<Facets | null>(null);
  const [error, setError] = useState('');
  const [showFilters, setShowFilters] = useState(false);

  const get = (k: string) => params.get(k) ?? '';
  const set = (k: string, v: string) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    setParams(next, { replace: true });
  };
  const query = params.toString();

  useEffect(() => {
    void shopApi.facets().then(setFacets).catch(() => undefined);
  }, []);

  useEffect(() => {
    let live = true;
    setItems(null);
    shopApi
      .list(new URLSearchParams(query))
      .then((r) => live && setItems(r.items))
      .catch((e: Error) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [query]);

  const typeChips = useMemo(() => PRODUCT_TYPES.filter((ty) => (facets?.types[ty] ?? 0) > 0), [facets]);
  const filtered = ['material', 'color', 'finish', 'type', 'q'].some((k) => params.get(k));
  const extraFilters = ['material', 'color', 'finish'].filter((k) => params.get(k)).length;
  const pill = (active: boolean) =>
    `shrink-0 whitespace-nowrap rounded-full border px-4 py-2 text-[0.8rem] transition-colors ${active ? 'border-gold bg-gold text-ink' : 'border-[rgba(176,162,141,0.3)] text-sand hover:border-gold/60 hover:text-cream'}`;
  // search as you type, a moment after the last key
  const [q, setQ] = useState(get('q'));
  const timer = useRef<number | undefined>(undefined);
  const typeQ = (v: string) => {
    setQ(v);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => set('q', v.trim()), 400);
  };

  return (
    <div className="mx-auto max-w-[1280px] px-[clamp(1rem,4vw,3rem)] pb-24">
      <section className="flex flex-col gap-4 pb-4 pt-[clamp(1.5rem,5vh,3rem)] sm:flex-row sm:items-center sm:gap-7">
        <h1 className="font-display text-[clamp(2.2rem,5vw,3rem)] font-light leading-none">{t('shop.heading')}</h1>
        <label className="relative block flex-1">
          <span className="sr-only">{t('shop.search')}</span>
          <svg aria-hidden width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-muted"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
          <input type="search" value={q} onChange={(e) => typeQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && set('q', q.trim())}
            placeholder={t('shop.searchLong')} className="w-full !rounded-full border border-[rgba(176,162,141,0.3)] bg-inkDeep py-3 pe-5 ps-11 text-[0.95rem] text-cream outline-none placeholder:text-muted/70 focus:border-gold" />
        </label>
      </section>

      <div className="flex flex-col gap-3 pb-5 lg:flex-row lg:items-center">
        <div className="-mx-[clamp(1rem,4vw,3rem)] flex gap-2 overflow-x-auto px-[clamp(1rem,4vw,3rem)] [scrollbar-width:none] lg:mx-0 lg:flex-1 lg:flex-wrap lg:overflow-visible lg:px-0">
          <button type="button" className={pill(!get('type'))} onClick={() => set('type', '')}>{t('shop.all')} · {facets?.total ?? '…'}</button>
          {typeChips.map((ty) => (
            <button key={ty} type="button" className={pill(get('type') === ty)} onClick={() => set('type', get('type') === ty ? '' : ty)}>
              {label('type', ty)} · {facets?.types[ty]}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2 lg:flex">
          <button type="button" onClick={() => setShowFilters(true)} aria-expanded={showFilters} className={`${pill(extraFilters > 0)} justify-center lg:px-5`}>
            {t('shop.filtersBtn')}{extraFilters ? ` · ${extraFilters}` : ''}
          </button>
          <label className="relative">
            <span className="sr-only">{t('shop.sort')}</span>
            <select value={get('sort') || 'featured'} onChange={(e) => set('sort', e.target.value === 'featured' ? '' : e.target.value)}
              className="w-full appearance-none !rounded-full border border-[rgba(176,162,141,0.3)] bg-transparent py-2 pe-9 ps-4 text-[0.8rem] text-sand lg:w-auto">
              {SORTS.map((s) => <option key={s} value={s}>{t(`shop.${SORT_KEY[s]}`)}</option>)}
            </select>
          </label>
        </div>
      </div>

      {showFilters ? (
        <div className="fixed inset-0 z-[200]" role="dialog" aria-modal="true" aria-label={t('shop.filtersBtn')}>
          <button type="button" aria-label={t('shop.close')} className="absolute inset-0 bg-black/60" onClick={() => setShowFilters(false)} />
          <div className="absolute inset-x-0 bottom-0 flex max-h-[85vh] flex-col rounded-t-[24px] border-t border-[rgba(176,162,141,0.2)] bg-ink sm:inset-y-0 sm:bottom-auto sm:end-0 sm:start-auto sm:h-full sm:max-h-none sm:w-[400px] sm:rounded-none sm:border-s sm:border-t-0">
            <div className="flex items-center justify-between border-b border-[rgba(176,162,141,0.14)] px-6 py-4">
              <span className="font-display text-[1.5rem] font-light">{t('shop.filtersBtn')}</span>
              <button type="button" className="text-[0.85rem] text-muted hover:text-cream" onClick={() => setShowFilters(false)}>{t('shop.close')}</button>
            </div>
            <div className="flex flex-1 flex-col gap-6 overflow-y-auto px-6 py-5">
              <ChipGroup title={t('shop.material')} value={get('material')} onChange={(v) => set('material', v)}
                options={MATERIALS.filter((m) => facets?.materials[m]).map((m) => ({ key: m, label: label('material', m) }))} />
              <ChipGroup title={t('shop.color')} value={get('color')} onChange={(v) => set('color', v)}
                options={COLORS.filter((c) => facets?.colors[c]).map((c) => ({ key: c, label: label('color', c) }))} />
              <ChipGroup title={t('shop.finish')} value={get('finish')} onChange={(v) => set('finish', v)}
                options={FINISHES.filter((f) => facets?.finishes[f]).map((f) => ({ key: f, label: label('finish', f) }))} />
            </div>
            <div className="grid grid-cols-2 gap-3 border-t border-[rgba(176,162,141,0.14)] px-6 py-4">
              <button type="button" className="ld-btn ld-btn-outline text-[0.8rem]" onClick={() => { const n = new URLSearchParams(params); ['material', 'color', 'finish'].forEach((k) => n.delete(k)); setParams(n, { replace: true }); }}>{t('shop.clear')}</button>
              <button type="button" className="ld-btn ld-btn-primary text-[0.8rem]" onClick={() => setShowFilters(false)}>{items ? t('shop.showCount', { count: items.length }) : '…'}</button>
            </div>
          </div>
        </div>
      ) : null}

      {error ? <p className="py-16 text-center text-muted">{error}</p> : null}

      {items && items.length === 0 ? (
        <div className="py-20 text-center">
          <p className="mb-6 font-display text-[1.5rem] italic text-muted">{t('shop.empty')}</p>
          {filtered ? (
            <button type="button" onClick={() => { setQ(''); setParams({}, { replace: true }); }} className="ld-btn ld-btn-outline px-8 text-[0.74rem] uppercase tracking-[0.18em]">
              {t('shop.clear')}
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-x-3 gap-y-8 sm:grid-cols-3 sm:gap-x-5 sm:gap-y-10 lg:grid-cols-4">
        {items
          ? items.map((c) => <Card key={c.slug} card={c} />)
          : Array.from({ length: 8 }, (_, i) => <div key={i} className="aspect-square animate-pulse rounded-[14px] bg-ink2" />)}
      </div>
    </div>
  );
}
