import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { GalleryItem } from '@/types';
import Lightbox from '@/components/Lightbox';
import Nav from '@/components/Nav';
import Footer from '@/components/Footer';
import Floaters from '@/components/Floaters';
import GalleryBar from '@/components/GalleryBar';
import { useReveal } from '@/hooks/useReveal';
import { useSiteContent } from '@/hooks/useSiteContent';

const PAGE_SIZE = 12;

export default function GalleryPage() {
  const content = useSiteContent();
  const all = useMemo<GalleryItem[]>(
    () => (content?.gallery ?? []).flatMap((x) => (x.images[0] ? [{ id: x.id, src: x.images[0].src, w: x.images[0].w, h: x.images[0].h, cat: x.data.cat, mat: x.data.mat, title: x.title }] : [])),
    [content],
  );
  const [params, setParams] = useSearchParams();
  const [type, setType] = useState<string>(params.get('cat') ?? 'all');
  const [mat, setMat] = useState('all');
  const [barAway, setBarAway] = useState(false);
  const grid = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(1);
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  useEffect(() => {
    const cat = params.get('cat');
    if (cat && cat !== type) setType(cat);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  useEffect(() => setPage(1), [type, mat]);

  const filtered = useMemo<GalleryItem[]>(
    () =>
      all.filter((item) => {
        if (type !== 'all' && item.cat !== type) return false;
        if (mat !== 'all' && item.mat !== mat) return false;
        return true;
      }),
    [all, type, mat],
  );

  const shown = filtered.slice(0, page * PAGE_SIZE);
  useReveal([shown.length]);

  const count = (t: string, m: string) => all.filter((x) => (t === 'all' || x.cat === t) && (m === 'all' || x.mat === m)).length;
  /** After a choice far down the page, go back to where the photos start. */
  const toTop = () => {
    const y = (grid.current?.getBoundingClientRect().top ?? 0) + window.scrollY - 110;
    if (window.scrollY > y) window.scrollTo({ top: Math.max(0, y) });
  };

  const pickType = (id: string) => {
    setType(id);
    if (id === 'all') params.delete('cat');
    else params.set('cat', id);
    setParams(params, { replace: true });
    toTop();
  };
  const pickMat = (id: string) => {
    setMat(id);
    toTop();
  };

  const clear = () => {
    setType('all');
    setMat('all');
    params.delete('cat');
    setParams(params, { replace: true });
  };

  return (
    <>
      <Nav />
      <header className="px-[clamp(1.5rem,5vw,4.5rem)] pb-[2.4rem] pt-[clamp(7rem,16vh,10rem)]">
        <Link
          to="/"
          className="mb-[1.6rem] inline-flex items-center gap-[0.7rem] text-[0.74rem] uppercase tracking-[0.2em] text-muted transition-colors hover:text-cream"
        >
          <span aria-hidden="true">←</span> Back to home
        </Link>

        <h1 className="font-display text-[clamp(2.6rem,7vw,5.2rem)] font-light leading-[1] tracking-[-0.015em] text-cream">
          The gallery
        </h1>

        <div className="mt-[2.4rem] flex flex-wrap items-end justify-between gap-8">
          <p className="max-w-[34em] text-[0.95rem] leading-[1.8] text-muted">
            Chandeliers, pendants, sconces and lamps photographed where they belong — installed in homes,
            majlis and restaurants across Al Khobar and Riyadh.
          </p>
          <span role="status" className="whitespace-nowrap font-display text-[1.2rem] italic text-muted">
            {content ? `${filtered.length} ${filtered.length === 1 ? 'photograph' : 'photographs'}` : ''}
          </span>
        </div>
      </header>

      <div ref={grid} className="min-h-screen px-[clamp(1.5rem,5vw,4.5rem)] pb-[clamp(7rem,14vh,9rem)]">
        {shown.length ? (
          <div data-stagger className="[column-gap:1.4rem] [columns:270px_3]">
            {shown.map((item, i) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setOpenIndex(i)}
                className="group mb-[1.4rem] block w-full break-inside-avoid text-left"
              >
                <span className="relative block overflow-hidden rounded-[14px] border border-[rgba(176,162,141,0.14)] bg-ink2">
                  <img
                    src={item.src}
                    alt={item.title}
                    width={item.w}
                    height={item.h}
                    loading="lazy"
                    className="block h-auto w-full transition-transform duration-[1100ms] ease-cine group-hover:scale-[1.04]"
                  />
                  <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink/90 to-transparent p-[1rem] pt-[3rem] opacity-0 transition-opacity duration-500 group-hover:opacity-100">
                    <span className="block font-display text-[1.1rem] text-cream">{item.title}</span>
                  </span>
                </span>
              </button>
            ))}
          </div>
        ) : !content ? <div className="min-h-[60vh]" /> : (
          <div className="py-[4rem] text-center">
            <p className="mb-[1.6rem] font-display text-[1.5rem] italic text-muted">
              No photographs here yet.
            </p>
            <button
              type="button"
              onClick={clear}
              className="rounded-full border border-[rgba(210,171,110,0.45)] px-[2rem] py-[0.9rem] font-sans text-[0.74rem] uppercase tracking-[0.18em] text-cream transition-colors hover:bg-copper/20"
            >
              Show everything
            </button>
          </div>
        )}

        {shown.length < filtered.length ? (
          <div className="mt-[1rem] flex justify-center">
            <button
              type="button"
              onClick={() => setPage((p) => p + 1)}
              className="rounded-full border border-copper bg-copper/10 px-[2.2rem] py-[1rem] font-sans text-[0.76rem] uppercase tracking-[0.2em] text-cream transition-[background,letter-spacing] duration-[450ms] hover:bg-copper/25 hover:tracking-[0.24em]"
            >
              Load more — {filtered.length - shown.length} left
            </button>
          </div>
        ) : null}
      </div>

      <Lightbox
        items={shown}
        index={openIndex}
        onClose={() => setOpenIndex(null)}
        onIndex={setOpenIndex}
      />
      <Footer />
      {content ? <GalleryBar type={type} mat={mat} count={count} onType={pickType} onMat={pickMat} onAway={setBarAway} /> : null}
      <Floaters lift={!barAway} />
    </>
  );
}
