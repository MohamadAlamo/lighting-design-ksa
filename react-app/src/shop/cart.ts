import { useSyncExternalStore } from 'react';

/** Minimal client cart (phase 1). Checkout, pricing and server sync arrive in phase 2. */
export interface CartLine {
  sku: string;
  slug: string;
  qty: number;
}

const KEY = 'ld-cart';
const listeners = new Set<() => void>();

function read(): CartLine[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]') as CartLine[];
  } catch {
    return [];
  }
}
let snapshot = read();

function write(lines: CartLine[]) {
  snapshot = lines;
  localStorage.setItem(KEY, JSON.stringify(lines));
  listeners.forEach((l) => l());
}

export function addToCart(line: Omit<CartLine, 'qty'>, qty = 1) {
  const lines = [...snapshot];
  const found = lines.find((l) => l.sku === line.sku);
  if (found) found.qty += qty;
  else lines.push({ ...line, qty });
  write(lines);
}

export function useCartCount() {
  const lines = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => snapshot,
  );
  return lines.reduce((n, l) => n + l.qty, 0);
}
