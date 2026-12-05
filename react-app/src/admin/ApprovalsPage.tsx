import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useLang } from '@/i18n';
import { api, type StoreProduct } from '@/shop/api';
import { Button, Input, PageTitle, Panel } from './ui';

type Row = StoreProduct & {
  _id: string;
  review?: { submittedBy?: string; submittedAt?: string };
  pendingChanges?: StoreProduct | null;
};

/** Field-by-field differences between the live product and the submitted version. */
type Sale = { percent?: number | null; endsAt?: string | Date | null } | null | undefined;
type T = (k: string, o?: Record<string, unknown>) => string;

/** Field-by-field differences between the live product and the submitted version. Every field the editor can change is listed. */
function diffs(live: StoreProduct, next: StoreProduct, t: T, label: (g: 'type' | 'color' | 'finish' | 'material', k?: string | null) => string, money: (n: number) => string, lang: string) {
  const out: { field: string; from: ReactNode; to: ReactNode; warn?: boolean }[] = [];
  // compare without database ids and empty values, so only real changes show
  const norm = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(norm);
    if (v && typeof v === 'object' && !(v instanceof Date)) {
      return Object.fromEntries(Object.entries(v).filter(([k, x]) => k !== '_id' && x !== undefined && x !== null && x !== '').sort(([a], [b]) => a.localeCompare(b)).map(([k, x]) => [k, norm(x)]));
    }
    return v;
  };
  const same = (a: unknown, b: unknown) => JSON.stringify(norm(a) ?? null) === JSON.stringify(norm(b) ?? null);
  const add = (field: string, a: unknown, b: unknown, show: (v: unknown) => ReactNode = (v) => String(v ?? '—'), warn = false) => {
    if (!same(a, b)) out.push({ field, from: show(a), to: show(b), warn });
  };
  const yesNo = (v: unknown) => (v ? t('admin.yes') : t('admin.no'));
  const day = (d: string | Date) => new Date(d).toLocaleDateString(lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Riyadh' });
  const sale = (v: unknown) => {
    const d = v as Sale;
    if (!d || !(Number(d.percent) > 0)) return t('admin.noSale');
    return d.endsAt ? t('admin.saleWithEnd', { pct: d.percent, date: day(d.endsAt) }) : t('admin.saleNoEndPct', { pct: d.percent });
  };
  const liveSale = (live as { discount?: Sale }).discount;
  const nextSale = (next as { discount?: Sale }).discount;
  const saleKey = (d: Sale) => (d && Number(d.percent) > 0 ? { p: Number(d.percent), e: d.endsAt ? new Date(d.endsAt).toISOString() : null } : null);
  add(t('admin.sale'), saleKey(liveSale), saleKey(nextSale), () => null, Number(nextSale?.percent) >= 50);
  if (out.length) out[out.length - 1] = { ...out[out.length - 1], from: sale(liveSale), to: sale(nextSale) };
  add(t('admin.nameAr'), live.name.ar, next.name.ar);
  add(t('admin.nameEn'), live.name.en, next.name.en);
  add(t('admin.descAr'), live.description?.ar, next.description?.ar);
  add(t('admin.descEn'), live.description?.en, next.description?.en);
  add(t('admin.sku'), live.sku, next.sku);
  add(t('admin.slug'), live.slug, next.slug);
  add(t('admin.type'), live.type, next.type, (v) => label('type', v as string));
  add(t('admin.featured'), live.featured, next.featured, yesNo);
  add(t('admin.needsInstallation'), live.needsInstallation, next.needsInstallation, yesNo);
  add(t('admin.stockMode'), live.stockMode, next.stockMode, (v) => t(v === 'manual' ? 'admin.stockManual' : v === 'qoyod' ? 'admin.stockQoyod' : 'admin.stockOnOrder'));
  add(t('admin.priceSource'), live.priceSource, next.priceSource, (v) => t(v === 'qoyod' ? 'admin.priceQoyod' : 'admin.priceManual'));
  add(t('admin.materials'), live.materials, next.materials, (v) => ((v as string[]) ?? []).map((m) => label('material', m)).join('، '));
  add(t('admin.images'), live.images, next.images, (v) => <span className="flex flex-wrap gap-1">{((v as string[]) ?? []).map((src) => <img key={src} src={src} alt="" className="h-10 w-10 object-cover" />)}</span>);
  add(t('admin.addonBulbs'), live.addons?.bulbs, next.addons?.bulbs, (v) => ((v as { enabled?: boolean; price?: number })?.enabled ? money((v as { price: number }).price) : '—'));
  add(t('admin.addonDimmer'), live.addons?.dimmer, next.addons?.dimmer, (v) => ((v as { enabled?: boolean; price?: number })?.enabled ? money((v as { price: number }).price) : '—'));
  const skus = [...new Set([...live.variants.map((v) => v.sku), ...next.variants.map((v) => v.sku)])];
  for (const sku of skus) {
    const a = live.variants.find((v) => v.sku === sku);
    const b = next.variants.find((v) => v.sku === sku);
    if (!a || !b) {
      add(`${t('admin.variants')} ${sku}`, a ? '✓' : '—', b ? '✓' : '—');
      continue;
    }
    add(`${sku} · ${t('admin.variantName')}`, a.name, b.name, (v) => [(v as { ar?: string })?.ar, (v as { en?: string })?.en].filter(Boolean).join(' / ') || '—');
    add(`${sku} · ${t('admin.price')}`, a.price, b.price, (v) => (v ? money(v as number) : '—'));
    add(`${sku} · ${t('admin.stock')}`, a.stock, b.stock);
    add(`${sku} · ${t('admin.color')}`, a.color, b.color, (v) => label('color', v as string) || '—');
    add(`${sku} · ${t('admin.finish')}`, a.finish, b.finish, (v) => label('finish', v as string) || '—');
    add(`${sku} · ${t('admin.dims')}`, a.dims, b.dims, (v) => JSON.stringify(v ?? {}).replace(/[{}"]/g, '').replace(/,/g, ' · '));
    add(`${sku} · ${t('admin.bulb')}`, a.bulb, b.bulb, (v) => JSON.stringify(v ?? {}).replace(/[{}"]/g, '').replace(/,/g, ' · '));
    add(`${sku} · ${t('admin.images')}`, a.images, b.images, (v) => <span className="flex flex-wrap gap-1">{((v as string[]) ?? []).map((src) => <img key={src} src={src} alt="" className="h-10 w-10 rounded object-cover" />)}</span>);
  }
  // safety net: anything else that differs is still named, so nothing changes unseen
  if (!out.length && !same({ ...live, review: 0, pendingChanges: 0, published: 0, createdAt: 0, updatedAt: 0, __v: 0 }, { ...next, review: 0, pendingChanges: 0, published: 0, createdAt: 0, updatedAt: 0, __v: 0 })) {
    out.push({ field: t('admin.otherChanges'), from: '—', to: t('admin.openToSee') });
  }
  return out;
}

export default function ApprovalsPage() {
  const { t, bi, label, money, lang } = useLang();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const load = () => api<{ items: Row[] }>('/admin/approvals').then((r) => setRows(r.items));
  useEffect(() => {
    void load();
  }, []);

  const act = async (row: Row, kind: 'approve' | 'reject') => {
    setBusy(row._id);
    setMsg('');
    try {
      await api(`/admin/products/${row._id}/${kind}`, { method: 'POST', json: { note: notes[row._id] ?? '' } });
      setRows((rs) => rs?.filter((r) => r._id !== row._id) ?? null);
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy('');
    }
  };

  return (
    <>
      <PageTitle>{t('admin.approvals')}</PageTitle>
      <p className="-mt-3 mb-6 text-[0.85rem] text-muted">{t('admin.approvalsLead')}</p>
      {msg ? <p className="mb-4 text-[0.85rem] text-[#e08b77]">{msg}</p> : null}
      {rows && !rows.length ? <p className="py-10 text-muted">{t('admin.noApprovals')}</p> : null}
      <div className="flex flex-col gap-6">
        {(rows ?? []).map((r) => {
          const next = r.pendingChanges ?? null;
          const shown = next ?? r;
          const changes = next ? diffs(r, next, t as T, label, money, lang) : [];
          const cover = shown.images[0] ?? shown.variants[0]?.images?.[0];
          return (
            <Panel key={r._id}>
              <div className="flex flex-wrap items-start gap-4">
                <div className="h-20 w-20 shrink-0 bg-ink2 bg-cover bg-center" style={cover ? { backgroundImage: `url('${cover}')` } : undefined} />
                <div className="min-w-0 flex-1">
                  <span className={`inline-block px-2 py-0.5 text-[0.68rem] uppercase tracking-[0.1em] ${next ? 'bg-copper/30 text-cream' : 'bg-gold text-ink'}`}>
                    {next ? t('admin.changeToLive') : t('admin.newProductBadge')}
                  </span>
                  <Link to={`/admin/products/${r._id}`} className="mt-1 block font-display text-[1.4rem] hover:text-gold">{bi(shown.name)}</Link>
                  <p className="text-[0.78rem] text-muted">
                    <bdi dir="ltr">{shown.sku}</bdi> · <bdi>{t('admin.submittedBy', { name: r.review?.submittedBy ?? '—' })}</bdi>
                    {r.review?.submittedAt ? <> · <bdi>{new Date(r.review.submittedAt).toLocaleString(lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit' })}</bdi></> : null}
                  </p>
                  {!next ? (
                    <p className="mt-2 text-[0.85rem] text-sand">
                      {label('type', shown.type)} · {shown.variants.length} × {shown.variants.map((v) => (v.price ? money(v.price) : t('product.onRequest'))).join(' / ')}
                    </p>
                  ) : null}
                </div>
              </div>
              {changes.length ? (
                <table className="mt-4 w-full text-[0.82rem]">
                  <thead>
                    <tr className="text-start text-[0.7rem] uppercase tracking-[0.12em] text-muted">
                      <th className="p-2 text-start font-normal">{t('admin.field')}</th>
                      <th className="p-2 text-start font-normal">{t('admin.liveValue')}</th>
                      <th className="p-2 text-start font-normal">{t('admin.newValue')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {changes.map((c, i) => (
                      <tr key={i} className={`border-t border-[rgba(176,162,141,0.1)] align-top ${c.warn ? 'bg-[rgba(224,139,119,0.08)]' : ''}`}>
                        <td className="p-2 text-muted">
                          <span className="flex flex-wrap items-center gap-2">
                            <span>{c.field}</span>
                            {c.warn ? <span className="whitespace-nowrap rounded-full bg-[rgba(224,139,119,0.18)] px-2.5 py-0.5 text-[0.7rem] leading-5 text-[#e8a594]">{t('admin.bigSale')}</span> : null}
                          </span>
                        </td>
                        <td className="p-2 text-[#e8a594] line-through decoration-[#c0614d]/50">{c.from}</td>
                        <td className="p-2 text-cream">{c.to}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : next ? <p className="mt-3 text-[0.82rem] text-muted">{t('admin.noVisibleChanges')}</p> : null}
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <Button onClick={() => void act(r, 'approve')} disabled={busy === r._id}>{next ? t('admin.approveChanges') : t('admin.approvePublish')}</Button>
                <Input className="max-w-sm" placeholder={t('admin.rejectNote')} value={notes[r._id] ?? ''} onChange={(e) => setNotes({ ...notes, [r._id]: e.target.value })} />
                <Button tone="danger" onClick={() => void act(r, 'reject')} disabled={busy === r._id}>{t('admin.reject')}</Button>
              </div>
            </Panel>
          );
        })}
      </div>
    </>
  );
}
