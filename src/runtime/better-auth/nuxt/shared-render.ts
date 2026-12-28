// PARITY: D-18
// Whether a render may be served to visitors other than the one it was made
// for. Free of `#app` and Nitro imports: both auth integrations' server code
// and the Nitro response hooks read it.

/** Set on a request whose payload says the server saw no session (`event.context`). @internal */
export const NO_SESSION_CONTEXT_KEY = 'convexNoSession'

/** The parts of a request event `isSharedRender` reads. */
export interface RenderContext {
  /** Nitro's matched route rules (`event.context._nitro.routeRules`), `swr` normalised into `cache`, `isr` kept as it is. */
  routeRules?: Record<string, unknown>
  /** Set by Nitro's cached handler on the render it caches (`event.context.cache`). */
  cache?: unknown
  /** The response's caching headers as the render sees them, by lower-case name. */
  headers?: Record<string, unknown>
}

/** The headers that let a cache keep a response, the ones a single host reads included. @internal */
export const CACHING_HEADERS = [
  'cache-control',
  'cdn-cache-control',
  'surrogate-control',
  'netlify-cdn-cache-control',
  'vercel-cdn-cache-control',
  'cloudflare-cdn-cache-control',
] as const

/** A header's value as one string; `''` when unset. */
function headerText(value: unknown): string {
  if (Array.isArray(value)) return value.join(',')
  return typeof value === 'string' || typeof value === 'number' ? String(value) : ''
}

/** Whether a caching header lets a cache other than this browser's keep the response. */
function storesForOthers(name: (typeof CACHING_HEADERS)[number], value: string): boolean {
  const directives = value.toLowerCase().split(',').map(directive => directive.trim().split('=')[0]!).filter(Boolean)
  if (directives.length === 0 || directives.includes('private') || directives.includes('no-store')) return false
  // The others speak only to shared caches.
  if (name !== 'cache-control') return true
  return directives.includes('public') || directives.includes('s-maxage') || directives.includes('max-age')
}

/**
 * Whether this render may be served to other visitors: Nitro caches it (its
 * cached handler marks the render, or a `cache`/`swr`/`isr`/`prerender`
 * rule matches), or a caching header lets a shared cache keep it. Nitro's
 * cached handler renders with no cookie (only the `varies` headers reach
 * it), so a cached render always looks signed out: its payload must not tell
 * every browser that reads it there is no session. Read off Nitro's own
 * rules, not `getRouteRules()` from `#app`, which folds the caching rules
 * into `payload`.
 *
 * @internal
 */
export function isSharedRender({ routeRules = {}, cache, headers = {} }: RenderContext): boolean {
  // `payload`: what Nuxt folds `cache`/`swr`/`isr` into, should a merged rule set carry it.
  if (cache || routeRules.cache || routeRules.swr || routeRules.isr || routeRules.prerender || routeRules.payload) return true
  const ruleHeaders = Object.fromEntries(Object.entries((routeRules.headers ?? {}) as Record<string, unknown>).map(([name, value]) => [name.toLowerCase(), value]))
  return CACHING_HEADERS.some(name => storesForOthers(name, headerText(headers[name])) || storesForOthers(name, headerText(ruleHeaders[name])))
}

/** The parts of a request event `isStoredForEveryone` reads. */
export interface StoredRouteEvent {
  req?: { method?: string }
  context: object
}

// PARITY: A-22
/**
 * Whether the response to this request is stored and served to every visitor:
 * Nitro's cached handler is producing it, or a caching route rule matches.
 * Such a response is produced signed out. Nitro strips the request's cookies
 * for its cached handler but keeps `event.context`, and an `isr` response is
 * stored by the host after Nitro has finished, cookies and all.
 *
 * Rules cache only `GET` and `HEAD`. A cache that varies on `Cookie` keeps
 * one entry per visitor, so its responses may be personal, unless an `isr` or
 * `prerender` rule has the host store them by path as well.
 *
 * @internal
 */
export function isStoredForEveryone({ req, context }: StoredRouteEvent): boolean {
  const { _nitro, cache } = context as { _nitro?: { routeRules?: Record<string, unknown> }, cache?: { options?: unknown } }
  const { isr, prerender, swr, cache: rule } = _nitro?.routeRules ?? {}
  const read = ['GET', 'HEAD'].includes(req?.method ?? 'GET')
  if (read && (isr || prerender)) return true
  if (cache) return !variesOnCookie(cache.options)
  return read && Boolean(rule ? !variesOnCookie(rule) : swr)
}

function variesOnCookie(options: unknown): boolean {
  const varies = (options as { varies?: unknown } | undefined)?.varies
  return Array.isArray(varies) && varies.some(name => String(name).toLowerCase() === 'cookie')
}
