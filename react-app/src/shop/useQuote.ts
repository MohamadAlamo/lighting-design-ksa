import { useEffect, useRef, useState } from 'react';
import type { Quote } from '@schemas';
import { shopApi } from './api';
import { lineKey, toApi, type CartLine } from './cart';

/** Server-priced view of the cart; re-fetches (debounced) whenever lines or code change. */
export function useQuote(lines: CartLine[], code: string) {
  const [quote, setQuote] = useState<Quote | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const seq = useRef(0);
  const key = JSON.stringify([lines.map((l) => [lineKey(l), l.qty]), code]);

  useEffect(() => {
    if (!lines.length) {
      setQuote(null);
      return;
    }
    const id = ++seq.current;
    setLoading(true);
    const timer = window.setTimeout(() => {
      shopApi
        .quote(toApi(lines), code || undefined)
        .then((q) => id === seq.current && (setQuote(q), setError('')))
        .catch((e: Error) => id === seq.current && setError(e.message))
        .finally(() => id === seq.current && setLoading(false));
    }, 250);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return { quote, loading, error, setQuote };
}
