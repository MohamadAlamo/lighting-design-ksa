import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLang } from '@/i18n';
import { api, type StoreProduct } from '@/shop/api';
import { Button, Input, PageTitle, Toggle, useCan } from './ui';

type Row = StoreProduct & { _id: string; review?: { status?: string | null } };

export default function ProductsPage() {
  const { t, bi, label, money } = useLang();
  const can = useCan();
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
      {syncMsg ? <p className="mb-4 text-[0.85rem] text-gold">{syncMsg}</p> : null}
      <div className="mb-5 max-w-md">
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('admin.search')} type="search" />
      </div>
      <div className="overflow-x-auto border border-[rgba(176,162,141,0.16)]">
        <table className="w-full min-w-[720px] text-[0.86rem]">
          <tbody>
            {(rows ?? []).map((r) => {
              const prices = r.variants.map((v) => v.price).filter((x) => x > 0);
              const lo = prices.length ? Math.min(...prices) : 0, hi = prices.length ? Math.max(...prices) : 0;
              const cover = r.images[0] ?? r.variants[0]?.images[0];
              return (
                <tr key={r._id} className="border-b border-[rgba(176,162,141,0.1)] hover:bg-copper/[0.05]">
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
                  <td className="whitespace-nowrap p-3 text-gold">{!lo ? <span className="text-muted">{t('product.onRequest')}</span> : lo === hi ? money(lo) : `${money(lo)} – ${money(hi)}`}</td>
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
