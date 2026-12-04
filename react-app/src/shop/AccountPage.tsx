import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type { OrderView } from '@schemas';
import { useLang } from '@/i18n';
import { shopApi } from './api';
import { setCustomer, signOut, useCustomer } from './account';
import SignIn from './SignIn';

const statusTone: Record<string, string> = {
  new: 'bg-gold text-ink',
  completed: 'bg-[#3f5b45] text-cream',
  cancelled: 'border border-[rgba(176,162,141,0.3)] text-muted',
};

function Orders() {
  const { t, bi, money, lang } = useLang();
  const [items, setItems] = useState<OrderView[] | null>(null);
  useEffect(() => {
    shopApi.myOrders().then((r) => setItems(r.items)).catch(() => setItems([]));
  }, []);
  if (!items) return <div className="h-40 animate-pulse bg-ink2" />;
  if (!items.length) {
    return (
      <div className="border border-[rgba(176,162,141,0.16)] px-6 py-12 text-center">
        <p className="mb-6 font-display text-[1.3rem] italic text-muted">{t('account.noOrders')}</p>
        <Link to="/shop" className="inline-block bg-copper px-8 py-3.5 text-[0.76rem] uppercase tracking-[0.2em] text-ink hover:bg-gold">{t('cart.browse')}</Link>
      </div>
    );
  }
  return (
    <ul className="flex flex-col gap-4">
      {items.map((o) => {
        const pieces = o.lines.reduce((n, l) => n + l.qty, 0);
        return (
          <li key={o.number}>
            <Link to={`/shop/account/orders/${o.number}`} className="group flex flex-wrap items-center gap-4 border border-[rgba(176,162,141,0.16)] bg-ink2/40 p-4 transition-colors hover:border-copper sm:flex-nowrap sm:p-5">
              <div className="flex -space-x-3 rtl:space-x-reverse">
                {o.lines.slice(0, 3).map((l) => (
                  <span key={l.sku} className="h-16 w-14 overflow-hidden border-2 border-ink bg-ink2">
                    {l.image ? <img src={l.image} alt="" className="h-full w-full object-cover" /> : null}
                  </span>
                ))}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-[0.85rem] tracking-[0.12em] text-copper" dir="ltr">{o.number}</span>
                  <span className={`px-2 py-0.5 text-[0.68rem] uppercase tracking-[0.1em] ${statusTone[o.status] ?? 'bg-copper/25 text-cream'}`}>{t(`order.statuses.${o.status}`)}</span>
                </div>
                <p className="mt-1 truncate font-display text-[1.15rem]">{o.lines.map((l) => bi(l.name)).join('، ')}</p>
                <p className="text-[0.78rem] text-muted">
                  {new Date(o.createdAt).toLocaleDateString(lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB', { dateStyle: 'medium' })} · {t('account.pieces', { count: pieces })}
                </p>
              </div>
              <span className="whitespace-nowrap text-[1.05rem] text-cream">{money(o.total)}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function Profile() {
  const { t } = useLang();
  const me = useCustomer()!;
  const [name, setName] = useState(me.name);
  const [email, setEmail] = useState(me.email);
  const [msg, setMsg] = useState('');
  const save = async () => {
    setMsg('');
    try {
      setCustomer(await shopApi.saveProfile({ name, email }));
      setMsg(t('account.saved'));
    } catch {
      setMsg(t('checkout.badEmail'));
    }
  };
  const input = 'w-full border border-[rgba(176,162,141,0.28)] bg-inkDeep px-3.5 py-3 text-[0.92rem] text-cream outline-none focus:border-gold';
  return (
    <aside className="flex flex-col gap-4 border border-[rgba(176,162,141,0.16)] bg-ink2/50 p-6">
      <h2 className="font-display text-[1.5rem] font-light">{t('account.profile')}</h2>
      <p className="text-[0.85rem] text-muted">{t('account.signedInAs', { phone: `⁦${me.phone}⁩` })}</p>
      <label className="flex flex-col gap-1.5">
        <span className="text-[0.72rem] uppercase tracking-[0.14em] text-muted">{t('account.name')}</span>
        <input className={input} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-[0.72rem] uppercase tracking-[0.14em] text-muted">{t('account.email')}</span>
        <input className={input} value={email} onChange={(e) => setEmail(e.target.value)} type="email" dir="ltr" autoComplete="email" />
      </label>
      <button type="button" onClick={() => void save()} className="border border-[rgba(210,171,110,0.45)] py-3 text-[0.74rem] uppercase tracking-[0.16em] hover:bg-copper/15">{t('account.save')}</button>
      {msg ? <p className="text-[0.8rem] text-gold">{msg}</p> : null}
      <button type="button" onClick={() => void signOut()} className="mt-2 text-start text-[0.78rem] uppercase tracking-[0.16em] text-muted hover:text-cream">{t('account.signOut')}</button>
    </aside>
  );
}

export default function AccountPage() {
  const { t } = useLang();
  const me = useCustomer();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const next = params.get('next');
  const safeNext = next && next.startsWith('/shop') ? next : null;

  if (me === undefined) return <div className="mx-auto my-24 h-[40vh] max-w-4xl animate-pulse bg-ink2" />;

  if (!me) {
    return (
      <div className="mx-auto max-w-md px-[clamp(1.25rem,4.5vw,3.5rem)] pb-24 pt-[clamp(3rem,8vh,5rem)]">
        <span className="block text-[0.72rem] uppercase tracking-[0.34em] text-copper">{t('account.title')}</span>
        <h1 className="mb-8 mt-3 font-display text-[clamp(2.4rem,5vw,3.4rem)] font-light leading-none">{t('account.signInTitle')}</h1>
        <SignIn onDone={() => safeNext && navigate(safeNext, { replace: true })} />
      </div>
    );
  }

  return (
    <div className="px-[clamp(1.25rem,4.5vw,3.5rem)] pb-24 pt-[clamp(2.5rem,6vh,4rem)]">
      <span className="block text-[0.72rem] uppercase tracking-[0.34em] text-copper">{t('account.title')}</span>
      <h1 className="mb-10 mt-3 font-display text-[clamp(2.4rem,5vw,3.6rem)] font-light leading-none">
        {me.name ? t('account.hello', { name: me.name.split(' ')[0] }) : t('account.welcome')}
      </h1>
      <div className="grid items-start gap-10 lg:grid-cols-[1fr_340px]">
        <section>
          <h2 className="mb-5 text-[0.75rem] uppercase tracking-[0.2em] text-muted">{t('account.myOrders')}</h2>
          <Orders />
        </section>
        <Profile />
      </div>
    </div>
  );
}
