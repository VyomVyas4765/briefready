const API_BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '');

/** Builds an API URL. With no VITE_API_URL (development) requests stay same-origin via the Vite proxy. */
export function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}
