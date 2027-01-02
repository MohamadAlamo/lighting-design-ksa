import { useEffect, useState } from 'react';
import { DEFAULT_CONTENT, type SiteContent } from '@site';
import { api } from '@/shop/api';

const KEY = 'ld-site-content';
const remembered = (): SiteContent | null => {
  try {
    const c = JSON.parse(localStorage.getItem(KEY) ?? 'null') as SiteContent | null;
    return c?.gallery?.length && c.projects?.length && c.families?.length && c.pieces?.length ? c : null;
  } catch {
    return null;
  }
};

/**
 * The gallery, projects and collections as they are now. Null until known (a moment), so the page is
 * drawn once with the right photos. If the server does not answer in time: the last copy this visitor
 * saw, or the one built into the website.
 */
export function useSiteContent(): SiteContent | null {
  const [content, setContent] = useState<SiteContent | null>(null);
  useEffect(() => {
    let done = false;
    const use = (c: SiteContent) => {
      if (done) return;
      done = true;
      setContent(c);
    };
    const spare = () => use(remembered() ?? DEFAULT_CONTENT);
    const timer = window.setTimeout(spare, 2500);
    api<SiteContent>('/site/content')
      .then((c) => {
        if (!Array.isArray(c.gallery) || !Array.isArray(c.projects)) return spare();
        try { localStorage.setItem(KEY, JSON.stringify(c)); } catch { /* private window */ }
        use(c);
      })
      .catch(spare);
    return () => { done = true; window.clearTimeout(timer); };
  }, []);
  return content;
}
