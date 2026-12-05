import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { COLORS, FINISHES, LABELS, MATERIALS, PRODUCT_TYPES, type Facets, type ProductCard } from '@schemas';
import { useLang } from '@/i18n';
import { shopApi } from './api';

const SORTS = ['featured', 'price_asc', 'price_desc', 'newest'] as const;
const SORT_KEY = { featured: 'sortFeatured', price_asc: 'sortPriceAsc', price_desc: 'sortPriceDesc', newest: 'sortNewest' } as const;

function Badge({ card }: { card: ProductCard }) {
  const { t } = useLang();
  const text = card.availability === 'sold_out' ? t('shop.soldOut') : card.availability === 'on_order' ? t('shop.onOrder') : card.isNew ? t('shop.new') : t('shop.inStock');
  const muted = card.availability === 'sold_out';
  return (
    <span className={`absolute start-3.5 top-3.5 px-2.5 py-1 text-[0.62rem] uppercase tracking-[0.2em] ${muted ? 'bg-ink/80 text-muted' : 'bg-gold text-ink'}`}>
      {text}
    </span>
  );
}

function Card({ card }: { card: ProductCard }) {
  const { t, bi, label, money } = useLang();
  return (
    <Link to={`/shop/${card.slug}`} className="group flex flex-col gap-4">
      <div className="relative aspect-[4/5] overflow-hidden bg-ink2">
        {card.image ? (
          <img src={card.image} alt={bi(card.name)} loading="lazy" className="h-full w-full object-cover transition-transform duration-[1100ms] ease-cine group-hover:scale-[1.04]" />
        ) : null}
        <Badge card={card} />
        {card.discountPct ? <span className="ld-sale absolute end-3.5 top-3.5">−{card.discountPct}%</span> : null}
      </div>
      <div className="flex flex-col gap-1.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-3">
        <div className="min-w-0">
          <span className="block text-[0.6rem] uppercase tracking-[0.18em] text-copper sm:text-[0.68rem] sm:tracking-[0.22em]">{label('type', card.type)}</span>
          <span className="mt-1.5 block font-display text-[1.15rem] leading-[1.1] sm:text-[1.65rem] sm:leading-[1.05] text-cream">{bi(card.name)}</span>
          <span className="mt-1.5 hidden text-[0.82rem] text-muted sm:block">{card.materials.slice(0, 2).map((m) => label('material', m)).join(' · ')}</span>
        </div>
        <span className="whitespace-nowrap text-[0.88rem] text-gold sm:text-end sm:text-[0.95rem]">
          {card.compareAt ? <s className="me-2 text-muted">{money(card.compareAt)}</s> : null}
          {card.priceFrom > 0 ? money(card.priceFrom) : t('product.onRequest')}
        </span>
      </div>
      {card.colors.length > 1 ? (
        <div className="-mt-2 flex gap-1.5">
          {card.colors.map((c) => (
            <span key={c} title={label('color', c)} className="h-3 w-3 rounded-full border border-[rgba(241,233,219,0.25)]" style={{ background: LABELS.color[c].hex }} />
          ))}
        </div>
      ) : null}
      <span className="sr-only">{t('shop.from')}</span>
    </Link>
  );
}

function Select({ value, onChange, label, children }: { value: string; onChange: (v: string) => void; label: string; children: ReactNode }) {
  return (
    <label className="flex items-center gap-2 text-[0.8rem] text-muted">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="border border-[rgba(176,162,141,0.3)] bg-ink py-2 pe-9 ps-3 text-[0.82rem] text-cream">
        {children}
      </select>
    </label>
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
  const chip = (active: boolean) =>
    `rounded-full border px-[1.1rem] py-[0.6rem] text-[0.72rem] uppercase tracking-[0.12em] transition-colors ${
      active ? 'border-gold bg-copper/20 text-cream' : 'border-[rgba(176,162,141,0.3)] text-muted hover:border-copper hover:text-cream'
    }`;

  return (
    <div className="px-[clamp(1.25rem,4.5vw,3.5rem)] pb-24">
      <section className="flex flex-wrap items-end justify-between gap-8 pb-8 pt-[clamp(3rem,8vh,5rem)]">
        <div>
          <span className="block text-[0.72rem] uppercase tracking-[0.34em] text-copper">{t('shop.eyebrow')}</span>
          <h1 className="mt-3 font-display text-[clamp(2.6rem,6vw,4.4rem)] font-light leading-none">{t('shop.title')}</h1>
        </div>
        <p className="max-w-[30em] text-[0.95rem] leading-[1.8] text-muted">{t('shop.lead')}</p>
      </section>

      <div className="-mx-[clamp(1.25rem,4.5vw,3.5rem)] flex items-center gap-2.5 overflow-x-auto px-[clamp(1.25rem,4.5vw,3.5rem)] pb-4 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 [&>*]:shrink-0">
        <button type="button" className={chip(!get('type'))} onClick={() => set('type', '')}>
          {t('shop.all')} · {facets?.total ?? '…'}
        </button>
        {typeChips.map((ty) => (
          <button key={ty} type="button" className={chip(get('type') === ty)} onClick={() => set('type', get('type') === ty ? '' : ty)}>
            {label('type', ty)} · {facets?.types[ty]}
          </button>
        ))}
      </div>

      <button
        type="button"
        onClick={() => setShowFilters((v) => !v)}
        aria-expanded={showFilters}
        className="mb-4 flex w-full items-center justify-between border border-[rgba(176,162,141,0.3)] px-4 py-3 text-[0.8rem] uppercase tracking-[0.14em] text-cream sm:hidden"
      >
        <span>{t('shop.filters')}{['material', 'color', 'finish', 'sort'].some((k) => params.get(k)) ? ' •' : ''}</span>
        <span className="text-gold">{showFilters ? '−' : '+'}</span>
      </button>
      <div className={`${showFilters ? 'grid' : 'hidden'} grid-cols-1 gap-3 border-b border-[rgba(176,162,141,0.14)] pb-6 sm:flex sm:flex-wrap sm:items-center sm:gap-x-6 sm:gap-y-3`}>
        <Select label={t('shop.material')} value={get('material')} onChange={(v) => set('material', v)}>
          <option value="">{t('shop.any')}</option>
          {MATERIALS.filter((m) => facets?.materials[m]).map((m) => <option key={m} value={m}>{label('material', m)}</option>)}
        </Select>
        <Select label={t('shop.color')} value={get('color')} onChange={(v) => set('color', v)}>
          <option value="">{t('shop.any')}</option>
          {COLORS.filter((c) => facets?.colors[c]).map((c) => <option key={c} value={c}>{label('color', c)}</option>)}
        </Select>
        <Select label={t('shop.finish')} value={get('finish')} onChange={(v) => set('finish', v)}>
          <option value="">{t('shop.any')}</option>
          {FINISHES.filter((f) => facets?.finishes[f]).map((f) => <option key={f} value={f}>{label('finish', f)}</option>)}
        </Select>
        <input
          type="search"
          defaultValue={get('q')}
          onKeyDown={(e) => e.key === 'Enter' && set('q', (e.target as HTMLInputElement).value)}
          placeholder={t('shop.search')}
          className="min-w-[12rem] flex-1 border-b border-[rgba(176,162,141,0.3)] bg-transparent py-2 text-[0.85rem] text-cream outline-none placeholder:text-muted/70"
        />
        <Select label={t('shop.sort')} value={get('sort') || 'featured'} onChange={(v) => set('sort', v === 'featured' ? '' : v)}>
          {SORTS.map((s) => <option key={s} value={s}>{t(`shop.${SORT_KEY[s]}`)}</option>)}
        </Select>
      </div>

      {error ? <p className="py-16 text-center text-muted">{error}</p> : null}

      {items && items.length === 0 ? (
        <div className="py-20 text-center">
          <p className="mb-6 font-display text-[1.5rem] italic text-muted">{t('shop.empty')}</p>
          {filtered ? (
            <button type="button" onClick={() => setParams({}, { replace: true })} className="ld-btn ld-btn-outline px-8 text-[0.74rem] uppercase tracking-[0.18em]">
              {t('shop.clear')}
            </button>
          ) : null}
        </div>
      ) : null}

      <p className="pb-6 pt-5 text-[0.8rem] text-muted">{items ? t('shop.count', { count: items.length }) : ' '}</p>
      <div className="grid grid-cols-2 gap-x-3.5 gap-y-10 sm:gap-x-8 sm:gap-y-14 lg:grid-cols-3">
        {items
          ? items.map((c) => <Card key={c.slug} card={c} />)
          : Array.from({ length: 6 }, (_, i) => <div key={i} className="aspect-[4/5] animate-pulse bg-ink2" />)}
      </div>
    </div>
  );
}
