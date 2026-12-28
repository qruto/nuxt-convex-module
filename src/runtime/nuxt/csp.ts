// PARITY: A-11
/**
 * Pure helpers behind the Convex-aware Content Security Policy the module
 * applies when `nuxt-security` is present — shared by the Nitro plugin
 * (`./security`) and the unit tests. Import-free so it runs anywhere.
 */

/**
 * The slice of a nuxt-security rule set this module touches: the resolved
 * options for one route (`rules['/**']` at runtime), where `headers` and
 * `contentSecurityPolicy` may each be `false` when the app switched them off.
 */
export interface SecurityRules {
  headers?: false | {
    contentSecurityPolicy?: false | Record<string, unknown>
    [header: string]: unknown
  }
  [option: string]: unknown
}

function toHttpOrigin(raw?: string): string | undefined {
  if (!raw) return undefined
  try {
    return new URL(raw).origin
  }
  catch {
    return undefined
  }
}

function toWsOrigin(raw?: string): string | undefined {
  if (!raw) return undefined
  try {
    const u = new URL(raw)
    return `${u.protocol === 'https:' ? 'wss:' : 'ws:'}//${u.host}`
  }
  catch {
    return undefined
  }
}

function uniq(values: Array<string | undefined>): string[] {
  return Array.from(new Set(values.filter((v): v is string => Boolean(v))))
}

/**
 * CSP `connect-src` entries the browser needs to reach a Convex deployment: the
 * deployment URL over both HTTPS and WebSocket (the realtime sync channel) and,
 * when configured, the `.site` URL that serves Convex HTTP actions. Returns
 * `[]` for empty or unparseable input.
 */
export function convexConnectSrc(url?: string, siteUrl?: string): string[] {
  return uniq([toHttpOrigin(url), toWsOrigin(url), toHttpOrigin(siteUrl), toWsOrigin(siteUrl)])
}

/**
 * CSP sources for Convex-served resources (`img-src` / `media-src`): files
 * uploaded through `useStorageUrl()` are served from the deployment origin,
 * and files streamed by HTTP actions from the `.site` origin.
 */
export function convexResourceSrc(url?: string, siteUrl?: string): string[] {
  return uniq([toHttpOrigin(url), toHttpOrigin(siteUrl)])
}

/**
 * Apply nuxt-convex-module's secure-by-default, Convex-aware CSP onto a
 * nuxt-security rule set (mutated in place). This tightens the directives we
 * can safely pre-fill — locking network egress and Convex-served media to
 * same-origin plus the Convex deployment — while leaving every other directive
 * (script/style/font, etc.) to nuxt-security's own defaults.
 *
 * For each directive we keep any value the user already set and *append* the
 * Convex origins, so consumers extend (add their own third parties) rather than
 * fight the defaults, and the Convex origins are always present. That covers a
 * directive the user left to `default-src`, whose places carry over. A user who sets
 * `contentSecurityPolicy: false` (CSP disabled) is left untouched, as is a rule
 * set with nothing to add (no Convex URL). With `keepOpen`, a `connect-src`
 * nothing restricts yet stays unset.
 */
export function applyConvexSecurityDefaults(
  rules: SecurityRules,
  connectSrc: string[],
  resourceSrc: string[],
  options: { keepOpen?: boolean } = {},
): void {
  if (connectSrc.length === 0 && resourceSrc.length === 0) return
  if (rules.headers === false) return
  if (typeof rules.headers !== 'object' || rules.headers === null) rules.headers = {}
  const headers = rules.headers

  if (headers.contentSecurityPolicy === false) return // CSP explicitly disabled.
  if (typeof headers.contentSecurityPolicy !== 'object' || headers.contentSecurityPolicy === null) {
    headers.contentSecurityPolicy = {}
  }
  const csp = headers.contentSecurityPolicy

  if (!options.keepOpen || sourcesOf(csp['connect-src']) || sourcesOf(csp['default-src'])) {
    tightenDirective(csp, 'connect-src', ['\'self\''], connectSrc)
  }
  tightenDirective(csp, 'img-src', ['\'self\'', 'data:'], resourceSrc)
  tightenDirective(csp, 'media-src', ['\'self\''], resourceSrc)
}

/** A route's `default-src` stands in for these: nothing the app wrote for the route sets them. */
interface DefaultSrcRoute {
  csp: Record<string, unknown>
  names: Array<'connect-src' | 'media-src'>
}

/**
 * The routes whose own `default-src` covers `connect-src` or `media-src`.
 * nuxt-security merges every rule that matches a route, so a directive the app
 * set on a broader rule, `/**` included, is the one in charge and is left out.
 * Read before {@link applyConvexSecurityDefaults} writes to `/**`.
 */
export function routesOnDefaultSrc(rules: Record<string, SecurityRules>): DefaultSrcRoute[] {
  const covers = (broader: string, route: string) =>
    broader === route || (broader.endsWith('/**') && `${route}/`.startsWith(broader.slice(0, -2)))
  return Object.entries(rules).flatMap(([route, rule]) => {
    const csp = cspOf(rule)
    if (route === '/**' || !csp || !sourcesOf(csp['default-src'])) return []
    const matching = Object.keys(rules).filter(other => covers(other, route)).map(other => cspOf(rules[other]!))
    const names = (['connect-src', 'media-src'] as const).filter(name => matching.every(other => other?.[name] === undefined))
    return [{ csp, names }]
  })
}

/**
 * Keep a route's own `default-src` in charge of `connect-src` and `media-src`.
 * Writing those two on `/**` ended the browser's fallback on every route, so a
 * route that sets `default-src` without them would get the global sources
 * instead of its own. Each is written from the route's places plus the Convex
 * origins; under `'none'` it is left out of that route's header, which falls
 * back to `default-src`.
 */
export function keepRouteDefaultSrc(
  { csp, names }: DefaultSrcRoute,
  global: SecurityRules,
  connectSrc: string[],
  resourceSrc: string[],
): void {
  for (const name of names) {
    const additions = name === 'connect-src' ? connectSrc : resourceSrc
    if (additions.length === 0 || !sourcesOf(cspOf(global)?.[name])) continue
    csp[name] = sourcesOf(csp['default-src'])!.includes('\'none\'') ? false : uniq([...inheritedSources(csp), ...additions])
  }
}

function cspOf(rules: SecurityRules): Record<string, unknown> | undefined {
  const csp = rules.headers ? rules.headers.contentSecurityPolicy : undefined
  return csp || undefined
}

/**
 * Set a CSP directive to the union of its existing value and `additions`,
 * deduplicated and order-preserving. An unset directive starts from `baseline`
 * and what it inherited from `default-src`, since writing it ends the browser's
 * fallback. With no additions the directive is left entirely untouched —
 * materializing the baseline alone would *create* a restriction where
 * nuxt-security's defaults leave the directive open (how `connect-src` stays
 * HMR-safe in dev). So is one the app set to `false`, which nuxt-security
 * leaves out of the header.
 */
function tightenDirective(csp: Record<string, unknown>, name: string, baseline: string[], additions: string[]): void {
  if (additions.length === 0 || csp[name] === false) return
  const existing = sourcesOf(csp[name]) ?? [...baseline, ...inheritedSources(csp)]
  csp[name] = uniq([...existing, ...additions])
}

/** A directive's sources, from the array or the space-separated string nuxt-security accepts; `undefined` when unset. */
function sourcesOf(value: unknown): string[] | undefined {
  if (Array.isArray(value)) return value as string[]
  return typeof value === 'string' ? value.split(/\s+/).filter(Boolean) : undefined
}

/**
 * The places `default-src` allows: `'self'`, hosts and schemes. Its other
 * quoted sources stay behind: `'none'` can't stand beside a source, and
 * keywords, nonces and hashes say nothing about where a request may go.
 */
function inheritedSources(csp: Record<string, unknown>): string[] {
  return (sourcesOf(csp['default-src']) ?? []).filter(source => source === '\'self\'' || !source.startsWith('\''))
}
