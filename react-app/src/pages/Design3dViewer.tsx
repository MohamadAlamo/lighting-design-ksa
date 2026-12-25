import { useEffect, useState } from 'react';
import type { SyntheticEvent } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { CONSULT_URL } from '@/data/site';
import { DESIGNS_3D } from '@/data/designs3d';

/** One room, full screen, under a slim bar that leads back to the site. */
export default function Design3dViewer() {
  const { id } = useParams();
  const d = DESIGNS_3D.find((x) => x.id === id);
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>('loading');

  useEffect(() => {
    setState('loading');
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
    };
  }, [id]);

  if (!d) return <Navigate to="/3d" replace />;

  const loaded = (e: SyntheticEvent<HTMLIFrameElement>) => {
    // an address the server does not know answers with this site itself: say so instead of showing a site in a site
    setState(e.currentTarget.contentDocument?.getElementById('root') ? 'missing' : 'ready');
  };

  return (
    <div data-lenis-prevent className="fixed inset-0 z-50 flex flex-col bg-ink">
      <header className="flex items-center justify-between gap-4 px-[clamp(1rem,3vw,2rem)] py-[0.6rem]">
        <Link to="/3d" className="flex min-h-11 items-center gap-3 text-[0.9rem] text-sand transition-colors hover:text-cream">
          <span aria-hidden="true">←</span> 3D designs
        </Link>
        <h1 className="truncate font-display text-[1.25rem] font-normal text-cream max-sm:sr-only">{d.title}</h1>
        <a href={CONSULT_URL} target="_blank" rel="noopener" className="flex min-h-11 items-center whitespace-nowrap text-[0.9rem] text-gold transition-colors hover:text-cream">
          Book a consultation
        </a>
      </header>
      <div className="relative min-h-0 flex-1">
        {state === 'missing' ? (
          <div className="grid h-full place-content-center gap-4 px-6 text-center">
            <p className="font-display text-[1.6rem] text-cream">This room is not available right now.</p>
            <Link to="/3d" className="text-gold">See the other rooms</Link>
          </div>
        ) : (
          <>
            {state === 'loading' ? (
              <p role="status" className="absolute inset-0 grid place-content-center text-center text-[1rem] leading-[1.8] text-sand">
                Opening the room, about {d.sizeMb} MB
              </p>
            ) : null}
            <iframe
              key={d.id}
              src={d.file}
              title={`${d.title} in 3D`}
              onLoad={loaded}
              className={`relative h-full w-full border-0 transition-opacity duration-500 ${state === 'ready' ? 'opacity-100' : 'opacity-0'}`}
            />
          </>
        )}
      </div>
    </div>
  );
}
