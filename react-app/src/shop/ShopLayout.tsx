import { Link, NavLink, Outlet } from 'react-router-dom';
import Footer from '@/components/Footer';
import Floaters from '@/components/Floaters';
import { useLang } from '@/i18n';
import { useCartCount } from './cart';
import './shop.css';

export default function ShopLayout() {
  const { t, dir, toggle } = useLang();
  const count = useCartCount();
  const link = 'text-[0.74rem] uppercase tracking-[0.2em] text-muted transition-colors hover:text-cream';

  return (
    <div dir={dir} className="ld-store min-h-screen bg-ink text-cream">
      <header className="sticky top-0 z-40 border-b border-[rgba(176,162,141,0.14)] bg-ink/90 backdrop-blur-md">
        <div className="flex items-center justify-between gap-6 px-[clamp(1.25rem,4.5vw,3.5rem)] py-5">
          <Link to="/" className="whitespace-nowrap font-display text-[1.1rem] font-medium tracking-[0.22em] text-cream" dir="ltr">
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
          <div className="flex items-center gap-5 text-[0.85rem] text-muted">
            <button type="button" onClick={toggle} className="transition-colors hover:text-cream">{t('nav.lang')}</button>
            <span className="hidden sm:inline">{t('nav.account')}</span>
            <span className="text-cream">
              {t('nav.cart')} <span className="text-gold">({count})</span>
            </span>
          </div>
        </div>
      </header>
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
