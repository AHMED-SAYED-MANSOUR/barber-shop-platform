export type ApiError = { code: string; message: string; details?: { code?: string } };

let accessToken: string | null = null;
export const setAccessToken = (token: string | null) => { accessToken = token; };
export const getAccessToken = () => accessToken;

const BASE = '/api';

async function request<T>(path: string, options: RequestInit = {}, retry = true): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}), ...(options.headers ?? {}) },
  });

  if (res.status === 401 && retry && !path.startsWith('/auth/')) {
    const refreshed = await refresh();
    if (refreshed) return request<T>(path, options, false);
  }

  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = (body as { error?: ApiError }).error ?? { code: 'ERROR', message: 'Request failed' };
    throw Object.assign(new Error(err.message), { apiError: err, status: res.status });
  }
  return body as T;
}

export async function refresh() {
  try {
    const res = await fetch(`${BASE}/auth/refresh`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' } });
    if (!res.ok) return false;
    const data = await res.json();
    accessToken = data.accessToken;
    return true;
  } catch {
    return false;
  }
}

export type AuthProviders = { google: boolean };

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body?: unknown) => request<T>(path, { method: 'POST', body: body ? JSON.stringify(body) : undefined }),
  patch: <T>(path: string, body?: unknown) => request<T>(path, { method: 'PATCH', body: body ? JSON.stringify(body) : undefined }),
  del: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
};

export type Service = {
  id: string; slug: string; nameEn: string; nameAr: string; descriptionEn: string | null; descriptionAr: string | null;
  durationMinutes: number; price: string; category: string; imageUrl: string | null;
};
export type Offer = {
  id: string; code: string; titleEn: string; titleAr: string; descriptionEn: string | null; descriptionAr: string | null;
  discountType: 'PERCENT' | 'FIXED'; discountValue: string; endsAt: string; maxRedemptions: number | null;
  redemptionCount: number; appliesToAllServices: boolean; serviceSlugs: string[];
};
export type GalleryItem = { id: string; title: string; titleAr: string | null; imageUrl: string; styleTag: string | null; barberName: string | null };
export type Slot = { startsAt: string; label: string; available: boolean };
export type Booking = {
  id: string; reference: string; status: string; date: string; time: string; startsAt: string;
  service: { nameEn: string; nameAr: string; durationMinutes: number };
  priceOriginal: string; discountAmount: string; priceTotal: string; currency: string; canCancel: boolean;
};
export type Me = { id: string; name: string; email: string; phone: string | null; role: string; loyaltyPoints: number; upcomingBookings: number };
