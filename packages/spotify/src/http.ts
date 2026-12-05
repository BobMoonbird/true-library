import { API_URL } from './config'

export class SpotifyApiError extends Error {
  constructor(
    readonly status: number,
    readonly reason: string | undefined,
    message: string,
    /** Spotify's own words (error.message, or the raw body when it isn't JSON). */
    readonly detail: string = '',
  ) {
    super(message)
    this.name = 'SpotifyApiError'
  }
}

export interface RequestOptions {
  method?: 'GET' | 'PUT' | 'POST' | 'DELETE'
  query?: Record<string, string | number | undefined>
  body?: unknown
}

export interface HttpOptions {
  /** Returns a valid token; `force` asks for a refresh (after a 401). */
  token: (force?: boolean) => Promise<string>
  fetch?: typeof fetch
  maxInFlight?: number
  maxRetries?: number
  sleep?: (ms: number) => Promise<void>
  baseUrl?: string
}

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

/**
 * One request queue for every Spotify call: at most 4 in flight, a 429 pauses the whole queue for
 * Retry-After seconds, a 401 refreshes the token once, 5xx retries with back-off.
 */
export class SpotifyHttp {
  private readonly fetch: typeof fetch
  private readonly maxInFlight: number
  private readonly maxRetries: number
  private readonly sleep: (ms: number) => Promise<void>
  private readonly baseUrl: string
  private inFlight = 0
  private waiting: (() => void)[] = []
  private pausedUntil: Promise<void> | null = null

  constructor(private readonly opts: HttpOptions) {
    this.fetch = opts.fetch ?? globalThis.fetch.bind(globalThis)
    this.maxInFlight = opts.maxInFlight ?? 4
    this.maxRetries = opts.maxRetries ?? 3
    this.sleep = opts.sleep ?? defaultSleep
    this.baseUrl = opts.baseUrl ?? API_URL
  }

  /** JSON body of the response, or undefined for 204 / empty bodies. */
  async request<T>(path: string, o: RequestOptions = {}): Promise<T> {
    await this.acquire()
    try {
      return await this.send<T>(path, o)
    } finally {
      this.release()
    }
  }

  private async send<T>(path: string, o: RequestOptions): Promise<T> {
    const url = new URL(path.startsWith('http') ? path : `${this.baseUrl}${path}`)
    for (const [k, v] of Object.entries(o.query ?? {}))
      if (v !== undefined) url.searchParams.set(k, String(v))

    let forceToken = false
    for (let attempt = 0; ; attempt++) {
      if (this.pausedUntil) await this.pausedUntil
      const token = await this.opts.token(forceToken)
      const init: RequestInit = { method: o.method ?? 'GET', headers: { Authorization: `Bearer ${token}` } }
      if (o.body !== undefined) {
        init.body = JSON.stringify(o.body)
        init.headers = { ...init.headers, 'Content-Type': 'application/json' }
      }
      const res = await this.fetch(url, init)

      if (res.status === 429 && attempt < this.maxRetries) {
        const seconds = Number(res.headers.get('Retry-After') ?? '1')
        this.pause((Number.isFinite(seconds) ? seconds : 1) * 1000)
        continue
      }
      if (res.status === 401 && !forceToken) {
        forceToken = true
        continue
      }
      if (res.status >= 500 && attempt < this.maxRetries) {
        await this.sleep(500 * 2 ** attempt)
        continue
      }
      if (!res.ok) {
        const { reason, detail } = errorBody(await res.text().catch(() => ''))
        throw new SpotifyApiError(
          res.status,
          reason,
          `${init.method} ${url.pathname} → ${res.status} ${detail}`.trim(),
          detail,
        )
      }
      // Player commands answer 204, but have also been seen answering 200/202 with an empty or
      // non-JSON body (#59). The command worked, so a body we can't read is not an error.
      const text = res.status === 204 ? '' : await res.text().catch(() => '')
      return parseJson(text) as T
    }
  }

  private pause(ms: number) {
    if (this.pausedUntil) return
    this.pausedUntil = this.sleep(ms).then(() => {
      this.pausedUntil = null
    })
  }

  private async acquire() {
    if (this.inFlight < this.maxInFlight) {
      this.inFlight++
      return
    }
    await new Promise<void>((r) => this.waiting.push(r))
  }

  private release() {
    const next = this.waiting.shift()
    if (next) next()
    else this.inFlight--
  }
}

function parseJson(text: string): unknown {
  if (!text.trim()) return undefined
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

/**
 * Spotify's error bodies: `{ error: { status, message, reason } }` from most endpoints,
 * `{ error, error_description }` from accounts, and plain text from some gateways (a Dev Mode
 * user who isn't on the allowlist gets "Check settings on developer.spotify.com/dashboard…").
 */
function errorBody(text: string): { reason: string | undefined; detail: string } {
  const body = parseJson(text) as {
    error?: string | { message?: string; reason?: string }
    error_description?: string
  } | null
  if (body && typeof body === 'object') {
    if (typeof body.error === 'object' && body.error)
      return { reason: body.error.reason, detail: body.error.message ?? '' }
    if (typeof body.error === 'string')
      return { reason: undefined, detail: body.error_description ?? body.error }
  }
  return { reason: undefined, detail: text.trim().slice(0, 200) }
}
