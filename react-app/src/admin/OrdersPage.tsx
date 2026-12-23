import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ORDER_STATUSES, SHOWROOMS, type OrderStatus, type OrderView } from '@schemas';
import { useLang } from '@/i18n';
import { api } from '@/shop/api';
import { Extras } from '@/shop/Summary';
import { Button, Input, PageTitle, Panel, Select, useCan } from './ui';

const tone: Record<OrderStatus, string> = {
  new: 'bg-gold text-ink',
  confirmed: 'bg-copper/30 text-cream',
  preparing: 'bg-copper/30 text-cream',
  out_for_delivery: 'bg-copper/30 text-cream',
  ready_for_pickup: 'bg-copper/30 text-cream',
  completed: 'bg-[#3f5b45] text-cream',
  cancelled: 'bg-ink text-muted line-through',
};
function Badge({ s }: { s: OrderStatus }) {
  const { t } = useLang();
  return <span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-[0.7rem] uppercase tracking-[0.1em] ${tone[s]}`}>{t(`order.statuses.${s}`)}</span>;
}
const when = (iso: string, lang: string) =>
  new Date(iso).toLocaleString(lang === 'ar' ? 'ar-SA-u-nu-latn' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' });

export function OrdersList() {
  const { t, bi, money, lang } = useLang();
  const [rows, setRows] = useState<OrderView[] | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});
  // the dashboard links here with ?status=new etc.
  const [params] = useSearchParams();
  const [status, setStatus] = useState(params.get('status') ?? '');
  const [q, setQ] = useState('');
  useEffect(() => {
    const id = window.setTimeout(() => {
      api<{ items: OrderView[]; counts: Record<string, number> }>(`/admin/orders?status=${status}&q=${encodeURIComponent(q)}`).then((r) => {
        setRows(r.items);
        setCounts(r.counts);
      });
    }, 200);
    return () => window.clearTimeout(id);
  }, [status, q]);
  const all = Object.values(counts).reduce((a, b) => a + b, 0);
  const chip = (on: boolean) => `whitespace-nowrap rounded-full border px-3.5 py-1.5 text-[0.75rem] ${on ? 'border-gold bg-copper/20 text-cream' : 'border-[rgba(176,162,141,0.28)] text-muted hover:text-cream'}`;

  return (
    <>
      <PageTitle>{t('admin.orders')}</PageTitle>
      <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
        <button type="button" className={chip(!status)} onClick={() => setStatus('')}>{t('admin.allOrders')} · {all}</button>
        {ORDER_STATUSES.map((s) => (
          <button key={s} type="button" className={chip(status === s)} onClick={() => setStatus(s)}>
            {t(`order.statuses.${s}`)} · {counts[s] ?? 0}
          </button>
        ))}
      </div>
      <div className="mb-5 max-w-md">
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('admin.orderSearch')} type="search" />
      </div>
      {rows && !rows.length ? <p className="py-10 text-muted">{t('admin.noOrders')}</p> : null}
      <div className="overflow-x-auto border border-[rgba(176,162,141,0.16)]">
        <table className="ld-stack w-full min-w-[720px] text-[0.86rem]">
          <tbody>
            {(rows ?? []).map((o) => (
              <tr key={o.number} className="border-b border-[rgba(176,162,141,0.1)] hover:bg-copper/5">
                <td className="px-4 py-3"><Link to={`/admin/orders/${o.number}`} className="text-gold hover:underline" dir="ltr">{o.number}</Link></td>
                <td className="px-4 py-3 text-muted">{when(o.createdAt, lang)}</td>
                <td className="px-4 py-3">{o.customer.name}<span className="block text-[0.75rem] text-muted" dir="ltr">{o.customer.phone}</span></td>
                <td className="px-4 py-3 text-muted">{o.fulfilment === 'pickup' && o.showroom ? `${t('checkout.pickup')} · ${bi(SHOWROOMS[o.showroom].name).split(/ [—+] /).pop()}` : o.address?.city}
                  {o.deliveryArea === 'arranged' ? <span className="ms-2 bg-gold px-1.5 py-0.5 text-[0.65rem] text-ink">{t('admin.arranged')}</span> : null}
                  {o.installation ? ' · ✦' : ''}</td>
                <td className="px-4 py-3">{money(o.total)}</td>
                <td className="px-4 py-3"><Badge s={o.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

export function OrderDetail() {
  const { number = '' } = useParams();
  const { t, bi, money, lang, label } = useLang();
  const can = useCan();
  const [o, setO] = useState<OrderView | null>(null);
  const [next, setNext] = useState<OrderStatus>('new');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => {
    api<OrderView>(`/admin/orders/${encodeURIComponent(number)}`).then((r) => {
      setO(r);
      setNext(r.status);
    });
  }, [number]);
  if (!o) return <div className="h-64 animate-pulse bg-ink2" />;

  const save = async () => {
    setBusy(true);
    setErr('');
    try {
      const r = await api<OrderView>(`/admin/orders/${encodeURIComponent(number)}/status`, { method: 'PATCH', json: { status: next, note } });
      setO(r);
      setNote('');
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const wa = `https://wa.me/${o.customer.phone.replace('+', '')}`;

  return (
    <>
      <Link to="/admin/orders" className="text-[0.75rem] uppercase tracking-[0.16em] text-muted hover:text-cream"><span className="inline-block rtl:rotate-180">←</span> {t('admin.orders')}</Link>
      <PageTitle actions={<Badge s={o.status} />}>
        <span dir="ltr" className="font-sans text-[0.8em] font-light tracking-[0.08em]">{o.number}</span>
      </PageTitle>
      <p className="-mt-4 mb-6 text-[0.82rem] text-muted">{when(o.createdAt, lang)}</p>
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_340px]">
        <div className="flex flex-col gap-6">
          <Panel title={t('order.items')}>
            <ul>
              {o.lines.map((l) => (
                <li key={l.key ?? l.sku} className="flex items-center gap-4 border-b border-[rgba(176,162,141,0.1)] py-3">
                  <span className="h-14 w-12 shrink-0 overflow-hidden bg-ink">{l.image ? <img src={l.image} alt="" className="h-full w-full object-cover" /> : null}</span>
                  <span className="min-w-0 flex-1">
                    <Link to={`/shop/${l.slug}`} target="_blank" className="hover:text-gold">{bi(l.name)}</Link>
                    <span className="block text-[0.75rem] text-muted">
                      <span dir="ltr">{l.sku}</span>
                      {[bi(l.variant), l.color && label('color', l.color), l.finish && l.finish !== 'none' && label('finish', l.finish)].filter(Boolean).map((x) => ` · ${x}`)}
                    </span>
                    <Extras line={l} />
                  </span>
                  <span className="text-muted">{l.qty} × {money(l.unitPrice)}</span>
                  <span className="w-28 text-end">{money(l.lineTotal)}</span>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex flex-col items-end gap-1 text-[0.88rem]">
              <span>{t('cart.subtotal')}: {money(o.subtotal)}</span>
              {o.discount ? <span className="text-gold">{t('cart.discount')} ({o.discountLabel}{o.code ? ` · ${o.code}` : ''}): −{money(o.discount)}</span> : null}
              <span>{t('cart.totalExVat')}: {money(Math.round((o.total - o.vat) * 100) / 100)}</span>
              <span>{t('cart.vatLine')}: {money(o.vat)}</span>
              <span className="text-[1.15rem]">{t('cart.totalInclVat')}: {money(o.total)}</span>
              <span className="text-[0.75rem] text-muted">{t('order.paymentPending')}</span>
            </div>
          </Panel>
          {o.notes ? <Panel title={t('checkout.notes')}><p className="whitespace-pre-wrap text-[0.9rem] leading-[1.7]">{o.notes}</p></Panel> : null}
          <Panel title={t('admin.historyTitle')}>
            <ol className="flex flex-col gap-2 text-[0.85rem]">
              {(o.history ?? []).map((h, i) => (
                <li key={i} className="flex flex-wrap gap-x-3">
                  <span className="text-muted">{when(h.at, lang)}</span>
                  <span>{t(`order.statuses.${h.status}`)}</span>
                  {h.by ? <span className="text-muted">— {h.by}</span> : null}
                  {h.note ? <span className="w-full text-sand">“{h.note}”</span> : null}
                </li>
              ))}
            </ol>
          </Panel>
        </div>
        <div className="flex flex-col gap-6">
          <Panel title={t('admin.customer')}>
            <p className="text-[1rem]">{o.customer.name}</p>
            <p className="text-[0.88rem] text-sand" dir="ltr">{o.customer.phone}</p>
            {o.customer.email ? <p className="text-[0.85rem] text-muted" dir="ltr">{o.customer.email}</p> : null}
            <div className="mt-3 flex gap-2">
              <a href={`tel:${o.customer.phone}`}><Button tone="ghost">{t('admin.call')}</Button></a>
              <a href={wa} target="_blank" rel="noopener"><Button tone="ghost">{t('admin.whatsapp')}</Button></a>
            </div>
            <div className="mt-5 border-t border-[rgba(176,162,141,0.14)] pt-4 text-[0.88rem] leading-[1.7]">
              {o.fulfilment === 'pickup' && o.showroom ? (
                <>
                  <p>{t('checkout.pickup')}</p>
                  <p className="text-sand">{bi(SHOWROOMS[o.showroom].name)}</p>
                  <p className="text-muted">{bi(SHOWROOMS[o.showroom].address)}</p>
                </>
              ) : (
                <>
                  <p>{t('checkout.delivery')}</p>
                  <p className="text-sand">{[o.address?.street, o.address?.building, o.address?.district, o.address?.city].filter(Boolean).join('، ')}</p>
                  {o.address?.shortAddress ? <p className="text-muted" dir="ltr">{o.address.shortAddress}</p> : null}
                  {o.deliveryArea === 'arranged' ? <p className="mt-1 inline-block bg-gold px-2 py-0.5 text-[0.72rem] uppercase tracking-[0.1em] text-ink">{t('admin.arranged')}</p> : null}
                  {o.address?.mapUrl ? <a href={o.address.mapUrl} target="_blank" rel="noopener noreferrer" className="text-gold underline">{t('admin.openMap')}</a> : null}
                </>
              )}
              {o.installation ? <p className="mt-2 text-gold">✦ {t('order.installYes')}</p> : null}
              {o.servedBy ? <p className="mt-2 text-muted">{t('admin.branch')}: <span className="text-cream">{bi(SHOWROOMS[o.servedBy].name)}</span></p> : null}
            </div>
          </Panel>
          {can('orders:write') ? (
            <Panel title={t('admin.changeStatus')}>
              <div className="flex flex-col gap-3">
                <Select value={next} onChange={(e) => setNext(e.target.value as OrderStatus)} disabled={o.status === 'cancelled'}>
                  {ORDER_STATUSES.map((s) => <option key={s} value={s}>{t(`order.statuses.${s}`)}</option>)}
                </Select>
                <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('admin.note')} />
                {err ? <p className="text-[0.8rem] text-[#e08b77]">{err}</p> : null}
                <Button onClick={() => void save()} disabled={busy || o.status === 'cancelled' || (next === o.status && !note)}>{t('admin.update')}</Button>
              </div>
            </Panel>
          ) : null}
        </div>
      </div>
    </>
  );
}
export { Badge as StatusBadge };
