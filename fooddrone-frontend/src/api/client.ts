import { API_BASE_URL } from '../lib/config'
import type { ApiErrorBody, ApiSuccessEnvelope } from '../types/api'

/** Galat dari backend: bawa code stabil untuk branching UI + message Indonesia siap tampil. */
export class ApiError extends Error {
  readonly code: string
  readonly status: number
  readonly details?: Record<string, unknown>

  constructor(status: number, body: ApiErrorBody) {
    super(body.message)
    this.name = 'ApiError'
    this.status = status
    this.code = body.code
    this.details = body.details
  }
}

/** Galat jaringan: backend mati / tidak terjangkau / balasan bukan JSON. */
export class NetworkError extends Error {
  constructor(message = 'Tidak dapat menghubungi server.') {
    super(message)
    this.name = 'NetworkError'
  }
}

export function isApiError(err: unknown): err is ApiError {
  return err instanceof ApiError
}

export function isNetworkError(err: unknown): err is NetworkError {
  return err instanceof NetworkError
}

/** Pesan galat siap tampil ke user untuk sembarang jenis error. */
export function errorMessage(err: unknown): string {
  if (isApiError(err)) return err.message
  if (isNetworkError(err)) return err.message
  if (err instanceof Error && err.message) return err.message
  return 'Terjadi kesalahan tak terduga.'
}

// ------------------------------------------------------------
// Penyimpanan sesi (x-user-id) — mock auth Tahap 2
// ------------------------------------------------------------

const SESSION_KEY = 'fooddrone.session.userId'

export function getStoredUserId(): string | null {
  try {
    return localStorage.getItem(SESSION_KEY)
  } catch {
    return null
  }
}

export function setStoredUserId(id: string): void {
  try {
    localStorage.setItem(SESSION_KEY, id)
  } catch {
    /* storage tidak tersedia — sesi hanya bertahan di memori */
  }
}

export function clearStoredUserId(): void {
  try {
    localStorage.removeItem(SESSION_KEY)
  } catch {
    /* abaikan */
  }
}

// ------------------------------------------------------------
// Mesin request
// ------------------------------------------------------------

interface RequestOptions {
  method?: 'GET' | 'POST'
  body?: unknown
  /** true = kirim header x-user-id (endpoint pelanggan & merchant). */
  auth?: boolean
}

async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json'

  if (opts.auth) {
    const userId = getStoredUserId()
    if (!userId) {
      throw new ApiError(401, {
        code: 'MISSING_AUTH',
        message: 'Belum memilih akun. Silakan pilih akun terlebih dahulu.',
      })
    }
    headers['x-user-id'] = userId
  }

  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: opts.method ?? 'GET',
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    })
  } catch {
    throw new NetworkError(
      'Tidak dapat menghubungi server. Pastikan backend FoodDrone sedang berjalan.',
    )
  }

  let payload: ApiSuccessEnvelope<T> | { success: false; error: ApiErrorBody }
  try {
    payload = (await response.json()) as typeof payload
  } catch {
    throw new NetworkError('Server memberi balasan yang tidak dapat dibaca.')
  }

  if (!payload.success) {
    throw new ApiError(response.status, payload.error)
  }
  return payload.data
}

export const api = {
  get<T>(path: string, auth = false) {
    return request<T>(path, { method: 'GET', auth })
  },
  post<T>(path: string, body?: unknown, auth = false) {
    return request<T>(path, { method: 'POST', body, auth })
  },
}
