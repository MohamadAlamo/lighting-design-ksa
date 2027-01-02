import { useCallback, useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { GALLERY_CATS, GALLERY_MATS, MAX_PROJECT_PHOTOS, SITE_BIN_DAYS, SITE_FIXED, SITE_MAX, type SiteImage, type SiteItemView, type SiteKind } from '@site';
import { useLang } from '@/i18n';
import { api, ApiError } from '@/shop/api';
import { Button, Chevron, Field, Input, PageTitle, Panel, Select, Textarea } from './ui';

type Tab = Exclude<SiteKind, 'text'>;
const TABS: Tab[] = ['gallery', 'project', 'family', 'piece'];
const WHERE: Record<Tab, string> = { gallery: '/gallery', project: '/#projects', family: '/#collections', piece: '/#current' };
type Focus = { x: number; y: number };
interface Draft { title: string; images: SiteImage[]; focus: Focus; data: Record<string, string> }
type Errors = Record<string, string>;
const MID: Focus = { x: 50, y: 50 };
const BLANK: Record<SiteKind, Record<string, string>> = {
  gallery: { cat: 'chand', mat: 'crystal' }, project: { type: '', loc: '', year: '', scope: '', fin: '', desc: '' }, family: { text: '', cat: 'chand' }, piece: { label: '', spec: '' }, text: { text: '' },
};

/** Phone photos are often 5–12 MB: make them smaller here, so they go up quickly on mobile data. */
async function lighter(file: File): Promise<Blob> {
  if (file.size < 1.5 * 1048576) return file;
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const k = Math.min(1, 2400 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k);
    c.height = Math.round(bmp.height * k);
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close();
    const out = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', 0.9));
    return out && out.size < file.size ? out : file;
  } catch {
    return file; // the server tries
  }
}
async function upload(file: File): Promise<SiteImage> {
  const form = new FormData();
  form.append('photo', await lighter(file), 'photo.jpg');
  return (await api<{ image: SiteImage }>('/admin/site/photo', { method: 'POST', body: form })).image;
}

const CODES = ['bad_photo', 'small_photo', 'too_big', 'last', 'full'];
function useSay() {
  const { t } = useLang();
  return (e: unknown) => {
    const err = e as ApiError;
    if (err.status === 413) return t('site.err.too_big');
    if (err.issues) return t('site.err.check');
    return t(`site.err.${CODES.includes(err.message) ? err.message : 'other'}`);
  };
}
const issuesOf = (e: unknown) => ((e as ApiError).issues ?? {}) as Errors;

function PickPhotos({ label, many, disabled, onPick, tone = 'ghost' }: { label: string; many?: boolean; disabled?: boolean; onPick: (f: File[]) => void; tone?: 'ghost' | 'primary' }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <input ref={ref} type="file" accept="image/*" multiple={many} className="hidden" aria-label={label} onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; if (f.length) onPick(f); }} />
      <Button tone={tone} disabled={disabled} onClick={() => ref.current?.click()}>{label}</Button>
    </>
  );
}

/** Text fields show the site's own language, left to right, with the error under the field. */
function Line({ name, label, hint, value, max, errors, onChange, area }: { name: string; label: string; hint?: string; value: string; max: number; errors: Errors; onChange: (v: string) => void; area?: boolean }) {
  const { t } = useLang();
  const code = errors[name];
  const error = code ? t(`site.err.${['required', 'too_long', 'english', 'year'].includes(code) ? code : 'required'}`) : undefined;
  const p = { dir: 'ltr' as const, lang: 'en', value, maxLength: max, error, 'aria-invalid': !!error };
  return (
    <Field label={label} hint={hint} error={error}>
      {area ? <Textarea {...p} onChange={(e) => onChange(e.target.value)} /> : <Input {...p} onChange={(e) => onChange(e.target.value)} />}
    </Field>
  );
}
function Pick({ label, value, keys, words, onChange }: { label: string; value: string; keys: readonly string[]; words: string; onChange: (v: string) => void }) {
  const { t } = useLang();
  return <Field label={label}><Select value={value} onChange={(e) => onChange(e.target.value)}>{keys.map((k) => <option key={k} value={k}>{t(`site.${words}.${k}`)}</option>)}</Select></Field>;
}

/** The fields of each kind, in the order a person thinks of them. */
function Fields({ kind, d, set, errors }: { kind: SiteKind; d: Draft; set: (d: Draft) => void; errors: Errors }) {
  const { t } = useLang();
  const data = (k: string) => (v: string) => set({ ...d, data: { ...d.data, [k]: v } });
  const line = (k: string, max: number, o: { hint?: string; area?: boolean; label?: string } = {}) => (
    <Line name={`data.${k}`} label={o.label ?? t(`site.f.${k}`)} hint={o.hint} value={d.data[k] ?? ''} max={max} errors={errors} onChange={data(k)} area={o.area} />
  );
  const title = (max: number) => <Line name="title" label={t('site.f.title')} value={d.title} max={max} errors={errors} onChange={(v) => set({ ...d, title: v })} />;
  if (kind === 'gallery') return <>{title(60)}<Pick label={t('site.f.cat')} value={d.data.cat!} keys={GALLERY_CATS} words="cats" onChange={data('cat')} /><Pick label={t('site.f.mat')} value={d.data.mat!} keys={GALLERY_MATS} words="mats" onChange={data('mat')} /></>;
  if (kind === 'family') return <>{title(30)}<Pick label={t('site.f.link')} value={d.data.cat!} keys={GALLERY_CATS} words="cats" onChange={data('cat')} /><div className="sm:col-span-2">{line('text', 110)}</div></>;
  if (kind === 'piece') return <>{title(30)}{line('label', 30, { hint: t('site.f.labelHint') })}<div className="sm:col-span-2">{line('spec', 60, { hint: t('site.f.specHint') })}</div></>;
  return (
    <>
      {title(60)}
      {line('type', 40, { hint: t('site.f.typeHint') })}
      {line('loc', 60, { hint: t('site.f.locHint') })}
      {line('year', 4)}
      {line('scope', 80)}
      {line('fin', 80)}
      <div className="sm:col-span-2">{line('desc', 400, { area: true })}</div>
    </>
  );
}

/** The whole cover photo, with a mark on the point that must stay in view, and how it will be cropped. */
function CoverFocus({ img, focus, onChange, ratio }: { img: SiteImage; focus: Focus; onChange: (f: Focus) => void; ratio: string }) {
  const { t } = useLang();
  const tap = (e: MouseEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    if (!e.detail) return; // a key press has no position
    const pct = (v: number) => Math.round(Math.min(100, Math.max(0, v * 100)));
    onChange({ x: pct((e.clientX - r.left) / r.width), y: pct((e.clientY - r.top) / r.height) });
  };
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start gap-4" dir="ltr">
        <button type="button" onClick={tap} aria-label={t('site.focus')} className="relative block w-[240px] max-w-full cursor-crosshair overflow-hidden rounded-xl">
          <img src={img.src} alt="" width={img.w} height={img.h} className="block h-auto w-full" />
          <span aria-hidden className="pointer-events-none absolute h-7 w-7 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-cream bg-gold/40 shadow-[0_0_0_2px_rgba(13,10,7,0.6)]" style={{ left: `${focus.x}%`, top: `${focus.y}%` }} />
        </button>
        <div aria-hidden className="w-[200px] max-w-full rounded-xl border border-[rgba(176,162,141,0.28)] bg-cover" style={{ aspectRatio: ratio, backgroundImage: `url('${img.src}')`, backgroundPosition: `${focus.x}% ${focus.y}%` }} />
      </div>
      <p className="max-w-[40em] text-[0.82rem] leading-[1.7] text-muted">{t('site.focus')}</p>
    </div>
  );
}

const RATIO: Record<SiteKind, string> = { gallery: '1', project: '16 / 9', family: '4 / 3', piece: '1', text: '1' };

function Editor({ kind, item, onSaved, onCancel }: { kind: Tab; item?: SiteItemView; onSaved: (x: SiteItemView) => void; onCancel: () => void }) {
  const { t } = useLang();
  const say = useSay();
  const box = useRef<HTMLDivElement>(null);
  const [d, setD] = useState<Draft>(item ? { title: item.title, images: item.images, focus: item.focus, data: { ...BLANK[kind], ...item.data } } : { title: '', images: [], focus: MID, data: BLANK[kind] });
  const [errors, setErrors] = useState<Errors>({});
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => { box.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, []);
  const many = kind === 'project';
  const cover = d.images[0];

  const add = async (files: File[]) => {
    setMsg('');
    const room = many ? MAX_PROJECT_PHOTOS - d.images.length : 1;
    const take = files.slice(0, room);
    for (const [i, f] of take.entries()) {
      setBusy(t('site.uploading', { n: i + 1, of: take.length }));
      try {
        const img = await upload(f);
        setD((x) => (many ? { ...x, images: [...x.images, img], focus: x.images.length ? x.focus : MID } : { ...x, images: [img], focus: MID }));
      } catch (e) {
        setMsg(say(e));
        break;
      }
    }
    if (files.length > room) setMsg(t('site.err.too_many'));
    setBusy(null);
  };
  const save = async () => {
    setBusy(t('site.saving'));
    setMsg('');
    setErrors({});
    try {
      const r = await api<{ item: SiteItemView }>(item ? `/admin/site/item/${item.id}` : `/admin/site/${kind}`, { method: item ? 'PATCH' : 'POST', json: d });
      onSaved(r.item);
    } catch (e) {
      const issues = issuesOf(e);
      setErrors(issues);
      setMsg(issues.images ? t('site.err.photo') : say(e));
      setBusy(null);
    }
  };
  const first = (k: number) => setD({ ...d, images: [d.images[k]!, ...d.images.filter((_, i) => i !== k)], focus: MID });
  const drop = (k: number) => setD({ ...d, images: d.images.filter((_, i) => i !== k), focus: k ? d.focus : MID });

  return (
    <div ref={box} className="mb-6 scroll-mt-24">
      <Panel title={item ? item.title : t(`site.add.${kind}`)}>
        <div className="flex flex-col gap-7">
          <div className="flex flex-col items-start gap-4">
            {cover && kind !== 'gallery' ? <CoverFocus img={cover} focus={d.focus} ratio={RATIO[kind]} onChange={(focus) => setD({ ...d, focus })} /> : cover ? <img src={cover.src} alt="" className="max-h-[260px] max-w-full rounded-xl" /> : null}
            {many && d.images.length ? (
              <ul className="flex flex-wrap gap-3">
                {d.images.map((m, k) => (
                  <li key={`${m.src}${k}`} className="flex w-[132px] flex-col gap-1.5">
                    <img src={m.src} alt="" className="aspect-[4/3] w-full rounded-lg object-cover" />
                    {k ? <button type="button" className="min-h-[32px] text-[0.8rem] text-sand hover:text-cream" onClick={() => first(k)}>{t('site.makeCover')}</button> : <span className="grid min-h-[32px] place-items-center text-[0.8rem] text-gold">{t('site.cover')}</span>}
                    {d.images.length > 1 ? <button type="button" className="min-h-[32px] text-[0.8rem] text-[#e08b77]" onClick={() => drop(k)}>{t('site.removePhoto')}</button> : null}
                  </li>
                ))}
              </ul>
            ) : null}
            <div className="flex flex-wrap items-center gap-3">
              <PickPhotos many={many} disabled={!!busy || (many && d.images.length >= MAX_PROJECT_PHOTOS)} label={t(many && cover ? 'site.addPhotos' : cover ? 'site.change' : 'site.choose')} onPick={(f) => void add(f)} />
              <span className="text-[0.8rem] text-muted">{t('site.photoTip')}</span>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2"><Fields kind={kind} d={d} set={setD} errors={errors} /></div>
        </div>
        {msg ? <p role="alert" className="mt-5 text-[0.88rem] text-[#e08b77]">{msg}</p> : null}
        <div className="mt-6 flex flex-wrap gap-3">
          <Button onClick={() => void save()} disabled={!!busy}>{busy ?? t('site.save')}</Button>
          <Button tone="ghost" onClick={onCancel} disabled={!!busy}>{t('site.cancel')}</Button>
        </div>
      </Panel>
    </div>
  );
}

/** Several gallery photos at once: they go up first, then each gets its name, type and material. */
function AddPhotos({ files, onSaved, onCancel }: { files: File[]; onSaved: (x: SiteItemView[], left: boolean) => void; onCancel: () => void }) {
  const { t } = useLang();
  const say = useSay();
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [errors, setErrors] = useState<Errors[]>([]);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void (async () => {
      for (const [i, f] of files.entries()) {
        setBusy(t('site.uploading', { n: i + 1, of: files.length }));
        try {
          const img = await upload(f);
          setDrafts((x) => [...x, { title: '', images: [img], focus: MID, data: BLANK.gallery }]);
        } catch (e) {
          setMsg(`${f.name}: ${say(e)}`);
        }
      }
      setBusy(null);
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const publish = async () => {
    setBusy(t('site.saving'));
    setMsg('');
    const ok: SiteItemView[] = [];
    const left: Draft[] = [];
    const bad: Errors[] = [];
    // last first: each new one goes to the front, so they end in the order shown here
    for (const d of [...drafts].reverse()) {
      try {
        ok.unshift((await api<{ item: SiteItemView }>('/admin/site/gallery', { method: 'POST', json: d })).item);
      } catch (e) {
        left.unshift(d);
        bad.unshift(issuesOf(e));
        setMsg(say(e));
      }
    }
    setDrafts(left);
    setErrors(bad);
    setBusy(null);
    if (ok.length) onSaved(ok, left.length > 0);
  };
  return (
    <div className="mb-6">
      <Panel title={t('site.add.gallery')}>
        <ul className="flex flex-col gap-5">
          {drafts.map((d, i) => (
            <li key={d.images[0]!.src} className="grid gap-4 border-b border-[rgba(176,162,141,0.14)] pb-5 sm:grid-cols-[120px_minmax(0,1fr)]">
              <img src={d.images[0]!.src} alt="" className="aspect-square w-[120px] rounded-lg object-cover" />
              <div>
                <div className="grid gap-4 md:grid-cols-3"><Fields kind="gallery" d={d} errors={errors[i] ?? {}} set={(x) => setDrafts((all) => all.map((y, k) => (k === i ? x : y)))} /></div>
                <button type="button" disabled={!!busy} className="mt-3 min-h-[32px] text-[0.82rem] text-[#e08b77]" onClick={() => { setDrafts(drafts.filter((_, k) => k !== i)); setErrors(errors.filter((_, k) => k !== i)); }}>{t('site.removeDraft')}</button>
              </div>
            </li>
          ))}
        </ul>
        {msg ? <p role="alert" className="mt-4 text-[0.88rem] text-[#e08b77]">{msg}</p> : null}
        <div className="mt-6 flex flex-wrap gap-3">
          <Button onClick={() => void publish()} disabled={!!busy || !drafts.length}>{busy ?? t('site.publish', { n: drafts.length })}</Button>
          <Button tone="ghost" onClick={onCancel} disabled={!!busy}>{t('site.cancel')}</Button>
        </div>
      </Panel>
    </div>
  );
}

/** The paragraph beside the "Collections" title. */
function Intro({ item, onSaved }: { item: SiteItemView; onSaved: (x: SiteItemView) => void }) {
  const { t } = useLang();
  const say = useSay();
  const [text, setText] = useState(item.data.text ?? '');
  const [errors, setErrors] = useState<Errors>({});
  const [msg, setMsg] = useState('');
  const save = async () => {
    setErrors({});
    setMsg('');
    try {
      onSaved((await api<{ item: SiteItemView }>(`/admin/site/item/${item.id}`, { method: 'PATCH', json: { title: item.title, images: [], data: { text } } })).item);
    } catch (e) {
      setErrors(issuesOf(e));
      setMsg(say(e));
    }
  };
  return (
    <div className="mb-6 flex max-w-[46em] flex-col items-start gap-3">
      <div className="w-full"><Line name="data.text" label={t('site.f.intro')} value={text} max={260} errors={errors} onChange={setText} area /></div>
      {msg ? <p role="alert" className="text-[0.85rem] text-[#e08b77]">{msg}</p> : null}
      {text.trim() !== item.data.text ? <Button onClick={() => void save()}>{t('site.save')}</Button> : null}
    </div>
  );
}

const link = 'min-h-[40px] px-1 text-[0.85rem] transition-colors hover:text-cream disabled:opacity-40';
function Card({ x, n, total, busy, dragging, onEdit, onHide, onDelete, onMove, onDragStart, onDragOver, onDragEnd }: {
  x: SiteItemView; n: number; total: number; busy: boolean; dragging: boolean; onEdit: () => void; onHide: () => void; onDelete: () => void; onMove: (by: number) => void;
  onDragStart: () => void; onDragOver: () => void; onDragEnd: () => void;
}) {
  const { t } = useLang();
  const fixed = SITE_FIXED.includes(x.kind);
  const sub = x.kind === 'gallery' ? `${t(`site.cats.${x.data.cat}`)} · ${t(`site.mats.${x.data.mat}`)}` : x.kind === 'project' ? [x.data.type, x.data.loc, x.data.year].filter(Boolean).join(' · ') : x.kind === 'piece' ? [x.data.label, x.data.spec].filter(Boolean).join(' · ') : x.data.text;
  const arrow = 'grid h-10 w-10 place-items-center rounded-full border border-[rgba(176,162,141,0.28)] text-cream hover:border-gold disabled:opacity-30';
  return (
    <li draggable={!busy} onDragStart={onDragStart} onDragOver={(e) => { e.preventDefault(); onDragOver(); }} onDragEnd={onDragEnd} onDrop={(e) => e.preventDefault()}
      className={`flex flex-col overflow-hidden rounded-[18px] border bg-ink2/50 ${dragging ? 'border-gold opacity-60' : 'border-[rgba(176,162,141,0.16)]'}`}>
      <div className="relative aspect-[4/3] cursor-grab bg-cover active:cursor-grabbing" style={{ backgroundImage: x.images[0] ? `url('${x.images[0].src}')` : undefined, backgroundPosition: `${x.focus.x}% ${x.focus.y}%` }}>
        {x.hidden ? <span className="absolute inset-0 grid place-items-center bg-ink/70 text-[0.95rem] text-cream">{t('site.hidden')}</span> : null}
      </div>
      <div className="flex flex-1 flex-col p-4">
        <h2 className="text-[1.02rem] text-cream"><bdi>{x.title}</bdi></h2>
        <p className="mt-1 flex-1 text-[0.82rem] leading-[1.6] text-muted"><bdi>{sub}</bdi></p>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <div className="flex flex-wrap gap-x-3">
            <button type="button" className={`${link} text-gold`} disabled={busy} onClick={onEdit}>{t('site.edit')}</button>
            {fixed ? null : <button type="button" className={`${link} text-sand`} disabled={busy} onClick={onHide}>{t(x.hidden ? 'site.show' : 'site.hide')}</button>}
            {fixed ? null : <button type="button" className={`${link} text-[#e08b77]`} disabled={busy} onClick={onDelete}>{t('site.del')}</button>}
          </div>
          <div className="flex gap-1.5">
            <button type="button" className={arrow} disabled={busy || n === 0} aria-label={`${t('site.earlier')}: ${x.title}`} onClick={() => onMove(-1)}><Chevron to="back" /></button>
            <button type="button" className={arrow} disabled={busy || n === total - 1} aria-label={`${t('site.later')}: ${x.title}`} onClick={() => onMove(1)}><Chevron to="next" /></button>
          </div>
        </div>
      </div>
    </li>
  );
}

export default function WebsitePage() {
  const { t, lang } = useLang();
  const say = useSay();
  const [params, setParams] = useSearchParams();
  const tab = TABS.find((k) => k === params.get('tab')) ?? 'gallery';
  const [items, setItems] = useState<SiteItemView[] | null>(null);
  const [bin, setBin] = useState<SiteItemView[]>([]);
  const [failed, setFailed] = useState(false);
  const [edit, setEdit] = useState<{ item?: SiteItemView } | null>(null);
  const [files, setFiles] = useState<File[] | null>(null);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState<string | null>(null);
  const before = useRef<SiteItemView[] | null>(null);

  useEffect(() => { // a good message leaves by itself; a problem stays until the next step
    if (!note || note.bad) return;
    const id = window.setTimeout(() => setNote(null), 6000);
    return () => window.clearTimeout(id);
  }, [note]);

  const load = useCallback(() => api<{ items: SiteItemView[]; bin: SiteItemView[] }>('/admin/site').then((r) => { setItems(r.items); setBin(r.bin); setFailed(false); }).catch(() => setFailed(true)), []);
  useEffect(() => void load(), [load]);

  const mine = (items ?? []).filter((x) => x.kind === tab);
  const binned = bin.filter((x) => x.kind === tab);
  const shown = mine.filter((x) => !x.hidden).length;
  const swap = (x: SiteItemView) => setItems((all) => (all ?? []).map((y) => (y.id === x.id ? x : y)));
  const go = (k: Tab) => { setParams(k === 'gallery' ? {} : { tab: k }, { replace: true }); setEdit(null); setFiles(null); setNote(null); };
  const saved = (x: SiteItemView) => setNote({ text: t(x.hidden && !items?.some((y) => y.id === x.id) ? 'site.savedHidden' : 'site.saved') });

  const run = async (job: () => Promise<void>) => {
    setBusy(true);
    setNote(null);
    try {
      await job();
    } catch (e) {
      setNote({ text: say(e), bad: true });
    } finally {
      setBusy(false);
    }
  };
  const arrange = (next: SiteItemView[]) => setItems((all) => [...(all ?? []).filter((x) => x.kind !== tab), ...next]);
  const saveOrder = (next: SiteItemView[], old: SiteItemView[]) =>
    run(async () => {
      try {
        await api(`/admin/site/${tab}/order`, { method: 'PUT', json: { ids: next.map((x) => x.id) } });
        setNote({ text: t('site.orderSaved') });
      } catch (e) {
        arrange(old);
        throw e;
      }
    });
  const moved = (from: number, to: number) => {
    const next = [...mine];
    next.splice(to, 0, next.splice(from, 1)[0]!);
    return next;
  };
  const step = (i: number, by: number) => {
    const next = moved(i, i + by);
    arrange(next);
    void saveOrder(next, mine);
  };
  const over = (id: string) => {
    if (!drag || drag === id) return;
    arrange(moved(mine.findIndex((x) => x.id === drag), mine.findIndex((x) => x.id === id)));
  };
  const dropped = () => {
    const old = before.current;
    setDrag(null);
    if (old && old.some((x, i) => x.id !== mine[i]?.id)) void saveOrder(mine, old);
  };
  const hide = (x: SiteItemView) => run(async () => { swap((await api<{ item: SiteItemView }>(`/admin/site/item/${x.id}/hidden`, { method: 'POST', json: { hidden: !x.hidden } })).item); });
  const remove = (x: SiteItemView) => {
    if (!window.confirm(t('site.delAsk', { name: x.title, n: SITE_BIN_DAYS }))) return;
    void run(async () => {
      const { item } = await api<{ item: SiteItemView }>(`/admin/site/item/${x.id}`, { method: 'DELETE' });
      setItems((all) => (all ?? []).filter((y) => y.id !== x.id));
      setBin((b) => [item, ...b]);
      if (edit?.item?.id === x.id) setEdit(null);
    });
  };
  const restore = (x: SiteItemView) => run(async () => {
    const { item } = await api<{ item: SiteItemView }>(`/admin/site/item/${x.id}/restore`, { method: 'POST' });
    setNote({ text: t(item.hidden ? 'site.savedHidden' : 'site.saved') });
    await load();
  });
  const day = (iso?: string) => (iso ? new Date(iso).toLocaleDateString(lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB', { day: 'numeric', month: 'short', timeZone: 'Asia/Riyadh' }) : '');
  const text = (items ?? []).find((x) => x.kind === 'text');

  let add: ReactNode = null;
  if (items && !edit && !files) {
    if (tab === 'gallery') add = <PickPhotos tone="primary" many label={t('site.add.gallery')} onPick={(f) => { setNote(null); setFiles(f); }} />;
    else if (tab !== 'family') add = <Button onClick={() => { setNote(null); setEdit({}); }}>{t(`site.add.${tab}`)}</Button>;
  }

  return (
    <div className="pb-16">
      <PageTitle actions={<a href={WHERE[tab]} target="_blank" rel="noopener" className="text-[0.88rem] text-gold hover:underline">{t('site.view')} ↗</a>}>{t('site.title')}</PageTitle>
      <p className="-mt-3 mb-6 max-w-[52em] text-[0.9rem] leading-[1.7] text-muted">{t('site.lead')}</p>
      <div role="tablist" aria-label={t('site.title')} className="mb-6 flex gap-1 overflow-x-auto border-b border-[rgba(176,162,141,0.18)]">
        {TABS.map((k) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => go(k)} className={`-mb-px min-h-[44px] whitespace-nowrap border-b-2 px-4 text-[0.92rem] transition-colors ${tab === k ? 'border-gold text-cream' : 'border-transparent text-muted hover:text-cream'}`}>{t(`site.tab.${k}`)}</button>
        ))}
      </div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="max-w-[46em] text-[0.88rem] leading-[1.7] text-muted">
          <p>{t(`site.about.${tab}`, { n: SITE_MAX[tab] })}</p>
          {items ? <p className="text-sand">{[t('site.showing', { n: shown }), mine.length > shown ? t('site.hiddenN', { n: mine.length - shown }) : ''].filter(Boolean).join(' · ')}</p> : null}
        </div>
        {add}
      </div>
      <p role={note?.bad ? 'alert' : 'status'} className={note ? `fixed bottom-5 start-1/2 z-50 w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-2xl border bg-ink px-5 py-3 text-[0.92rem] shadow-2xl rtl:translate-x-1/2 ${note.bad ? 'border-[#c0614d] text-[#e8a594]' : 'border-[#6ea078]/60 text-[#a9d1b0]'}` : ''}>{note?.text}</p>

      {files ? <AddPhotos files={files} onCancel={() => setFiles(null)} onSaved={(x, left) => { setItems((all) => [...x, ...(all ?? [])]); saved(x[0]!); if (!left) setFiles(null); }} /> : null}
      {edit ? (
        <Editor key={edit.item?.id ?? 'new'} kind={tab} item={edit.item} onCancel={() => setEdit(null)}
          onSaved={(x) => { saved(x); if (edit.item) swap(x); else setItems((all) => [x, ...(all ?? [])]); setEdit(null); }} />
      ) : null}
      {tab === 'family' && text ? <Intro key={text.updatedAt} item={text} onSaved={(x) => { swap(x); saved(x); }} /> : null}

      {failed ? <p role="alert" className="text-[0.9rem] text-[#e08b77]">{t('site.failed')}</p> : !items ? <div className="h-96 animate-pulse rounded-[20px] bg-ink2" /> : mine.length ? (
        <>
          <p className="mb-3 text-[0.82rem] text-muted">{t('site.drag')}</p>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {mine.map((x, i) => (
              <Card key={x.id} x={x} n={i} total={mine.length} busy={busy} dragging={drag === x.id} onEdit={() => { setNote(null); setFiles(null); setEdit({ item: x }); }} onHide={() => void hide(x)} onDelete={() => remove(x)} onMove={(by) => step(i, by)}
                onDragStart={() => { before.current = mine; setDrag(x.id); }} onDragOver={() => over(x.id)} onDragEnd={dropped} />
            ))}
          </ul>
        </>
      ) : <p className="py-10 text-center text-muted">{t('site.empty')}</p>}

      {binned.length ? (
        <details className="mt-10">
          <summary className="min-h-[44px] cursor-pointer text-[0.95rem] text-cream">{t('site.bin', { n: binned.length })}</summary>
          <p className="mb-3 text-[0.82rem] text-muted">{t('site.binHint', { n: SITE_BIN_DAYS })}</p>
          <ul className="flex flex-col">
            {binned.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center gap-4 border-t border-[rgba(176,162,141,0.12)] py-3">
                {x.images[0] ? <img src={x.images[0].src} alt="" className="h-14 w-20 rounded-lg object-cover" /> : null}
                <div className="min-w-[10rem] flex-1"><span className="text-cream" dir="auto">{x.title}</span><span className="block text-[0.8rem] text-muted">{t('site.deletedBy', { name: x.deletedBy ?? '', date: day(x.deletedAt) })}</span></div>
                <Button tone="ghost" disabled={busy} onClick={() => void restore(x)}>{t('site.restore')}</Button>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}
