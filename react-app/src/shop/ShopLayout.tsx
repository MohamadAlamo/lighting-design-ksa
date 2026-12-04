import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import Footer from '@/components/Footer';
import Floaters from '@/components/Floaters';
import { useLang } from '@/i18n';
import { useCartCount } from './cart';
import { useCustomer } from './account';
import './shop.css';

export default function ShopLayout() {
  const { t, dir, toggle } = useLang();
  const count = useCartCount();
  const me = useCustomer();
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => setOpen(false), [pathname]);
  const link = 'text-[0.74rem] uppercase tracking-[0.2em] text-muted transition-colors hover:text-cream';

  return (
    <div dir={dir} className="ld-store min-h-screen bg-ink text-cream">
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
          <div className="flex shrink-0 items-center gap-3 text-[0.8rem] text-muted sm:gap-5 sm:text-[0.85rem]">
            <button type="button" onClick={toggle} className="transition-colors hover:text-cream">{t('nav.lang')}</button>
            <Link to="/shop/account" className="hidden max-w-[9rem] truncate hover:text-cream sm:inline">{me?.name ? me.name.split(' ')[0] : t('nav.account')}</Link>
            <Link to="/shop/cart" className="whitespace-nowrap text-cream hover:text-gold">
              {t('nav.cart')} <span className="text-gold">({count})</span>
            </Link>
            <button
              type="button"
              aria-label={t('nav.menu')}
              aria-expanded={open}
              onClick={() => setOpen(true)}
              className="flex h-10 w-10 flex-col items-center justify-center gap-[5px] border border-[rgba(176,162,141,0.35)] md:hidden"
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
