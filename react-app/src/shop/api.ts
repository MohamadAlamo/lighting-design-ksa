import type { CustomerMe, CheckoutInput, Facets, OrderView, ProductCard, ProductInput, Quote } from '@schemas';

export class ApiError extends Error {
  constructor(public status: number, message: string, public issues?: unknown, public data?: Record<string, unknown>) {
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
  if (!res.ok) throw new ApiError(res.status, data.error ?? res.statusText, data.issues, data);
  return data as T;
}

export type StoreProduct = ProductInput & { createdAt?: string; updatedAt?: string };
export type StoreVariant = StoreProduct['variants'][number];

export const shopApi = {
  list: (params: URLSearchParams) => api<{ items: ProductCard[] }>(`/catalog/products?${params}`),
  facets: () => api<Facets>('/catalog/facets'),
  quote: (lines: { sku: string; qty: number; bulbs?: boolean; dimmer?: boolean }[], code?: string) => api<Quote>('/cart/quote', { method: 'POST', json: { lines, code } }),
  checkout: (body: Omit<CheckoutInput, 'agree'> & { agree: boolean }) => api<{ number: string; token: string }>('/checkout', { method: 'POST', json: body }),
  order: (number: string, token: string) => api<OrderView>(`/orders/${encodeURIComponent(number)}?t=${encodeURIComponent(token)}`),
  requestCode: (phone: string) => api<{ phone: string; demo: boolean; demoCode?: string; resendIn: number }>('/auth/otp/request', { method: 'POST', json: { phone } }),
  verifyCode: (phone: string, code: string) => api<CustomerMe>('/auth/otp/verify', { method: 'POST', json: { phone, code } }),
  saveProfile: (body: { name: string; email: string }) => api<CustomerMe>('/auth/me', { method: 'PATCH', json: body }),
  myOrders: () => api<{ items: OrderView[] }>('/my/orders'),
  myOrder: (number: string) => api<OrderView>(`/my/orders/${encodeURIComponent(number)}`),
  product: (slug: string) => api<{ product: StoreProduct; related: ProductCard[] }>(`/catalog/products/${encodeURIComponent(slug)}`),
};
