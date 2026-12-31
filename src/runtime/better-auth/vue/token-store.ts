import { readTokenClaims } from '../../vue/token-claims'
import { ref, type InjectionKey, type Ref } from 'vue'

// Kept apart from `use-better-auth.ts` so the server plugin can provide a store
// without importing `#convex/auth-client`: an app's client with browser-only
// top-level code then still loads only where `useBetterAuth()` is used.

/**
 * The Convex token state behind `useBetterAuth()`, shared by every call in one
 * app: the cached JWT and the fetch in flight, so concurrent
 * `fetchAccessToken()` callers share the same Better Auth round-trip.
 *
 * @internal
 */
export interface BetterAuthTokenStore {
  cachedToken: Ref<string | null>
  cachedTokenVersion: string | null
  pendingToken: Promise<string | null> | null
  pendingTokenVersion: string | null
  initialTokenUsed: boolean
  /** The session the prefetched token names, when it names one. */
  initialTokenSessionId: string | undefined
}

/** A store with no token yet. @internal */
export function createBetterAuthTokenStore(): BetterAuthTokenStore {
  return {
    cachedToken: ref(null),
    cachedTokenVersion: null,
    pendingToken: null,
    pendingTokenVersion: null,
    initialTokenUsed: false,
    initialTokenSessionId: undefined,
  }
}

/** The key the server plugin provides each request's store under. @internal */
export const BetterAuthTokenStoreKey: InjectionKey<BetterAuthTokenStore> = Symbol('BetterAuthTokenStore')

/**
 * The payload key the server plugin sets when a request carried no Better
 * Auth session at all, and the client may wait for a first use before it
 * loads the Better Auth client. @internal
 */
export const NO_SESSION_KEY = 'convex:betterAuth:noSession'

/** Whether a `Cookie` header carries a Better Auth session cookie, under any prefix. @internal */
export function hasSessionCookie(cookie: string | undefined): boolean {
  return !!cookie && cookie.split(';').some(pair => pair.split('=', 1)[0]!.trim().endsWith('session_token'))
}

/**
 * Whether a request carries anything a session could be read from: a cookie
 * of any name (an app can rename Better Auth's), an `Authorization` header
 * (its bearer plugin), or an API key header under any prefix. Without one the
 * deployment can only answer that nobody is signed in. @internal
 */
export function mayCarrySession(headers: Record<string, string | undefined>): boolean {
  return Object.entries(headers).some(([name, value]) => !!value && /^(?:cookie|authorization)$|api-?key/i.test(name))
}

/** The version a token holds while the session is still loading. @internal */
export const PENDING_AUTH_VERSION = '__pending__'

// Convex JWTs minted by the convex plugin carry the Better Auth session id.
const getTokenSessionId = (token: string) => {
  const sessionId = readTokenClaims(token)?.sessionId
  return typeof sessionId === 'string' ? sessionId : undefined
}

/**
 * Hand a store its prefetched token, once per store: the token covers the gap
 * until the session loads, so the first render reads signed-in.
 *
 * @internal
 */
export function seedInitialToken(store: BetterAuthTokenStore, initialToken: string | null | undefined): void {
  if (store.initialTokenUsed || !initialToken) return
  store.cachedToken.value = initialToken
  store.cachedTokenVersion = PENDING_AUTH_VERSION
  store.initialTokenSessionId = getTokenSessionId(initialToken)
  store.initialTokenUsed = true
}

/** Forget the token, and any fetch in flight, once the session is gone. @internal */
export function clearToken(store: BetterAuthTokenStore): void {
  store.cachedToken.value = null
  store.cachedTokenVersion = null
  store.pendingToken = null
  store.pendingTokenVersion = null
}
