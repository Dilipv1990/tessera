import type { EntityDef, EntitySummary, ListResult, Row, User } from './types.ts';

export class ApiError extends Error {
  constructor(public status: number, message: string, public fields: Record<string, string> = {}) {
    super(message);
  }
}

async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    credentials: 'same-origin',
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = res.headers.get('content-type')?.includes('application/json') ? await res.json() : null;
  if (!res.ok) {
    if (res.status === 401 && !url.endsWith('/login')) window.dispatchEvent(new Event('tessera:unauthenticated'));
    throw new ApiError(res.status, data?.message ?? res.statusText, data?.fields ?? {});
  }
  return data as T;
}

/** Entity names in URLs are lowercase ("customer"). */
export const slug = (entity: string) => entity.toLowerCase();

export const api = {
  login: (email: string, password: string) => request<{ ok: true }>('POST', '/api/auth/login', { email, password }),
  logout: () => request<{ ok: true }>('POST', '/api/auth/logout'),
  me: () => request<{ user: User | null }>('GET', '/api/auth/me'),
  entities: () => request<{ entities: EntitySummary[] }>('GET', '/api/meta'),
  meta: (entity: string) => request<EntityDef>('GET', `/api/meta/${slug(entity)}`),
  list: (entity: string, params: Record<string, string>) =>
    request<ListResult>('GET', `/api/resource/${slug(entity)}?${new URLSearchParams(params)}`),
  get: (entity: string, id: string) => request<Row>('GET', `/api/resource/${slug(entity)}/${id}`),
  create: (entity: string, data: Record<string, unknown>) => request<Row>('POST', `/api/resource/${slug(entity)}`, data),
  update: (entity: string, id: string, data: Record<string, unknown>) =>
    request<Row>('PUT', `/api/resource/${slug(entity)}/${id}`, data),
  remove: (entity: string, id: string) => request<{ ok: true }>('DELETE', `/api/resource/${slug(entity)}/${id}`),
};
