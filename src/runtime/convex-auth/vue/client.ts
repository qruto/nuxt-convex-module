/**
 * Binds Convex Auth's session engine to Vue: a port of `@convex-dev/auth`'s
 * `react/client.tsx`.
 */
import type { IsAuthenticatedFn, TokenBundle } from '@convex-dev/auth'
import type { AuthClient } from '@convex-dev/auth/browser'
import type { AuthTokenFetcher } from 'convex/browser'
import { computed, inject, onMounted, onScopeDispose, provide, shallowRef, watch, type ComputedRef, type InjectionKey } from 'vue'
import type { ConvexAuthState } from '../../vue/auth/index'
import type { ConvexVueClient } from '../../vue/client'
import { useQueriesHelper } from '../../vue/composables/use-queries'
import { readTokenClaims } from '../../vue/token-claims'
import type { AuthSignInApi } from '../upstream/browser/ambientSignInClient'
import type { SlimTokenBundle } from '../upstream/lib/types'

export type { AuthSignInApi }

const ConvexAuthSignInApiKey: InjectionKey<AuthSignInApi> = Symbol('ConvexAuthSignInApi')

/**
 * The {@link AuthSignInApi} for the surrounding auth provider.
 *
 * The sign-in composables call this to run their sign-in function instead of
 * reaching for `useMutation`/`useAction`, which is what keeps them working
 * under either session model. Throws when used outside an auth provider.
 */
export function useAuthSignInApi(): AuthSignInApi {
  const signInApi = inject(ConvexAuthSignInApiKey, undefined)
  if (signInApi === undefined) {
    throw new Error(
      'useAuthSignInApi must be used below `provideConvexAuth` (or within a <ConvexAuthProvider>).',
    )
  }
  return signInApi
}

/** The value exposed by {@link useAuthActions}. */
export type ConvexAuthActionsContextType = {
  /**
   * Initialize or refresh a session.
   *
   * A SPA client will receive a full {@link TokenBundle} so it can access the
   * refresh token for direct session refreshing. An SSR client will receive a
   * {@link SlimTokenBundle} which doesn't include the refresh token (that
   * value is in an httpOnly cookie, not reachable by client JS code).
   */
  setSession: (session: TokenBundle | SlimTokenBundle) => Promise<void>
  /** Sign out: revoke the session on the server and clear it locally. */
  signOut: () => Promise<void>
}

export const ConvexAuthActionsKey: InjectionKey<ConvexAuthActionsContextType> = Symbol('ConvexAuthActions')

/**
 * The bound {@link AuthClient}. The sign-in methods read it. Apps do not use it.
 */
export const AuthClientKey: InjectionKey<AuthClient> = Symbol('AuthClient')

/** The current access token (a JWT), or null when signed out. */
export const ConvexAuthTokenKey: InjectionKey<ComputedRef<string | null>> = Symbol('ConvexAuthToken')

/** The auth state `provideConvexWithAuth` consumes, as {@link provideAuth} returns it. */
type ConvexAuthInternal = {
  isLoading: () => boolean
  /** Whether the session has begun to load. A page the server rendered hydrates first. */
  hasStarted: () => boolean
  isAuthenticated: () => boolean
  fetchAccessToken: AuthTokenFetcher
  authVersion: () => string | undefined
}

/** The session an access token belongs to: its `sub` claim, which a refresh keeps. */
const sessionOf = (token: string | null): string | undefined => token === null ? undefined : readTokenClaims(token)?.sub

const ConvexAuthInternalKey: InjectionKey<ConvexAuthInternal> = Symbol('ConvexAuthInternal')

/**
 * The session's own auth state: whether it is still loading, and whether
 * there is a session. Unlike `useConvexAuth`, it does not wait for the
 * Convex connection to accept the token, so it answers right after a
 * sign-in. The `convex-auth` route middleware decides by it.
 */
export function useAuth(): ConvexAuthInternal {
  const auth = inject(ConvexAuthInternalKey, undefined)
  if (auth === undefined) {
    throw new Error('useAuth must be used below `provideConvexAuth` (or within a <ConvexAuthProvider>).')
  }
  return auth
}

/**
 * Watches the app's `isAuthenticated` query and signs the client out when its
 * session is revoked server-side.
 *
 * The subscription (only active once the client itself authenticates) makes
 * revocation reactive: when a session is deleted, the query re-runs, the
 * result flips to `false`, and the local session is cleared without waiting
 * for the access token to expire.
 *
 * Upon `false`, it ends the session ({@link endSession}). In addition to
 * clearing client signed-in state, under SSR it clears the cookies holding the
 * dead tokens.
 *
 * Upstream's `<SessionWatcher>` reads the auth client and the Convex auth
 * state from context, and its `useQuery` reads the Convex client the
 * provider renders. A Vue component cannot inject what it provides itself,
 * and the provider calls this in its own `setup`, so all three arrive as
 * arguments: the query runs on the client the provider authenticates, not
 * on one an ancestor provides.
 */
export function useSessionWatcher(
  authClient: AuthClient,
  isAuthenticated: IsAuthenticatedFn,
  { isAuthenticated: isClientAuthenticated }: ConvexAuthState,
  client: ConvexVueClient,
): void {
  // `useQuery(isAuthenticated, … ? {} : 'skip')`, on `client`.
  const results = useQueriesHelper(
    () => (isClientAuthenticated.value ? { session: { query: isAuthenticated, args: {} } } : {} as Record<string, never>),
    (query, args, { journal }) => client.watchQuery(query, args, journal ? { journal } : {}),
  )
  const hasLiveSession = computed(() => {
    const result = results.value.session as boolean | undefined | Error
    if (result instanceof Error) throw result
    return result
  })
  if (!import.meta.server) {
    // PARITY: F-20
    // Fixes an upstream bug: a new session, as after a password recovery, can
    // be stored just before the old one is reported revoked, and signing out
    // then would end the new one.
    let watched: string | undefined
    watch(isClientAuthenticated, (authenticated) => {
      if (authenticated) watched = sessionOf(authClient.getAccessToken())
    }, { immediate: true, flush: 'sync' })
    watch(
      () => hasLiveSession.value === false,
      (revoked) => {
        if (revoked && sessionOf(authClient.getAccessToken()) === watched) void endSession(authClient, watched)
      },
    )
  }
}

/** The session each client was last told is over. */
const endedSessions = new WeakMap<AuthClient, string | undefined>()

/**
 * Whether `accessToken` belongs to a session the client was told is over. A
 * refresh that still gets such a token signs that session out itself.
 */
export function isEndedSession(authClient: AuthClient, accessToken: string): boolean {
  return endedSessions.has(authClient) && sessionOf(accessToken) === endedSessions.get(authClient)
}

/**
 * End `session`, and keep one that has replaced it.
 *
 * `signOut` ends whatever session it finds and clears what is stored once its
 * request returns, and by then another tab may have signed in. A refresh takes
 * turns with the other tabs: it clears a revoked session, picks up a new one,
 * and signs out one that still refreshes ({@link isEndedSession}).
 */
async function endSession(authClient: AuthClient, session: string | undefined): Promise<void> {
  endedSessions.set(authClient, session)
  const remains = () => {
    const token = authClient.getAccessToken()
    return token !== null && sessionOf(token) === session
  }
  const refresh = () => authClient.fetchAccessToken({ forceRefreshToken: true })
  try {
    await refresh()
    // A token that another tab has just refreshed is returned without a refresh.
    if (remains()) await refresh()
  }
  catch {
    // Offline: only what this browser holds can be cleared.
  }
  if (remains()) await authClient.signOut()
}

/**
 * Where {@link provideAuth} provides and when it starts. The default is the
 * calling component: its descendants, its mount, its scope. The Nuxt plugin
 * passes the app instead.
 */
export interface AuthProviderTarget {
  provide: <T>(key: InjectionKey<T>, value: T) => void
  onMounted: (start: () => void) => void
  onUnmounted: (stop: () => void) => void
}

const COMPONENT: AuthProviderTarget = { provide, onMounted, onUnmounted: onScopeDispose }

/**
 * Binds an {@link AuthClient} to Vue and provides the sign-in api, the
 * actions, and the token. Called by `provideConvexAuth`, which passes the
 * returned auth state to `provideConvexWithAuth`.
 *
 * Upstream's `<AuthProvider>` puts that state in a context for a module-level
 * `useAuth` to read. Here it is the return value as well, for the same reason
 * as in {@link useSessionWatcher}.
 */
export function provideAuth({
  authClient,
  signInApi,
}: {
  authClient: AuthClient
  /** How the sign-in composables execute their sign-in functions. See {@link AuthSignInApi}. */
  signInApi: AuthSignInApi
}, target: AuthProviderTarget = COMPONENT): ConvexAuthInternal {
  // Before `init()` reads storage the snapshot is the loading state, on the
  // server and in the browser alike. `init()` runs after mount, so the first
  // client render matches the server's.
  const state = shallowRef(authClient.getSnapshot())
  let started = false

  if (!import.meta.server) {
    const unsubscribe = authClient.subscribe(() => {
      state.value = authClient.getSnapshot()
    })
    target.onMounted(() => {
      started = true
      void authClient.init()
    })
    target.onUnmounted(() => {
      unsubscribe()
      authClient.dispose()
    })
  }

  const fetchAccessToken: AuthTokenFetcher = args => authClient.fetchAccessToken(args)

  const authState = {
    isLoading: () => state.value.isLoading,
    hasStarted: () => started,
    isAuthenticated: () => state.value.isAuthenticated,
    fetchAccessToken,
    // PARITY: F-19
    // Fixes an upstream bug: signing in over an existing session left the
    // Convex connection on the first session until its next token refresh.
    authVersion: () => sessionOf(state.value.token),
  }

  const actions: ConvexAuthActionsContextType = {
    setSession: authClient.setSession,
    signOut: authClient.signOut,
  }

  target.provide(AuthClientKey, authClient)
  target.provide(ConvexAuthInternalKey, authState)
  target.provide(ConvexAuthSignInApiKey, signInApi)
  target.provide(ConvexAuthActionsKey, actions)
  target.provide(ConvexAuthTokenKey, computed(() => state.value.token))

  return authState
}
