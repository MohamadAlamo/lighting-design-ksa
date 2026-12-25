import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { LABELS, salePrice, type ProductCard } from '@schemas';
import { BNPL_READY, CONTACT } from '@/data/site';
import { useLang } from '@/i18n';
import { shopApi, type StoreProduct, type StoreVariant } from './api';
import { addToCart } from './cart';

function Specs({ p, v }: { p: StoreProduct; v: StoreVariant }) {
  const { t, label, lang } = useLang();
  const s = (k: string) => t(`product.spec.${k}`);
  const u = (k: 'cm' | 'kg' | 'W' | 'K' | 'V') => (lang === 'ar' ? { cm: 'سم', kg: 'كجم', W: 'واط', K: 'كلفن', V: 'فولت' }[k] : k);
  const cm = (n?: number) => (n ? `${n} ${u('cm')}` : '');
  const yn = (b?: boolean) => (b === undefined ? '' : b ? s('yes') : s('no'));
  // décor pieces and vases come without bulb or size details: read them as empty
  const b: Partial<StoreVariant['bulb']> = v.bulb ?? {};
  const d: Partial<StoreVariant['dims']> = v.dims ?? {};
  const rows: [string, string | number | undefined][] = [
    [s('sku'), v.sku],
    [s('material'), p.materials.map((m) => label('material', m)).join(lang === 'ar' ? '، ' : ', ')],
    [s('height'), d.height === 'adjustable' ? s('adjustable') : cm(d.height as number | undefined)],
    [s('width'), cm(d.width)],
    [s('shade'), cm(d.shade)],
    [s('canopy'), cm(d.canopy)],
    [s('projection'), cm(d.projection)],
    [s('cable'), cm(d.cable)],
    [s('weight'), d.weight ? `${d.weight} ${u('kg')}` : ''],
    [s('bulb'), b.type ? `${b.count && b.count > 1 ? `${b.count} × ` : ''}${label('bulb', b.type)}` : ''],
    [s('included'), yn(b.included)],
    [s('watt'), b.watt ? `${b.watt} ${u('W')}` : ''],
    [s('colorTemp'), b.colorTemp === 'tunable' ? s('tunable') : b.colorTemp ? `${b.colorTemp} ${u('K')}` : ''],
    [s('voltage'), b.voltage ? `${b.voltage} ${u('V')}` : ''],
    [s('dimmable'), yn(b.dimmable)],
  ];
  return (
    <div>
      <h2 className="mb-2 text-[0.7rem] uppercase tracking-[0.24em] text-copper">{t('product.specs')}</h2>
      <dl className="border-t border-[rgba(176,162,141,0.16)]">
        {rows.filter(([, val]) => val).map(([k, val]) => (
          <div key={k} className="flex justify-between gap-6 border-b border-[rgba(176,162,141,0.12)] py-3 text-[0.88rem]">
            <dt className="text-muted">{k}</dt>
            <dd className="text-end text-sand" dir={k === s('sku') ? 'ltr' : undefined}>{val}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function Zoom({ src, onClose }: { src: string; onClose: () => void }) {
  const { t } = useLang();
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', k);
      document.body.style.overflow = '';
    };
  }, [onClose]);
  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-[90] flex items-center justify-center bg-[rgba(11,8,5,0.95)]">
      <button type="button" aria-label={t('product.close')} onClick={onClose} className="absolute inset-0 cursor-zoom-out" />
      <img src={src} alt="" className="pointer-events-none max-h-[90vh] max-w-[92vw] object-contain" />
      <button type="button" onClick={onClose} aria-label={t('product.close')} className="absolute end-6 top-6 grid h-11 w-11 place-items-center rounded-full border border-[rgba(210,171,110,0.5)] text-cream">✕</button>
    </div>
  );
}

export default function ProductPage() {
  const { slug = '' } = useParams();
  const [params] = useSearchParams();
  const { t, bi, label, money, lang } = useLang();
  const [data, setData] = useState<{ product: StoreProduct; related: ProductCard[] } | null>(null);
  const [missing, setMissing] = useState(false);
  const [vi, setVi] = useState(0);
  const [img, setImg] = useState(0);
  const [zoom, setZoom] = useState(false);
  const [added, setAdded] = useState(false);
  const [withBulbs, setWithBulbs] = useState(false);
  const [withDimmer, setWithDimmer] = useState(false);

  useEffect(() => {
    setData(null);
    setMissing(false);
    setVi(0);
    setImg(0);
    setWithBulbs(false);
    setWithDimmer(false);
    shopApi.product(slug).then((d) => {
      setData(d);
      // a link sent on WhatsApp opens on the size the customer was looking at (?v=2 = the second one)
      const n = Number(params.get('v'));
      if (Number.isInteger(n) && n > 1 && n <= d.product.variants.length) setVi(n - 1);
    }).catch(() => setMissing(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  // on phones the price bar is fixed at the bottom: the floating buttons step aside
  useEffect(() => {
    document.body.classList.add('ld-buybar');
    return () => document.body.classList.remove('ld-buybar');
  }, []);

  const p = data?.product;
  const v = p?.variants[vi];
  const images = useMemo(() => {
    if (!p || !v) return [];
    return [...new Set([...(v.images ?? []), ...(p.images ?? [])])];
  }, [p, v]);

  if (missing) {
    return (
      <div className="py-32 text-center">
        <p className="mb-6 font-display text-[1.6rem] italic text-muted">{t('product.notFound')}</p>
        <Link to="/shop" className="text-[0.75rem] uppercase tracking-[0.2em] text-gold">{t('product.back')}</Link>
      </div>
    );
  }
  if (!p || !v) return <div className="mx-auto my-24 h-[60vh] max-w-6xl animate-pulse bg-ink2" />;

  
  const onRequest = !(v.price > 0);
  const bulbsOpt = p.addons?.bulbs?.enabled ? p.addons.bulbs : null;
  const dimmerOpt = p.addons?.dimmer?.enabled ? p.addons.dimmer : null;
  const extra = (withBulbs && bulbsOpt ? bulbsOpt.price : 0) + (withDimmer && dimmerOpt ? dimmerOpt.price : 0);
  // the server only sends a sale that is running now
  const pct = onRequest ? 0 : Math.round(Number(p.discount?.percent ?? 0));
  const shown = Math.round((salePrice(v.price, pct) + extra) * 100) / 100;
  const was = pct ? Math.round((v.price + extra) * 100) / 100 : 0;
  const saleEnds = pct && p.discount?.endsAt ? new Date(p.discount.endsAt).toLocaleDateString(lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB', { day: 'numeric', month: 'long', timeZone: 'Asia/Riyadh' }) : '';
  const soldOut = !onRequest && p.stockMode !== 'on_order' && !(p.stockMode === 'qoyod' && (v.stock === undefined || v.stock === null)) && !(v.stock && v.stock > 0);
  const availability = p.stockMode === 'on_order' ? t('shop.onOrder') : soldOut ? t('shop.soldOut') : t('shop.inStock');
  const named = p.variants.some((x) => x.name.en || x.name.ar);
  const colors = [...new Set(p.variants.map((x) => x.color).filter(Boolean))];
  const finishes = [...new Set(p.variants.map((x) => x.finish).filter((f) => f && f !== 'none'))];
  // names such as "Ø 60 cm" are sizes; anything without a number is a plain option
  const sizeLabel = p.variants.every((x) => /[\d٠-٩]/.test(bi(x.name))) ? t('product.size') : t('product.option');
  // the message carries a link instead of a photo: WhatsApp turns it into a card with the piece's photo (server/src/store/share.ts)
  const askLink = new URL(`/shop/${p.slug}`, window.location.origin);
  if (p.variants.length > 1) askLink.searchParams.set('v', String(vi + 1));
  if (lang === 'ar') askLink.searchParams.set('lang', 'ar');
  const askLines = [
    t('product.askIntro'),
    `*${bi(p.name)}*`,
    [
      named && p.variants.length > 1 ? `${sizeLabel}: ${bi(v.name)}` : '',
      v.color ? `${t('product.color')}: ${label('color', v.color)}` : '',
      v.finish && v.finish !== 'none' ? `${t('product.finish')}: ${label('finish', v.finish)}` : '',
      withBulbs && bulbsOpt ? t('product.withBulbs') : '',
      withDimmer && dimmerOpt ? t('product.withDimmer') : '',
    ].filter(Boolean).join(' · '),
    soldOut ? t('product.askSoldOut') : '',
    askLink.href,
  ].filter(Boolean);
  const whatsapp = `${CONTACT.whatsapp.split('?')[0]}?text=${encodeURIComponent(askLines.join('\n'))}`;
  const pick = (match: (x: StoreVariant) => boolean) => {
    const i = p.variants.findIndex(match);
    if (i >= 0) {
      setVi(i);
      setImg(0);
    }
  };
  const chip = (on: boolean) => `ld-opt border-[1.5px] px-[1.1rem] py-3.5 text-start text-[0.95rem] ${on ? 'border-gold bg-gold/[0.08] text-cream' : 'border-[rgba(176,162,141,0.35)] text-sand hover:border-copper'}`;
  const swatch = (on: boolean) => `h-11 w-11 rounded-full border-2 transition-[border-color,transform] duration-200 active:scale-95 ${on ? 'border-gold' : 'border-transparent outline outline-1 outline-[rgba(241,233,219,0.2)]'}`;
  // options are numbered in the order they appear: 1. size/colour, 2. finish, 3. extras
  let step = 0;
  const stepLabel = (text: string, value?: string) => (
    <span className="mb-3 block text-[1rem] font-medium text-cream">
      {(++step).toLocaleString(lang === 'ar' ? 'ar-SA' : 'en')}. {text}
      {value ? <span className="font-normal text-muted"> — {value}</span> : null}
    </span>
  );
  const add = () => {
    addToCart({ sku: v.sku, slug: p.slug, bulbs: withBulbs && !!bulbsOpt, dimmer: withDimmer && !!dimmerOpt });
    setAdded(true);
    window.setTimeout(() => setAdded(false), 6000);
  };

  return (
    <div className="bg-ink2 px-[clamp(1.25rem,4.5vw,3.5rem)] pb-36 pt-10 lg:pb-24">
      <Link to="/shop" className="text-[0.72rem] uppercase tracking-[0.2em] text-muted hover:text-cream"><span className="inline-block rtl:rotate-180">←</span> {t('product.back')}</Link>

      <div className="mt-8 grid gap-[clamp(2rem,5vw,4rem)] lg:grid-cols-[1.15fr_1fr]">
        <div className="flex flex-col gap-3.5 lg:sticky lg:top-24 lg:self-start">
          <div className="relative aspect-square overflow-hidden rounded-[18px] bg-ink">
            {images[img] ? <img src={images[img]} alt={bi(p.name)} className="h-full w-full object-cover" /> : null}
            <button type="button" onClick={() => setZoom(true)} aria-label={t('product.zoom')} className="absolute bottom-4 end-4 grid h-11 w-11 place-items-center rounded-full border border-[rgba(210,171,110,0.5)] bg-ink/70 text-cream">⤢</button>
          </div>
          {images.length > 1 ? (
            <div className="grid grid-cols-4 gap-3.5 sm:grid-cols-5">
              {images.map((src, i) => (
                <button key={src} type="button" onClick={() => setImg(i)} className={`aspect-square rounded-[10px] bg-cover bg-center ${i === img ? 'outline outline-1 outline-offset-[3px] outline-gold' : 'opacity-70 hover:opacity-100'}`} style={{ backgroundImage: `url('${src}')` }} aria-label={`${i + 1}`} />
              ))}
            </div>
          ) : null}
        </div>

        <div className="flex flex-col gap-6">
          <div>
            <span className="text-[0.72rem] uppercase tracking-[0.28em] text-gold">{label('type', p.type).replace(/s$/, '')} · {availability}</span>
            <h1 className="mt-3 font-display text-[clamp(2.4rem,5vw,3.6rem)] font-light leading-none">{bi(p.name)}</h1>
            {bi(p.description) ? <p className="mt-4 text-[0.95rem] leading-[1.85] text-muted">{bi(p.description)}</p> : null}
          </div>

          <div>
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-[1.9rem] leading-none text-cream">{onRequest ? t('product.onRequest') : money(shown)}</span>
              {pct ? <span className="ld-sale">−{pct}%</span> : null}
            </div>
            {was || !onRequest ? (
              <p className="mt-2 flex flex-wrap items-center gap-x-3 text-[0.85rem] text-muted">
                {was ? <span>{t('product.wasPrice')} <s className="decoration-[1px]">{money(was)}</s></span> : null}
                {onRequest ? null : <span>{t('product.inclVat')}</span>}
              </p>
            ) : null}
            {saleEnds ? <p className="mt-1 text-[0.8rem] text-gold">{t('product.saleEnds', { date: saleEnds })}</p> : null}
            {onRequest ? null : (
              <p className="mt-1 text-[0.8rem] text-muted">
                {t('product.priceBreakdown', { net: money(Math.round((shown / 1.15) * 100) / 100), vat: money(Math.round((shown - shown / 1.15) * 100) / 100) })}
              </p>
            )}
            {onRequest || !BNPL_READY ? null : <p className="mt-1.5 text-[0.82rem] text-muted">
              {t('product.bnpl', { amount: money(Math.ceil((shown / 4) * 100) / 100) })} <span className="text-sand">Tabby</span> · <span className="text-sand">Tamara</span>
            </p>}
          </div>

          <div className="flex flex-col gap-5 border-t border-[rgba(176,162,141,0.16)] pt-6">
            {named && p.variants.length > 1 ? (
              <div>
                {stepLabel(sizeLabel, bi(v.name))}
                <div className="grid grid-cols-2 gap-3">
                  {p.variants.map((x, i) => (
                    <button key={x.sku} type="button" className={chip(i === vi)} onClick={() => { setVi(i); setImg(0); }}>{bi(x.name) || x.sku}</button>
                  ))}
                </div>
              </div>
            ) : null}
            {colors.length > 0 && !(named && p.variants.length > 1) ? (
              <div>
                {stepLabel(t('product.color'), label('color', v.color))}
                <div className="flex gap-3">
                  {colors.map((c) => (
                    <button key={c} type="button" title={label('color', c)} onClick={() => pick((x) => x.color === c)} aria-label={label('color', c)} aria-pressed={v.color === c} className={swatch(v.color === c)} style={{ background: LABELS.color[c!].hex, boxShadow: 'inset 0 0 0 3px #1e1812' }} />
                  ))}
                </div>
              </div>
            ) : null}
            {finishes.length > 0 ? (
              <div>
                {stepLabel(t('product.finish'), label('finish', v.finish))}
                <div className="flex gap-3">
                  {finishes.map((f) => (
                    <button key={f} type="button" title={label('finish', f)} onClick={() => pick((x) => x.finish === f)} aria-label={label('finish', f)} aria-pressed={v.finish === f} className={swatch(v.finish === f)} style={{ background: LABELS.finish[f!].hex, boxShadow: 'inset 0 0 0 3px #1e1812' }} />
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          {!onRequest && (bulbsOpt || dimmerOpt) ? (
            <div>
              {stepLabel(t('product.extras'))}
              <div className="flex flex-col gap-3">
                {([
                  [bulbsOpt, withBulbs, setWithBulbs, 'product.withBulbs'],
                  [dimmerOpt, withDimmer, setWithDimmer, 'product.withDimmer'],
                ] as const).map(([opt, on, setOn, key]) =>
                  opt ? (
                    <label key={key} className={`ld-opt flex cursor-pointer items-center justify-between gap-4 border-[1.5px] px-[1.1rem] py-4 focus-within:outline focus-within:outline-1 focus-within:outline-gold ${on ? 'border-gold bg-gold/[0.08]' : 'border-[rgba(176,162,141,0.35)] hover:border-copper'}`}>
                      <span className="flex items-center gap-3">
                        <input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} className="sr-only" />
                        <span className="text-[0.95rem] font-medium">{t(key)}</span>
                      </span>
                      <span className="whitespace-nowrap text-[0.9rem] text-gold">{on ? '✓ ' : ''}+{money(opt.price)}</span>
                    </label>
                  ) : null,
                )}
              </div>
            </div>
          ) : null}

          <div className="flex gap-3.5 rounded-[18px] border border-[rgba(210,171,110,0.3)] bg-copper/[0.07] px-[1.1rem] py-4">
            <span className="text-[1.1rem] leading-[1.4] text-gold">✦</span>
            <span className="text-[0.88rem] leading-[1.7] text-sand">{p.needsInstallation ? t('product.install') : t('product.noInstall')}</span>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={soldOut || onRequest}
              onClick={add}
              className="ld-btn ld-btn-primary min-w-[12rem] flex-1 px-6 text-[0.8rem] uppercase tracking-[0.2em] disabled:cursor-not-allowed disabled:opacity-40 max-lg:hidden"
            >
              {soldOut ? t('shop.soldOut') : added ? t('product.added') : t('product.add')}
            </button>
            {added ? (
              <Link to="/shop/cart" className="ld-btn ld-btn-outline px-6 text-[0.8rem] uppercase tracking-[0.14em]">
                {t('cart.viewCart')} <span className="inline-block rtl:rotate-180">→</span>
              </Link>
            ) : null}
            <a href={whatsapp} target="_blank" rel="noopener" className="ld-btn border border-[rgba(210,171,110,0.5)] px-6 text-[0.8rem] uppercase tracking-[0.14em] text-cream hover:bg-copper/15">
              {t('product.ask')}
            </a>
          </div>

          <Specs p={p} v={v} />
        </div>
      </div>

      {data.related.length ? (
        <section className="mt-24 border-t border-[rgba(176,162,141,0.14)] pt-14">
          <h2 className="mb-8 font-display text-[2rem] font-light">{t('product.related')}</h2>
          <div className="grid gap-8 sm:grid-cols-3">
            {data.related.map((r) => (
              <Link key={r.slug} to={`/shop/${r.slug}`} className="group">
                <div className="aspect-square overflow-hidden rounded-[14px] bg-ink">
                  {r.image ? <img src={r.image} alt={bi(r.name)} loading="lazy" className="h-full w-full object-cover transition-transform duration-[1100ms] group-hover:scale-[1.04]" /> : null}
                </div>
                <div className="mt-3 flex justify-between gap-3">
                  <span className="font-display text-[1.35rem]">{bi(r.name)}</span>
                  <span className="text-gold">{r.priceFrom > 0 ? money(r.priceFrom) : t('product.onRequest')}</span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      <div className="fixed inset-x-0 bottom-0 z-40 flex items-center gap-4 border-t border-[rgba(176,162,141,0.16)] bg-ink/[0.86] px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 backdrop-blur-xl lg:hidden">
        <div className="shrink-0">
          <span className="block text-[1.05rem] font-semibold">
            {onRequest ? t('product.onRequest') : money(shown)}
            {was ? <s className="ms-2 text-[0.75rem] font-normal text-muted decoration-[1px]">{money(was)}</s> : null}
          </span>
          {onRequest ? null : <span className="block text-[0.7rem] text-muted">{t('product.inclVat')}</span>}
        </div>
        {added ? (
          <Link to="/shop/cart" className="ld-btn ld-btn-outline flex-1 px-5 text-[0.8rem] uppercase tracking-[0.14em]">
            {t('cart.viewCart')} <span className="inline-block rtl:rotate-180">→</span>
          </Link>
        ) : (
          <button type="button" disabled={soldOut || onRequest} onClick={add} className="ld-btn ld-btn-primary flex-1 px-5 text-[0.8rem] uppercase tracking-[0.2em] disabled:cursor-not-allowed disabled:opacity-40">
            {soldOut ? t('shop.soldOut') : t('product.add')}
          </button>
        )}
      </div>

      {zoom && images[img] ? <Zoom src={images[img]} onClose={() => setZoom(false)} /> : null}
    </div>
  );
}
