import type { ReactNode } from 'react';
import type { Quote, QuoteLine } from '@schemas';
import { useLang } from '@/i18n';

/** «+ bulbs · + dimmer» under a line, when the customer chose extras. */
export function Extras({ line }: { line?: Pick<QuoteLine, 'bulbs' | 'dimmer' | 'addonsPrice'> | null }) {
  const { t, money } = useLang();
  if (!line?.bulbs && !line?.dimmer) return null;
  return (
    <span className="block text-[0.78rem] text-sand">
      {[line.bulbs ? t('product.withBulbs') : '', line.dimmer ? t('product.withDimmer') : ''].filter(Boolean).join(' · ')}
      {line.addonsPrice ? <span className="text-muted"> (+{money(line.addonsPrice)})</span> : null}
    </span>
  );
}

/** Totals box shared by the cart and checkout pages. */
export default function Summary({ quote, children, compactLines = false, arranged = false }: { quote: Quote | null; children?: ReactNode; compactLines?: boolean; arranged?: boolean }) {
  const { t, bi, money } = useLang();
  const row = (label: ReactNode, value: ReactNode, cls = '') => (
    <div className={`flex items-baseline justify-between gap-4 py-2 text-[0.9rem] ${cls}`}>
      <span className="text-muted">{label}</span>
      <span className="text-end">{value}</span>
    </div>
  );
  return (
    <aside className="flex flex-col gap-2 rounded-[24px] border border-[rgba(176,162,141,0.16)] bg-ink2/50 p-6 sm:p-7 lg:sticky lg:top-24">
      <h2 className="mb-2 font-display text-[1.6rem] font-light">{t('cart.summary')}</h2>
      {compactLines && quote ? (
        <ul className="mb-3 flex flex-col gap-3 border-b border-[rgba(176,162,141,0.14)] pb-4">
          {quote.lines.filter((l) => !l.issue).map((l) => (
            <li key={l.key} className="flex items-center gap-3">
              <span className="relative h-14 w-14 shrink-0 overflow-hidden rounded-[12px] bg-ink">
                {l.image ? <img src={l.image} alt="" className="h-full w-full object-cover" /> : null}
                <span className="absolute end-1 top-1 grid h-5 min-w-5 place-items-center rounded-full bg-gold px-1 text-[0.68rem] font-semibold text-ink">{l.qty}</span>
              </span>
              <span className="min-w-0 flex-1 text-[0.85rem] leading-[1.4]">
                {bi(l.name)}
                {bi(l.variant) ? <span className="block text-[0.75rem] text-muted">{bi(l.variant)}</span> : null}
                <Extras line={l} />
              </span>
              <span className="whitespace-nowrap text-end text-[0.85rem]">
                {money(l.lineTotal)}
                {l.wasUnitPrice ? <s className="block text-[0.72rem] text-muted">{money(l.wasUnitPrice * l.qty)}</s> : null}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {row(t('cart.subtotal'), quote ? money(quote.subtotal) : '…')}
      {quote?.discount ? row(<>{t('cart.discount')} <span className="text-[0.78rem]">({quote.discountLabel})</span></>, <span className="text-gold">−{money(quote.discount)}</span>) : null}
      {row(t('cart.delivery'), <span className="text-[0.82rem] text-sand">{arranged ? t('cart.deliveryArranged') : t('cart.deliveryLater')}</span>)}
      <div className="mt-2 border-t border-[rgba(176,162,141,0.2)] pt-3">
        {row(t('cart.totalExVat'), quote ? money(Math.round((quote.total - quote.vat) * 100) / 100) : '…')}
        {row(t('cart.vatLine'), quote ? money(quote.vat) : '…')}
        {row(<span className="text-cream">{t('cart.totalInclVat')}</span>, <span className="text-[1.5rem] text-cream">{quote ? money(quote.total) : '…'}</span>, 'mt-1 border-t border-[rgba(176,162,141,0.12)] pt-3')}
      </div>
      {children}
    </aside>
  );
}
