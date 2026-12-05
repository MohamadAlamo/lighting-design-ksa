import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { BULBS, COLORS, FINISHES, MATERIALS, PRICE_SOURCES, PRODUCT_TYPES, ProductInput, STOCK_MODES, salePrice } from '@schemas';
import { Link } from 'react-router-dom';
import { useLang } from '@/i18n';
import { api, ApiError } from '@/shop/api';
import { Button, Field, Input, PageTitle, Panel, Select, Textarea, Toggle, flatIssues, useCan } from './ui';

type N = number | string | undefined;
const DIMS = ['height', 'width', 'shade', 'canopy', 'projection', 'cable', 'weight'] as const;
type Dim = (typeof DIMS)[number];
interface DVariant {
  sku: string;
  name: { en: string; ar: string };
  color?: string;
  finish?: string;
  price: N;
  stock?: N;
  images: string[];
  dims: Partial<Record<Dim, N | 'adjustable'>>;
  bulb: { type?: string; included?: boolean; count?: N; watt?: N; colorTemp?: N; voltage?: string; dimmable?: boolean };
}
interface Draft {
  sku: string;
  slug: string;
  name: { en: string; ar: string };
  description: { en: string; ar: string };
  type: string;
  materials: string[];
  images: string[];
  published: boolean;
  featured: boolean;
  stockMode: string;
  priceSource: string;
  needsInstallation: boolean;
  addons: { bulbs: { enabled: boolean; price: N }; dimmer: { enabled: boolean; price: N } };
  /** sale: percent off every option; endsAt is a day (YYYY-MM-DD, Saudi time), '' = no end */
  discount: { percent: N; endsAt: string };
  variants: DVariant[];
}
interface Review { status?: 'pending' | 'rejected' | null; submittedBy?: string; submittedAt?: string; reviewedBy?: string; note?: string }

const emptyVariant = (sku: string): DVariant => ({ sku, name: { en: '', ar: '' }, price: '', images: [], dims: {}, bulb: { voltage: '220' } });
const blank: Draft = {
  sku: '', slug: '', name: { en: '', ar: '' }, description: { en: '', ar: '' }, type: 'wall', materials: [], images: [],
  published: false, featured: false, stockMode: 'manual', priceSource: 'manual', needsInstallation: true,
  addons: { bulbs: { enabled: false, price: '' }, dimmer: { enabled: false, price: '' } }, discount: { percent: '', endsAt: '' }, variants: [emptyVariant('')],
};
/** A stored end time → the day it falls on in Saudi Arabia, for the date field. */
const saudiDay = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' }) : '');
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });
const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 70);

/** '' → undefined everywhere, so optional numbers don't fail coercion. */
function clean<T>(v: T): T {
  if (v === '') return undefined as T;
  if (Array.isArray(v)) return v.map(clean) as T;
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clean(x)])) as T;
  return v;
}

export default function ProductEditor() {
  const { id } = useParams();
  const isNew = !id;
  const navigate = useNavigate();
  const { t, label } = useLang();
  const can = useCan();
  const ro = !can('products:write');
  const [d, setD] = useState<Draft>(blank);
  const [loaded, setLoaded] = useState(isNew);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [review, setReview] = useState<Review | null>(null);
  const [, setHasPending] = useState(false);
  const publisher = can('products:publish');
  const slugTouched = useRef(!isNew);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isNew) return;
    api<{ product: Draft & { review?: Review; pendingChanges?: Draft | null } }>(`/admin/products/${id}`).then((r) => {
      // someone who cannot publish keeps working on their submitted version, not on the live one
      const src = !publisher && r.product.pendingChanges ? { ...r.product, ...r.product.pendingChanges } : r.product;
      const addons = { ...blank.addons, ...(src.addons ?? {}) };
      const sale = (src as { discount?: { percent?: number; endsAt?: string | null } }).discount;
      const discount = { percent: sale?.percent ? sale.percent : '', endsAt: sale?.percent ? saudiDay(sale.endsAt) : '' };
      setD({ ...blank, ...src, addons, discount, variants: src.variants.map((v) => ({ ...emptyVariant(''), ...v, dims: v.dims ?? {}, bulb: v.bulb ?? {} })) });
      setReview(r.product.review?.status ? r.product.review : null);
      setHasPending(!!r.product.pendingChanges);
      setLoaded(true);
    });
  }, [id, isNew, publisher]);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));
  const setVar = (i: number, patch: Partial<DVariant>) => setD((x) => ({ ...x, variants: x.variants.map((v, j) => (j === i ? { ...v, ...patch } : v)) }));
  const err = (k: string) => errors[k];

  const save = async () => {
    setMsg('');
    // the sale runs until the end of the chosen day, Saudi time
    const onSale = Number(d.discount.percent) > 0;
    const sale = { percent: d.discount.percent, endsAt: onSale && d.discount.endsAt ? `${d.discount.endsAt}T23:59:59+03:00` : '' };
    const parsed = ProductInput.safeParse(clean({ ...d, discount: sale }));
    if (!parsed.success) {
      const map: Record<string, string> = {};
      parsed.error.issues.forEach((i) => (map[i.path.join('.')] ||= i.message));
      setErrors(map);
      setMsg(t('admin.errors'));
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      const r = await api<{ product: { _id: string }; pending?: boolean }>(isNew ? '/admin/products' : `/admin/products/${id}`, { method: isNew ? 'POST' : 'PUT', json: parsed.data });
      void r;
      // back to the list, which says what happened and marks the product just saved
      const name = d.name.ar || d.name.en || d.sku;
      navigate('/admin/products', { state: { flash: t(publisher ? 'admin.savedProduct' : 'admin.sentProduct', { name }), savedId: isNew ? r.product._id : id } });
      return;
    } catch (e) {
      const ae = e as ApiError;
      setErrors(flatIssues(ae.issues));
      setMsg(ae.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!window.confirm(t('admin.confirmDelete'))) return;
    await api(`/admin/products/${id}`, { method: 'DELETE' });
    navigate('/admin/products');
  };

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    const fd = new FormData();
    Array.from(files).forEach((f) => fd.append('images', f));
    try {
      const r = await api<{ urls: string[] }>('/admin/uploads', { method: 'POST', body: fd });
      set('images', [...d.images, ...r.urls]);
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const allImages = useMemo(() => [...new Set([...d.images, ...d.variants.flatMap((v) => v.images)])], [d.images, d.variants]);

  if (!loaded) return <div className="h-96 animate-pulse bg-ink2" />;

  const opt = (k: string, l: string) => <option key={k} value={k}>{l}</option>;

  return (
    <div className="flex flex-col gap-6 pb-24">
      <PageTitle
        actions={
          ro ? null : (
            <div className="flex gap-3">
              {!isNew && publisher ? <Button tone="danger" onClick={remove}>{t('admin.delete')}</Button> : null}
              <Button onClick={save} disabled={busy}>{busy ? t('admin.saving') : publisher ? t('admin.save') : t('admin.submitForApproval')}</Button>
            </div>
          )
        }
      >
        {isNew ? t('admin.newProduct') : d.name.en || d.sku}
      </PageTitle>
      {ro ? <p className="rounded-[18px] border border-[rgba(210,171,110,0.3)] bg-copper/10 px-5 py-3 text-[0.85rem] text-sand">{t('admin.readOnly')}</p> : null}
      {review?.status === 'pending' ? (
        <p className="rounded-[18px] border border-[rgba(210,171,110,0.45)] bg-gold/10 px-5 py-3 text-[0.85rem] text-sand">
          {publisher ? t('admin.pendingOwner', { name: review.submittedBy ?? '' }) : t('admin.pendingEditor')}{' '}
          {publisher ? <Link to="/admin/approvals" className="text-gold underline">{t('admin.approvals')}</Link> : null}
        </p>
      ) : null}
      {review?.status === 'rejected' ? (
        <p className="rounded-[18px] border border-[#c0614d]/60 bg-[#c0614d]/10 px-5 py-3 text-[0.85rem] text-[#f0b3a5]">
          {t('admin.rejectedBanner', { name: review.reviewedBy ?? '' })}{review.note ? ` — “${review.note}”` : ''}
        </p>
      ) : null}
            {!publisher && !ro ? <p className="text-[0.8rem] text-muted">{t('admin.editorHint')}</p> : null}
      {msg ? <p className={`text-[0.85rem] ${Object.keys(errors).length ? 'text-[#e08b77]' : 'text-gold'}`}>{msg}</p> : null}

      <fieldset disabled={ro} className="flex flex-col gap-6">
        <Panel title={t('admin.general')}>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label={t('admin.nameEn')} error={err('name.en')}>
              <Input dir="ltr" value={d.name.en} error={err('name.en')} onChange={(e) => {
                const en = e.target.value;
                setD((x) => ({ ...x, name: { ...x.name, en }, slug: slugTouched.current ? x.slug : slugify(en) }));
              }} />
            </Field>
            <Field label={t('admin.nameAr')} error={err('name.ar')}>
              <Input dir="rtl" value={d.name.ar} error={err('name.ar')} onChange={(e) => set('name', { ...d.name, ar: e.target.value })} />
            </Field>
            <Field label={t('admin.sku')} error={err('sku')}>
              <Input dir="ltr" value={d.sku} error={err('sku')} onChange={(e) => set('sku', e.target.value)} />
            </Field>
            <Field label={t('admin.slug')} error={err('slug')} hint={`/shop/${d.slug || '…'}`}>
              <Input dir="ltr" value={d.slug} error={err('slug')} onChange={(e) => { slugTouched.current = true; set('slug', e.target.value); }} />
            </Field>
            <Field label={t('admin.type')}>
              <Select value={d.type} onChange={(e) => set('type', e.target.value)}>
                {PRODUCT_TYPES.map((k) => opt(k, label('type', k)))}
              </Select>
            </Field>
            <Field label={t('admin.stockMode')}>
              <Select value={d.stockMode} onChange={(e) => set('stockMode', e.target.value)}>
                {STOCK_MODES.map((k) => opt(k, t(`admin.${k === 'manual' ? 'stockManual' : k === 'qoyod' ? 'stockQoyod' : 'stockOnOrder'}`)))}
              </Select>
            </Field>
            <Field label={t('admin.priceSource')} hint={d.priceSource === 'qoyod' ? t('admin.priceQoyodHint') : undefined}>
              <Select value={d.priceSource} onChange={(e) => set('priceSource', e.target.value)}>
                {PRICE_SOURCES.map((k) => opt(k, t(k === 'manual' ? 'admin.priceManual' : 'admin.priceQoyod')))}
              </Select>
            </Field>
            <Field label={t('admin.descEn')}>
              <Textarea dir="ltr" value={d.description.en} onChange={(e) => set('description', { ...d.description, en: e.target.value })} />
            </Field>
            <Field label={t('admin.descAr')}>
              <Textarea dir="rtl" value={d.description.ar} onChange={(e) => set('description', { ...d.description, ar: e.target.value })} />
            </Field>
          </div>
          <div className="mt-5">
            <span className="mb-2 block text-[0.7rem] uppercase tracking-[0.16em] text-muted">{t('admin.materials')}</span>
            <div className="flex flex-wrap gap-2">
              {MATERIALS.map((m) => {
                const on = d.materials.includes(m);
                return (
                  <button key={m} type="button" onClick={() => set('materials', on ? d.materials.filter((x) => x !== m) : [...d.materials, m])}
                    className={`rounded-full border px-3.5 py-1.5 text-[0.78rem] ${on ? 'border-gold bg-copper/20 text-cream' : 'border-[rgba(176,162,141,0.28)] text-muted'}`}>
                    {label('material', m)}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="mt-6 flex flex-wrap gap-8">
            <Toggle checked={d.published} onChange={(v) => set('published', v)} label={t('admin.published')} disabled={ro || !publisher} />
            <Toggle checked={d.featured} onChange={(v) => set('featured', v)} label={t('admin.featured')} disabled={ro} />
            <Toggle checked={d.needsInstallation} onChange={(v) => set('needsInstallation', v)} label={t('admin.needsInstallation')} disabled={ro} />
          </div>
        </Panel>

        <Panel title={t('admin.addons')}>
          <p className="mb-4 text-[0.8rem] text-muted">{t('admin.addonsHint')}</p>
          <div className="grid gap-5 md:grid-cols-2">
            {(['bulbs', 'dimmer'] as const).map((k) => (
              <div key={k} className="flex flex-col gap-3 rounded-[18px] border border-[rgba(176,162,141,0.16)] p-4">
                <Toggle checked={d.addons[k].enabled} onChange={(v) => set('addons', { ...d.addons, [k]: { ...d.addons[k], enabled: v } })} label={t(k === 'bulbs' ? 'admin.addonBulbs' : 'admin.addonDimmer')} disabled={ro} />
                {d.addons[k].enabled ? (
                  <Field label={t('admin.addonPrice')} error={err(`addons.${k}.price`)}>
                    <Input dir="ltr" inputMode="decimal" value={d.addons[k].price ?? ''} onChange={(e) => set('addons', { ...d.addons, [k]: { ...d.addons[k], price: e.target.value } })} />
                  </Field>
                ) : null}
              </div>
            ))}
          </div>
        </Panel>

        <Panel title={t('admin.sale')}>
          <p className="mb-4 text-[0.8rem] text-muted">{t('admin.saleHint')}</p>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label={t('admin.salePercent')} error={err('discount.percent')}>
              <Input dir="ltr" type="number" min="0" max="90" step="1" inputMode="numeric" placeholder="0" value={d.discount.percent ?? ''} disabled={ro} error={err('discount.percent')}
                onChange={(e) => set('discount', { ...d.discount, percent: e.target.value })} />
            </Field>
            <Field label={t('admin.saleEnds')} hint={t('admin.saleEndsHint')} error={err('discount.endsAt')}>
              <Input dir="ltr" type="date" min={today()} value={d.discount.endsAt} disabled={ro || !(Number(d.discount.percent) > 0)}
                onChange={(e) => set('discount', { ...d.discount, endsAt: e.target.value })} />
            </Field>
            {(() => {
              const pct = Math.round(Number(d.discount.percent) || 0);
              const prices = d.variants.map((v) => Number(v.price)).filter((x) => x > 0);
              if (!(pct > 0 && pct <= 90) || !prices.length) return null;
              const from = Math.min(...prices);
              const ended = !!d.discount.endsAt && d.discount.endsAt < today();
              return (
                <div className="flex flex-col justify-center rounded-[18px] border border-[rgba(210,171,110,0.3)] bg-[rgba(179,120,74,0.07)] px-4 py-3 text-[0.85rem]">
                  <span className="text-muted">{t('admin.salePreview')}</span>
                  <span className="text-cream"><s className="me-2 text-muted">{from}</s>{salePrice(from, pct)} <span className="ld-sale ms-1">−{pct}%</span></span>
                  {ended ? <span className="mt-1 text-[0.75rem] text-[#e08b77]">{t('admin.saleEnded')}</span> : null}
                </div>
              );
            })()}
          </div>
        </Panel>

        <Panel
          title={t('admin.images')}
          actions={ro ? null : (
            <>
              <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => void upload(e.target.files)} />
              <Button tone="ghost" disabled={uploading} onClick={() => fileRef.current?.click()}>{uploading ? t('admin.uploading') : t('admin.upload')}</Button>
            </>
          )}
        >
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-7">
            {d.images.map((src, i) => (
              <div key={src} className="group relative">
                <div className="aspect-square bg-ink2 bg-cover bg-center" style={{ backgroundImage: `url('${src}')` }} />
                {i === 0 ? <span className="absolute start-1.5 top-1.5 bg-gold px-1.5 py-0.5 text-[0.6rem] uppercase tracking-[0.12em] text-ink">{t('admin.cover')}</span> : null}
                {ro ? null : (
                  <div className="mt-1.5 flex justify-between text-[0.7rem]">
                    {i > 0 ? <button type="button" className="text-gold" onClick={() => set('images', [src, ...d.images.filter((x) => x !== src)])}>{t('admin.makeCover')}</button> : <span />}
                    <button type="button" className="text-[#e08b77]" onClick={() => set('images', d.images.filter((x) => x !== src))}>{t('admin.remove')}</button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </Panel>

        <Panel title={t('admin.variants')} actions={ro ? null : <Button tone="ghost" onClick={() => set('variants', [...d.variants, emptyVariant(`${d.sku}-0${d.variants.length + 1}`)])}>{t('admin.addVariant')}</Button>}>
          {err('variants') ? <p className="mb-3 text-[0.8rem] text-[#e08b77]">{err('variants')}</p> : null}
          <div className="flex flex-col gap-5">
            {d.variants.map((v, i) => {
              const e = (k: string) => err(`variants.${i}.${k}`);
              return (
                <div key={i} className="rounded-[18px] border border-[rgba(176,162,141,0.16)] bg-inkDeep/60 p-4">
                  <div className="mb-4 flex items-center justify-between">
                    <span className="font-display text-[1.2rem] text-gold">#{i + 1}</span>
                    {!ro && d.variants.length > 1 ? (
                      <button type="button" className="text-[0.75rem] text-[#e08b77]" onClick={() => set('variants', d.variants.filter((_, j) => j !== i))}>{t('admin.remove')}</button>
                    ) : null}
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <Field label={t('admin.sku')} error={e('sku')}><Input dir="ltr" value={v.sku} error={e('sku')} onChange={(ev) => setVar(i, { sku: ev.target.value })} /></Field>
                    <Field label={`${t('admin.variantName')} (EN)`}><Input dir="ltr" value={v.name.en} onChange={(ev) => setVar(i, { name: { ...v.name, en: ev.target.value } })} /></Field>
                    <Field label={`${t('admin.variantName')} (AR)`}><Input dir="rtl" value={v.name.ar} onChange={(ev) => setVar(i, { name: { ...v.name, ar: ev.target.value } })} /></Field>
                    <Field label={t('admin.price')} error={e('price')}><Input type="number" min="0" step="0.01" value={v.price ?? ''} error={e('price')} onChange={(ev) => setVar(i, { price: ev.target.value })} /></Field>
                    <Field label={t('admin.stock')}><Input type="number" min="0" value={v.stock ?? ''} disabled={d.stockMode !== 'manual'} onChange={(ev) => setVar(i, { stock: ev.target.value })} /></Field>
                    <Field label={t('admin.color')}>
                      <Select value={v.color ?? ''} onChange={(ev) => setVar(i, { color: ev.target.value || undefined })}>
                        <option value="">{t('admin.none')}</option>{COLORS.map((k) => opt(k, label('color', k)))}
                      </Select>
                    </Field>
                    <Field label={t('admin.finish')}>
                      <Select value={v.finish ?? ''} onChange={(ev) => setVar(i, { finish: ev.target.value || undefined })}>
                        <option value="">{t('admin.none')}</option>{FINISHES.map((k) => opt(k, label('finish', k)))}
                      </Select>
                    </Field>
                  </div>

                  <span className="mb-2 mt-5 block text-[0.7rem] uppercase tracking-[0.16em] text-muted">{t('admin.dims')}</span>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
                    {DIMS.map((k) => {
                      const adjustable = k === 'height' && v.dims.height === 'adjustable';
                      return (
                        <Field key={k} label={t(`product.spec.${k}`)}>
                          <Input type="number" min="0" step="0.1" disabled={adjustable} value={adjustable ? '' : v.dims[k] ?? ''} onChange={(ev) => setVar(i, { dims: { ...v.dims, [k]: ev.target.value } })} />
                          {k === 'height' ? (
                            <Toggle checked={adjustable} onChange={(on) => setVar(i, { dims: { ...v.dims, height: on ? 'adjustable' : '' } })} label={t('product.spec.adjustable')} disabled={ro} />
                          ) : null}
                        </Field>
                      );
                    })}
                  </div>

                  {d.type !== 'decor' ? (
                    <>
                      <span className="mb-2 mt-5 block text-[0.7rem] uppercase tracking-[0.16em] text-muted">{t('admin.bulb')}</span>
                      <div className="grid grid-cols-2 items-end gap-3 sm:grid-cols-4 lg:grid-cols-6">
                        <Field label={t('product.spec.bulb')}>
                          <Select value={v.bulb.type ?? ''} onChange={(ev) => setVar(i, { bulb: { ...v.bulb, type: ev.target.value || undefined } })}>
                            <option value="">{t('admin.none')}</option>{BULBS.map((k) => opt(k, label('bulb', k)))}
                          </Select>
                        </Field>
                        <Field label="×"><Input type="number" min="0" value={v.bulb.count ?? ''} onChange={(ev) => setVar(i, { bulb: { ...v.bulb, count: ev.target.value } })} /></Field>
                        <Field label={t('product.spec.watt')}><Input type="number" min="0" value={v.bulb.watt ?? ''} onChange={(ev) => setVar(i, { bulb: { ...v.bulb, watt: ev.target.value } })} /></Field>
                        <Field label={t('product.spec.colorTemp')}>
                          <Select value={String(v.bulb.colorTemp ?? '')} onChange={(ev) => setVar(i, { bulb: { ...v.bulb, colorTemp: ev.target.value } })}>
                            <option value="">{t('admin.none')}</option>
                            {['2700', '3000', '4000', '6000'].map((k) => opt(k, `${k} K`))}
                            {opt('tunable', t('product.spec.tunable'))}
                          </Select>
                        </Field>
                        <Field label={t('product.spec.voltage')}><Input dir="ltr" value={v.bulb.voltage ?? ''} onChange={(ev) => setVar(i, { bulb: { ...v.bulb, voltage: ev.target.value } })} /></Field>
                        <div className="flex flex-col gap-2 pb-1">
                          <Toggle checked={!!v.bulb.included} onChange={(x) => setVar(i, { bulb: { ...v.bulb, included: x } })} label={t('product.spec.included')} disabled={ro} />
                          <Toggle checked={!!v.bulb.dimmable} onChange={(x) => setVar(i, { bulb: { ...v.bulb, dimmable: x } })} label={t('product.spec.dimmable')} disabled={ro} />
                        </div>
                      </div>
                    </>
                  ) : null}

                  {allImages.length ? (
                    <>
                      <span className="mb-2 mt-5 block text-[0.7rem] uppercase tracking-[0.16em] text-muted">{t('admin.images')}</span>
                      <div className="flex flex-wrap gap-2">
                        {allImages.map((src) => {
                          const on = v.images.includes(src);
                          return (
                            <button key={src} type="button" onClick={() => setVar(i, { images: on ? v.images.filter((x) => x !== src) : [...v.images, src] })}
                              className={`h-14 w-14 bg-cover bg-center ${on ? 'outline outline-2 outline-offset-2 outline-gold' : 'opacity-50 hover:opacity-100'}`}
                              style={{ backgroundImage: `url('${src}')` }} aria-pressed={on} />
                          );
                        })}
                      </div>
                    </>
                  ) : null}
                </div>
              );
            })}
          </div>
        </Panel>
      </fieldset>
    </div>
  );
}
