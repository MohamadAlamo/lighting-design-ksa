import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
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

/** Which step of the form a field lives on, so a save error opens the right step. */
const stepOf = (path: string) => (path.startsWith('images') ? 1 : path.startsWith('variants') || path.startsWith('addons.bulbs') ? 2 : path.startsWith('discount') || path.startsWith('addons') ? 3 : 0);
const LIGHT = (type: string) => type !== 'decor' && type !== 'vase';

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
  const { t, label, lang } = useLang();
  const [backArrow, nextArrow] = lang === 'ar' ? ['→', '←'] : ['←', '→'];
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
  const [step, setStep] = useState(0);
  const [more, setMore] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);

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
    // a piece sold in one size only uses the product's own item number when that row has none
    const variants = d.variants.map((v) => (!v.sku.trim() && d.variants.length === 1 ? { ...v, sku: d.sku } : v));
    const parsed = ProductInput.safeParse(clean({ ...d, variants, discount: sale }));
    if (!parsed.success) {
      const map: Record<string, string> = {};
      parsed.error.issues.forEach((i) => (map[i.path.join('.')] ||= i.message));
      setErrors(map);
      setMsg(t('admin.errors'));
      setStep(stepOf(Object.keys(map)[0] ?? ''));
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
      const map = flatIssues(ae.issues);
      setErrors(map);
      setMsg(ae.message);
      if (Object.keys(map).length) setStep(stepOf(Object.keys(map)[0]));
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

  const lit = LIGHT(d.type);
  const prices = d.variants.map((v) => Number(v.price)).filter((x) => x > 0);
  const ready = {
    names: !!d.name.en.trim() && !!d.name.ar.trim(),
    basics: !!d.sku.trim() && !!d.type,
    photo: d.images.length > 0,
    prices: d.variants.every((v) => Number(v.price) > 0 && (v.sku.trim().length >= 2 || (d.variants.length === 1 && d.sku.trim().length >= 2))),
  };
  const stepDone = [ready.names && ready.basics, ready.photo, ready.prices, false];
  const steps = [
    { title: t('admin.wzBasics'), hint: t('admin.wzBasicsHint') },
    { title: t('admin.wzPhotos'), hint: t('admin.wzPhotosHint') },
    { title: t('admin.wzSizes'), hint: t('admin.wzSizesHint') },
    { title: t('admin.wzReview'), hint: t('admin.wzReviewHint') },
  ];
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (!ro) void upload(e.dataTransfer.files);
  };
  const chip = (on: boolean) => `rounded-full border px-3.5 py-1.5 text-[0.8rem] ${on ? 'border-gold bg-gold text-ink' : 'border-[rgba(176,162,141,0.28)] text-sand hover:border-gold/60'}`;
  const bulbState = (v: DVariant) => (!v.bulb.type && !v.bulb.included ? 'none' : v.bulb.included ? 'in' : 'out');
  const saveLabel = busy ? t('admin.saving') : publisher ? t('admin.save') : t('admin.submitForApproval');
  const nav = (
    <div className="mt-6 flex items-center justify-between gap-3">
      {step > 0 ? <Button tone="ghost" onClick={() => setStep(step - 1)}>{backArrow} {steps[step - 1].title}</Button> : <span />}
      <div className="flex gap-3">
        {!ro && step < 3 ? <Button tone="ghost" onClick={save} disabled={busy}>{publisher ? t('admin.wzSaveDraft') : saveLabel}</Button> : null}
        {step < 3 ? <Button onClick={() => setStep(step + 1)}>{steps[step + 1].title} {nextArrow}</Button> : !ro ? <Button onClick={save} disabled={busy}>{saveLabel}</Button> : null}
      </div>
    </div>
  );

  return (
    <div className="flex flex-col gap-6 pb-24">
      <PageTitle actions={!ro && !isNew && publisher ? <Button tone="danger" onClick={remove}>{t('admin.delete')}</Button> : null}>
        {isNew ? t('admin.newProduct') : d.name.en || d.sku}
      </PageTitle>
      <p className="-mt-3 text-[0.88rem] text-muted">{t('admin.wzLead')}</p>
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

      <ol className="grid gap-2.5 sm:grid-cols-4">
        {steps.map((s, i) => {
          const on = i === step;
          const done = !on && stepDone[i];
          const bad = Object.keys(errors).some((k) => stepOf(k) === i);
          return (
            <li key={i}>
              <button type="button" onClick={() => setStep(i)}
                className={`w-full rounded-[16px] border px-4 py-3 text-start transition ${on ? 'border-gold bg-[#221b14] text-cream' : bad ? 'border-[#c0614d]/70 text-cream' : 'border-[rgba(176,162,141,0.16)] text-sand hover:border-gold/50'}`}>
                <span className="flex items-center gap-2.5">
                  <span className={`grid h-6 w-6 place-items-center rounded-full border text-[0.75rem] ${on ? 'border-gold bg-gold text-ink' : done ? 'border-[#3f5b45] bg-[#3f5b45] text-cream' : 'border-[rgba(176,162,141,0.35)]'}`}>{done ? '✓' : i + 1}</span>
                  <span className="text-[0.95rem]">{s.title}</span>
                </span>
                <span className="mt-1 block ps-[34px] text-[0.72rem] text-muted">{s.hint}</span>
              </button>
            </li>
          );
        })}
      </ol>

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_300px]">
        <fieldset disabled={ro} className="min-w-0">
          {step === 0 ? (
            <Panel title={t('admin.wzBasics')}>
              <p className="-mt-2 mb-5 text-[0.82rem] text-muted">{t('admin.wzBasicsLead')}</p>
              <div className="grid gap-4 md:grid-cols-2">
                <Field label={`${t('admin.nameEn')} *`} error={err('name.en')}>
                  <Input dir="ltr" value={d.name.en} error={err('name.en')} onChange={(e) => {
                    const en = e.target.value;
                    setD((x) => ({ ...x, name: { ...x.name, en }, slug: slugTouched.current ? x.slug : slugify(en) }));
                  }} />
                </Field>
                <Field label={`${t('admin.nameAr')} *`} error={err('name.ar')}>
                  <Input dir="rtl" value={d.name.ar} error={err('name.ar')} onChange={(e) => set('name', { ...d.name, ar: e.target.value })} />
                </Field>
              </div>

              <span className="mb-2 mt-6 block text-[0.7rem] uppercase tracking-[0.16em] text-muted">{t('admin.type')} *</span>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-5">
                {PRODUCT_TYPES.map((k) => (
                  <button key={k} type="button" onClick={() => set('type', k)}
                    className={`rounded-[14px] border px-3 py-3 text-start ${d.type === k ? 'border-gold bg-[#2a2017] text-cream' : 'border-[rgba(176,162,141,0.2)] text-sand hover:border-gold/50'}`}>
                    <span className="block text-[0.9rem]">{t(`admin.typeName.${k}`)}</span>
                    <span className="mt-1 block text-[0.7rem] leading-[1.45] text-muted">{t(`admin.typeHint.${k}`)}</span>
                  </button>
                ))}
              </div>

              <span className="mb-2 mt-6 block text-[0.7rem] uppercase tracking-[0.16em] text-muted">{t('admin.materials')}</span>
              <div className="flex flex-wrap gap-2">
                {MATERIALS.map((m) => {
                  const on = d.materials.includes(m);
                  return (
                    <button key={m} type="button" className={chip(on)} onClick={() => set('materials', on ? d.materials.filter((x) => x !== m) : [...d.materials, m].slice(0, 5))}>
                      {label('material', m)}
                    </button>
                  );
                })}
              </div>

              <div className="mt-6 grid gap-4 md:grid-cols-2">
                <Field label={`${t('admin.wzSku')} *`} error={err('sku')} hint={t('admin.wzSkuHint')}>
                  <Input dir="ltr" value={d.sku} error={err('sku')} onChange={(e) => set('sku', e.target.value)} />
                </Field>
                <div>
                  <span className="mb-2 block text-[0.7rem] uppercase tracking-[0.16em] text-muted">{t('admin.needsInstallation')}</span>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className={chip(d.needsInstallation)} onClick={() => set('needsInstallation', true)}>{t('admin.wzInstallYes')}</button>
                    <button type="button" className={chip(!d.needsInstallation)} onClick={() => set('needsInstallation', false)}>{t('admin.wzInstallNo')}</button>
                  </div>
                </div>
                <Field label={t('admin.descEn')}>
                  <Textarea dir="ltr" value={d.description.en} onChange={(e) => set('description', { ...d.description, en: e.target.value })} />
                </Field>
                <Field label={t('admin.descAr')}>
                  <Textarea dir="rtl" value={d.description.ar} onChange={(e) => set('description', { ...d.description, ar: e.target.value })} />
                </Field>
              </div>

              <button type="button" className="mt-5 text-[0.82rem] text-gold" onClick={() => setMore(!more)}>{more ? '▾' : lang === 'ar' ? '◂' : '▸'} {t('admin.wzMore')}</button>
              {more || err('slug') ? (
                <div className="mt-4 grid gap-4 rounded-[18px] border border-[rgba(176,162,141,0.16)] p-4 md:grid-cols-3">
                  <Field label={t('admin.slug')} error={err('slug')} hint={`/shop/${d.slug || '…'}`}>
                    <Input dir="ltr" value={d.slug} error={err('slug')} onChange={(e) => { slugTouched.current = true; set('slug', e.target.value); }} />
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
                </div>
              ) : null}
              {nav}
            </Panel>
          ) : null}

          {step === 1 ? (
            <Panel title={t('admin.wzPhotos')}>
              <p className="-mt-2 mb-5 text-[0.82rem] text-muted">{t('admin.wzPhotosLead')}</p>
              <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => void upload(e.target.files)} />
              <div
                onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                onDragLeave={() => setDragging(false)}
                onDrop={onDrop}
                onClick={() => !ro && fileRef.current?.click()}
                className={`mb-5 cursor-pointer rounded-[18px] border border-dashed px-6 py-8 text-center text-[0.88rem] ${dragging ? 'border-gold bg-gold/10 text-cream' : 'border-[rgba(210,171,110,0.4)] text-sand'}`}>
                {uploading ? t('admin.uploading') : t('admin.wzDrop')}
              </div>
              {err('images') ? <p className="mb-3 text-[0.8rem] text-[#e08b77]">{err('images')}</p> : null}
              <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-5">
                {d.images.map((src, i) => (
                  <div key={src} className="group relative">
                    <div className="aspect-square rounded-[12px] bg-ink2 bg-cover bg-center" style={{ backgroundImage: `url('${src}')` }} />
                    {i === 0 ? <span className="absolute start-1.5 top-1.5 rounded-full bg-gold px-2 py-0.5 text-[0.6rem] uppercase tracking-[0.12em] text-ink">{t('admin.cover')}</span> : null}
                    {ro ? null : (
                      <div className="mt-1.5 flex justify-between text-[0.72rem]">
                        {i > 0 ? <button type="button" className="text-gold" onClick={() => set('images', [src, ...d.images.filter((x) => x !== src)])}>{t('admin.makeCover')}</button> : <span />}
                        <button type="button" className="text-[#e08b77]" onClick={() => set('images', d.images.filter((x) => x !== src))}>{t('admin.remove')}</button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
              {nav}
            </Panel>
          ) : null}

          {step === 2 ? (
            <Panel title={t('admin.wzSizes')}>
              <div className="mb-5 rounded-[14px] border border-[rgba(210,171,110,0.35)] bg-[#221b14] px-4 py-3 text-[0.84rem] leading-[1.7] text-sand">
                <b className="text-gold">{t('admin.wzSizesInfoTitle')}</b> {t('admin.wzSizesInfo')}
              </div>
              {err('variants') ? <p className="mb-3 text-[0.8rem] text-[#e08b77]">{err('variants')}</p> : null}
              <div className="flex flex-col gap-3">
                {d.variants.map((v, i) => {
                  const e = (k: string) => err(`variants.${i}.${k}`);
                  const isOpen = open === i || Object.keys(errors).some((k) => k.startsWith(`variants.${i}.`) && !/\.(sku|price)$/.test(k));
                  const noPrice = !(Number(v.price) > 0);
                  return (
                    <div key={i} className="rounded-[16px] border border-[rgba(176,162,141,0.16)] bg-inkDeep/60 p-4">
                      <div className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[1.2fr_1.2fr_1fr_0.8fr_0.6fr_auto]">
                        <Field label={t('admin.wzSizeName')}><Input dir="auto" placeholder={t('admin.wzSizeNamePh')} value={v.name.en} onChange={(ev) => setVar(i, { name: { ...v.name, en: ev.target.value } })} /></Field>
                        <Field label={t('admin.wzSizeNameAr')}><Input dir="rtl" value={v.name.ar} onChange={(ev) => setVar(i, { name: { ...v.name, ar: ev.target.value } })} /></Field>
                        <Field label={d.variants.length === 1 ? t('admin.wzSku') : `${t('admin.wzSku')} *`} error={e('sku')}><Input dir="ltr" value={v.sku} placeholder={d.variants.length === 1 ? d.sku : ''} error={e('sku')} onChange={(ev) => setVar(i, { sku: ev.target.value })} /></Field>
                        <Field label={t('admin.wzPrice')} error={e('price')}><Input type="number" min="0" step="0.01" value={v.price ?? ''} error={e('price') || (noPrice ? ' ' : undefined)} onChange={(ev) => setVar(i, { price: ev.target.value })} /></Field>
                        <Field label={t('admin.stock')}><Input type="number" min="0" value={v.stock ?? ''} disabled={d.stockMode !== 'manual'} onChange={(ev) => setVar(i, { stock: ev.target.value })} /></Field>
                        <div className="flex gap-3 pb-2.5 text-[0.78rem]">
                          <button type="button" className="text-gold" onClick={() => setOpen(isOpen ? null : i)}>{isOpen ? '▾' : lang === 'ar' ? '◂' : '▸'} {t('admin.wzDetails')}</button>
                          {!ro && d.variants.length > 1 ? <button type="button" className="text-[#e08b77]" onClick={() => set('variants', d.variants.filter((_, j) => j !== i))}>{t('admin.remove')}</button> : null}
                        </div>
                      </div>
                      {noPrice ? <p className="mt-2 text-[0.74rem] text-[#e0a070]">{t('admin.wzNoPrice')}</p> : null}

                      {lit ? (
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <span className="me-1 text-[0.7rem] uppercase tracking-[0.14em] text-muted">{t('admin.wzBulbs')}</span>
                          {(['in', 'out', 'none'] as const).map((k) => (
                            <button key={k} type="button" className={chip(bulbState(v) === k)}
                              onClick={() => setVar(i, { bulb: k === 'none' ? { voltage: v.bulb.voltage } : { ...v.bulb, included: k === 'in', type: v.bulb.type ?? 'E14' } })}>
                              {t(`admin.wzBulbs_${k}`)}
                            </button>
                          ))}
                          {bulbState(v) !== 'none' ? (
                            <span className="flex items-center gap-2 text-[0.8rem] text-muted">
                              <Select className="!w-auto !py-1.5" value={v.bulb.type ?? ''} onChange={(ev) => setVar(i, { bulb: { ...v.bulb, type: ev.target.value || undefined } })}>
                                {BULBS.map((k) => opt(k, label('bulb', k)))}
                              </Select>
                              ×
                              <Input className="!w-20 !py-1.5" type="number" min="0" value={v.bulb.count ?? ''} onChange={(ev) => setVar(i, { bulb: { ...v.bulb, count: ev.target.value } })} />
                            </span>
                          ) : null}
                        </div>
                      ) : null}

                      {isOpen ? (
                        <div className="mt-4 border-t border-[rgba(176,162,141,0.12)] pt-4">
                          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
                                  {k === 'height' ? <Toggle checked={adjustable} onChange={(on) => setVar(i, { dims: { ...v.dims, height: on ? 'adjustable' : '' } })} label={t('product.spec.adjustable')} disabled={ro} /> : null}
                                </Field>
                              );
                            })}
                          </div>
                          {lit ? (
                            <>
                              <span className="mb-2 mt-5 block text-[0.7rem] uppercase tracking-[0.16em] text-muted">{t('admin.bulb')}</span>
                              <div className="grid grid-cols-2 items-end gap-3 sm:grid-cols-4">
                                <Field label={t('product.spec.watt')}><Input type="number" min="0" value={v.bulb.watt ?? ''} onChange={(ev) => setVar(i, { bulb: { ...v.bulb, watt: ev.target.value } })} /></Field>
                                <Field label={t('product.spec.colorTemp')}>
                                  <Select value={String(v.bulb.colorTemp ?? '')} onChange={(ev) => setVar(i, { bulb: { ...v.bulb, colorTemp: ev.target.value } })}>
                                    <option value="">{t('admin.none')}</option>
                                    {['2700', '3000', '4000', '6000'].map((k) => opt(k, `${k} K`))}
                                    {opt('tunable', t('product.spec.tunable'))}
                                  </Select>
                                </Field>
                                <Field label={t('product.spec.voltage')}><Input dir="ltr" value={v.bulb.voltage ?? ''} onChange={(ev) => setVar(i, { bulb: { ...v.bulb, voltage: ev.target.value } })} /></Field>
                                <div className="pb-2"><Toggle checked={!!v.bulb.dimmable} onChange={(x) => setVar(i, { bulb: { ...v.bulb, dimmable: x } })} label={t('product.spec.dimmable')} disabled={ro} /></div>
                              </div>
                            </>
                          ) : null}
                          {allImages.length > 1 ? (
                            <>
                              <span className="mb-1 mt-5 block text-[0.7rem] uppercase tracking-[0.16em] text-muted">{t('admin.wzSizePhotos')}</span>
                              <p className="mb-2 text-[0.72rem] text-muted">{t('admin.wzSizePhotosHint')}</p>
                              <div className="flex flex-wrap gap-2">
                                {allImages.map((src) => {
                                  const on = v.images.includes(src);
                                  return (
                                    <button key={src} type="button" onClick={() => setVar(i, { images: on ? v.images.filter((x) => x !== src) : [...v.images, src] })}
                                      className={`h-14 w-14 rounded-[8px] bg-cover bg-center ${on ? 'outline outline-2 outline-offset-2 outline-gold' : 'opacity-50 hover:opacity-100'}`}
                                      style={{ backgroundImage: `url('${src}')` }} aria-pressed={on} />
                                  );
                                })}
                              </div>
                            </>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
              {ro ? null : (
                <button type="button" onClick={() => set('variants', [...d.variants, emptyVariant(d.sku ? `${d.sku}-0${d.variants.length + 1}` : '')])}
                  className="mt-3 w-full rounded-[14px] border border-dashed border-[rgba(210,171,110,0.45)] py-3 text-[0.88rem] text-gold hover:bg-gold/5">
                  + {t('admin.wzAddSize')}
                </button>
              )}

              {lit ? (
                <div className="mt-6 rounded-[16px] border border-[rgba(176,162,141,0.16)] p-4">
                  <Toggle checked={d.addons.bulbs.enabled} onChange={(v) => set('addons', { ...d.addons, bulbs: { ...d.addons.bulbs, enabled: v } })} label={t('admin.wzBulbAddon')} disabled={ro} />
                  <p className="mt-1.5 text-[0.75rem] text-muted">{t('admin.wzBulbAddonHint')}</p>
                  {d.addons.bulbs.enabled ? (
                    <div className="mt-3 max-w-[220px]">
                      <Field label={t('admin.addonPrice')} error={err('addons.bulbs.price')}>
                        <Input dir="ltr" inputMode="decimal" value={d.addons.bulbs.price ?? ''} onChange={(e) => set('addons', { ...d.addons, bulbs: { ...d.addons.bulbs, price: e.target.value } })} />
                      </Field>
                    </div>
                  ) : null}
                </div>
              ) : null}
              {nav}
            </Panel>
          ) : null}

          {step === 3 ? (
            <Panel title={t('admin.wzReview')}>
              <p className="-mt-2 mb-5 text-[0.82rem] text-muted">{t('admin.wzReviewLead')}</p>
              <dl className="grid gap-x-6 gap-y-3 text-[0.88rem] sm:grid-cols-2">
                {[
                  [t('admin.nameEn'), d.name.en, 0],
                  [t('admin.nameAr'), d.name.ar, 0],
                  [t('admin.type'), t(`admin.typeName.${d.type}`), 0],
                  [t('admin.materials'), d.materials.map((m) => label('material', m)).join('، ') || '—', 0],
                  [t('admin.wzSku'), d.sku, 0],
                  [t('admin.needsInstallation'), d.needsInstallation ? t('admin.wzInstallYes') : t('admin.wzInstallNo'), 0],
                  [t('admin.wzPhotos'), String(d.images.length), 1],
                  [t('admin.wzSizes'), d.variants.map((v, k) => `${v.name.en || v.name.ar || v.sku || `#${k + 1}`}: ${Number(v.price) > 0 ? v.price : '—'}`).join(' · '), 2],
                ].map(([k, v, s], j) => (
                  <div key={j} className="flex justify-between gap-3 border-b border-[rgba(176,162,141,0.1)] pb-2">
                    <dt className="text-muted">{k}</dt>
                    <dd className="text-end">{v || '—'} <button type="button" className="ms-2 text-[0.72rem] text-gold" onClick={() => setStep(Number(s))}>{t('admin.wzEdit')}</button></dd>
                  </div>
                ))}
              </dl>

              <h3 className="mb-3 mt-7 font-display text-[1.2rem] font-light">{t('admin.wzExtras')}</h3>
              <div className="flex flex-wrap gap-8">
                <Toggle checked={d.featured} onChange={(v) => set('featured', v)} label={t('admin.featured')} disabled={ro} />
                {lit ? <Toggle checked={d.addons.dimmer.enabled} onChange={(v) => set('addons', { ...d.addons, dimmer: { ...d.addons.dimmer, enabled: v } })} label={t('admin.addonDimmer')} disabled={ro} /> : null}
              </div>
              {lit && d.addons.dimmer.enabled ? (
                <div className="mt-3 max-w-[220px]">
                  <Field label={t('admin.addonPrice')} error={err('addons.dimmer.price')}>
                    <Input dir="ltr" inputMode="decimal" value={d.addons.dimmer.price ?? ''} onChange={(e) => set('addons', { ...d.addons, dimmer: { ...d.addons.dimmer, price: e.target.value } })} />
                  </Field>
                </div>
              ) : null}

              <div className="mt-5 rounded-[16px] border border-[rgba(176,162,141,0.16)] p-4">
                <span className="block text-[0.9rem]">{t('admin.sale')}</span>
                <p className="mb-3 mt-1 text-[0.75rem] text-muted">{t('admin.saleHint')}</p>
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
                    if (!(pct > 0 && pct <= 90) || !prices.length) return null;
                    const from = Math.min(...prices);
                    const ended = !!d.discount.endsAt && d.discount.endsAt < today();
                    return (
                      <div className="flex flex-col justify-center rounded-[14px] border border-[rgba(210,171,110,0.3)] bg-[rgba(179,120,74,0.07)] px-4 py-3 text-[0.85rem]">
                        <span className="text-muted">{t('admin.salePreview')}</span>
                        <span className="text-cream"><s className="me-2 text-muted">{from}</s>{salePrice(from, pct)} <span className="ld-sale ms-1">−{pct}%</span></span>
                        {ended ? <span className="mt-1 text-[0.75rem] text-[#e08b77]">{t('admin.saleEnded')}</span> : null}
                      </div>
                    );
                  })()}
                </div>
              </div>

              {publisher ? (
                <div className="mt-6 rounded-[16px] border border-[rgba(210,171,110,0.4)] bg-gold/5 p-4">
                  <Toggle checked={d.published} onChange={(v) => set('published', v)} label={t('admin.wzPublish')} disabled={ro} />
                  <p className="mt-1.5 text-[0.75rem] text-muted">{d.published ? t('admin.wzPublishOn') : t('admin.wzPublishOff')}</p>
                </div>
              ) : null}
              {nav}
            </Panel>
          ) : null}
        </fieldset>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-6">
          <div className="overflow-hidden rounded-[18px] border border-[rgba(176,162,141,0.16)] bg-inkDeep">
            {d.images[0] ? <div className="aspect-[4/3] bg-cover bg-center" style={{ backgroundImage: `url('${d.images[0]}')` }} />
              : <div className="grid aspect-[4/3] place-items-center bg-ink2 text-[0.8rem] text-muted">{t('admin.wzNoPhoto')}</div>}
            <div className="p-4">
              <div className="font-display text-[1.2rem] leading-tight">{d.name.en || t('admin.newProduct')}</div>
              {d.name.ar ? <div dir="rtl" className="mt-1 text-[0.85rem] text-muted">{d.name.ar}</div> : null}
              <div className="mt-2 text-gold">{prices.length ? t('admin.wzFrom', { price: Math.min(...prices).toLocaleString('en') }) : t('admin.wzOnRequest')}</div>
              <div className="mt-1 text-[0.75rem] text-muted">{t('admin.wzSizesCount', { count: d.variants.length })}{d.needsInstallation ? ` · ${t('admin.wzInstallYes')}` : ''}</div>
            </div>
          </div>
          <div className="text-[0.82rem]">
            <span className="mb-2 block text-[0.68rem] uppercase tracking-[0.16em] text-muted">{t('admin.wzReady')}</span>
            {([['names', 'wzReadyNames'], ['basics', 'wzReadyBasics'], ['photo', 'wzReadyPhoto'], ['prices', 'wzReadyPrices']] as const).map(([k, key]) => (
              <div key={k} className={`leading-[2] ${ready[k] ? 'text-[#8fc19b]' : 'text-[#e0a070]'}`}>{ready[k] ? '✓' : '○'} {t(`admin.${key}`)}</div>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}
