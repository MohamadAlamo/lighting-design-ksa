import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import type { SharedDesign } from '@schemas';
import { api, ApiError } from '@/shop/api';
import RoomFrame from '@/components/RoomFrame';
import { CONTACT } from '@/data/site';
import '@/shop/shop.css';

/** Texts around the design. The owner picks the language for each client, so this page does not follow the site's language. */
const TEXT = {
  en: {
    like: 'I like this one', liked: 'Thank you. We have your answer.', change: 'Ask for a change',
    changeMsg: 'Hello Lighting Design, about my 3D design "{name}": I would like to change ',
    loading: 'Opening your design, about {mb} MB', failed: 'The design could not open. Please try again in a moment.',
    goneTitle: 'This link no longer works', goneText: 'Ask us for the new one on WhatsApp.', whatsapp: 'WhatsApp', retry: 'Try again', updated: 'You are seeing the newest version.',
  },
  ar: {
    like: 'أعجبني التصميم', liked: 'شكراً لك، وصلنا ردّك.', change: 'أطلب تعديلاً',
    changeMsg: 'مرحباً لايتنق ديزاين، بخصوص تصميمي «{name}»: أرغب بتعديل ',
    loading: 'نفتح تصميمك، حوالي {mb} ميغابايت', failed: 'تعذّر فتح التصميم. حاول مرة أخرى بعد قليل.',
    goneTitle: 'هذا الرابط لم يعد يعمل', goneText: 'راسلنا على واتساب لنرسل لك الرابط الجديد.', whatsapp: 'واتساب', retry: 'حاول مرة أخرى', updated: 'هذه أحدث نسخة من التصميم.',
  },
} as const;
const chat = (text?: string) => `${CONTACT.whatsapp.split('?')[0]}${text ? `?text=${encodeURIComponent(text)}` : ''}`;

/** The page a client opens from the link the owner sent: their design, one button to approve it, one to ask for a change. */
export default function ClientDesignPage() {
  const { token = '' } = useParams();
  const [d, setD] = useState<SharedDesign | null>(null);
  const [problem, setProblem] = useState<'gone' | 'offline' | null>(null);
  const [liked, setLiked] = useState(false);
  const [updated, setUpdated] = useState(false);
  const version = useRef(0);

  const load = useCallback(() => {
    api<SharedDesign>(`/designs/link/${encodeURIComponent(token)}`)
      .then((x) => {
        setProblem(null);
        setLiked(x.liked);
        if (x.version === version.current) return; // same design: leave the client where they are
        setUpdated(version.current > 0);
        version.current = x.version;
        setD(x);
      })
      .catch((e) => {
        if ((e as ApiError).status === 404) setProblem('gone');
        else if (!version.current) setProblem('offline');
      });
  }, [token]);

  useEffect(() => {
    load();
    void api(`/designs/link/${encodeURIComponent(token)}/open`, { method: 'POST' }).catch(() => undefined);
    // coming back to the tab, or to a page the phone kept in memory: a new version shows by itself, no refresh needed
    const back = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', back);
    window.addEventListener('pageshow', back);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('visibilitychange', back);
      window.removeEventListener('pageshow', back);
      document.body.style.overflow = '';
    };
  }, [load, token]);

  const lang = d?.lang ?? 'ar';
  const x = TEXT[lang];
  const like = () => {
    setLiked(true);
    api(`/designs/link/${encodeURIComponent(token)}/like`, { method: 'POST' }).catch(() => setLiked(false));
  };

  return (
    <div dir={lang === 'ar' ? 'rtl' : 'ltr'} lang={lang} data-lenis-prevent className="ld-store fixed inset-0 z-50 flex flex-col bg-ink text-cream">
      <header className="flex items-center justify-between gap-4 px-[clamp(1rem,3vw,2rem)] py-[0.8rem]">
        <span className="whitespace-nowrap font-display text-[0.95rem] tracking-[0.16em]" dir="ltr">LIGHTING DESIGN</span>
        {d && !problem ? <h1 className="truncate text-[0.95rem] text-sand">{d.name}</h1> : null}
      </header>
      {problem ? (
        <div className="grid flex-1 place-content-center gap-3 px-6 text-center">
          <h1 className="font-display text-[1.9rem] font-light">{problem === 'gone' ? x.goneTitle : x.failed}</h1>
          {problem === 'gone' ? <p className="text-sand">{x.goneText}</p> : null}
          {problem === 'gone'
            ? <a href={chat()} target="_blank" rel="noopener" className="ld-btn ld-btn-primary mx-auto mt-3 px-8">{x.whatsapp}</a>
            : <button type="button" onClick={load} className="ld-btn ld-btn-primary mx-auto mt-3 px-8">{x.retry}</button>}
        </div>
      ) : (
        <>
          <div className="min-h-0 flex-1" dir="ltr">
            {d ? <RoomFrame src={d.file} title={d.name} sandboxed loading={x.loading.replace('{mb}', String(d.sizeMb))} failed={x.failed} /> : null}
          </div>
          {d ? (
            <footer className="flex flex-wrap items-center justify-center gap-3 px-4 pb-[calc(0.8rem+env(safe-area-inset-bottom))] pt-3">
              {updated && !liked ? <p role="status" className="w-full text-center text-[0.9rem] text-gold">{x.updated}</p> : null}
              {liked ? (
                <p role="status" className="flex min-h-12 flex-1 items-center justify-center text-center text-[1rem] text-gold sm:flex-none sm:px-6">{x.liked}</p>
              ) : (
                <button type="button" onClick={like} className="ld-btn ld-btn-primary flex-1 px-6 text-[0.95rem] sm:flex-none sm:px-10">{x.like}</button>
              )}
              <a href={chat(x.changeMsg.replace('{name}', d.name))} target="_blank" rel="noopener" className="ld-btn flex-1 border border-[rgba(210,171,110,0.5)] px-6 text-[0.95rem] text-cream hover:bg-copper/15 sm:flex-none sm:px-10">{x.change}</a>
            </footer>
          ) : null}
        </>
      )}
    </div>
  );
}
