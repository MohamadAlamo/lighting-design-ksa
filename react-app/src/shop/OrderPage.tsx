import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ORDER_STATUSES, SHOWROOMS, type OrderView } from '@schemas';
import { useLang } from '@/i18n';
import { shopApi } from './api';
import { Extras } from './Summary';
import { useCustomer } from './account';
import { CONTACT } from '@/data/site';

/** Customer's own order page: reached right after checkout, and later from the saved link. */
export default function OrderPage({ mine = false }: { mine?: boolean }) {
  const { number = '' } = useParams();
  const [params] = useSearchParams();
  const { t, bi, money, lang } = useLang();
  const [o, setO] = useState<OrderView | null>(null);
  const [missing, setMissing] = useState(false);
  const me = useCustomer();
  const justPlaced = !mine;

  useEffect(() => {
    (mine ? shopApi.myOrder(number) : shopApi.order(number, params.get('t') ?? '')).then(setO).catch(() => setMissing(true));
  }, [number, params, mine]);

  if (missing) {
    return (
      <div className="py-32 text-center">
        <p className="mb-6 font-display text-[1.6rem] italic text-muted">{t('order.notFound')}</p>
        <Link to="/shop" className="text-[0.75rem] uppercase tracking-[0.2em] text-gold">{t('product.back')}</Link>
      </div>
    );
  }
  if (!o) return <div className="mx-auto my-24 h-[50vh] max-w-4xl animate-pulse bg-ink2" />;

  const steps = ORDER_STATUSES.filter((s) => s !== 'cancelled' && (o.fulfilment === 'pickup' ? s !== 'out_for_delivery' : s !== 'ready_for_pickup'));
  const at = steps.indexOf(o.status);

  return (
    <div className="mx-auto max-w-4xl px-[clamp(1.25rem,4.5vw,3.5rem)] pb-24 pt-[clamp(2.5rem,7vh,5rem)]">
      {mine ? (
        <Link to="/shop/account" className="mb-6 inline-block text-[0.72rem] uppercase tracking-[0.2em] text-muted hover:text-cream">
          <span className="inline-block rtl:rotate-180">←</span> {t('account.back')}
        </Link>
      ) : null}
      <span className="block text-[0.72rem] uppercase tracking-[0.34em] text-copper">{o.number}</span>
      {mine ? (
        <h1 className="mt-3 font-display text-[clamp(2.2rem,4.5vw,3.2rem)] font-light leading-[1.05]">{t('order.statuses.' + o.status)}</h1>
      ) : null}
      {justPlaced ? <><h1 className="mt-3 font-display text-[clamp(2.4rem,5vw,3.6rem)] font-light leading-[1.05]">{t('order.thanks', { name: o.customer.name.split(' ')[0] })}</h1>
      <p className="mt-4 max-w-[36em] text-[1rem] leading-[1.8] text-sand">
        {t('order.received', { number: o.number })} {t('order.next', { phone: `\u2066${o.customer.phone}\u2069` })}
      </p>
      <p className="mt-2 text-[0.8rem] text-muted">{t('order.save')}</p></> : null}
      {justPlaced ? (
        me ? (
          <Link to="/shop/account" className="mt-4 inline-block text-[0.78rem] uppercase tracking-[0.16em] text-gold underline-offset-4 hover:underline">{t('account.allOrders')}</Link>
        ) : me === null ? (
          <p className="mt-4 text-[0.85rem] text-sand">
            {t('account.guestPrompt')}{' '}
            <Link to="/shop/account" className="text-gold underline-offset-4 hover:underline">{t('account.signInLink')}</Link>
          </p>
        ) : null
      ) : null}

      <section className="mt-10 rounded-[24px] border border-[rgba(176,162,141,0.16)] bg-ink2/50 p-6">
        <h2 className="mb-5 text-[0.72rem] uppercase tracking-[0.2em] text-muted">{t('order.status')}</h2>
        {o.status === 'cancelled' ? (
          <p className="text-[#e08b77]">{t('order.statuses.cancelled')}</p>
        ) : (
          <ol className="relative flex flex-col sm:grid sm:grid-flow-col sm:auto-cols-fr">
            {steps.map((s, i) => {
              const done = i < at;
              const now = i === at;
              const when = [...(o.history ?? [])].reverse().find((h) => h.status === s)?.at;
              const last = i === steps.length - 1;
              return (
                <li key={s} className="relative flex gap-4 pb-6 last:pb-0 sm:flex-col sm:items-center sm:gap-3 sm:pb-0 sm:text-center">
                  {/* the line to the next step: down on phones, across on wider screens */}
                  {!last ? (
                    <span aria-hidden className={`absolute start-[13px] top-7 h-[calc(100%-1.75rem)] w-[2px] sm:start-[calc(50%+14px)] sm:top-[13px] sm:h-[2px] sm:w-[calc(100%-28px)] ${done ? 'bg-gold' : 'bg-[rgba(176,162,141,0.22)]'}`} />
                  ) : null}
                  <span className={`relative z-[1] grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 text-[0.75rem] ${done ? 'border-gold bg-gold text-ink' : now ? 'border-gold bg-ink' : 'border-[rgba(176,162,141,0.3)] bg-ink'}`}>
                    {done ? '✓' : now ? <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-gold" /> : null}
                  </span>
                  <span className="min-w-0 pt-0.5 sm:pt-0">
                    <span className={`block text-[0.92rem] ${now ? 'text-gold' : done ? 'text-cream' : 'text-muted'}`}>{t(`order.statuses.${s}`)}</span>
                    {when && (done || now) ? <span className="mt-0.5 block text-[0.74rem] text-muted">{new Date(when).toLocaleString(lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</span> : null}
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      <div className="mt-8 grid gap-8 md:grid-cols-[1fr_300px]">
        <section>
          <h2 className="mb-3 text-[0.72rem] uppercase tracking-[0.2em] text-muted">{t('order.items')}</h2>
          <ul className="border-t border-[rgba(176,162,141,0.14)]">
            {o.lines.map((l) => (
              <li key={l.key ?? l.sku} className="flex items-center gap-4 border-b border-[rgba(176,162,141,0.14)] py-4">
                <span className="h-16 w-14 shrink-0 overflow-hidden rounded-[12px] bg-ink2">{l.image ? <img src={l.image} alt="" className="h-full w-full object-cover" /> : null}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-display text-[1.2rem]">{bi(l.name)}</span>
                  <span className="text-[0.78rem] text-muted">{[bi(l.variant), `× ${l.qty}`].filter(Boolean).join(' · ')}</span>
                  <Extras line={l} />
                </span>
                <span className="text-end">
                  {money(l.lineTotal)}
                  {l.wasUnitPrice ? <s className="block text-[0.75rem] text-muted">{money(l.wasUnitPrice * l.qty)}</s> : null}
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex flex-col gap-1.5 text-[0.9rem]">
            <div className="flex justify-between"><span className="text-muted">{t('cart.subtotal')}</span><span>{money(o.subtotal)}</span></div>
            {o.discount ? <div className="flex justify-between"><span className="text-muted">{t('cart.discount')} ({o.discountLabel})</span><span className="text-gold">−{money(o.discount)}</span></div> : null}
            <div className="flex justify-between pt-2"><span className="text-muted">{t('cart.totalExVat')}</span><span>{money(Math.round((o.total - o.vat) * 100) / 100)}</span></div>
            <div className="flex justify-between"><span className="text-muted">{t('cart.vatLine')}</span><span>{money(o.vat)}</span></div>
            <div className="flex justify-between border-t border-[rgba(176,162,141,0.14)] pt-2 text-[1.2rem]"><span>{t('cart.totalInclVat')}</span><span>{money(o.total)}</span></div>
          </div>
        </section>
        <section className="flex flex-col gap-2 text-[0.88rem] leading-[1.7]">
          <h2 className="mb-1 text-[0.72rem] uppercase tracking-[0.2em] text-muted">{t('order.receive')}</h2>
          {o.fulfilment === 'pickup' && o.showroom ? (
            <p>
              {t('checkout.pickup')}
              <br />
              <span className="text-cream">{bi(SHOWROOMS[o.showroom].name)}</span>
              <span className="block text-sand">{bi(SHOWROOMS[o.showroom].address)}</span>
              <a href={SHOWROOMS[o.showroom].directions} target="_blank" rel="noopener noreferrer" className="text-[0.78rem] uppercase tracking-[0.16em] text-gold underline-offset-4 hover:underline">{t('checkout.directions')}</a>
            </p>
          ) : (
            <p>
              {t('checkout.delivery')}
              <br />
              <span className="text-sand">{[o.address?.street, o.address?.building, o.address?.district, o.address?.city].filter(Boolean).join('، ')}</span>
              {o.address?.shortAddress ? <span className="block text-muted" dir="ltr">{o.address.shortAddress}</span> : null}
              {o.deliveryArea === 'arranged' ? <span className="mt-1 block text-[0.82rem] text-gold">{t('cart.deliveryArranged')}</span> : null}
            </p>
          )}
          {o.installation ? <p className="text-gold">✦ {t('order.installYes')}</p> : null}
          <p className="text-muted">{t('order.paymentPending')}</p>
        </section>
      </div>

      {o.status !== 'cancelled' && o.lines.some((l) => l.needsInstallation) ? (
        <section className="mt-10 flex flex-wrap items-center justify-between gap-4 rounded-[18px] border border-[rgba(210,171,110,0.3)] bg-copper/[0.07] p-5">
          <div className="max-w-[34em]">
            <h2 className="font-display text-[1.4rem] font-light">{t('order.installTitle')}</h2>
            <p className="mt-1 text-[0.88rem] leading-[1.7] text-sand">{t('order.installText')}</p>
          </div>
          <a
            href={`${CONTACT.whatsapp.split('?')[0]}?text=${encodeURIComponent(t('order.installMsg', { number: o.number }))}`}
            target="_blank"
            rel="noopener"
            className="ld-btn ld-btn-primary px-6 text-[0.76rem] uppercase tracking-[0.16em]"
          >
            {t('order.installCta')}
          </a>
        </section>
      ) : null}

      <Link to="/shop" className="ld-btn ld-btn-outline mt-12 px-8 text-[0.76rem] uppercase tracking-[0.18em]">{t('cart.continue')}</Link>
    </div>
  );
}
