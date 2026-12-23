import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { liveSalePercent, salePrice } from '@schemas';
import { useLang } from '@/i18n';
import { api, type StoreProduct } from '@/shop/api';
import { Button, Input, PageTitle, Toggle, useCan } from './ui';

type Row = StoreProduct & { _id: string; review?: { status?: string | null }; discount?: { percent?: number; endsAt?: string | null } };

export default function ProductsPage() {
  const { t, bi, label, money, lang } = useLang();
  const can = useCan();
  const location = useLocation();
  const navigate = useNavigate();
  const [flash, setFlash] = useState((location.state as { flash?: string; savedId?: string } | null) ?? null);
  // the "saved" note and the highlight go away after 5 seconds (and don't come back on refresh)
  useEffect(() => {
    if (!flash) return;
    navigate('.', { replace: true, state: null });
    const id = window.setTimeout(() => setFlash(null), 5000);
    return () => window.clearTimeout(id);
  }, [flash, navigate]);
  const [onSaleOnly, setOnSaleOnly] = useState(false);
  const endDay = (iso: string) => new Date(iso).toLocaleDateString(lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB', { day: 'numeric', month: 'short', timeZone: 'Asia/Riyadh' });
  const [rows, setRows] = useState<Row[] | null>(null);
  const [q, setQ] = useState('');
  const [syncMsg, setSyncMsg] = useState('');
  const [syncing, setSyncing] = useState(false);
  const sync = async () => {
    setSyncing(true);
    setSyncMsg('');
    try {
      const r = await api<{ items: number; priceChanges: number; stockChanges: number; missing: string[] }>('/admin/qoyod/sync', { method: 'POST' });
      setSyncMsg(t('admin.syncDone', { items: r.items, prices: r.priceChanges, stock: r.stockChanges, missing: r.missing.length }));
      void load(q);
    } catch (e) {
      setSyncMsg((e as Error).message);
    } finally {
      setSyncing(false);
    }
  };

  const load = (query = '') => api<{ items: Row[] }>(`/admin/products?q=${encodeURIComponent(query)}`).then((r) => setRows(r.items));
  useEffect(() => {
    const id = window.setTimeout(() => void load(q), 250);
    return () => window.clearTimeout(id);
  }, [q]);

  const publish = async (row: Row, published: boolean) => {
    setRows((rs) => rs?.map((r) => (r._id === row._id ? { ...r, published } : r)) ?? null);
    await api(`/admin/products/${row._id}/publish`, { method: 'PATCH', json: { published } }).catch(() => load(q));
  };

  return (
    <>
      <PageTitle
        actions={
          <div className="flex flex-wrap gap-3">
            <a href="/api/admin/products/export" download className="ld-btn ld-btn-sm border border-[rgba(210,171,110,0.45)] px-5 text-[0.74rem] uppercase tracking-[0.16em] text-cream hover:bg-copper/15">{t('admin.export')}</a>
            {can('prices:write') ? <Button tone="ghost" disabled={syncing} onClick={() => void sync()}>{syncing ? t('admin.syncing') : t('admin.syncQoyod')}</Button> : null}
            {can('products:write') ? <Link to="/admin/products/new"><Button>{t('admin.newProduct')}</Button></Link> : null}
          </div>
        }
      >
        {t('admin.products')}
      </PageTitle>
      {flash?.flash ? <p role="status" className="mb-4 rounded-2xl border border-[rgba(210,171,110,0.3)] bg-[rgba(179,120,74,0.07)] px-4 py-3 text-[0.86rem] text-cream">{flash.flash}</p> : null}
      {syncMsg ? <p className="mb-4 text-[0.85rem] text-gold">{syncMsg}</p> : null}
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div className="w-full max-w-md">
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('admin.search')} type="search" />
        </div>
        {(() => {
          const n = (rows ?? []).filter((r) => liveSalePercent(r.discount) > 0).length;
          return (
            <button type="button" onClick={() => setOnSaleOnly(!onSaleOnly)} aria-pressed={onSaleOnly}
              className={`rounded-full border px-4 py-2 text-[0.8rem] transition-colors ${onSaleOnly ? 'border-gold bg-copper/20 text-cream' : 'border-[rgba(176,162,141,0.28)] text-muted hover:text-cream'}`}>
              {t('admin.onSaleFilter', { count: n })}
            </button>
          );
        })()}
      </div>
      <div className="overflow-x-auto border border-[rgba(176,162,141,0.16)]">
        <table className="ld-stack w-full min-w-[720px] text-[0.86rem]">
          <tbody>
            {(rows ?? []).filter((r) => !onSaleOnly || liveSalePercent(r.discount) > 0).map((r) => {
              const prices = r.variants.map((v) => v.price).filter((x) => x > 0);
              const lo = prices.length ? Math.min(...prices) : 0, hi = prices.length ? Math.max(...prices) : 0;
              const pct = lo ? liveSalePercent(r.discount) : 0;
              const endedSale = !pct && Number(r.discount?.percent) > 0; // set, but its end date has passed
              const range = (a: number, b: number) => (a === b ? money(a) : `${money(a)} – ${money(b)}`);
              const cover = r.images[0] ?? r.variants[0]?.images[0];
              return (
                <tr key={r._id} className={`border-b border-[rgba(176,162,141,0.1)] hover:bg-copper/[0.05] ${flash?.savedId === r._id ? 'bg-copper/[0.08]' : ''}`}>
                  <td className="w-[72px] p-3">
                    <div className="h-14 w-14 bg-ink2 bg-cover bg-center" style={cover ? { backgroundImage: `url('${cover}')` } : undefined} />
                  </td>
                  <td className="p-3">
                    <Link to={`/admin/products/${r._id}`} className="block font-display text-[1.15rem] leading-tight text-cream hover:text-gold">{bi(r.name)}</Link>
                    <span className="text-[0.75rem] text-muted" dir="ltr">{r.sku}</span>
                    {r.review?.status === 'pending' ? <span className="ms-2 bg-gold px-1.5 py-0.5 text-[0.65rem] text-ink">{t('admin.pendingBadge')}</span> : null}
                    {r.review?.status === 'rejected' ? <span className="ms-2 rounded-full border border-[#c0614d]/60 px-2 py-0.5 text-[0.65rem] text-[#e08b77]">{t('admin.rejectedBadge')}</span> : null}
                  </td>
                  <td className="p-3 text-muted">{label('type', r.type)}</td>
                  <td className="p-3 text-muted">{t('admin.variants', { count: r.variants.length })}</td>
                  <td className="whitespace-nowrap p-3 text-gold">
                    {!lo ? <span className="text-muted">{t('product.onRequest')}</span> : pct ? (
                      <>
                        <span className="flex items-center gap-2">{range(salePrice(lo, pct), salePrice(hi, pct))}<span className="ld-sale">−{pct}%</span></span>
                        <s className="block text-[0.75rem] text-muted">{range(lo, hi)}</s>
                        <span className="block text-[0.72rem] text-muted">{r.discount?.endsAt ? t('admin.saleUntil', { date: endDay(r.discount.endsAt) }) : t('admin.saleNoEnd')}</span>
                      </>
                    ) : (
                      <>
                        {range(lo, hi)}
                        {endedSale ? <span className="block text-[0.72rem] text-muted">{t('admin.saleEndedOn', { pct: r.discount?.percent })}</span> : null}
                      </>
                    )}
                  </td>
                  <td className="p-3">
                    <Toggle
                      checked={r.published}
                      disabled={!can('products:publish')}
                      onChange={(v) => void publish(r, v)}
                      label={r.published ? t('admin.published') : t('admin.draft')}
                    />
                  </td>
                </tr>
              );
            })}
            {rows === null ? (
              <tr><td className="p-8 text-center text-muted">…</td></tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </>
  );
}
