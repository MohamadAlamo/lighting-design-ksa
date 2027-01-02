import { useEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import Footer from '@/components/Footer';
import Floaters from '@/components/Floaters';
import { CONSULT_URL, NAV } from '@/data/site';
import { useLang } from '@/i18n';
import { useCartCount } from './cart';
import { useCustomer } from './account';
import './shop.css';

export default function ShopLayout() {
  const { t, dir, lang, toggle } = useLang();
  const count = useCartCount();
  // the badge pops whenever the number of pieces goes up
  const [bump, setBump] = useState(false);
  const last = useRef(count);
  useEffect(() => {
    if (count > last.current) {
      setBump(true);
      const id = window.setTimeout(() => setBump(false), 460);
      last.current = count;
      return () => window.clearTimeout(id);
    }
    last.current = count;
  }, [count]);
  const me = useCustomer();
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => setOpen(false), [pathname]);
  // set by the admin panel while a staff member is signed in on this browser
  const [staff] = useState(() => {
    try { return localStorage.getItem('ld-staff') === '1'; } catch { return false; }
  });
  // the page behind the phone menu stays where it is
  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [open]);
  // the website's own menu, with the shop in it
  const links = [{ to: '/shop', text: t('nav.shop'), here: true }, ...NAV.map((n) => ({ to: n.href.startsWith('#') ? `/${n.href}` : n.href, text: t(`nav.${n.key}`), here: false }))];

  return (
    <div dir={dir} className="ld-store min-h-screen bg-ink text-cream">
      {staff ? (
        <div className="flex items-center justify-center gap-3 bg-copper/20 px-4 py-1.5 text-[0.78rem] text-sand">
          <span>{t('nav.staffView')}</span>
          <a href="/admin" className="rounded-full border border-[rgba(210,171,110,0.5)] px-3 py-0.5 text-cream transition-colors hover:bg-copper/30">{t('nav.backToAdmin')}</a>
        </div>
      ) : null}
      <header className="sticky top-0 z-40 border-b border-[rgba(176,162,141,0.14)] bg-ink/90 backdrop-blur-md">
        <div className="flex items-center justify-between gap-3 px-[clamp(1.25rem,5vw,4.5rem)] py-4 sm:gap-6 sm:py-[1.1rem]">
          <Link to="/" className="whitespace-nowrap font-display text-[0.92rem] font-medium tracking-[0.14em] text-cream sm:text-[1.15rem] sm:tracking-[0.22em]" dir="ltr">
            LIGHTING DESIGN
          </Link>
          <nav className="hidden items-center gap-[clamp(1.1rem,1.9vw,2.2rem)] min-[1180px]:flex">
            {links.map((x) => (
              <Link key={x.to} to={x.to} className={`whitespace-nowrap border-b py-1 text-[0.74rem] uppercase tracking-[0.2em] transition-colors duration-[400ms] rtl:text-[0.95rem] hover:text-cream ${x.here ? 'border-copper text-cream' : 'border-transparent text-muted'}`}>{x.text}</Link>
            ))}
          </nav>
          <div className="flex shrink-0 items-center gap-1 text-muted sm:gap-2">
            <button type="button" onClick={toggle} aria-label={t('nav.lang')} title={t('nav.lang')} className="flex h-11 items-center gap-1.5 px-0.5 sm:px-1.5 transition-colors hover:text-cream">
              <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z" /></svg>
              <span className="text-[0.75rem]" dir={lang === 'ar' ? 'ltr' : 'rtl'}>{lang === 'ar' ? 'EN' : 'ع'}</span>
            </button>
            <Link to="/shop/account" aria-label={me?.name ?? t('nav.account')} title={me?.name ?? t('nav.account')} className="relative grid h-11 w-9 place-items-center transition-colors hover:text-cream sm:w-11">
              <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></svg>
              {me ? <span aria-hidden="true" className="absolute bottom-2.5 end-2.5 h-2 w-2 rounded-full bg-gold" /> : null}
            </Link>
            <Link to="/shop/cart" aria-label={`${t('nav.cart')} (${count})`} title={t('nav.cart')} className="relative grid h-11 w-9 place-items-center text-cream transition-colors hover:text-gold sm:w-11">
              <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M5 8h14l-1 12H6L5 8z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" /></svg>
              {count > 0 ? (
                <span className={`absolute end-0.5 top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-gold px-1 text-[0.68rem] font-semibold text-ink ${bump ? 'ld-bump' : ''}`}>{count}</span>
              ) : null}
            </Link>
            <button
              type="button"
              aria-label={t('nav.menu')}
              aria-expanded={open}
              onClick={() => setOpen(true)}
              className="ms-0.5 flex h-11 w-11 sm:ms-1 flex-col items-center justify-center gap-[6px] border border-[rgba(176,162,141,0.35)] min-[1180px]:hidden"
            >
              <span className="h-px w-5 bg-gold" />
              <span className="h-px w-5 bg-gold" />
            </button>
          </div>
        </div>
      </header>
      {open ? (
        <div className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-inkDeep/[0.97] px-[clamp(1.25rem,5vw,4.5rem)] py-4 backdrop-blur-lg sm:py-[1.4rem] min-[1180px]:hidden">
          <div className="flex items-center justify-between">
            <span className="font-display text-[0.92rem] font-medium tracking-[0.14em] sm:text-[1.15rem] sm:tracking-[0.22em]" dir="ltr">LIGHTING DESIGN</span>
            <button type="button" onClick={() => setOpen(false)} aria-label={t('nav.close')} className="grid h-11 w-11 place-items-center border border-[rgba(176,162,141,0.35)] text-lg text-cream">✕</button>
          </div>
          <nav className="mt-[clamp(1.6rem,6vh,3.5rem)] flex flex-col gap-[clamp(0.9rem,2.6vh,1.6rem)] pb-8">
            {[...links, { to: '/shop/account', text: t('nav.account'), here: false }].map((x) => (
              <Link key={x.to} to={x.to} onClick={() => setOpen(false)} className={`font-display text-[2.1rem] leading-[1.15] ${x.here ? 'text-gold' : 'text-cream'}`}>{x.text}</Link>
            ))}
            <a href={CONSULT_URL} target="_blank" rel="noopener" onClick={() => setOpen(false)} className="mt-4 self-start rounded-full border border-copper bg-copper/10 px-[1.8rem] py-[1rem] text-[0.8rem] uppercase tracking-[0.16em] text-cream">{t('nav.consult')}</a>
          </nav>
        </div>
      ) : null}
      <main>
        <Outlet />
      </main>
      <div dir="ltr">
        <Footer />
        <Floaters />
      </div>
    </div>
  );
}
