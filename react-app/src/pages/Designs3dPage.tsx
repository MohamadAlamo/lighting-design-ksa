import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { SiteDesign } from '@schemas';
import { api } from '@/shop/api';
import { CONSULT_URL } from '@/data/site';
import { DESIGNS_3D } from '@/data/designs3d';
import Nav from '@/components/Nav';
import Footer from '@/components/Footer';
import HeroLight from '@/components/HeroLight';
import { useReveal } from '@/hooks/useReveal';

export default function Designs3dPage() {
  // the built-in rooms first, then the ones the owner chose to show in the admin panel
  const [extra, setExtra] = useState<SiteDesign[]>([]);
  useEffect(() => {
    api<{ items: SiteDesign[] }>('/designs/site').then((r) => setExtra(r.items)).catch(() => undefined);
  }, []);
  const rooms = [...DESIGNS_3D, ...extra.map((x) => ({ ...x, image: x.photo }))];
  useReveal([rooms.length]);
  return (
    <div className="relative">
      <HeroLight />
      <Nav />
      <header className="relative px-[clamp(1.5rem,5vw,4.5rem)] pb-[2.8rem] pt-[clamp(7rem,16vh,10rem)]">
        <Link
          to="/"
          className="mb-[1.6rem] inline-flex items-center gap-[0.7rem] text-[0.74rem] uppercase tracking-[0.2em] text-muted transition-colors hover:text-cream"
        >
          <span aria-hidden="true">←</span> Back to home
        </Link>
        <h1 className="font-display text-[clamp(2.6rem,7vw,5.2rem)] font-light leading-[1] tracking-[-0.015em] text-cream">
          Designed in 3D first
        </h1>
        <p className="mt-[1.8rem] max-w-[34em] text-[1rem] leading-[1.8] text-muted">
          Rooms and pieces we have drawn for clients. Open one, look around, and try the options. They work on a phone too.
        </p>
      </header>

      <main className="relative px-[clamp(1.5rem,5vw,4.5rem)] pb-[clamp(4rem,10vh,7rem)]">
        <div data-stagger className="grid gap-[clamp(2rem,3vw,2.6rem)] md:grid-cols-2">
          {rooms.map((d, i) => {
            // an odd number of rooms: the first takes the full width, so no card is left alone at the end
            const wide = i === 0 && rooms.length % 2 === 1;
            return (
            <Link key={d.id} to={`/3d/${d.id}`} className={`group block ${wide ? 'md:col-span-2' : ''}`}>
              <span className={`block aspect-[16/10] overflow-hidden rounded-[18px] bg-ink2 ${wide ? 'md:aspect-[21/9]' : ''}`}>
                <img
                  src={d.image}
                  alt={`${d.title} in 3D`}
                  loading={i > 2 ? 'lazy' : undefined}
                  className="h-full w-full object-cover transition-transform duration-[1100ms] ease-cine group-hover:scale-[1.03]"
                />
              </span>
              <span className="mt-[1.3rem] flex items-baseline justify-between gap-4">
                <span className="font-display text-[clamp(1.7rem,3vw,2.2rem)] font-light leading-none text-cream">{d.title}</span>
                <span className="whitespace-nowrap border-b border-gold/50 pb-[2px] text-[0.9rem] text-gold">Open in 3D</span>
              </span>
              <span className="mt-[0.8rem] block max-w-[32em] text-[0.95rem] leading-[1.75] text-muted">{d.text}</span>
            </Link>
            );
          })}
        </div>

        <section className="mt-[clamp(3.5rem,9vh,6rem)] flex flex-wrap items-center justify-between gap-x-10 gap-y-6 border-t border-[rgba(176,162,141,0.2)] pt-[2.4rem]">
          <div className="max-w-[34em]">
            <h2 className="font-display text-[clamp(1.8rem,3.6vw,2.6rem)] font-light leading-[1.1] text-cream">See your own room</h2>
            <p className="mt-[0.8rem] text-[0.98rem] leading-[1.75] text-muted">
              Send us a plan or a few photos and the ceiling height. We will talk through what suits the space.
            </p>
          </div>
          <a
            href={CONSULT_URL}
            target="_blank"
            rel="noopener"
            className="rounded-full bg-gold px-[2rem] py-[1.05rem] text-[0.8rem] font-normal uppercase tracking-[0.14em] text-ink transition-colors hover:bg-cream hover:text-ink"
          >
            Book a consultation
          </a>
        </section>
      </main>
      <Footer />
    </div>
  );
}
