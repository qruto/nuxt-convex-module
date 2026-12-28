// PARITY: A-11
import { describe, expect, it } from 'vitest'
import { applyConvexSecurityDefaults, convexConnectSrc, convexResourceSrc, keepRouteDefaultSrc, routesOnDefaultSrc, type SecurityRules } from '../../src/runtime/nuxt/csp'

const URL = 'https://happy-otter-123.convex.cloud'
const SITE_URL = 'https://happy-otter-123.convex.site'

function cspOf(rules: SecurityRules): Record<string, unknown> {
  return (rules.headers as Record<string, unknown>).contentSecurityPolicy as Record<string, unknown>
}

describe('convexConnectSrc', () => {
  it('allows the deployment over HTTPS and WebSocket, plus the site URL', () => {
    expect(convexConnectSrc(URL, SITE_URL)).toEqual([
      'https://happy-otter-123.convex.cloud',
      'wss://happy-otter-123.convex.cloud',
      'https://happy-otter-123.convex.site',
      'wss://happy-otter-123.convex.site',
    ])
  })

  it('maps a local http deployment to ws, deduplicated', () => {
    expect(convexConnectSrc('http://127.0.0.1:3210')).toEqual([
      'http://127.0.0.1:3210',
      'ws://127.0.0.1:3210',
    ])
  })

  it('returns [] for missing or unparseable input', () => {
    expect(convexConnectSrc()).toEqual([])
    expect(convexConnectSrc('not a url')).toEqual([])
  })
})

describe('convexResourceSrc', () => {
  it('allows the deployment origin and, when set, the site origin', () => {
    expect(convexResourceSrc(URL)).toEqual(['https://happy-otter-123.convex.cloud'])
    expect(convexResourceSrc(URL, SITE_URL)).toEqual([
      'https://happy-otter-123.convex.cloud',
      'https://happy-otter-123.convex.site',
    ])
  })

  it('deduplicates a site URL equal to the deployment URL (local stubs)', () => {
    expect(convexResourceSrc('http://127.0.0.1:3210', 'http://127.0.0.1:3210')).toEqual(['http://127.0.0.1:3210'])
  })

  it('returns [] for missing input', () => {
    expect(convexResourceSrc()).toEqual([])
  })
})

describe('applyConvexSecurityDefaults', () => {
  const connectSrc = convexConnectSrc(URL, SITE_URL)
  const resourceSrc = convexResourceSrc(URL, SITE_URL)

  it('tightens unset directives to baseline plus the Convex origins', () => {
    const rules: SecurityRules = {}
    applyConvexSecurityDefaults(rules, connectSrc, resourceSrc)

    const csp = cspOf(rules)
    expect(csp['connect-src']).toEqual(['\'self\'', ...connectSrc])
    expect(csp['img-src']).toEqual(['\'self\'', 'data:', ...resourceSrc])
    expect(csp['media-src']).toEqual(['\'self\'', ...resourceSrc])
  })

  it('appends to user-set directives instead of replacing them', () => {
    const rules: SecurityRules = {
      headers: {
        contentSecurityPolicy: {
          'img-src': ['\'self\'', 'https://cdn.example.com'],
        },
      },
    }
    applyConvexSecurityDefaults(rules, connectSrc, resourceSrc)

    expect(cspOf(rules)['img-src']).toEqual(['\'self\'', 'https://cdn.example.com', ...resourceSrc])
  })

  it('reads a directive written as a space-separated string', () => {
    const rules: SecurityRules = {
      headers: {
        contentSecurityPolicy: {
          'connect-src': '\'self\' https://api.example.com',
        },
      },
    }
    applyConvexSecurityDefaults(rules, connectSrc, resourceSrc)

    expect(cspOf(rules)['connect-src']).toEqual(['\'self\'', 'https://api.example.com', ...connectSrc])
  })

  it('keeps what default-src allowed in each directive it writes, which ends the fallback', () => {
    const rules: SecurityRules = {
      headers: {
        contentSecurityPolicy: {
          'default-src': ['\'self\'', 'https://api.example.com'],
        },
      },
    }
    applyConvexSecurityDefaults(rules, connectSrc, resourceSrc)

    const csp = cspOf(rules)
    expect(csp['connect-src']).toEqual(['\'self\'', 'https://api.example.com', ...connectSrc])
    expect(csp['img-src']).toEqual(['\'self\'', 'data:', 'https://api.example.com', ...resourceSrc])
    expect(csp['media-src']).toEqual(['\'self\'', 'https://api.example.com', ...resourceSrc])
  })

  it('reads a default-src written as a space-separated string', () => {
    const rules: SecurityRules = {
      headers: {
        contentSecurityPolicy: {
          'default-src': '\'self\' https://api.example.com',
        },
      },
    }
    applyConvexSecurityDefaults(rules, connectSrc, resourceSrc)

    expect(cspOf(rules)['connect-src']).toEqual(['\'self\'', 'https://api.example.com', ...connectSrc])
  })

  it('takes only places from default-src: its keywords, nonces and hashes stay behind', () => {
    const rules: SecurityRules = {
      headers: {
        contentSecurityPolicy: {
          'default-src': ['\'none\'', '\'unsafe-inline\'', '\'nonce-abc\'', '\'sha256-abc=\'', 'https:'],
        },
      },
    }
    applyConvexSecurityDefaults(rules, connectSrc, resourceSrc)

    expect(cspOf(rules)['connect-src']).toEqual(['\'self\'', 'https:', ...connectSrc])
  })

  it('reads default-src only for a directive the app left unset', () => {
    const rules: SecurityRules = {
      headers: {
        contentSecurityPolicy: {
          'default-src': ['\'self\'', 'https://api.example.com'],
          'connect-src': ['\'self\''],
        },
      },
    }
    applyConvexSecurityDefaults(rules, connectSrc, resourceSrc)

    expect(cspOf(rules)['connect-src']).toEqual(['\'self\'', ...connectSrc])
  })

  it('leaves connect-src on the fallback when there is nothing to add to it', () => {
    const rules: SecurityRules = {
      headers: {
        contentSecurityPolicy: {
          'default-src': ['\'self\'', 'https://api.example.com'],
        },
      },
    }
    applyConvexSecurityDefaults(rules, [], resourceSrc)

    expect(cspOf(rules)['connect-src']).toBeUndefined()
  })

  it('leaves a directive the app turned off with false, which nuxt-security omits from the header', () => {
    const rules: SecurityRules = {
      headers: {
        contentSecurityPolicy: {
          'connect-src': false,
          'media-src': false,
        },
      },
    }
    applyConvexSecurityDefaults(rules, connectSrc, resourceSrc)

    const csp = cspOf(rules)
    expect(csp['connect-src']).toBe(false)
    expect(csp['media-src']).toBe(false)
    expect(csp['img-src']).toEqual(['\'self\'', 'data:', ...resourceSrc])
  })

  it('does not duplicate origins already present', () => {
    const rules: SecurityRules = {
      headers: {
        contentSecurityPolicy: {
          'connect-src': ['\'self\'', 'https://happy-otter-123.convex.cloud'],
        },
      },
    }
    applyConvexSecurityDefaults(rules, connectSrc, resourceSrc)

    expect(cspOf(rules)['connect-src']).toEqual(['\'self\'', ...connectSrc])
  })

  it('leaves a directive entirely untouched when there is nothing to add', () => {
    // The dev path: connect-src additions are withheld so the directive is not
    // materialized — creating `connect-src 'self'` would block the Vite HMR /
    // devtools WebSockets, which run on ports `'self'` does not cover.
    const rules: SecurityRules = {}
    applyConvexSecurityDefaults(rules, [], resourceSrc)

    const csp = cspOf(rules)
    expect(csp['connect-src']).toBeUndefined()
    expect(csp['img-src']).toEqual(['\'self\'', 'data:', ...resourceSrc])
    expect(csp['media-src']).toEqual(['\'self\'', ...resourceSrc])
  })

  it('does not materialize headers when there is nothing to add at all', () => {
    // No Convex URL configured: nothing to allow, so nothing is created either.
    const rules: SecurityRules = {}
    applyConvexSecurityDefaults(rules, [], [])
    expect(rules).toEqual({})
  })

  it('respects headers: false and contentSecurityPolicy: false opt-outs', () => {
    const headersOff: SecurityRules = { headers: false }
    applyConvexSecurityDefaults(headersOff, connectSrc, resourceSrc)
    expect(headersOff.headers).toBe(false)

    const cspOff: SecurityRules = { headers: { contentSecurityPolicy: false } }
    applyConvexSecurityDefaults(cspOff, connectSrc, resourceSrc)
    expect((cspOff.headers as Record<string, unknown>).contentSecurityPolicy).toBe(false)
  })
})

describe('keepRouteDefaultSrc', () => {
  const connect = ['https://a.convex.cloud', 'wss://a.convex.cloud']
  const resource = ['https://a.convex.cloud']
  const global = (): SecurityRules => ({ headers: { contentSecurityPolicy: { 'connect-src': ['\'self\'', ...connect], 'media-src': ['\'self\'', ...resource] } } })
  const route = (csp: Record<string, unknown>): SecurityRules => ({ headers: { contentSecurityPolicy: csp } })
  const keep = (rule: SecurityRules) => {
    for (const found of routesOnDefaultSrc({ '/page': rule })) keepRouteDefaultSrc(found, global(), connect, resource)
  }

  it('gives a route with its own default-src that list plus the Convex origins', () => {
    const rule = route({ 'default-src': ['\'self\'', 'https://cdn.example.com'] })
    keep(rule)
    expect(rule).toEqual(route({
      'default-src': ['\'self\'', 'https://cdn.example.com'],
      'connect-src': ['\'self\'', 'https://cdn.example.com', ...connect],
      'media-src': ['\'self\'', 'https://cdn.example.com', ...resource],
    }))
  })

  it('leaves a route closed by default-src \'none\' closed', () => {
    const rule = route({ 'default-src': ['\'none\''] })
    keep(rule)
    expect(rule).toEqual(route({ 'default-src': ['\'none\''], 'connect-src': false, 'media-src': false }))
  })

  it('leaves a directive the route sets, and a route without default-src', () => {
    const own = route({ 'default-src': ['\'self\''], 'connect-src': ['\'self\''], 'media-src': ['\'self\''] })
    keep(own)
    expect(own).toEqual(route({ 'default-src': ['\'self\''], 'connect-src': ['\'self\''], 'media-src': ['\'self\''] }))
    const plain = route({ 'img-src': ['\'self\''] })
    keep(plain)
    expect(plain).toEqual(route({ 'img-src': ['\'self\''] }))
  })
})

describe('applyConvexSecurityDefaults with keepOpen', () => {
  const connect = ['https://a.convex.cloud']

  it('leaves an unrestricted connect-src unset', () => {
    const rules: SecurityRules = { headers: { contentSecurityPolicy: {} } }
    applyConvexSecurityDefaults(rules, connect, [], { keepOpen: true })
    expect(rules).toEqual({ headers: { contentSecurityPolicy: {} } })
  })

  it('adds the origins to one the app restricts', () => {
    const rules: SecurityRules = { headers: { contentSecurityPolicy: { 'default-src': ['\'self\''] } } }
    applyConvexSecurityDefaults(rules, connect, [], { keepOpen: true })
    expect(rules).toMatchObject({ headers: { contentSecurityPolicy: { 'connect-src': ['\'self\'', ...connect] } } })
  })
})
