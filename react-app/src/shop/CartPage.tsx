import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LABELS } from '@schemas';
import { useLang } from '@/i18n';
import { MAX_QTY, lineKey, removeLine, setCode, setQty, useCart } from './cart';
import { useQuote } from './useQuote';
import Summary, { Extras } from './Summary';

export default function CartPage() {
  const { t, bi, label, money } = useLang();
  const { lines, code } = useCart();
  const { quote, loading } = useQuote(lines, code);
  const [draft, setDraft] = useState(code);
  const navigate = useNavigate();

  if (!lines.length) {
    return (
      <div className="px-[clamp(1.25rem,4.5vw,3.5rem)] py-32 text-center">
        <h1 className="font-display text-[clamp(2.4rem,5vw,3.6rem)] font-light">{t('cart.title')}</h1>
        <p className="mb-8 mt-4 font-display text-[1.4rem] italic text-muted">{t('cart.empty')}</p>
        <Link to="/shop" className="ld-btn ld-btn-primary px-10 text-[0.78rem] uppercase tracking-[0.2em]">{t('cart.browse')}</Link>
      </div>
    );
  }

  const byS = new Map(quote?.lines.map((l) => [l.key, l]));
  const codeMsg = quote?.codeStatus === 'applied' ? t('cart.codeApplied') : quote?.codeStatus === 'invalid' ? t('cart.codeInvalid') : quote?.codeStatus === 'not_applicable' ? t('cart.codeNotApplicable') : '';

  return (
    <div className="px-[clamp(1.25rem,4.5vw,3.5rem)] pb-24 pt-[clamp(2.5rem,6vh,4rem)]">
      <h1 className="mb-10 font-display text-[clamp(2.4rem,5vw,3.6rem)] font-light leading-none">{t('cart.title')}</h1>
      <div className="grid items-start gap-10 lg:grid-cols-[1fr_380px]">
        <div>
          <ul className="flex flex-col border-t border-[rgba(176,162,141,0.14)]">
            {lines.map((line) => {
              const k = lineKey(line);
              const q = byS.get(k);
              const max = Math.min(MAX_QTY, q?.maxQty ?? MAX_QTY);
              return (
                <li key={k} className="flex gap-4 border-b border-[rgba(176,162,141,0.14)] py-6 sm:gap-6">
                  <Link to={`/shop/${line.slug}`} className="h-28 w-24 shrink-0 overflow-hidden rounded-[16px] bg-ink2 sm:h-36 sm:w-32">
                    {q?.image ? <img src={q.image} alt="" className="h-full w-full object-cover" /> : null}
                  </Link>
                  <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                      <Link to={`/shop/${line.slug}`} className="font-display text-[1.25rem] leading-[1.15] sm:text-[1.5rem]">{q ? bi(q.name) : '…'}</Link>
                      <span className="text-end text-[1rem] text-cream">
                        {q && !q.issue ? money(q.lineTotal) : ''}
                        {q && !q.issue && q.wasUnitPrice ? <span className="mt-0.5 flex items-center justify-end gap-2 text-[0.78rem]"><s className="text-muted">{money(q.wasUnitPrice * q.qty)}</s><span className="ld-sale">−{q.discountPct}%</span></span> : null}
                      </span>
                    </div>
                    <span className="text-[0.8rem] text-muted">
                      {[q && bi(q.variant), q?.color && label('color', q.color), q?.finish && q.finish !== 'none' && label('finish', q.finish)].filter(Boolean).join(' · ')}
                      {q?.color ? <span className="ms-2 inline-block h-2.5 w-2.5 rounded-full align-middle" style={{ background: LABELS.color[q.color].hex }} /> : null}
                    </span>
                    <Extras line={q} />
                    {q && !q.issue && q.qty > 1 ? <span className="text-[0.78rem] text-muted">{t('cart.each', { price: money(q.unitPrice) })}</span> : null}
                    {q?.issue ? <span className="text-[0.82rem] text-[#e08b77]">{t(`cart.issues.${q.issue}`, { max: q.maxQty ?? 0 })}</span> : null}
                    <div className="mt-auto flex items-center gap-5 pt-2">
                      <div className="flex items-center rounded-full border border-[rgba(176,162,141,0.3)] px-1" aria-label={t('cart.qty')}>
                        <button type="button" onClick={() => setQty(k, line.qty - 1)} disabled={line.qty <= 1} className="h-10 w-10 rounded-full text-cream transition-colors hover:bg-copper/15 disabled:opacity-30" aria-label="−">−</button>
                        <span className="w-8 text-center text-[0.9rem]">{line.qty}</span>
                        <button type="button" onClick={() => setQty(k, line.qty + 1)} disabled={line.qty >= max} className="h-10 w-10 rounded-full text-cream transition-colors hover:bg-copper/15 disabled:opacity-30" aria-label="+">+</button>
                      </div>
                      <button type="button" onClick={() => removeLine(k)} className="text-[0.75rem] uppercase tracking-[0.16em] text-muted underline-offset-4 hover:text-cream hover:underline">
                        {t('cart.remove')}
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
          <Link to="/shop" className="mt-6 inline-block text-[0.75rem] uppercase tracking-[0.2em] text-muted hover:text-cream"><span className="inline-block rtl:rotate-180">←</span> {t('cart.continue')}</Link>
        </div>

        <Summary quote={quote}>
          <form
            className="mt-4 flex flex-col gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              setCode(draft);
            }}
          >
            <label className="text-[0.7rem] uppercase tracking-[0.16em] text-muted" htmlFor="code">{t('cart.code')}</label>
            <div className="flex gap-2">
              <input id="code" value={draft} onChange={(e) => setDraft(e.target.value.toUpperCase())} dir="ltr" className="min-w-0 flex-1 border border-[rgba(176,162,141,0.28)] bg-inkDeep px-4 py-2.5 text-[0.88rem] uppercase text-cream outline-none focus:border-gold" />
              <button type="submit" className="ld-btn ld-btn-outline px-5 text-[0.72rem] uppercase tracking-[0.14em]">{t('cart.apply')}</button>
            </div>
            {code && codeMsg ? <span className={`text-[0.78rem] ${quote?.codeStatus === 'applied' ? 'text-gold' : 'text-[#e08b77]'}`}>{codeMsg}</span> : null}
          </form>
          {quote && !quote.ok ? <p className="mt-3 text-[0.82rem] text-[#e08b77]">{t('cart.fix')}</p> : null}
          <button
            type="button"
            disabled={!quote?.ok || loading}
            onClick={() => navigate('/shop/checkout')}
            className="ld-btn ld-btn-primary mt-4 text-[0.8rem] uppercase tracking-[0.2em] disabled:cursor-not-allowed disabled:opacity-40"
          >
            {loading ? t('cart.loading') : t('cart.checkout')}
          </button>
        </Summary>
      </div>
    </div>
  );
}
