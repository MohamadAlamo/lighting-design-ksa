import { useEffect, useSyncExternalStore } from 'react';
import type { CustomerMe } from '@schemas';
import { api } from './api';

/** Signed-in customer, shared by the header, checkout and account pages. undefined = still checking. */
let current: CustomerMe | null | undefined;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();
const set = (v: CustomerMe | null) => {
  current = v;
  listeners.forEach((l) => l());
};

export function loadCustomer(force = false) {
  if (!loading || force) {
    loading = api<CustomerMe>('/auth/me').then(set, () => set(null));
  }
  return loading;
}
export const setCustomer = (c: CustomerMe | null) => set(c);
export async function signOut() {
  await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
  set(null);
}

export function useCustomer() {
  const me = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current,
  );
  useEffect(() => {
    void loadCustomer();
  }, []);
  return me;
}
