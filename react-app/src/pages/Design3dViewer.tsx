import { useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import type { SiteDesign } from '@schemas';
import { api } from '@/shop/api';
import RoomFrame from '@/components/RoomFrame';
import { CONSULT_URL } from '@/data/site';
import { DESIGNS_3D } from '@/data/designs3d';

/** One room from /3d, full screen, under a slim bar that leads back to the site. */
export default function Design3dViewer() {
  const { id } = useParams();
  const own = DESIGNS_3D.find((x) => x.id === id);
  // not one of the built-in rooms: look among the designs shown from the admin panel
  const [extra, setExtra] = useState<SiteDesign | null | undefined>(undefined);
  useEffect(() => {
    document.body.style.overflow = 'hidden';
    if (!own) api<{ items: SiteDesign[] }>('/designs/site').then((r) => setExtra(r.items.find((x) => x.id === id) ?? null)).catch(() => setExtra(null));
    return () => {
      document.body.style.overflow = '';
    };
  }, [id, own]);

  const d = own ?? extra;
  if (d === null) return <Navigate to="/3d" replace />;

  return (
    <div data-lenis-prevent className="fixed inset-0 z-50 flex flex-col bg-ink">
      <header className="flex items-center justify-between gap-4 px-[clamp(1rem,3vw,2rem)] py-[0.6rem]">
        <Link to="/3d" className="flex min-h-11 items-center gap-3 text-[0.9rem] text-sand transition-colors hover:text-cream">
          <span aria-hidden="true">←</span> 3D designs
        </Link>
        <h1 className="truncate font-display text-[1.25rem] font-normal text-cream max-sm:sr-only">{d?.title}</h1>
        <a href={CONSULT_URL} target="_blank" rel="noopener" className="flex min-h-11 items-center whitespace-nowrap text-[0.9rem] text-gold transition-colors hover:text-cream">
          Book a consultation
        </a>
      </header>
      <div className="min-h-0 flex-1">
        {d ? (
          <RoomFrame src={d.file} title={`${d.title} in 3D`} sandboxed={!own} loading={`Opening the room, about ${d.sizeMb} MB`} failed="This room is not available right now." />
        ) : null}
      </div>
    </div>
  );
}
