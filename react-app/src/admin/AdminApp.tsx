import { useEffect, useState, type FormEvent } from 'react';
import { Link, NavLink, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import type { AdminMe } from '@schemas';
import { useLang } from '@/i18n';
import { api } from '@/shop/api';
import { Button, Field, Input, MeContext, PageTitle, Panel, useCan, useMe } from './ui';
import { ChangePassword } from './Passwords';
import ProductsPage from './ProductsPage';
import ProductEditor from './ProductEditor';
import DiscountsPage from './DiscountsPage';
import UsersPage from './UsersPage';
import AuditPage from './AuditPage';
import { OrderDetail, OrdersList } from './OrdersPage';
import DashboardPage from './DashboardPage';
import ApprovalsPage from './ApprovalsPage';
import OvertimePage from './OvertimePage';
import '@/shop/shop.css';

function Login({ onDone }: { onDone: () => void }) {
  const { t, dir, toggle } = useLang();
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api('/admin/auth/login', { method: 'POST', json: { phone, password } });
      onDone();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div dir={dir} className="ld-store grid min-h-screen place-items-center bg-ink px-5 text-cream">
      <form onSubmit={submit} className="flex w-full max-w-sm flex-col gap-5 rounded-[24px] border border-[rgba(176,162,141,0.16)] bg-ink2/60 p-8">
        <div className="flex items-center justify-between">
          <span className="font-display text-[1.05rem] tracking-[0.22em]" dir="ltr">LIGHTING DESIGN</span>
          <button type="button" onClick={toggle} className="text-[0.8rem] text-muted hover:text-cream">{t('nav.lang')}</button>
        </div>
        <h1 className="font-display text-[2rem] font-light">{t('admin.title')}</h1>
        <Field label={t('admin.mobile')}>
          <Input type="tel" inputMode="tel" autoComplete="username" placeholder="05XXXXXXXX" value={phone} onChange={(e) => setPhone(e.target.value)} required dir="ltr" />
        </Field>
        <Field label={t('admin.password')} error={error}>
          <div className="relative" dir="ltr">
            <Input type={show ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required dir="ltr" error={error} className="pr-12" />
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                setShow((v) => !v);
              }}
              aria-label={show ? t('admin.hidePassword') : t('admin.showPassword')}
              title={show ? t('admin.hidePassword') : t('admin.showPassword')}
              className="absolute inset-y-0 right-0 grid w-12 place-items-center border-l border-[rgba(176,162,141,0.18)] text-muted transition-colors hover:text-cream"
            >
              {show ? (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8M9.9 5.1A9.8 9.8 0 0112 5c5 0 9 4.5 10 7-.4 1-1.3 2.5-2.7 3.9M6.2 6.2C4.2 7.6 2.7 9.6 2 12c1 2.5 5 7 10 7 1.8 0 3.4-.5 4.8-1.3" /></svg>
              ) : (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M2 12c1-2.5 5-7 10-7s9 4.5 10 7c-1 2.5-5 7-10 7S3 14.5 2 12z" /><circle cx="12" cy="12" r="3" /></svg>
              )}
            </button>
          </div>
        </Field>
        <Button type="submit" disabled={busy}>{busy ? '…' : t('admin.signIn')}</Button>
      </form>
    </div>
  );
}

function Shell() {
  const { t, dir, toggle } = useLang();
  const can = useCan();
  const navigate = useNavigate();
  const home = can('dashboard:read') ? 'dashboard' : can('orders:read') ? 'orders' : can('products:read') ? 'products' : 'overtime';
  const logout = async () => {
    await api('/admin/auth/logout', { method: 'POST' });
    staffFlag(false);
    navigate(0);
  };
  const item = ({ isActive }: { isActive: boolean }) =>
    `block border-s-2 px-4 py-2.5 text-[0.85rem] transition-colors ${isActive ? 'border-gold bg-copper/10 text-cream' : 'border-transparent text-muted hover:text-cream'}`;
  return (
    <div dir={dir} className="ld-store min-h-screen bg-ink text-cream md:grid md:grid-cols-[230px_1fr]">
      <aside className="border-b border-[rgba(176,162,141,0.14)] bg-inkDeep md:sticky md:top-0 md:h-screen md:border-b-0 md:border-e">
        <div className="flex items-center justify-between px-5 py-5 md:block">
          <Link to="/admin" className="block font-display text-[1rem] tracking-[0.22em]" dir="ltr">LIGHTING DESIGN</Link>
          <span className="text-[0.7rem] uppercase tracking-[0.2em] text-copper md:mt-1 md:block">{t('admin.title')}</span>
        </div>
        <nav className="flex overflow-x-auto md:block">
          {can('dashboard:read') ? <NavLink to="/admin/dashboard" className={item}>{t('admin.dashboard')}</NavLink> : null}
          {can('orders:read') ? <NavLink to="/admin/orders" className={item}>{t('admin.orders')}</NavLink> : null}
          {can('products:read') ? <NavLink to="/admin/products" className={item}>{t('admin.products')}</NavLink> : null}
          {can('products:publish') ? <NavLink to="/admin/approvals" className={item}>{t('admin.approvals')}<PendingCount /></NavLink> : null}
          {can('overtime:submit') || can('overtime:read') ? <NavLink to="/admin/overtime" className={item}>{t('admin.overtime')}</NavLink> : null}
          {can('discounts:write') ? <NavLink to="/admin/discounts" className={item}>{t('admin.discounts')}</NavLink> : null}
          {can('users:manage') ? <NavLink to="/admin/users" className={item}>{t('admin.users')}</NavLink> : null}
          {can('audit:read') ? <NavLink to="/admin/audit" className={item}>{t('admin.audit')}</NavLink> : null}
        </nav>
        <div className="hidden flex-col gap-2 px-5 pt-8 text-[0.8rem] text-muted md:flex">
          <MeLine />
          <button type="button" onClick={toggle} className="text-start hover:text-cream">{t('nav.lang')}</button>
          <Link to="/admin/password" className="hover:text-cream">{t('admin.pwChangeMine')}</Link>
          {can('products:read') ? <a href="/shop" target="_blank" rel="noopener" className="hover:text-cream">{t('admin.viewShop')} ↗</a> : null}
          <button type="button" onClick={logout} className="text-start hover:text-cream">{t('admin.signOut')}</button>
        </div>
      </aside>
      <main className="min-w-0 px-[clamp(1rem,3vw,2.5rem)] py-8">
        <div className="mb-6 flex justify-end gap-4 text-[0.8rem] text-muted md:hidden">
          <button type="button" onClick={toggle}>{t('nav.lang')}</button>
          <Link to="/admin/password">{t('admin.pwChangeMine')}</Link>
          <button type="button" onClick={logout}>{t('admin.signOut')}</button>
        </div>
        <Routes>
          <Route index element={<Navigate to={home} replace />} />
          {can('dashboard:read') ? <Route path="dashboard" element={<DashboardPage />} /> : null}
          {can('products:publish') ? <Route path="approvals" element={<ApprovalsPage />} /> : null}
          {can('overtime:submit') || can('overtime:read') ? <Route path="overtime" element={<OvertimePage />} /> : null}
          {can('orders:read') ? <Route path="orders" element={<OrdersList />} /> : null}
          {can('orders:read') ? <Route path="orders/:number" element={<OrderDetail />} /> : null}
          {can('products:read') ? <Route path="products" element={<ProductsPage />} /> : null}
          {can('products:read') ? <Route path="products/new" element={<ProductEditor />} /> : null}
          {can('products:read') ? <Route path="products/:id" element={<ProductEditor />} /> : null}
          {can('discounts:write') ? <Route path="discounts" element={<DiscountsPage />} /> : null}
          {can('users:manage') ? <Route path="users" element={<UsersPage />} /> : null}
          {can('audit:read') ? <Route path="audit" element={<AuditPage />} /> : null}
          <Route path="password" element={<MyPassword />} />
          <Route path="*" element={<Navigate to={home} replace />} />
        </Routes>
      </main>
    </div>
  );
}

function MyPassword() {
  const { t } = useLang();
  return (
    <div className="flex max-w-md flex-col gap-6">
      <PageTitle>{t('admin.pwChangeMine')}</PageTitle>
      <Panel><ChangePassword endpoint="/admin/auth/password" min={10} onDone={() => undefined} /></Panel>
    </div>
  );
}

/** After the owner set someone's password, they choose their own before anything else. */
function ForcedPassword({ onDone }: { onDone: () => void }) {
  const { t, dir } = useLang();
  const me = useMe();
  return (
    <div dir={dir} className="ld-store grid min-h-screen place-items-center bg-ink px-5 py-10 text-cream">
      <div className="w-full max-w-md rounded-[24px] border border-[rgba(176,162,141,0.16)] bg-ink2/60 p-7">
        <span className="block font-display text-[1rem] tracking-[0.22em]" dir="ltr">LIGHTING DESIGN</span>
        <h1 className="mb-1 mt-6 font-display text-[1.9rem] font-light">{t('admin.pwChooseTitle')}</h1>
        <p className="mb-5 text-[0.82rem] text-muted">{me.name}</p>
        <ChangePassword endpoint="/admin/auth/password" min={10} forced onDone={onDone} />
      </div>
    </div>
  );
}

/** Small badge with the number of products waiting for the owner. */
function PendingCount() {
  const [n, setN] = useState(0);
  useEffect(() => {
    const load = () => api<{ items: unknown[] }>('/admin/approvals').then((r) => setN(r.items.length)).catch(() => undefined);
    void load();
    const id = window.setInterval(load, 60_000);
    return () => window.clearInterval(id);
  }, []);
  return n ? <span className="ms-2 rounded-full bg-gold px-1.5 text-[0.7rem] text-ink">{n}</span> : null;
}

function MeLine() {
  const { t } = useLang();
  return (
    <MeContext.Consumer>
      {(me) => (me ? <span className="text-cream">{me.name} · <span className="text-muted">{t(`admin.roles.${me.role}`)}</span></span> : null)}
    </MeContext.Consumer>
  );
}

/** Lets the shop show a "back to the admin panel" bar to staff who are signed in (no extra request for customers). */
export const STAFF_FLAG = 'ld-staff';
function staffFlag(on: boolean) {
  try {
    if (on) localStorage.setItem(STAFF_FLAG, '1');
    else localStorage.removeItem(STAFF_FLAG);
  } catch {
    /* private mode: the bar just doesn't show */
  }
}

export default function AdminApp() {
  const [me, setMe] = useState<AdminMe | null | undefined>(undefined);
  const load = () =>
    api<AdminMe>('/admin/auth/me')
      .then((m) => { staffFlag(true); setMe(m); })
      .catch(() => { staffFlag(false); setMe(null); });
  useEffect(() => {
    void load();
  }, []);
  if (me === undefined) return <div className="min-h-screen bg-ink" />;
  if (me === null) return <Login onDone={() => void load()} />;
  return (
    <MeContext.Provider value={me}>
      {me.mustChangePassword ? <ForcedPassword onDone={() => void load()} /> : <Shell />}
    </MeContext.Provider>
  );
}
