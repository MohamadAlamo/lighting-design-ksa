import { useEffect, useState } from 'react';

interface Props {
  src: string;
  title: string;
  loading: string;
  failed: string;
  /** pages uploaded in the admin panel run in a sandbox: they cannot reach the rest of the site */
  sandboxed?: boolean;
}

/** A 3D page filling the space it is given, with a line of text while it opens. */
export default function RoomFrame({ src, title, loading, failed, sandboxed }: Props) {
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>('loading');
  useEffect(() => setState('loading'), [src]);

  if (state === 'missing') return <p className="grid h-full place-content-center px-6 text-center font-display text-[1.6rem] text-cream">{failed}</p>;
  return (
    <div className="relative h-full">
      {state === 'loading' ? (
        <p role="status" className="absolute inset-0 grid place-content-center px-6 text-center text-[1rem] leading-[1.8] text-sand">{loading}</p>
      ) : null}
      <iframe
        key={src}
        src={src}
        title={title}
        {...(sandboxed ? { sandbox: 'allow-scripts allow-pointer-lock' } : {})}
        // an address the server does not know answers with this site itself: say so instead of showing a site in a site
        onLoad={(e) => setState(e.currentTarget.contentDocument?.getElementById('root') ? 'missing' : 'ready')}
        className={`relative h-full w-full border-0 transition-opacity duration-500 ${state === 'ready' ? 'opacity-100' : 'opacity-0'}`}
      />
    </div>
  );
}
