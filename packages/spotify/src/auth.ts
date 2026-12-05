import { ACCOUNTS_URL, REFRESH_MARGIN_MS, SCOPES } from './config'
import { authorizeUrl, challengeFor, createVerifier } from './pkce'

export interface Tokens {
  access_token: string
  refresh_token: string
  /** Epoch ms. */
  expires_at: number
  scope: string
}

export interface PendingLogin {
  verifier: string
  state: string
  created_at: number
}

/** Where tokens and the in-flight login live. The app backs this with IndexedDB; tests use memory. */
export interface AuthStore {
  getTokens(): Promise<Tokens | null>
  setTokens(t: Tokens | null): Promise<void>
  getPending(): Promise<PendingLogin | null>
  setPending(p: PendingLogin | null): Promise<void>
}

export function memoryAuthStore(initial: { tokens?: Tokens; pending?: PendingLogin } = {}): AuthStore {
  let tokens = initial.tokens ?? null
  let pending = initial.pending ?? null
  return {
    getTokens: async () => tokens,
    setTokens: async (t) => {
      tokens = t
    },
    getPending: async () => pending,
    setPending: async (p) => {
      pending = p
    },
  }
}

export class AuthError extends Error {
  constructor(
    message: string,
    readonly code: 'not-signed-in' | 'state-mismatch' | 'denied' | 'exchange-failed' | 'refresh-failed',
  ) {
    super(message)
    this.name = 'AuthError'
  }
}

/**
 * Runs `fn` while holding a lock that every tab of the app shares, so only one tab refreshes at a
 * time. Spotify may rotate the refresh token, so two tabs refreshing at once would leave one of
 * them holding a dead token (#43).
 */
export type AuthLock = <T>(fn: () => Promise<T>) => Promise<T>

const LOCK_NAME = 'tl-spotify-token-refresh'

/** In-process fallback: a promise chain per lock name. */
const localQueues = new Map<string, Promise<unknown>>()
function localLock<T>(name: string, fn: () => Promise<T>): Promise<T> {
  const prev = localQueues.get(name) ?? Promise.resolve()
  const run = prev.then(fn, fn)
  const tail = run.catch(() => undefined)
  localQueues.set(name, tail)
  void tail.then(() => {
    if (localQueues.get(name) === tail) localQueues.delete(name)
  })
  return run
}

interface WebLocks {
  request<T>(name: string, cb: () => Promise<T>): Promise<T>
}

/** Web Locks API when the platform has it (every current browser, Safari 15.4+), else in-process. */
export const defaultAuthLock: AuthLock = (fn) => {
  const locks = (globalThis as { navigator?: { locks?: WebLocks } }).navigator?.locks
  return locks ? locks.request(LOCK_NAME, fn) : localLock(LOCK_NAME, fn)
}

export interface AuthOptions {
  clientId: string
  /** Must equal a registered redirect URI exactly (ADR-001: origin + BASE_URL). */
  redirectUri: string
  store: AuthStore
  fetch?: typeof fetch
  now?: () => number
  /** Cross-tab lock around refreshes. Defaults to the Web Locks API. */
  lock?: AuthLock
  /** Called when the tokens are gone for good (Spotify rejected the refresh token). */
  onSessionLost?: () => void
}

interface TokenResponse {
  access_token: string
  refresh_token?: string
  expires_in: number
  scope: string
}

/**
 * Authorization Code + PKCE, all in the browser. No client secret exists anywhere.
 * Login redirects back to the app root with ?code=…&state=…; call completeLogin() on start-up.
 */
export class SpotifyAuth {
  private readonly fetch: typeof fetch
  private readonly now: () => number
  private readonly lock: AuthLock
  private refreshing: Promise<Tokens> | null = null

  constructor(private readonly opts: AuthOptions) {
    this.fetch = opts.fetch ?? globalThis.fetch.bind(globalThis)
    this.now = opts.now ?? Date.now
    this.lock = opts.lock ?? defaultAuthLock
  }

  /** Returns the Spotify authorize URL; the caller navigates to it. */
  async beginLogin(): Promise<string> {
    const verifier = createVerifier()
    const state = createVerifier(24)
    await this.opts.store.setPending({ verifier, state, created_at: this.now() })
    return authorizeUrl({
      clientId: this.opts.clientId,
      redirectUri: this.opts.redirectUri,
      scopes: SCOPES,
      state,
      challenge: await challengeFor(verifier),
    })
  }

  /**
   * If `url` is a login callback, exchange the code and store tokens. Returns the URL with the
   * OAuth parameters removed (for history.replaceState), or null if `url` is not a callback.
   */
  async completeLogin(url: string): Promise<string | null> {
    const u = new URL(url)
    const code = u.searchParams.get('code')
    const error = u.searchParams.get('error')
    if (!code && !error) return null
    const state = u.searchParams.get('state')
    for (const k of ['code', 'state', 'error']) u.searchParams.delete(k)
    const clean = u.toString()

    const pending = await this.opts.store.getPending()
    await this.opts.store.setPending(null)
    if (error) throw new AuthError(`Spotify login failed: ${error}`, 'denied')
    if (!pending || pending.state !== state)
      throw new AuthError('Login state did not match', 'state-mismatch')

    const res = await this.tokenRequest(
      {
        grant_type: 'authorization_code',
        code: code as string,
        redirect_uri: this.opts.redirectUri,
        code_verifier: pending.verifier,
      },
      'exchange-failed',
    )
    await this.save(res, null)
    return clean
  }

  async isSignedIn(): Promise<boolean> {
    return (await this.opts.store.getTokens()) !== null
  }

  async signOut(): Promise<void> {
    await this.opts.store.setTokens(null)
  }

  /** A valid access token, refreshed when it is within 5 minutes of expiry (or when `force`). */
  async accessToken(force = false): Promise<string> {
    const t = await this.opts.store.getTokens()
    if (!t) throw new AuthError('Not signed in', 'not-signed-in')
    if (!force && !this.expiring(t)) return t.access_token
    return (await this.refresh(t, force)).access_token
  }

  private expiring(t: Tokens): boolean {
    return t.expires_at - this.now() <= REFRESH_MARGIN_MS
  }

  /**
   * One refresh at a time: shared by every caller in this tab, and serialised across tabs by the
   * lock. Inside the lock the tokens are read again, because another tab may have refreshed (and
   * rotated the refresh token) while this one waited.
   */
  private refresh(seen: Tokens, force: boolean): Promise<Tokens> {
    this.refreshing ??= this.lock(async () => {
      const current = await this.opts.store.getTokens()
      if (!current) throw new AuthError('Not signed in', 'not-signed-in')
      // Someone else already refreshed: use their tokens instead of spending the refresh token.
      if (current.access_token !== seen.access_token && !this.expiring(current)) return current
      if (!force && !this.expiring(current)) return current
      try {
        const res = await this.tokenRequest(
          { grant_type: 'refresh_token', refresh_token: current.refresh_token },
          'refresh-failed',
        )
        return await this.save(res, current)
      } catch (e) {
        // A rejected refresh token means the user must sign in again, unless the tokens changed
        // underneath us (a tab without the lock, or a new sign-in) in the meantime.
        if (e instanceof AuthError && e.message.includes('invalid_grant')) {
          const now = await this.opts.store.getTokens()
          if (now && now.refresh_token !== current.refresh_token) return now
          await this.opts.store.setTokens(null)
          this.opts.onSessionLost?.()
        }
        throw e
      }
    }).finally(() => {
      this.refreshing = null
    })
    return this.refreshing
  }

  private async tokenRequest(body: Record<string, string>, code: AuthError['code']): Promise<TokenResponse> {
    const res = await this.fetch(`${ACCOUNTS_URL}/api/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: this.opts.clientId, ...body }),
    })
    if (!res.ok) {
      const detail = await res.text().catch(() => '')
      throw new AuthError(`Token request failed (${res.status}): ${detail}`, code)
    }
    return (await res.json()) as TokenResponse
  }

  private async save(res: TokenResponse, previous: Tokens | null): Promise<Tokens> {
    const tokens: Tokens = {
      access_token: res.access_token,
      // Spotify may rotate the refresh token; keep the old one if it doesn't.
      refresh_token: res.refresh_token ?? previous?.refresh_token ?? '',
      expires_at: this.now() + res.expires_in * 1000,
      scope: res.scope,
    }
    await this.opts.store.setTokens(tokens)
    return tokens
  }
}
