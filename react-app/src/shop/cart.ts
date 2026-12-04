import { useSyncExternalStore } from 'react';

/**
 * Client cart: only SKUs and quantities live in the browser. Prices, discounts
 * and stock are always recomputed by the server (/api/cart/quote).
 */
export interface CartLine {
  sku: string;
  slug: string;
  qty: number;
  bulbs?: boolean;
  dimmer?: boolean;
}
/** One cart line per piece + chosen extras (matches the server's line key). */
export const lineKey = (l: { sku: string; bulbs?: boolean; dimmer?: boolean }) => [l.sku, l.bulbs ? 'bulbs' : '', l.dimmer ? 'dimmer' : ''].filter(Boolean).join('|');
export const toApi = (lines: CartLine[]) => lines.map(({ sku, qty, bulbs, dimmer }) => ({ sku, qty, bulbs: !!bulbs, dimmer: !!dimmer }));
interface CartState {
  lines: CartLine[];
  code: string;
}

const KEY = 'ld-cart';
const CODE_KEY = 'ld-cart-code';
const listeners = new Set<() => void>();

function read(): CartState {
  try {
    const lines = JSON.parse(localStorage.getItem(KEY) ?? '[]') as CartLine[];
    return { lines: Array.isArray(lines) ? lines.filter((l) => l && typeof l.sku === 'string' && l.qty > 0) : [], code: localStorage.getItem(CODE_KEY) ?? '' };
  } catch {
    return { lines: [], code: '' };
  }
}
let snapshot = read();

function write(next: Partial<CartState>) {
  snapshot = { ...snapshot, ...next };
  try {
    localStorage.setItem(KEY, JSON.stringify(snapshot.lines));
    localStorage.setItem(CODE_KEY, snapshot.code);
  } catch {
    /* private mode: cart still works for this visit */
  }
  listeners.forEach((l) => l());
}

// keep several open tabs in step
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === KEY || e.key === CODE_KEY) {
      snapshot = read();
      listeners.forEach((l) => l());
    }
  });
}

export const MAX_QTY = 50;

export function addToCart(line: Omit<CartLine, 'qty'>, qty = 1) {
  const lines = snapshot.lines.map((l) => ({ ...l }));
  const found = lines.find((l) => lineKey(l) === lineKey(line));
  if (found) found.qty = Math.min(MAX_QTY, found.qty + qty);
  else lines.push({ ...line, qty });
  write({ lines });
}
export const setQty = (key: string, qty: number) =>
  write({ lines: snapshot.lines.map((l) => (lineKey(l) === key ? { ...l, qty: Math.max(1, Math.min(MAX_QTY, Math.floor(qty) || 1)) } : l)) });
export const removeLine = (key: string) => write({ lines: snapshot.lines.filter((l) => lineKey(l) !== key) });
export const setCode = (code: string) => write({ code: code.trim().toUpperCase() });
export const clearCart = () => write({ lines: [], code: '' });

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};
export const useCart = () => useSyncExternalStore(subscribe, () => snapshot);
export const useCartCount = () => useCart().lines.reduce((n, l) => n + l.qty, 0);
