import { computed } from 'vue'
import { defineNuxtPlugin, useRuntimeConfig, useState, useRequestEvent, useRequestHeaders, useResponseHeader } from '#app'
import ConvexClientClass from '#convex/client-class'
import { ConvexClientKey } from '../../vue/client'
import { CONVEX_INITIAL_TOKEN_KEY, closeAfterRender } from '../../nuxt/config'
import { convexBetterAuthNuxt } from '../nuxt/server'
import { ConvexAuthStateKey, type ConvexAuthState } from '../../vue/auth/index'
import { markPrivateResponse } from '../../nuxt/private-response'
import { stripTrailingSlashes } from '../../nuxt/strip-trailing-slashes'
import { CACHING_HEADERS, isSharedRender, isStoredForEveryone, NO_SESSION_CONTEXT_KEY, type RenderContext } from '../nuxt/shared-render'
import { BetterAuthTokenStoreKey, createBetterAuthTokenStore, hasSessionCookie, mayCarrySession, NO_SESSION_KEY, seedInitialToken } from './token-store'

/**
 * Prefetch the Convex JWT for SSR and stash it in `initialToken`. Resolves
 * `true` once the deployment answered, `false` when the prefetch failed.
 *
 * Exported for unit tests.
 * @internal
 */
export async function prefetchAuthToken(
  event: ReturnType<typeof useRequestEvent>,
  initialToken: ReturnType<typeof useState<string | null>>,
  cacheControl: { value: unknown },
): Promise<boolean> {
  try {
    const token = await convexBetterAuthNuxt(event!).getToken()
    initialToken.value = token ?? null
    if (token && event) {
      // The token is serialized into the client-readable SSR payload
      // (`window.__NUXT__`), and any `preloadAuthQuery` data rides the same
      // payload — so this response body carries a per-user secret. Forbid
      // shared/browser caching by default so an authenticated page can never
      // be replayed to a different user from a CDN or proxy. The mark keeps
      // it so when the page or a route rule sets a caching header later.
      cacheControl.value = 'private, no-store'
      markPrivateResponse(event)
    }
    return true
  }
  catch (error) {
    console.warn('[nuxt-convex-module] Failed to prefetch auth token for SSR:', error)
    return false
  }
}

/** What `isSharedRender` reads off this request. */
function renderContext(event: NonNullable<ReturnType<typeof useRequestEvent>>): RenderContext {
  const context = event.context as { _nitro?: { routeRules?: Record<string, unknown> }, cache?: unknown }
  return {
    routeRules: context._nitro?.routeRules,
    cache: context.cache,
    headers: Object.fromEntries(CACHING_HEADERS.map(name => [name, event.node?.res?.getHeader?.(name)])),
  }
}

/**
 * Server-side Better Auth bootstrap.
 *
 * Mirrors the Next.js parity layer that calls `getToken()` from the root
 * server layout and passes it as `initialToken` to `ConvexBetterAuthProvider`.
 *
 * The token is stashed into a Nuxt `useState` (`CONVEX_INITIAL_TOKEN_KEY`) so
 * the client plugin can hand it to `useBetterAuth(initialToken)` before the
 * first Convex `setAuth` call — avoiding an extra Better Auth round-trip on
 * first paint.
 */
export default defineNuxtPlugin({
  name: 'nuxt-convex-module:better-auth:server',
  async setup(nuxtApp) {
    const initialToken = useState<string | null>(CONVEX_INITIAL_TOKEN_KEY, () => null)

    // PARITY: D-13
    // This request's own token store for `useBetterAuth()`, seeded below with
    // the prefetched token: a signed-in visitor's render reads signed-in, as the
    // browser does from the same token, and no other visitor's render sees it.
    const tokenStore = createBetterAuthTokenStore()
    nuxtApp.vueApp.provide(BetterAuthTokenStoreKey, tokenStore)

    // Provide a Convex client on SSR so composables like `useMutation` /
    // `useAction` that call `useConvex()` during component setup don't throw.
    // The WebSocket is opened lazily on first subscription — `usePreloadedQuery`
    // and `usePreloadedAuthQuery` short-circuit on the server, so no
    // subscriptions are created during SSR.
    const url = stripTrailingSlashes(useRuntimeConfig().public.convex.url || '')
    const ssrClient = url ? new ConvexClientClass(url) : undefined
    if (ssrClient) {
      nuxtApp.vueApp.provide(ConvexClientKey, ssrClient)
      // PARITY: D-14
      closeAfterRender(nuxtApp, ssrClient)
    }

    // Provide a stub auth state for SSR so components calling `useConvexAuth`
    // (e.g. via `usePreloadedAuthQuery`) don't throw. `isLoading: true` makes
    // preloaded query helpers return the server-prefetched value during SSR
    // and defer the live query to the client plugin.
    const ssrAuthState: ConvexAuthState = {
      isLoading: computed(() => true),
      isAuthenticated: computed(() => false),
      isRefreshing: computed(() => false),
    }
    nuxtApp.vueApp.provide(ConvexAuthStateKey, ssrAuthState)

    // A prerendered page has no visitor, so there is no session to prefetch:
    // skip the per-route Better Auth round-trip (and, with no site URL, the
    // per-route warning). The payload is the same either way — a null token.
    // PARITY: A-22
    // Nor on a page stored for every visitor: the browser asks for its own.
    const event = useRequestEvent()
    if (event && !import.meta.prerender && !isStoredForEveryone(event)) {
      // Taken before the await: the Nuxt context it needs is gone after it.
      const cacheControl = useResponseHeader('Cache-Control')
      const noSession = useState<boolean>(NO_SESSION_KEY, () => false)
      const headers = useRequestHeaders()
      // PARITY: A-24
      // A request with nothing to read a session from (a first visit, a
      // crawler) has no token to ask the deployment for.
      const answered = !mayCarrySession(headers) || await prefetchAuthToken(event, initialToken, cacheControl)
      seedInitialToken(tokenStore, initialToken.value)
      // PARITY: D-18
      // No session cookie, and the deployment confirmed no token: the browser
      // can wait for a first use before it downloads the Better Auth client.
      // Never on a render other visitors may be served.
      noSession.value = answered && !initialToken.value && !hasSessionCookie(headers.cookie)
        && !isSharedRender(renderContext(event))
      // A page may set a caching header as it renders, after this plugin ran:
      // check again once it has, before the payload is written.
      nuxtApp.hooks.hook('app:rendered', () => {
        if (noSession.value && isSharedRender(renderContext(event))) noSession.value = false
        // For the response hook (`../nuxt/no-session-vary`): a header set after
        // this, once the payload is written, cannot take the flag back.
        const context = event.context as Record<string, unknown>
        context[NO_SESSION_CONTEXT_KEY] = noSession.value
      })
    }
  },
})
