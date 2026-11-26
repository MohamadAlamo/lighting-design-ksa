import { useEffect, useState, type FormEvent } from 'react';
import { Link, NavLink, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import type { AdminMe } from '@schemas';
import { useLang } from '@/i18n';
import { api } from '@/shop/api';
import { Button, Field, Input, MeContext, useCan } from './ui';
import ProductsPage from './ProductsPage';
import ProductEditor from './ProductEditor';
import DiscountsPage from './DiscountsPage';
import UsersPage from './UsersPage';
import AuditPage from './AuditPage';
import '@/shop/shop.css';

function Login({ onDone }: { onDone: () => void }) {
  const { t, dir, toggle } = useLang();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api('/admin/auth/login', { method: 'POST', json: { email, password } });
      onDone();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div dir={dir} className="ld-store grid min-h-screen place-items-center bg-ink px-5 text-cream">
      <form onSubmit={submit} className="flex w-full max-w-sm flex-col gap-5 border border-[rgba(176,162,141,0.16)] bg-ink2/60 p-8">
        <div className="flex items-center justify-between">
          <span className="font-display text-[1.05rem] tracking-[0.22em]" dir="ltr">LIGHTING DESIGN</span>
          <button type="button" onClick={toggle} className="text-[0.8rem] text-muted hover:text-cream">{t('nav.lang')}</button>
        </div>
        <h1 className="font-display text-[2rem] font-light">{t('admin.title')}</h1>
        <Field label={t('admin.email')}>
          <Input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required dir="ltr" />
        </Field>
        <Field label={t('admin.password')} error={error}>
          <Input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required dir="ltr" error={error} />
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
  const logout = async () => {
    await api('/admin/auth/logout', { method: 'POST' });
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
          <NavLink to="/admin/products" className={item}>{t('admin.products')}</NavLink>
          {can('discounts:write') ? <NavLink to="/admin/discounts" className={item}>{t('admin.discounts')}</NavLink> : null}
          {can('users:manage') ? <NavLink to="/admin/users" className={item}>{t('admin.users')}</NavLink> : null}
          {can('audit:read') ? <NavLink to="/admin/audit" className={item}>{t('admin.audit')}</NavLink> : null}
        </nav>
        <div className="hidden flex-col gap-2 px-5 pt-8 text-[0.8rem] text-muted md:flex">
          <MeLine />
          <button type="button" onClick={toggle} className="text-start hover:text-cream">{t('nav.lang')}</button>
          <Link to="/shop" className="hover:text-cream">{t('admin.viewShop')} ↗</Link>
          <button type="button" onClick={logout} className="text-start hover:text-cream">{t('admin.signOut')}</button>
        </div>
      </aside>
      <main className="min-w-0 px-[clamp(1rem,3vw,2.5rem)] py-8">
        <div className="mb-6 flex justify-end gap-4 text-[0.8rem] text-muted md:hidden">
          <button type="button" onClick={toggle}>{t('nav.lang')}</button>
          <button type="button" onClick={logout}>{t('admin.signOut')}</button>
        </div>
        <Routes>
          <Route index element={<Navigate to="products" replace />} />
          <Route path="products" element={<ProductsPage />} />
          <Route path="products/new" element={<ProductEditor />} />
          <Route path="products/:id" element={<ProductEditor />} />
          {can('discounts:write') ? <Route path="discounts" element={<DiscountsPage />} /> : null}
          {can('users:manage') ? <Route path="users" element={<UsersPage />} /> : null}
          {can('audit:read') ? <Route path="audit" element={<AuditPage />} /> : null}
          <Route path="*" element={<Navigate to="products" replace />} />
        </Routes>
      </main>
    </div>
  );
}

function MeLine() {
  const { t } = useLang();
  return (
    <MeContext.Consumer>
      {(me) => (me ? <span className="text-cream">{me.name} · <span className="text-muted">{t(`admin.roles.${me.role}`)}</span></span> : null)}
    </MeContext.Consumer>
  );
}

export default function AdminApp() {
  const [me, setMe] = useState<AdminMe | null | undefined>(undefined);
  const load = () => api<AdminMe>('/admin/auth/me').then(setMe).catch(() => setMe(null));
  useEffect(() => {
    void load();
  }, []);
  if (me === undefined) return <div className="min-h-screen bg-ink" />;
  if (me === null) return <Login onDone={() => void load()} />;
  return (
    <MeContext.Provider value={me}>
      <Shell />
    </MeContext.Provider>
  );
}
