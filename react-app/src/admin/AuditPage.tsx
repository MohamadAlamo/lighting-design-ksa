import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLang } from '@/i18n';
import { api } from '@/shop/api';
import { Input, PageTitle, Select } from './ui';
import { DateInput } from './Pickers';

interface Entry { _id: string; at: string; action: string; entity?: string; entityId?: string; summary: string; actor?: { id?: string; name: string; role: string } }
interface Actor { id: string; name: string; role: string }

const GROUPS = ['', 'products', 'prices', 'codes', 'orders', 'overtime', 'team'] as const;
/** Colour of each kind of entry (a dot beside the sentence; the words carry the meaning). */
const DOT: Record<string, string> = {
  product: '#d2ab6e', price: '#e8c98f', discount: '#b3784a', order: '#7fa7c9', overtime: '#9bbf8a', user: '#c79bd1', worker: '#c79bd1', design: '#e8c98f', site: '#e8c98f',
};
const saudiDay = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });

export default function AuditPage() {
  const { t, lang } = useLang();
  const [rows, setRows] = useState<Entry[] | null>(null);
  const [more, setMore] = useState(false);
  const [actors, setActors] = useState<Actor[]>([]);
  const [group, setGroup] = useState<(typeof GROUPS)[number]>('');
  const [actor, setActor] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [q, setQ] = useState('');
  const loc = lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB';

  const query = (before?: string) =>
    new URLSearchParams(Object.entries({ group, actor, from, to, q, before: before ?? '' }).filter(([, v]) => v)).toString();
  useEffect(() => {
    const id = window.setTimeout(() => {
      void api<{ items: Entry[]; more: boolean; actors: Actor[] }>(`/admin/audit?${query()}`).then((r) => {
        setRows(r.items);
        setMore(r.more);
        setActors(r.actors);
      });
    }, 250);
    return () => window.clearTimeout(id);
  }, [group, actor, from, to, q]); // eslint-disable-line react-hooks/exhaustive-deps
  const loadMore = async () => {
    if (!rows?.length) return;
    const r = await api<{ items: Entry[]; more: boolean }>(`/admin/audit?${query(rows[rows.length - 1].at)}`);
    setRows([...rows, ...r.items]);
    setMore(r.more);
  };
  const filtered = !!(group || actor || from || to || q);
  const clear = () => { setGroup(''); setActor(''); setFrom(''); setTo(''); setQ(''); };

  // a readable sentence for each kind of entry; unknown ones show their code
  const sentence = (a: string) => {
    const k = `admin.act.${a.replace('.', '_')}`;
    const v = t(k);
    return v === k ? a : v;
  };
  const linkOf = (e: Entry) =>
    e.entity === 'product' && e.entityId && e.action !== 'product.delete' ? `/admin/products/${e.entityId}`
    : e.entity === 'order' && e.entityId ? `/admin/orders/${e.entityId}`
    : e.entity === 'admin' ? '/admin/users'
    : e.entity === 'design' ? '/admin/designs'
    : e.entity === 'site' ? '/admin/website'
    : e.entity === 'discount' ? '/admin/discounts'
    : e.entity === 'overtime' || e.entity === 'worker' || e.entity === 'setting' ? '/admin/overtime'
    : null;
  const dayTitle = (d: string) => {
    const today = saudiDay(new Date().toISOString());
    const yesterday = saudiDay(new Date(Date.now() - 864e5).toISOString());
    if (d === today) return t('admin.today');
    if (d === yesterday) return t('admin.yesterday');
    return new Date(`${d}T12:00:00`).toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  };
  const time = (iso: string) => new Date(iso).toLocaleTimeString(loc, { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Riyadh' });

  // group the entries by Saudi day
  const days: { day: string; items: Entry[] }[] = [];
  for (const e of rows ?? []) {
    const d = saudiDay(e.at);
    if (days[days.length - 1]?.day !== d) days.push({ day: d, items: [] });
    days[days.length - 1].items.push(e);
  }
  const chip = (on: boolean) =>
    `whitespace-nowrap rounded-full border px-3.5 py-1.5 text-[0.8rem] transition-colors ${on ? 'border-gold bg-copper/20 text-cream' : 'border-[rgba(176,162,141,0.28)] text-muted hover:text-cream'}`;

  return (
    <>
      <PageTitle>{t('admin.audit')}</PageTitle>
      <p className="-mt-3 mb-5 text-[0.85rem] text-muted">{t('admin.auditLead')}</p>

      <div className="mb-3 flex gap-2 overflow-x-auto pb-1">
        {GROUPS.map((g) => (
          <button key={g || 'all'} type="button" className={chip(group === g)} onClick={() => setGroup(g)}>{t(`admin.auditGroup.${g || 'all'}`)}</button>
        ))}
      </div>
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.2fr_1fr_0.8fr_0.8fr_auto]">
        <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('admin.auditSearch')} />
        <Select value={actor} onChange={(e) => setActor(e.target.value)} aria-label={t('admin.auditPerson')}>
          <option value="">{t('admin.auditEveryone')}</option>
          {actors.map((a) => <option key={a.id} value={a.id}>{a.name} · {t(`admin.roles.${a.role}`)}</option>)}
        </Select>
        <label className="flex items-center gap-2 text-[0.8rem] text-muted"><span className="shrink-0">{t('admin.from')}</span><div className="w-[12rem]"><DateInput value={from} max={to || undefined} onChange={setFrom} /></div></label>
        <label className="flex items-center gap-2 text-[0.8rem] text-muted"><span className="shrink-0">{t('admin.to')}</span><div className="w-[12rem]"><DateInput value={to} min={from || undefined} onChange={setTo} /></div></label>
        {filtered ? <button type="button" onClick={clear} className="text-[0.8rem] text-gold hover:underline">{t('admin.clearFilters')}</button> : <span />}
      </div>

      {rows === null ? <div className="h-64 animate-pulse rounded-[20px] bg-ink2" /> : null}
      {rows && !rows.length ? <p className="rounded-[20px] border border-[rgba(176,162,141,0.16)] py-12 text-center text-muted">{filtered ? t('admin.auditNoMatch') : t('admin.auditEmpty')}</p> : null}

      <div className="flex flex-col gap-6">
        {days.map(({ day, items }) => (
          <section key={day}>
            <h2 className="mb-2 flex items-center gap-3 text-[0.85rem] text-muted">
              <span className="text-cream">{dayTitle(day)}</span>
              <span className="h-px flex-1 bg-[rgba(176,162,141,0.16)]" />
              <span>{t('admin.auditCount', { count: items.length })}</span>
            </h2>
            <ul className="overflow-hidden rounded-[18px] border border-[rgba(176,162,141,0.14)]">
              {items.map((e) => {
                const href = linkOf(e);
                const kind = e.action.split('.')[0];
                return (
                  <li key={e._id} className="flex items-start gap-3 border-t border-[rgba(176,162,141,0.08)] bg-ink2/40 px-4 py-3 first:border-t-0">
                    <span className="mt-2 h-2 w-2 shrink-0 rounded-full" style={{ background: DOT[kind] ?? '#b0a28d' }} aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <p className="text-[0.9rem] leading-relaxed">
                        <span className="text-cream">{e.actor?.name ?? t('admin.system')}</span>
                        {e.actor?.role ? <span className="text-[0.75rem] text-muted"> ({t(`admin.roles.${e.actor.role}`)})</span> : null}{' '}
                        <span className="text-sand">{sentence(e.action)}</span>
                      </p>
                      <p className="mt-0.5 truncate text-[0.8rem] text-muted" dir="ltr" title={e.summary}><bdi>{e.summary.replace(/\u20C1/g, "\uE000")}</bdi></p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span className="text-[0.78rem] text-muted">{time(e.at)}</span>
                      {href ? <Link to={href} className="text-[0.76rem] text-gold hover:underline">{t('admin.open')}</Link> : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
      {more ? (
        <div className="mt-6 text-center">
          <button type="button" onClick={() => void loadMore()} className="rounded-full border border-[rgba(176,162,141,0.3)] px-5 py-2 text-[0.85rem] text-muted hover:text-cream">{t('admin.showMore')}</button>
        </div>
      ) : null}
    </>
  );
}
