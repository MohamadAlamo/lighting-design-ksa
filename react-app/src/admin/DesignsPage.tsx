import { useCallback, useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react';
import i18n from 'i18next';
import { MAX_DESIGN_MB, type ClientDesignView } from '@schemas';
import { useLang } from '@/i18n';
import { api, ApiError } from '@/shop/api';
import { Button, Field, Input, PageTitle, Panel, Select, Toggle } from './ui';

/** Sends a form with a file and reports how much has gone up (fetch cannot do that). */
function send<T>(path: string, form: FormData, onProgress: (pct: number) => void): Promise<T> {
  return new Promise((ok, fail) => {
    const x = new XMLHttpRequest();
    x.open('POST', `/api${path}`);
    x.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    x.onerror = () => fail(new ApiError(0, 'other'));
    x.onload = () => {
      let data: Record<string, unknown> = {};
      try { data = JSON.parse(x.responseText); } catch { /* an nginx error page */ }
      if (x.status >= 200 && x.status < 300) ok(data as T);
      else fail(new ApiError(x.status, x.status === 413 ? 'too_big' : String(data.error ?? 'other'), data.issues));
    };
    x.send(form);
  });
}

const linkOf = (d: ClientDesignView) => `${window.location.origin}/d/${d.token}`;

function useErrors() {
  const { t } = useLang();
  return (e: unknown) => {
    const err = e as ApiError;
    const fields = (err.issues as { fieldErrors?: Record<string, string[]> } | undefined)?.fieldErrors;
    if (fields?.name) return t('designs.err.name');
    if (fields?.phone) return t('designs.err.phone');
    if (err.message === 'site_needs') return t('designs.siteNeeds');
    return ['bad_file', 'too_big', 'bad_photo'].includes(err.message) ? t(`designs.err.${err.message}`, { n: MAX_DESIGN_MB }) : t('designs.err.other');
  };
}

function LangSelect({ value, onChange }: { value: string; onChange: (v: 'ar' | 'en') => void }) {
  const { t } = useLang();
  return (
    <Field label={t('designs.lang')}>
      <Select value={value} onChange={(e) => onChange(e.target.value as 'ar' | 'en')}>
        <option value="ar">{t('designs.langAr')}</option>
        <option value="en">{t('designs.langEn')}</option>
      </Select>
    </Field>
  );
}

function NewDesign({ onDone, onCancel }: { onDone: (d: ClientDesignView) => void; onCancel: () => void }) {
  const { t } = useLang();
  const say = useErrors();
  const pick = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [f, setF] = useState({ name: '', client: '', phone: '', lang: 'ar' as 'ar' | 'en' });
  const [over, setOver] = useState(false);
  const [pct, setPct] = useState<number | null>(null);
  const [error, setError] = useState('');

  const take = (x?: File | null) => {
    if (!x) return;
    if (!/\.html?$/i.test(x.name)) return setError(t('designs.err.bad_file'));
    if (x.size > MAX_DESIGN_MB * 1048576) return setError(t('designs.err.too_big', { n: MAX_DESIGN_MB }));
    setError('');
    setFile(x);
  };
  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    take(e.dataTransfer.files[0]);
  };
  const submit = async () => {
    if (!file) return setError(t('designs.err.bad_file'));
    if (f.name.trim().length < 2) return setError(t('designs.err.name'));
    setError('');
    setPct(0);
    const form = new FormData();
    Object.entries(f).forEach(([k, v]) => form.append(k, v));
    form.append('file', file);
    try {
      onDone((await send<{ design: ClientDesignView }>('/admin/designs', form, setPct)).design);
    } catch (e) {
      setError(say(e));
      setPct(null);
    }
  };
  return (
    <Panel title={t('designs.add')}>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <div
          onDragOver={(e) => { e.preventDefault(); setOver(true); }}
          onDragLeave={() => setOver(false)}
          onDrop={drop}
          className={`flex min-h-[190px] flex-col items-center justify-center gap-3 rounded-2xl border-[1.5px] border-dashed p-5 text-center transition-colors ${over ? 'border-gold bg-gold/10' : 'border-[rgba(210,171,110,0.45)]'}`}
        >
          <span className="max-w-full break-words text-[0.98rem] text-cream" dir="auto">{file ? file.name : t('designs.drop')}</span>
          <input ref={pick} type="file" accept=".html,.htm,text/html" className="hidden" aria-label={t('designs.file')} onChange={(e) => { take(e.target.files?.[0]); e.target.value = ''; }} />
          <Button tone="ghost" onClick={() => pick.current?.click()} disabled={pct !== null}>{file ? t('designs.chosen') : t('designs.choose')}</Button>
          <span className="text-[0.8rem] text-muted">{t('designs.max', { n: MAX_DESIGN_MB })}</span>
        </div>
        <div className="grid content-start gap-4 sm:grid-cols-2">
          <Field label={t('designs.name')} hint={t('designs.nameHint')}><Input value={f.name} maxLength={80} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
          <Field label={t('designs.client')} hint={t('designs.clientHint')}><Input value={f.client} maxLength={80} onChange={(e) => setF({ ...f, client: e.target.value })} /></Field>
          <Field label={t('designs.phone')} hint={t('designs.clientHint')}><Input dir="ltr" inputMode="tel" placeholder="05XXXXXXXX" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
          <LangSelect value={f.lang} onChange={(lang) => setF({ ...f, lang })} />
        </div>
      </div>
      {error ? <p role="alert" className="mt-4 text-[0.85rem] text-[#e08b77]">{error}</p> : null}
      <div className="mt-6 flex flex-wrap gap-3">
        <Button onClick={() => void submit()} disabled={pct !== null}>{pct === null ? t('designs.create') : t('designs.uploading', { n: pct })}</Button>
        <Button tone="ghost" onClick={onCancel} disabled={pct !== null}>{t('designs.cancel')}</Button>
      </div>
    </Panel>
  );
}

function Editor({ d, onChange, onDelete }: { d: ClientDesignView; onChange: (d: ClientDesignView) => void; onDelete: () => void }) {
  const { t } = useLang();
  const say = useErrors();
  const photo = useRef<HTMLInputElement>(null);
  const [f, setF] = useState({ name: d.name, client: d.client, phone: d.phone, lang: d.lang });
  const [site, setSite] = useState(d.site);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (job: () => Promise<{ design: ClientDesignView }>) => {
    setBusy(true);
    setError('');
    try {
      const { design } = await job();
      onChange(design);
      return design;
    } catch (e) {
      setError(say(e));
      return null;
    } finally {
      setBusy(false);
    }
  };
  const patch = (json: unknown) => run(() => api(`/admin/designs/${d.id}`, { method: 'PATCH', json }));
  const addPhoto = (x?: File) => {
    if (!x) return;
    const form = new FormData();
    form.append('photo', x);
    void run(() => send(`/admin/designs/${d.id}/photo`, form, () => undefined));
  };
  const remove = async () => {
    if (!window.confirm(t('designs.delAsk'))) return;
    setBusy(true);
    try {
      await api(`/admin/designs/${d.id}`, { method: 'DELETE' });
      onDelete();
    } catch (e) {
      setError(say(e));
      setBusy(false);
    }
  };
  return (
    <div className="mt-5 grid gap-7 border-t border-[rgba(176,162,141,0.16)] pt-5">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label={t('designs.name')}><Input value={f.name} maxLength={80} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label={t('designs.client')} hint={t('designs.clientHint')}><Input value={f.client} maxLength={80} onChange={(e) => setF({ ...f, client: e.target.value })} /></Field>
        <Field label={t('designs.phone')} hint={t('designs.clientHint')}><Input dir="ltr" inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
        <LangSelect value={f.lang} onChange={(lang) => setF({ ...f, lang })} />
      </div>
      <div className="grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
        <div className="flex flex-col items-start gap-3">
          <span className="text-[0.85rem] text-sand">{t('designs.photo')}</span>
          {d.photo ? <img src={d.photo} alt="" className="aspect-[16/10] w-full rounded-xl object-cover" /> : null}
          <input ref={photo} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" aria-label={t('designs.photo')} onChange={(e) => { addPhoto(e.target.files?.[0]); e.target.value = ''; }} />
          <Button tone="ghost" disabled={busy} onClick={() => photo.current?.click()}>{d.photo ? t('designs.photoChange') : t('designs.photoAdd')}</Button>
          <span className="text-[0.8rem] leading-[1.6] text-muted">{t('designs.photoHint')}</span>
        </div>
        <div className="flex flex-col gap-4">
          <Toggle checked={site.show} onChange={(show) => setSite({ ...site, show })} label={t('designs.site')} />
          <p className="max-w-[46em] text-[0.82rem] leading-[1.7] text-muted">{t('designs.siteHint')}</p>
          {site.show ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('designs.siteTitle')}><Input dir="ltr" value={site.title} maxLength={60} placeholder="Entrance chandelier" onChange={(e) => setSite({ ...site, title: e.target.value })} /></Field>
              <Field label={t('designs.siteText')}><Input dir="ltr" value={site.text} maxLength={160} onChange={(e) => setSite({ ...site, text: e.target.value })} /></Field>
            </div>
          ) : null}
        </div>
      </div>
      {error ? <p role="alert" className="text-[0.85rem] text-[#e08b77]">{error}</p> : null}
      <div className="flex flex-wrap gap-3">
        <Button disabled={busy} onClick={() => void patch({ ...f, site })}>{t('designs.save')}</Button>
        <Button tone="ghost" disabled={busy} onClick={() => void patch({ active: !d.active })}>{d.active ? t('designs.stop') : t('designs.start')}</Button>
        <Button tone="danger" disabled={busy} onClick={() => void remove()}>{t('designs.del')}</Button>
      </div>
    </div>
  );
}

function Row({ d, onChange, onDelete, fresh }: { d: ClientDesignView; onChange: (d: ClientDesignView) => void; onDelete: () => void; fresh: boolean }) {
  const { t, lang } = useLang();
  const say = useErrors();
  const file = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [pct, setPct] = useState<number | null>(null);
  const [error, setError] = useState('');
  const day = (iso: string) => new Date(iso).toLocaleString(lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Riyadh' });

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(linkOf(d));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      window.prompt(t('designs.copy'), linkOf(d));
    }
  };
  // the message is in the client's language, whatever language the panel is in
  const inLang = (k: string) => i18n.t(k, { lng: d.lang });
  const wa = `https://wa.me/${d.phone.replace('+', '')}?text=${encodeURIComponent(`${inLang('designs.message')}\n${linkOf(d)}\n\n${inLang('designs.messageTip')}`)}`;
  const newVersion = async (x?: File) => {
    if (!x) return;
    setError('');
    setPct(0);
    const form = new FormData();
    form.append('file', x);
    try {
      onChange((await send<{ design: ClientDesignView }>(`/admin/designs/${d.id}/version`, form, setPct)).design);
    } catch (e) {
      setError(say(e));
    } finally {
      setPct(null);
    }
  };

  let state: ReactNode = <span className="text-muted">{t('designs.views', { count: d.views })}{d.lastViewAt ? `${lang === 'ar' ? '،' : ','} ${t('designs.last', { date: day(d.lastViewAt) })}` : ''}</span>;
  if (!d.active) state = <span className="text-[#e08b77]">{t('designs.stopped')}</span>;

  return (
    <li className={`rounded-[20px] border bg-ink2/50 p-4 sm:p-5 ${fresh ? 'border-gold' : 'border-[rgba(176,162,141,0.16)]'}`}>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-4">
        {d.photo ? <img src={d.photo} alt="" className="aspect-[16/10] w-[112px] flex-none rounded-lg object-cover" /> : null}
        <div className="min-w-[200px] flex-1">
          <h2 className="text-[1.05rem] text-cream">{d.name}</h2>
          <p className="mt-1 text-[0.85rem] text-muted">{[d.client, t('designs.version', { n: d.version }), `${d.sizeMb} MB`].filter(Boolean).join(' · ')}</p>
          <p className="mt-1 text-[0.85rem]">{state}</p>
          {d.likedAt ? <p className="mt-1 text-[0.9rem] text-gold">{t('designs.liked', { date: day(d.likedAt) })}</p> : null}
        </div>
        <div className="flex flex-wrap gap-2.5">
          {d.active ? <Button onClick={() => void copy()}>{copied ? t('designs.copied') : t('designs.copy')}</Button> : null}
          {d.active ? <a href={wa} target="_blank" rel="noopener" className="ld-btn ld-btn-sm border border-[rgba(210,171,110,0.45)] px-5 text-[0.74rem] uppercase tracking-[0.16em] text-cream hover:bg-copper/15">{t('designs.send')}</a> : null}
          {d.active ? <a href={`/d/${d.token}`} target="_blank" rel="noopener" className="ld-btn ld-btn-sm border border-[rgba(210,171,110,0.45)] px-5 text-[0.74rem] uppercase tracking-[0.16em] text-cream hover:bg-copper/15">{t('designs.open')}</a> : null}
          <input ref={file} type="file" accept=".html,.htm,text/html" className="hidden" aria-label={t('designs.newVersion')} onChange={(e) => { void newVersion(e.target.files?.[0]); e.target.value = ''; }} />
          <Button tone="ghost" disabled={pct !== null} onClick={() => file.current?.click()}>{pct === null ? t('designs.newVersion') : t('designs.uploading', { n: pct })}</Button>
          <Button tone="ghost" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? t('designs.close') : t('designs.more')}</Button>
        </div>
      </div>
      {error ? <p role="alert" className="mt-3 text-[0.85rem] text-[#e08b77]">{error}</p> : null}
      {open ? <Editor d={d} onChange={onChange} onDelete={onDelete} /> : null}
    </li>
  );
}

export default function DesignsPage() {
  const { t } = useLang();
  const [items, setItems] = useState<ClientDesignView[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [fresh, setFresh] = useState('');
  const load = useCallback(() => api<{ items: ClientDesignView[] }>('/admin/designs').then((r) => setItems(r.items)).catch(() => setItems((x) => x ?? [])), []);
  useEffect(() => void load(), [load]);
  const swap = (d: ClientDesignView) => setItems((x) => (x ?? []).map((y) => (y.id === d.id ? d : y)));
  return (
    <>
      <PageTitle actions={adding ? null : <Button onClick={() => setAdding(true)}>{t('designs.add')}</Button>}>{t('designs.title')}</PageTitle>
      <p className="-mt-3 mb-6 max-w-[52em] text-[0.88rem] leading-[1.7] text-muted">{t('designs.lead')}</p>
      {adding ? (
        <div className="mb-6">
          <NewDesign onCancel={() => setAdding(false)} onDone={(d) => { setAdding(false); setFresh(d.id); setItems((x) => [d, ...(x ?? [])]); }} />
        </div>
      ) : null}
      {items === null ? null : items.length ? (
        <ul className="flex flex-col gap-3.5">
          {items.map((d) => <Row key={d.id} d={d} fresh={d.id === fresh} onChange={swap} onDelete={() => setItems((x) => (x ?? []).filter((y) => y.id !== d.id))} />)}
        </ul>
      ) : adding ? null : (
        <p className="rounded-2xl border border-[rgba(176,162,141,0.16)] px-4 py-8 text-center text-[0.9rem] text-muted">{t('designs.empty')}</p>
      )}
    </>
  );
}
