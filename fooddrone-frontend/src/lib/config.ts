/** Base URL API backend — lewat env VITE_API_URL, default backend lokal. */
export const API_BASE_URL: string =
  (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, '') ??
  'http://localhost:3000/api'
