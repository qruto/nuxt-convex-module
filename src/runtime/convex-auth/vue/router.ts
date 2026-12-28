import { getCurrentInstance } from 'vue'

/** The part of a vue-router instance the URL cleanup needs. */
interface UrlRouter {
  replace: (to: string) => unknown
  options: { history: { base: string, location: string } }
  currentRoute: { value: { query: object } }
  afterEach: (guard: () => void) => () => void
}

/**
 * The app's router, if it has one. Read from the app rather than through
 * `vue-router`'s injection key, so plain Vue without the router still works.
 *
 * @internal
 */
export function useAppRouter(): UrlRouter | undefined {
  return getCurrentInstance()?.appContext.config.globalProperties.$router as UrlRouter | undefined
}

/**
 * Start the auth client once the address bar has its query again. Nuxt hydrates
 * a prerendered page without the query and restores it right after, so an auth
 * client started in between finds no OAuth code on the page it returned to.
 *
 * @internal
 */
export function afterDeferredRoute(router: UrlRouter | undefined, start: () => void): void {
  const held = router !== undefined
    && Object.keys(router.currentRoute.value.query).length > 0
    && !router.options.history.location.includes('?')
  if (!held) return start()
  const stop = router.afterEach(() => {
    stop()
    start()
  })
}

/**
 * A `replaceUrl` for the ambient sign-ins that goes through the app's router.
 *
 * The router keeps its own copy of the URL. After upstream's bare
 * `history.replaceState`, the route still carries the OAuth callback params,
 * and the router's next navigation writes them back into history. The router
 * prepends its base, so the path is handed over without it.
 *
 * Returns `undefined`, upstream's default, without a router or with hash
 * history, where the route is in the hash and the callback params are not.
 *
 * @internal
 */
export function routerReplaceUrl(router: UrlRouter | undefined): ((url: string) => void) | undefined {
  if (router === undefined) return undefined
  const base = router.options.history.base
  if (base.includes('#')) return undefined
  return (url) => {
    const { pathname, search, hash } = new URL(url)
    const inBase = base !== '' && (pathname === base || pathname.startsWith(`${base}/`))
    void router.replace((inBase ? pathname.slice(base.length) || '/' : pathname) + search + hash)
  }
}
