import type { Facets, ProductCard, ProductInput } from '@schemas';

export class ApiError extends Error {
  constructor(public status: number, message: string, public issues?: unknown) {
    super(message);
  }
}

export async function api<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, headers, ...rest } = init;
  const res = await fetch(`/api${path}`, {
    credentials: 'same-origin',
    ...rest,
    headers: json !== undefined ? { 'content-type': 'application/json', ...headers } : headers,
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error ?? res.statusText, data.issues);
  return data as T;
}

export type StoreProduct = ProductInput & { createdAt?: string; updatedAt?: string };
export type StoreVariant = StoreProduct['variants'][number];

export const shopApi = {
  list: (params: URLSearchParams) => api<{ items: ProductCard[] }>(`/catalog/products?${params}`),
  facets: () => api<Facets>('/catalog/facets'),
  product: (slug: string) => api<{ product: StoreProduct; related: ProductCard[] }>(`/catalog/products/${encodeURIComponent(slug)}`),
};
