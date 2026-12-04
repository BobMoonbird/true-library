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

export interface AuthOptions {
  clientId: string
  /** Must equal a registered redirect URI exactly (ADR-001: origin + BASE_URL). */
  redirectUri: string
  store: AuthStore
  fetch?: typeof fetch
  now?: () => number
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
  private refreshing: Promise<Tokens> | null = null

  constructor(private readonly opts: AuthOptions) {
    this.fetch = opts.fetch ?? globalThis.fetch.bind(globalThis)
    this.now = opts.now ?? Date.now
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
    if (!force && t.expires_at - this.now() > REFRESH_MARGIN_MS) return t.access_token
    return (await this.refresh(t)).access_token
  }

  /** One refresh at a time, shared by every caller that needs it. */
  private refresh(t: Tokens): Promise<Tokens> {
    this.refreshing ??= this.tokenRequest(
      { grant_type: 'refresh_token', refresh_token: t.refresh_token },
      'refresh-failed',
    )
      .then((res) => this.save(res, t))
      .catch(async (e) => {
        // A rejected refresh token means the user must sign in again.
        if (e instanceof AuthError && e.message.includes('invalid_grant'))
          await this.opts.store.setTokens(null)
        throw e
      })
      .finally(() => {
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
