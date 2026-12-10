import { api } from '@lib/api'

// Every VIS admin call goes through the OS client: it sends the Bearer token
// the backend's requireAuth reads, refreshes an expired session once, and
// sends the user to /login if that fails. (The old /admin/kangqore-vis pages
// used fetch with cookies, which the backend never reads: every panel got 401.)

export const VIS_ADMIN = '/admin/kangqore-vis'

/** Query keys all start with 'vis', so one invalidation refreshes every page. */
export const visKey = (...parts: string[]) => ['vis', ...parts]

export function visGet<T>(path: string): Promise<T> {
  return api.get<T>(path).then((r) => r.data)
}

export function visPost<T>(path: string, body?: unknown): Promise<T> {
  return api.post<T>(path, body).then((r) => r.data)
}

export function visPatch<T>(path: string, body: unknown): Promise<T> {
  return api.patch<T>(path, body).then((r) => r.data)
}
