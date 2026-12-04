import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { DELIVERY_CITIES, SHOWROOMS, type CityKey, type Quote, type ShowroomKey } from '@schemas';
import { useLang } from '@/i18n';
import { ApiError, shopApi } from './api';
import { clearCart, toApi, useCart } from './cart';
import { useQuote } from './useQuote';
import { useCustomer } from './account';
import Summary from './Summary';

const DRAFT = 'ld-checkout';

type Form = {
  name: string; phone: string; email: string;
  fulfilment: 'delivery' | 'pickup'; showroom: ShowroomKey | '';
  cityKey: CityKey | 'other' | ''; city: string; district: string; street: string; building: string; shortAddress: string; mapUrl: string;
  installation: boolean; notes: string; agree: boolean;
};
const empty: Form = { name: '', phone: '', email: '', fulfilment: 'delivery', showroom: '', cityKey: '', city: '', district: '', street: '', building: '', shortAddress: '', mapUrl: '', installation: true, notes: '', agree: false };

function loadDraft(): Form {
  try {
    return { ...empty, ...(JSON.parse(sessionStorage.getItem(DRAFT) ?? '{}') as Partial<Form>), agree: false };
  } catch {
    return empty;
  }
}

const inputCls = (err?: string) =>
  `w-full border bg-inkDeep px-3.5 py-3 text-[0.92rem] text-cream outline-none transition-colors focus:border-gold ${err ? 'border-[#c0614d]' : 'border-[rgba(176,162,141,0.28)]'}`;

function F({ label, error, hint, children, className = '' }: { label: string; error?: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={`flex flex-col gap-1.5 ${className}`}>
      <span className="text-[0.72rem] uppercase tracking-[0.14em] text-muted">{label}</span>
      {children}
      {error ? <span className="text-[0.76rem] text-[#e08b77]">{error}</span> : hint ? <span className="text-[0.74rem] text-muted/70">{hint}</span> : null}
    </label>
  );
}

function Section({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section className="border-t border-[rgba(176,162,141,0.14)] pt-7">
      <h2 className="mb-5 flex items-baseline gap-3 font-display text-[1.6rem] font-light">
        <span className="text-[0.9rem] text-copper">0{n}</span>
        {title}
      </h2>
      {children}
    </section>
  );
}

export default function CheckoutPage() {
  const { t, lang, bi } = useLang();
  const { lines, code } = useCart();
  const { quote, setQuote } = useQuote(lines, code);
  const [f, setF] = useState<Form>(loadDraft);
  const [errors, setErrors] = useState<Partial<Record<keyof Form, string>>>({});
  const [banner, setBanner] = useState('');
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState<'' | 'busy' | 'done' | 'failed'>('');

  const locate = () => {
    if (!navigator.geolocation) return setLocating('failed');
    setLocating('busy');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const url = `https://www.google.com/maps?q=${coords.latitude.toFixed(6)},${coords.longitude.toFixed(6)}`;
        setF((p) => ({ ...p, mapUrl: url }));
        setErrors((e) => ({ ...e, mapUrl: undefined, shortAddress: e.shortAddress === t('checkout.locationRequired') ? undefined : e.shortAddress }));
        setLocating('done');
      },
      () => setLocating('failed'),
      { enableHighAccuracy: true, timeout: 15000 },
    );
  };
  const navigate = useNavigate();
  const placed = useRef(false);
  const me = useCustomer();

  // signed in: fill the contact details from the account (the phone is the verified one)
  useEffect(() => {
    if (!me) return;
    setF((p) => ({ ...p, phone: me.phone, name: p.name || me.name, email: p.email || me.email }));
  }, [me]);

  useEffect(() => {
    const { agree, ...keep } = f;
    void agree;
    sessionStorage.setItem(DRAFT, JSON.stringify(keep));
  }, [f]);

  if (!lines.length && !placed.current) return <Navigate to="/shop/cart" replace />;

  const set = <K extends keyof Form>(k: K, v: Form[K]) => {
    setF((p) => ({ ...p, [k]: v }));
    if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined }));
    if (k === 'shortAddress' || k === 'mapUrl') {
      const need = t('checkout.locationRequired');
      setErrors((e) => ({ ...e, shortAddress: e.shortAddress === need ? undefined : e.shortAddress, mapUrl: e.mapUrl === need ? undefined : e.mapUrl }));
    }
  };

  const validate = () => {
    const e: Partial<Record<keyof Form, string>> = {};
    const req = t('checkout.required');
    if (f.name.trim().length < 2) e.name = req;
    const digits = f.phone.replace(/[\s-]/g, '').replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
    if (!/^(?:\+966|00966|966|0)?5\d{8}$/.test(digits)) e.phone = t('checkout.badPhone');
    if (f.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email)) e.email = t('checkout.badEmail');
    if (f.fulfilment === 'pickup' && !f.showroom) e.showroom = req;
    if (f.fulfilment === 'delivery') {
      if (!f.cityKey) e.cityKey = req;
      if (f.cityKey === 'other' && !f.city.trim()) e.city = req;
      if (!f.district.trim()) e.district = req;
      if (!f.street.trim()) e.street = req;
      if (f.shortAddress && !/^[A-Za-z]{4}\d{4}$/.test(f.shortAddress.replace(/\s/g, ''))) e.shortAddress = t('checkout.badShort');
      if (f.mapUrl && !/^https?:\/\/\S+$/.test(f.mapUrl.trim())) e.mapUrl = t('checkout.badUrl');
      if (!f.shortAddress.trim() && !f.mapUrl.trim()) e.shortAddress = e.mapUrl = t('checkout.locationRequired');
    }
    if (!f.agree) e.agree = req;
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    setBanner('');
    if (!validate()) {
      setBanner(t('checkout.errors'));
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setBusy(true);
    try {
      const res = await shopApi.checkout({
        lines: toApi(lines),
        code: code || undefined,
        customer: { name: f.name, phone: f.phone, email: f.email || undefined },
        fulfilment: f.fulfilment,
        showroom: f.fulfilment === 'pickup' ? (f.showroom as ShowroomKey) : undefined,
        address: { cityKey: f.cityKey || undefined, city: f.cityKey === 'other' ? f.city : '', district: f.district, street: f.street, building: f.building, shortAddress: f.shortAddress, mapUrl: f.mapUrl || undefined },
        installation: false, // installation is booked on WhatsApp after the order
        notes: f.notes,
        lang,
        agree: f.agree,
      });
      placed.current = true;
      sessionStorage.removeItem(DRAFT);
      navigate(`/shop/order/${res.number}?t=${res.token}`, { replace: true });
      clearCart();
    } catch (err) {
      const e = err as ApiError;
      if (e.status === 409) {
        if (e.data?.quote) setQuote(e.data.quote as Quote);
        setBanner(t('checkout.changed'));
      } else setBanner(e.status === 400 ? t('checkout.errors') : e.message);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setBusy(false);
    }
  };

  const arranged = f.fulfilment === 'delivery' && f.cityKey === 'other';
  const option = (on: boolean) =>
    `flex flex-1 cursor-pointer flex-col gap-1 border px-4 py-3.5 text-start transition-colors ${on ? 'border-gold bg-copper/15' : 'border-[rgba(176,162,141,0.28)] hover:border-copper'}`;

  return (
    <div className="px-[clamp(1.25rem,4.5vw,3.5rem)] pb-24 pt-[clamp(2.5rem,6vh,4rem)]">
      <Link to="/shop/cart" className="text-[0.72rem] uppercase tracking-[0.2em] text-muted hover:text-cream"><span className="inline-block rtl:rotate-180">←</span> {t('checkout.back')}</Link>
      <h1 className="mb-8 mt-5 font-display text-[clamp(2.4rem,5vw,3.6rem)] font-light leading-none">{t('checkout.title')}</h1>
      {me === null ? (
        <p className="mb-6 border border-[rgba(176,162,141,0.2)] px-4 py-3 text-[0.86rem] text-sand">
          {t('account.checkoutPrompt')}{' '}
          <Link to="/shop/account?next=/shop/checkout" className="text-gold underline-offset-4 hover:underline">{t('account.signInLink')}</Link>
        </p>
      ) : null}
      {banner ? <p role="alert" className="mb-6 border border-[#c0614d]/60 bg-[#c0614d]/10 px-4 py-3 text-[0.88rem] text-[#f0b3a5]">{banner}</p> : null}

      <form onSubmit={submit} noValidate className="grid items-start gap-10 lg:grid-cols-[1fr_380px]">
        <div className="flex flex-col gap-9">
          <Section n={1} title={t('checkout.contact')}>
            <div className="grid gap-4 sm:grid-cols-2">
              <F label={t('checkout.name')} error={errors.name} className="sm:col-span-2">
                <input className={inputCls(errors.name)} value={f.name} onChange={(e) => set('name', e.target.value)} autoComplete="name" />
              </F>
              <F label={t('checkout.phone')} error={errors.phone} hint={me ? t('account.signedInAs', { phone: '' }).replace(/\s*$/, '') : t('checkout.phoneHint')}>
                <input className={`${inputCls(errors.phone)} ${me ? 'opacity-70' : ''}`} value={f.phone} readOnly={!!me} onChange={(e) => set('phone', e.target.value)} inputMode="tel" autoComplete="tel" dir="ltr" placeholder="05XXXXXXXX" />
              </F>
              <F label={t('checkout.email')} error={errors.email}>
                <input className={inputCls(errors.email)} value={f.email} onChange={(e) => set('email', e.target.value)} type="email" autoComplete="email" dir="ltr" />
              </F>
            </div>
          </Section>

          <Section n={2} title={t('checkout.receive')}>
            <div className="mb-5 flex flex-col gap-3 sm:flex-row">
              <button type="button" className={option(f.fulfilment === 'delivery')} onClick={() => set('fulfilment', 'delivery')} aria-pressed={f.fulfilment === 'delivery'}>
                <span className="text-[0.95rem] text-cream">{t('checkout.delivery')}</span>
                <span className="text-[0.78rem] text-muted">{t('checkout.deliveryHint')}</span>
              </button>
              <button type="button" className={option(f.fulfilment === 'pickup')} onClick={() => set('fulfilment', 'pickup')} aria-pressed={f.fulfilment === 'pickup'}>
                <span className="text-[0.95rem] text-cream">{t('checkout.pickup')}</span>
                <span className="text-[0.78rem] text-muted">{t('checkout.pickupHint')}</span>
              </button>
            </div>
            {f.fulfilment === 'pickup' ? (
              <fieldset>
                <legend className="mb-3 text-[0.72rem] uppercase tracking-[0.14em] text-muted">{t('checkout.showroom')}</legend>
                <div className="grid gap-3 md:grid-cols-3">
                  {(Object.keys(SHOWROOMS) as ShowroomKey[]).map((k) => (
                    <label key={k} className={`${option(f.showroom === k)} !flex-none`}>
                      <input type="radio" name="showroom" value={k} checked={f.showroom === k} onChange={() => set('showroom', k)} className="sr-only" />
                      <span className="text-[0.92rem] leading-[1.4] text-cream">{bi(SHOWROOMS[k].name)}</span>
                      <span className="text-[0.78rem] leading-[1.6] text-muted">{bi(SHOWROOMS[k].address)}</span>
                      <a href={SHOWROOMS[k].directions} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="mt-1 text-[0.7rem] uppercase tracking-[0.16em] text-gold underline-offset-4 hover:underline">
                        {t('checkout.directions')}
                      </a>
                    </label>
                  ))}
                </div>
                {errors.showroom ? <span className="mt-2 block text-[0.76rem] text-[#e08b77]">{errors.showroom}</span> : null}
              </fieldset>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                <F label={t('checkout.city')} error={errors.cityKey}>
                  <select className={inputCls(errors.cityKey)} value={f.cityKey} onChange={(e) => set('cityKey', e.target.value as Form['cityKey'])} autoComplete="address-level2">
                    <option value="">{t('checkout.choose')}</option>
                    {(Object.keys(DELIVERY_CITIES) as CityKey[]).map((k) => <option key={k} value={k}>{bi(DELIVERY_CITIES[k].name)}</option>)}
                    <option value="other">{t('checkout.otherCity')}</option>
                  </select>
                </F>
                {arranged ? (
                  <F label={t('checkout.otherCityName')} error={errors.city}>
                    <input className={inputCls(errors.city)} value={f.city} onChange={(e) => set('city', e.target.value)} autoComplete="address-level2" />
                  </F>
                ) : null}
                {arranged ? (
                  <p className="border border-[rgba(210,171,110,0.3)] bg-copper/[0.07] px-4 py-3 text-[0.84rem] leading-[1.75] text-sand sm:col-span-2">{t('checkout.arrangedNote')}</p>
                ) : null}
                <F label={t('checkout.district')} error={errors.district}>
                  <input className={inputCls(errors.district)} value={f.district} onChange={(e) => set('district', e.target.value)} autoComplete="address-level3" />
                </F>
                <F label={t('checkout.street')} error={errors.street}>
                  <input className={inputCls(errors.street)} value={f.street} onChange={(e) => set('street', e.target.value)} autoComplete="address-line1" />
                </F>
                <F label={t('checkout.building')}>
                  <input className={inputCls()} value={f.building} onChange={(e) => set('building', e.target.value)} inputMode="numeric" />
                </F>
                <p className="text-[0.8rem] text-sand sm:col-span-2">{t('checkout.locationRule')}</p>
                <F label={t('checkout.shortAddress')} error={errors.shortAddress} hint={t('checkout.shortAddressHint')}>
                  <input className={`${inputCls(errors.shortAddress)} uppercase`} value={f.shortAddress} onChange={(e) => set('shortAddress', e.target.value.toUpperCase())} dir="ltr" maxLength={9} />
                </F>
                <F label={t('checkout.mapUrl')} error={errors.mapUrl}>
                  <input className={inputCls(errors.mapUrl)} value={f.mapUrl} onChange={(e) => set('mapUrl', e.target.value)} dir="ltr" inputMode="url" placeholder="https://maps.google.com/…" />
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      locate();
                    }}
                    disabled={locating === 'busy'}
                    className="mt-1 flex items-center justify-center gap-2 border border-[rgba(210,171,110,0.45)] py-2.5 text-[0.76rem] uppercase tracking-[0.12em] text-cream hover:bg-copper/15 disabled:opacity-50"
                  >
                    <span aria-hidden>📍</span> {locating === 'busy' ? t('checkout.locating') : t('checkout.locate')}
                  </button>
                  {locating === 'done' ? <span className="text-[0.76rem] text-gold">{t('checkout.located')}</span> : null}
                  {locating === 'failed' ? <span className="text-[0.76rem] text-[#e08b77]">{t('checkout.locateFailed')}</span> : null}
                </F>
              </div>
            )}
          </Section>

          <Section n={3} title={t('checkout.payment')}>
            <div className="flex gap-3.5 border border-[rgba(210,171,110,0.3)] bg-copper/[0.07] px-[1.1rem] py-4">
              <span className="text-[1.1rem] leading-[1.4] text-gold">✦</span>
              <span className="text-[0.88rem] leading-[1.75] text-sand">{t('checkout.paymentNote')}</span>
            </div>
            <F label={t('checkout.notes')} className="mt-5">
              <textarea className={`${inputCls()} min-h-[96px] leading-[1.7]`} value={f.notes} onChange={(e) => set('notes', e.target.value)} maxLength={1000} />
            </F>
          </Section>
        </div>

        <Summary quote={quote} compactLines arranged={arranged}>
          <label className="mt-4 flex cursor-pointer items-start gap-3 text-[0.82rem] leading-[1.6] text-sand">
            <input type="checkbox" checked={f.agree} onChange={(e) => set('agree', e.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-[#b07a45]" />
            <span>{t('checkout.agree')}</span>
          </label>
          {errors.agree ? <span className="text-[0.76rem] text-[#e08b77]">{errors.agree}</span> : null}
          <button
            type="submit"
            disabled={busy || !quote?.ok}
            className="mt-3 bg-copper py-4 text-[0.8rem] uppercase tracking-[0.2em] text-ink transition-colors hover:bg-gold disabled:cursor-not-allowed disabled:opacity-40"
          >
            {busy ? t('checkout.placing') : t('checkout.place')}
          </button>
          {quote && !quote.ok ? (
            <Link to="/shop/cart" className="text-center text-[0.8rem] text-[#e08b77] underline">{t('cart.fix')}</Link>
          ) : null}
        </Summary>
      </form>
    </div>
  );
}
