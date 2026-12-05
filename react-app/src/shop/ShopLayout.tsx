import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import Footer from '@/components/Footer';
import Floaters from '@/components/Floaters';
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
  const link = 'text-[0.74rem] uppercase tracking-[0.2em] text-muted transition-colors hover:text-cream';

  return (
    <div dir={dir} className="ld-store min-h-screen bg-ink text-cream">
      {staff ? (
        <div className="flex items-center justify-center gap-3 bg-copper/20 px-4 py-1.5 text-[0.78rem] text-sand">
          <span>{t('nav.staffView')}</span>
          <a href="/admin" className="rounded-full border border-[rgba(210,171,110,0.5)] px-3 py-0.5 text-cream transition-colors hover:bg-copper/30">{t('nav.backToAdmin')}</a>
        </div>
      ) : null}
      <header className="sticky top-0 z-40 border-b border-[rgba(176,162,141,0.14)] bg-ink/90 backdrop-blur-md">
        <div className="flex items-center justify-between gap-3 px-[clamp(1.25rem,4.5vw,3.5rem)] py-4 sm:gap-6 sm:py-5">
          <Link to="/" className="whitespace-nowrap font-display text-[0.92rem] font-medium tracking-[0.14em] text-cream sm:text-[1.1rem] sm:tracking-[0.22em]" dir="ltr">
            LIGHTING DESIGN
          </Link>
          <nav className="hidden items-center gap-8 md:flex">
            <Link to="/#collections" className={link}>{t('nav.collections')}</Link>
            <NavLink to="/shop" end className={({ isActive }) => `${link} ${isActive ? 'border-b border-copper pb-1 text-cream' : ''}`}>
              {t('nav.shop')}
            </NavLink>
            <Link to="/#projects" className={link}>{t('nav.projects')}</Link>
            <Link to="/#visit" className={link}>{t('nav.showrooms')}</Link>
          </nav>
          <div className="flex shrink-0 items-center gap-1 text-muted sm:gap-2">
            <button type="button" onClick={toggle} aria-label={t('nav.lang')} title={t('nav.lang')} className="flex h-11 items-center gap-1.5 px-1.5 transition-colors hover:text-cream">
              <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z" /></svg>
              <span className="text-[0.75rem]" dir={lang === 'ar' ? 'ltr' : 'rtl'}>{lang === 'ar' ? 'EN' : 'ع'}</span>
            </button>
            <Link to="/shop/account" aria-label={me?.name ?? t('nav.account')} title={me?.name ?? t('nav.account')} className="relative hidden h-11 w-11 place-items-center transition-colors hover:text-cream sm:grid">
              <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></svg>
              {me ? <span aria-hidden="true" className="absolute bottom-2.5 end-2.5 h-2 w-2 rounded-full bg-gold" /> : null}
            </Link>
            <Link to="/shop/cart" aria-label={`${t('nav.cart')} (${count})`} title={t('nav.cart')} className="relative grid h-11 w-11 place-items-center text-cream transition-colors hover:text-gold">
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
              className="flex h-11 w-11 flex-col items-center justify-center gap-[5px] text-cream md:hidden"
            >
              <span className="h-px w-4 bg-cream" />
              <span className="h-px w-4 bg-cream" />
            </button>
          </div>
        </div>
      </header>
      {open ? (
        <div className="fixed inset-0 z-50 flex flex-col bg-ink/[0.97] px-[clamp(1.25rem,4.5vw,3.5rem)] py-5 backdrop-blur-lg md:hidden">
          <div className="flex items-center justify-between">
            <span className="font-display text-[1.1rem] tracking-[0.22em]" dir="ltr">LIGHTING DESIGN</span>
            <button type="button" onClick={() => setOpen(false)} aria-label={t('nav.close')} className="grid h-10 w-10 place-items-center border border-[rgba(176,162,141,0.35)] text-cream">✕</button>
          </div>
          <nav className="mt-14 flex flex-col gap-7 font-display text-[2rem] font-light">
            <Link to="/#collections" onClick={() => setOpen(false)}>{t('nav.collections')}</Link>
            <Link to="/shop" onClick={() => setOpen(false)} className="text-gold">{t('nav.shop')}</Link>
            <Link to="/#projects" onClick={() => setOpen(false)}>{t('nav.projects')}</Link>
            <Link to="/#visit" onClick={() => setOpen(false)}>{t('nav.showrooms')}</Link>
            <Link to="/shop/account" onClick={() => setOpen(false)}>{t('nav.account')}</Link>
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
