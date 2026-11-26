import { useEffect, useState } from 'react';
import { useLang } from '@/i18n';
import { api } from '@/shop/api';
import { PageTitle } from './ui';

interface Entry { _id: string; at: string; action: string; summary: string; actor?: { name: string; role: string } }

export default function AuditPage() {
  const { t, lang } = useLang();
  const [rows, setRows] = useState<Entry[]>([]);
  useEffect(() => {
    void api<{ items: Entry[] }>('/admin/audit').then((r) => setRows(r.items));
  }, []);
  const fmt = (s: string) => new Date(s).toLocaleString(lang === 'ar' ? 'ar-SA-u-nu-latn' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' });

  return (
    <>
      <PageTitle>{t('admin.audit')}</PageTitle>
      <div className="overflow-x-auto border border-[rgba(176,162,141,0.16)]">
        <table className="w-full min-w-[640px] text-[0.85rem]">
          <thead>
            <tr className="border-b border-[rgba(176,162,141,0.16)] text-start text-[0.7rem] uppercase tracking-[0.16em] text-muted">
              <th className="p-3 text-start font-normal">{t('admin.when')}</th>
              <th className="p-3 text-start font-normal">{t('admin.who')}</th>
              <th className="p-3 text-start font-normal">{t('admin.what')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r._id} className="border-b border-[rgba(176,162,141,0.1)]">
                <td className="whitespace-nowrap p-3 text-muted">{fmt(r.at)}</td>
                <td className="p-3 text-cream">{r.actor?.name ?? '—'}</td>
                <td className="p-3">
                  <span className={`me-2 text-[0.7rem] uppercase tracking-[0.12em] ${r.action.startsWith('price') ? 'text-gold' : 'text-copper'}`} dir="ltr">{r.action}</span>
                  <span className="text-sand" dir="ltr">{r.summary}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
