import { useEffect, useState } from 'react';
import type { SiteContent } from '@site';
import HomeMarkup from '@/legacy/HomeMarkup';
import { mountLegacyMotion } from '@/legacy/motion';
import { toMotion } from '@/legacy/sections';
import { useSiteContent } from '@/hooks/useSiteContent';

/** motion.ts takes hold of the page once it is drawn, so the page is drawn only when its content is known. */
function HomeReady({ content }: { content: SiteContent }) {
  const [showIntro, setShowIntro] = useState(() => {
    try {
      return !matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch {
      return true;
    }
  });

  useEffect(() => mountLegacyMotion({ onIntroDone: () => setShowIntro(false), projects: toMotion(content.projects) }), [content]);

  // a link such as /#projects arrives before the page is drawn: go there now
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (id) document.getElementById(id)?.scrollIntoView();
  }, []);

  return <HomeMarkup showIntro={showIntro} dismissIntro={() => setShowIntro(false)} content={content} />;
}

export default function Home() {
  const content = useSiteContent();
  return content ? <HomeReady content={content} /> : <div aria-busy="true" style={{ minHeight: '100vh', background: '#0d0a07' }} />;
}
