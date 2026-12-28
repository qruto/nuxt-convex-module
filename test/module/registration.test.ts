// PARITY: A-01, A-09, A-11, D-19
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join, relative, sep } from 'node:path'
import { loadNuxt } from '@nuxt/kit'
import type { Nuxt, NuxtOptions } from '@nuxt/schema'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { APP_COMPONENTS, APP_IMPORTS, SERVER_IMPORTS, autoImportedAs, isExcluded } from '../../src/registry'

// What the module registers into a Nuxt app, observed on a real Nuxt instance
// — `loadNuxt` with `ready: true` runs the module's setup and nothing else, in
// seconds, with no build. The e2e fixtures exercise the same wiring end to
// end but never look at it; the unit tests cover the pure helpers. This is
// the only place a renamed auto-import, a dropped alias, a wrong
// `resolver.resolve()` path or a lost route rule is visible before a user
// hits it.
//
// Kit registers imports, components and middleware through hooks that run
// later in the build (`imports:extend`, `components:extend`, `nitro:config`,
// `app:resolve`), so those are read by calling the hook with an empty
// collector. Everything else lands on `nuxt.options` synchronously.

const fixture = fileURLToPath(new URL('../fixtures/registration', import.meta.url))
// `/`-separated like the paths kit's resolver registers, so the prefix check
// below holds on Windows too.
const moduleDir = fileURLToPath(new URL('../../src', import.meta.url)).split(sep).join('/')

type Registered = {
  options: NuxtOptions
  imports: string[]
  components: Array<{ pascalName: string, filePath: string, export?: string }>
  serverImports: string[]
  middleware: Array<{ name: string, path: string, global?: boolean }>
}

/**
 * Nuxt's own `nitro:config` hooks write into a real Nitro config
 * (`config.virtual[…] = …`, `config.alias.x = …`). This stands in for one:
 * any missing property becomes another stand-in, so every such write lands
 * somewhere; only the field this test reads is a real array.
 */
function nitroConfigStub(): Record<string, unknown> {
  const vivify = (): Record<string, unknown> => new Proxy({} as Record<string, unknown>, {
    get(target, key) {
      if (typeof key === 'symbol') return undefined
      if (key === 'push' || key === 'unshift') return () => 0
      if (!(key in target)) target[key] = vivify()
      return target[key]
    },
  })
  const config = vivify()
  config.imports = { imports: [] as Array<{ name: string }> }
  return config
}

async function load(overrides: Record<string, unknown> = {}, nuxtOverrides: Record<string, unknown> = {}): Promise<{ nuxt: Nuxt, registered: Registered }> {
  const nuxt = await loadNuxt({ cwd: fixture, dev: false, ready: true, overrides: { ...nuxtOverrides, convex: overrides } as never })
  // Nuxt and nuxt-security register through the same hooks; keep this module's.
  const ours = <T extends { from?: string, filePath?: string, path?: string }>(entries: T[]) =>
    entries.filter(e => (e.from ?? e.filePath ?? e.path ?? '').startsWith(moduleDir))
  const imports: Array<{ name: string, from: string }> = []
  await nuxt.callHook('imports:extend', imports as never)
  const components: Registered['components'] = []
  await nuxt.callHook('components:extend', components as never)
  const nitro = nitroConfigStub() as { imports: { imports: Array<{ name: string, from: string }> } }
  await nuxt.callHook('nitro:config', nitro as never)
  const app = { middleware: [] as Registered['middleware'] }
  await nuxt.callHook('app:resolve', app as never)
  return {
    nuxt,
    registered: {
      options: nuxt.options,
      imports: ours(imports).map(i => (i as { as?: string }).as ?? i.name),
      components: ours(components),
      serverImports: ours(nitro.imports.imports).map(i => (i as { as?: string }).as ?? i.name),
      middleware: ours(app.middleware),
    },
  }
}

const names = (record: Record<string, Array<{ name: string }>>, keys: string[]) =>
  keys.flatMap(key => record[key]!.map(e => e.name))

describe('with Better Auth and nuxt-security declared (auto-detected)', () => {
  let nuxt: Nuxt
  let r: Registered
  beforeAll(async () => ({ nuxt, registered: r } = await load()), 60_000)
  afterAll(() => nuxt.close())

  it('registers the #convex/* aliases on Vite and Nitro, auth-client before the catch-all', () => {
    const expected = ['#convex/auth-client', '#convex/api', '#convex/server', '#convex/dataModel', '#convex/_generated', '#convex']
    for (const alias of expected) {
      expect(r.options.alias[alias], `alias ${alias} missing on nuxt.options.alias`).toBeDefined()
      expect(r.options.nitro.alias?.[alias], `alias ${alias} missing on nitro.alias`).toBe(r.options.alias[alias])
    }
    const keys = Object.keys(r.options.alias).filter(k => k.startsWith('#convex'))
    expect(keys.indexOf('#convex/auth-client')).toBeLessThan(keys.indexOf('#convex'))
    expect(keys.indexOf('#convex/api')).toBeLessThan(keys.indexOf('#convex'))
  })

  it('constructs the app\'s client from #convex/client-class, a ConvexVueClient by default', () => {
    expect(r.options.alias['#convex/client-class']).toMatch(/runtime\/vue\/client-class/)
    const keys = Object.keys(r.options.alias).filter(k => k.startsWith('#convex'))
    expect(keys.indexOf('#convex/client-class')).toBeLessThan(keys.indexOf('#convex'))
  })

  // Without it, a Nuxt 4.6 production server fails every request: its build
  // inlines the Convex client with a broken relative import.
  it('dedupes convex on Vite, which keeps it external in the server build', () => {
    expect(r.options.vite.resolve?.dedupe).toContain('convex')
  })

  // `convex dev` writing `_generated/api` retires the placeholder types without
  // a restart; any other save leaves the template alone.
  it('re-renders the codegen fallback types on a _generated/api change only', () => {
    const template = r.options.build.templates.find(t => t.filename === 'types/nuxt-convex-module-api-fallback.d.ts')
    const dependsOn = template?.dependsOn as (change: { event: 'change', path: string }) => boolean
    expect(dependsOn({ event: 'change', path: `${fixture}/convex/_generated/api.js` })).toBe(true)
    expect(dependsOn({ event: 'change', path: 'C:\\app\\convex\\_generated\\api.js' })).toBe(true)
    expect(dependsOn({ event: 'change', path: `${fixture}/app/app.vue` })).toBe(false)
    expect(dependsOn({ event: 'change', path: `${fixture}/convex/messages.ts` })).toBe(false)
  })

  it('publishes the six runtime-config keys', () => {
    expect(r.options.runtimeConfig.public.convex).toEqual({
      url: 'https://example.convex.cloud',
      siteUrl: 'https://example.convex.site',
      crossDomainCallbackRoute: '',
      loginPath: '/login',
      authRoute: '/api/auth',
      deferAuthClient: true,
    })
    expect(r.options.runtimeConfig.convex).toBeUndefined()
  })

  it('auto-imports exactly the core and Better Auth names', () => {
    expect([...r.imports].sort()).toEqual(names(APP_IMPORTS, ['core', 'betterAuth']).sort())
  })

  it('registers exactly the core and Better Auth components, by export name', () => {
    expect(r.components.map(c => c.pascalName).sort()).toEqual(names(APP_COMPONENTS, ['core', 'betterAuth']).sort())
    for (const component of r.components) expect(component.export).toBe(component.pascalName)
  })

  it('auto-imports the core and Better Auth server helpers', () => {
    expect([...r.serverImports].sort()).toEqual(names(SERVER_IMPORTS, ['core', 'betterAuth']).sort())
  })

  it('mounts the auth proxy with its route rules on both Nuxt and Nitro', () => {
    const handler = r.options.serverHandlers.find(h => h.route === '/api/auth/**')
    expect(handler?.handler).toMatch(/runtime\/better-auth\/nuxt\/proxy$/)
    for (const rules of [r.options.routeRules, r.options.nitro.routeRules]) {
      const rule = rules?.['/api/auth/**'] as { cache: boolean, prerender: boolean, security: { xssValidator: boolean, allowedMethodsRestricter: { methods: string[] } } }
      expect(rule).toMatchObject({ cache: false, prerender: false, security: { xssValidator: false } })
      // Deduped: kit's extendRouteRules defu-merges into `routeRules` and
      // `nitro.routeRules`, which Nuxt 4 portal-links to one object, so the
      // array is concatenated with itself. nuxt-security reads it with `includes`.
      expect([...new Set(rule.security.allowedMethodsRestricter.methods)]).toEqual(['GET', 'HEAD', 'POST', 'OPTIONS'])
    }
  })

  it('registers the non-global auth middleware', () => {
    expect(r.middleware).toEqual([expect.objectContaining({ name: 'convex-auth', global: false })])
    expect(r.middleware[0]!.path).toMatch(/runtime\/better-auth\/nuxt\/middleware$/)
  })

  it('lets the Better Auth plugins own the client — the base plugin stays out', () => {
    const plugins = r.options.plugins.map(p => (typeof p === 'string' ? p : p.src))
    expect(plugins.some(p => /runtime\/better-auth\/vue\/plugin\.client(?:\.[cm]?[jt]s)?$/.test(p))).toBe(true)
    expect(plugins.some(p => /runtime\/better-auth\/vue\/plugin\.server(?:\.[cm]?[jt]s)?$/.test(p))).toBe(true)
    expect(plugins.some(p => /runtime\/better-auth\/nuxt\/one-time-token\.client(?:\.[cm]?[jt]s)?$/.test(p))).toBe(true)
    expect(plugins.some(p => /runtime\/vue\/plugin(?:\.[cm]?[jt]s)?$/.test(p))).toBe(false)
  })

  // Nuxt's default `emitRouteChunkError: 'automatic'`, with the app manifest on.
  it('reloads on a removed client chunk, from a plugin that runs before the client plugin', () => {
    const plugins = r.options.plugins.map(p => (typeof p === 'string' ? p : p.src))
    const reload = plugins.findIndex(p => /runtime\/better-auth\/nuxt\/chunk-reload\.client(?:\.[cm]?[jt]s)?$/.test(p))
    const client = plugins.findIndex(p => /runtime\/better-auth\/vue\/plugin\.client(?:\.[cm]?[jt]s)?$/.test(p))
    expect(reload).toBeGreaterThanOrEqual(0)
    expect(reload).toBeLessThan(client)
  })

  it('registers the nuxt-security CSP plugin', () => {
    // (The codegen watch registers only in dev — see codegen-watch.test.ts.)
    expect(r.options.nitro.plugins?.some(p => /runtime\/nuxt\/private-response(?:\.[cm]?[jt]s)?$/.test(p ?? ''))).toBe(true)
    expect(r.options.nitro.plugins?.some(p => /runtime\/nuxt\/security(?:\.[cm]?[jt]s)?$/.test(p ?? ''))).toBe(true)
  })

  it('points every registration at a file that exists', () => {
    const referenced = [
      ...r.options.serverHandlers.map(h => h.handler),
      ...r.options.plugins.map(p => (typeof p === 'string' ? p : p.src)),
      ...r.middleware.map(m => m.path),
      ...r.components.map(c => c.filePath),
      ...(r.options.nitro.plugins ?? []),
    ].filter((p): p is string => typeof p === 'string' && p.startsWith(moduleDir))
    expect(referenced.length).toBeGreaterThan(8)
    for (const path of referenced) {
      expect(['', '.ts', '.js', '.vue'].some(ext => existsSync(path + ext)), `${path} does not exist`).toBe(true)
    }
  })
})

// PARITY: D-19 — Nuxt's other chunk-error modes reload already or leave it to
// the app, and without the app manifest there is no build id to compare.
describe.each([
  ['emitRouteChunkError: \'automatic-immediate\'', { emitRouteChunkError: 'automatic-immediate' }],
  ['emitRouteChunkError: \'manual\'', { emitRouteChunkError: 'manual' }],
  ['appManifest: false', { appManifest: false }],
])('with experimental %s', (_name, experimental) => {
  let nuxt: Nuxt
  let r: Registered
  beforeAll(async () => ({ nuxt, registered: r } = await load({}, { experimental })), 60_000)
  afterAll(() => nuxt.close())

  it('leaves the chunk-reload plugin out', () => {
    const plugins = r.options.plugins.map(p => (typeof p === 'string' ? p : p.src))
    expect(plugins.some(p => p.includes('chunk-reload.client'))).toBe(false)
    expect(plugins.some(p => /runtime\/better-auth\/vue\/plugin\.client(?:\.[cm]?[jt]s)?$/.test(p))).toBe(true)
  })
})

describe('with betterAuth: false', () => {
  let nuxt: Nuxt
  let r: Registered
  beforeAll(async () => ({ nuxt, registered: r } = await load({ betterAuth: false })), 60_000)
  afterAll(() => nuxt.close())

  it('provides the base client and registers nothing from Better Auth', () => {
    const plugins = r.options.plugins.map(p => (typeof p === 'string' ? p : p.src))
    expect(plugins.some(p => /runtime\/vue\/plugin(?:\.[cm]?[jt]s)?$/.test(p))).toBe(true)
    expect(plugins.some(p => p.includes('better-auth'))).toBe(false)
    expect(r.options.serverHandlers.some(h => h.route === '/api/auth/**')).toBe(false)
    expect(r.middleware).toEqual([])
    expect([...r.imports].sort()).toEqual(names(APP_IMPORTS, ['core']).sort())
    expect(r.components.map(c => c.pascalName).sort()).toEqual(names(APP_COMPONENTS, ['core']).sort())
    expect([...r.serverImports].sort()).toEqual(names(SERVER_IMPORTS, ['core']).sort())
  })
})

describe('with autoImports: \'prefixed\'', () => {
  let nuxt: Nuxt
  let r: Registered
  beforeAll(async () => ({ nuxt, registered: r } = await load({ autoImports: 'prefixed' })), 60_000)
  afterAll(() => nuxt.close())

  const prefixed = (all: string[]) => all.flatMap(name => autoImportedAs(name, 'prefixed', all) ?? []).sort()

  it('registers every name with Convex in it; bare upstream names stay importable', () => {
    expect([...r.imports].sort()).toEqual(prefixed(names(APP_IMPORTS, ['core', 'betterAuth'])))
    expect(r.imports).toEqual(expect.arrayContaining(['useConvexQuery', 'useConvexPreloadedQuery', 'uploadConvexFile', 'useConvexBetterAuth', 'ConvexAsyncQueryReturn']))
    expect(r.imports).not.toContain('useQuery')
    expect(r.imports.filter(name => !/convex/i.test(name))).toEqual([])
    expect(r.components.map(c => c.pascalName)).toEqual(expect.arrayContaining(['ConvexAuthenticated', 'ConvexAuthBoundary', 'ConvexImage']))
    expect(r.components.map(c => c.pascalName).sort()).toEqual(prefixed(names(APP_COMPONENTS, ['core', 'betterAuth'])))
    expect([...r.serverImports].sort()).toEqual(prefixed(names(SERVER_IMPORTS, ['core', 'betterAuth'])))
    expect(r.serverImports).toEqual(expect.arrayContaining(['fetchConvexQuery', 'preloadedConvexQueryResult', 'convexBetterAuthNuxt']))
  })

  it('leaves plugins, the proxy and the middleware in place', () => {
    expect(r.options.plugins.some(p => (typeof p === 'string' ? p : p.src).includes('better-auth'))).toBe(true)
    expect(r.options.serverHandlers.some(h => h.route === '/api/auth/**')).toBe(true)
    expect(r.middleware.map(m => m.name)).toEqual(['convex-auth'])
  })
})

describe('with autoImports: false', () => {
  let nuxt: Nuxt
  let r: Registered
  beforeAll(async () => ({ nuxt, registered: r } = await load({ autoImports: false })), 60_000)
  afterAll(() => nuxt.close())

  it('auto-imports nothing and still wires the plugins', () => {
    expect(r.imports).toEqual([])
    expect(r.components).toEqual([])
    expect(r.serverImports).toEqual([])
    expect(r.options.plugins.some(p => (typeof p === 'string' ? p : p.src).includes('better-auth'))).toBe(true)
  })
})

describe('with exclude', () => {
  let nuxt: Nuxt
  let r: Registered
  // What a module building on this one passes: its own names stand for these.
  const exclude = [/convex|betterauth/i, 'AuthBoundary']
  beforeAll(async () => ({ nuxt, registered: r } = await load({ exclude })), 60_000)
  afterAll(() => nuxt.close())

  const kept = (all: string[]) => all.filter(name => !isExcluded(name, exclude)).sort()

  it('leaves out every auto-import, server import and component it names, and keeps the rest', () => {
    expect([...r.imports].sort()).toEqual(kept(names(APP_IMPORTS, ['core', 'betterAuth'])))
    expect(r.imports).toEqual(expect.arrayContaining(['useQuery', 'usePreloadedQuery']))
    expect(r.imports).not.toContain('useConvexQuery')
    expect(r.imports).not.toContain('useBetterAuth')
    expect(r.components.map(c => c.pascalName).sort()).toEqual(['AuthLoading', 'AuthRefreshing', 'Authenticated', 'Unauthenticated'])
    expect([...r.serverImports].sort()).toEqual(['fetchAction', 'fetchMutation', 'fetchQuery', 'preloadQuery', 'preloadedQueryResult'])
  })

  it('leaves out the convex-auth middleware, and keeps the plugins and the proxy', () => {
    expect(r.middleware).toEqual([])
    expect(r.options.plugins.some(p => (typeof p === 'string' ? p : p.src).includes('better-auth'))).toBe(true)
    expect(r.options.serverHandlers.some(h => h.route === '/api/auth/**')).toBe(true)
  })
})

describe('with exclude and autoImports: \'prefixed\'', () => {
  let nuxt: Nuxt
  let r: Registered
  beforeAll(async () => ({ nuxt, registered: r } = await load({ autoImports: 'prefixed', exclude: ['useConvexBetterAuth', /^ConvexAuth[A-Z]/g] })), 60_000)
  afterAll(() => nuxt.close())

  it('matches the name the app would see, a global pattern as well as a plain one', () => {
    expect(r.imports).toContain('useConvexQuery')
    expect(r.imports).not.toContain('useConvexBetterAuth')
    expect(r.components.map(c => c.pascalName).sort()).toEqual(['ConvexAuthenticated', 'ConvexImage', 'ConvexUnauthenticated'])
    expect(r.middleware.map(m => m.name)).toEqual(['convex-auth'])
  })
})

describe('with a custom authRoute and auth client', () => {
  let nuxt: Nuxt
  let r: Registered
  beforeAll(async () => ({ nuxt, registered: r } = await load({ betterAuth: { authRoute: '/auth', authClient: './auth-client' } })), 60_000)
  afterAll(() => nuxt.close())

  it('moves the proxy, its rules, and the auth-client alias together', () => {
    expect(r.options.serverHandlers.some(h => h.route === '/auth/**')).toBe(true)
    expect(r.options.serverHandlers.some(h => h.route === '/api/auth/**')).toBe(false)
    expect(r.options.routeRules?.['/auth/**']).toMatchObject({ cache: false })
    expect(r.options.alias['#convex/auth-client']?.split(sep).join('/')).toMatch(/registration\/auth-client$/)
  })
})

describe('nuxt-security\'s defaults', () => {
  type Security = { rateLimiter: unknown, headers: { strictTransportSecurity: unknown, contentSecurityPolicy: Record<string, unknown> } }

  async function bootOf(dev: boolean, overrides: { convex?: Record<string, unknown>, security?: Record<string, unknown> } = {}, configFile?: string): Promise<Nuxt> {
    const nuxt = await loadNuxt({
      cwd: fixture,
      dev,
      ready: true,
      configFile,
      overrides: { ...overrides, convex: { devScript: false, ...overrides.convex } } as never,
    })
    await nuxt.close()
    return nuxt
  }

  const securityOf = async (...args: Parameters<typeof bootOf>) => (await bootOf(...args)).options.security as unknown as Security

  it('turns off the limiter, the upgrade and HSTS on nuxt dev', async () => {
    const { rateLimiter, headers } = await securityOf(true)
    expect(rateLimiter).toBe(false)
    expect(headers.strictTransportSecurity).toBe(false)
    expect(headers.contentSecurityPolicy['upgrade-insecure-requests']).toBe(false)
  }, 60_000)

  it('turns them off when the app lists nuxt-security ahead of this module', async () => {
    const { options } = await bootOf(true, {}, 'nuxt.security-first.config')
    expect(options.modules[0]).toBe('nuxt-security')
    const { rateLimiter, headers } = options.security as unknown as Security
    expect(rateLimiter).toBe(false)
    expect(headers.strictTransportSecurity).toBe(false)
    expect(headers.contentSecurityPolicy['upgrade-insecure-requests']).toBe(false)
  }, 60_000)

  it('keeps all three in a production build', async () => {
    const { rateLimiter, headers } = await securityOf(false)
    expect(rateLimiter).toMatchObject({ tokensPerInterval: 150 })
    expect(headers.strictTransportSecurity).toMatchObject({ includeSubdomains: true })
    expect(headers.contentSecurityPolicy['upgrade-insecure-requests']).toBe(true)
  }, 60_000)

  it('lets a value of the app win on nuxt dev', async () => {
    const { rateLimiter, headers } = await securityOf(true, { security: { rateLimiter: { tokensPerInterval: 10, interval: 1000 } } })
    expect(rateLimiter).toMatchObject({ tokensPerInterval: 10 })
    expect(headers.strictTransportSecurity).toBe(false)
  }, 60_000)

  it('lets each header of the app win on nuxt dev, the other staying off', async () => {
    const hsts = await securityOf(true, { security: { headers: { strictTransportSecurity: { maxAge: 60 } } } })
    expect(hsts.headers.strictTransportSecurity).toMatchObject({ maxAge: 60 })
    expect(hsts.headers.contentSecurityPolicy['upgrade-insecure-requests']).toBe(false)

    const upgrade = await securityOf(true, { security: { headers: { contentSecurityPolicy: { 'upgrade-insecure-requests': true } } } })
    expect(upgrade.headers.contentSecurityPolicy['upgrade-insecure-requests']).toBe(true)
    expect(upgrade.headers.strictTransportSecurity).toBe(false)
  }, 60_000)
})

describe('with Convex Auth', () => {
  const cookieSessions = fileURLToPath(new URL('../fixtures/registration/cookie-sessions', import.meta.url))
  const pluginsOf = (r: Registered) => r.options.plugins.map(p => (typeof p === 'string' ? p : p.src))

  describe('and no server/convex-auth file', () => {
    let nuxt: Nuxt
    let r: Registered
    beforeAll(async () => ({ nuxt, registered: r } = await load({ betterAuth: false, convexAuth: true })), 60_000)
    afterAll(() => nuxt.close())

    it('registers the composables and the server setup, and no cookie sessions', () => {
      expect(r.middleware).toEqual([])
      expect([...r.imports].sort()).toEqual(names(APP_IMPORTS, ['core', 'convexAuth']).sort())
      expect(r.serverImports).toContain('setupConvexAuthNuxt')
      expect(pluginsOf(r).some(p => p.includes('convex-auth'))).toBe(false)
      expect(r.options.serverHandlers.some(h => JSON.stringify(h.handler).includes('convex-auth'))).toBe(false)
    })

    it('points #convex/auth-server and #convex/auth-app at stand-ins, before the catch-all', () => {
      expect(r.options.alias['#convex/auth-server']).toMatch(/runtime\/convex-auth\/nuxt\/no-server/)
      expect(r.options.nitro.alias?.['#convex/auth-server']).toBe(r.options.alias['#convex/auth-server'])
      expect(r.options.alias['#convex/auth-app']).toMatch(/runtime\/convex-auth\/nuxt\/no-app/)
      const keys = Object.keys(r.options.alias).filter(k => k.startsWith('#convex'))
      expect(keys.indexOf('#convex/auth-server')).toBeLessThan(keys.indexOf('#convex'))
      expect(keys.indexOf('#convex/auth-app')).toBeLessThan(keys.indexOf('#convex'))
    })
  })

  describe('and a server/convex-auth file', () => {
    let nuxt: Nuxt
    let r: Registered
    beforeAll(async () => ({ nuxt, registered: r } = await load({ betterAuth: false, convexAuth: true }, { serverDir: cookieSessions })), 60_000)
    afterAll(() => nuxt.close())

    it('points #convex/auth-server at the app\'s file', () => {
      expect(r.options.alias['#convex/auth-server']).toBe(`${cookieSessions.split(sep).join('/')}/convex-auth.ts`.split('/').join(sep))
      expect(r.options.nitro.alias?.['#convex/auth-server']).toBe(r.options.alias['#convex/auth-server'])
    })

    it('mounts the auth routes for POST and the refresh as middleware', () => {
      const route = r.options.serverHandlers.find(h => h.route === '/api/_convex/auth/:action')
      expect(route?.method).toBe('post')
      expect(JSON.stringify(route?.handler)).toMatch(/runtime\/convex-auth\/nuxt\/handler/)
      const middleware = r.options.serverHandlers.find(h => h.middleware)
      expect(JSON.stringify(middleware?.handler)).toMatch(/runtime\/convex-auth\/nuxt\/proxy/)
      for (const rules of [r.options.routeRules, r.options.nitro.routeRules]) {
        expect(rules?.['/api/_convex/auth/**']).toMatchObject({ cache: false, isr: false, prerender: false })
      }
      expect(r.options.nitro.plugins?.some(p => /runtime\/nuxt\/private-response(?:\.[cm]?[jt]s)?$/.test(p ?? ''))).toBe(true)
    })

    it('registers the convex-auth and convex-auth-guest route middleware', () => {
      expect(r.middleware).toEqual([
        expect.objectContaining({ name: 'convex-auth', global: false }),
        expect.objectContaining({ name: 'convex-auth-guest', global: false }),
      ])
      expect(r.middleware[0]!.path).toMatch(/runtime\/convex-auth\/nuxt\/middleware/)
      expect(r.middleware[1]!.path).toMatch(/runtime\/convex-auth\/nuxt\/guest-middleware/)
      expect(r.imports).toContain('resolveAuthRedirect')
    })

    it('adds its plugin after the client plugin it reads', () => {
      const plugins = pluginsOf(r)
      const client = plugins.findIndex(p => /runtime\/vue\/plugin(?:\.[cm]?[jt]s)?$/.test(p))
      const cookies = plugins.findIndex(p => /runtime\/convex-auth\/nuxt\/plugin(?:\.[cm]?[jt]s)?$/.test(p))
      expect(client).toBeGreaterThanOrEqual(0)
      expect(cookies).toBeGreaterThan(client)
    })
  })

  describe('and an app/convex-auth file', () => {
    let nuxt: Nuxt
    let r: Registered
    beforeAll(async () => ({ nuxt, registered: r } = await load({ betterAuth: false, convexAuth: true }, { srcDir: cookieSessions })), 60_000)
    afterAll(() => nuxt.close())

    it('points #convex/auth-app at the app\'s file', () => {
      expect(r.options.alias['#convex/auth-app']).toBe(join(cookieSessions, 'convex-auth.ts'))
    })
  })

  // Whether cookie sessions are on is decided at setup. Nuxt restarts for a
  // new `app.vue` the same way.
  describe('in dev', () => {
    let nuxt: Nuxt
    const restarts: unknown[] = []
    beforeAll(async () => {
      nuxt = await loadNuxt({ cwd: fixture, dev: true, ready: true, overrides: { convex: { betterAuth: false, convexAuth: true } } as never })
      nuxt.hook('restart', () => void restarts.push(1))
    }, 60_000)
    afterAll(() => nuxt.close())

    it('restarts when a convex-auth file is created or removed, and on no other change', async () => {
      const server = relative(nuxt.options.srcDir, join(nuxt.options.serverDir, 'convex-auth.ts'))
      const app = relative(nuxt.options.srcDir, join(nuxt.options.srcDir, 'convex-auth.mjs'))
      await nuxt.callHook('builder:watch', 'change', server)
      await nuxt.callHook('builder:watch', 'add', relative(nuxt.options.srcDir, join(nuxt.options.serverDir, 'other.ts')))
      expect(restarts).toHaveLength(0)
      await nuxt.callHook('builder:watch', 'add', server)
      await nuxt.callHook('builder:watch', 'unlink', app)
      expect(restarts).toHaveLength(2)
    })
  })

  // Cookie sessions read the client the base plugin provides, and Better Auth
  // replaces that plugin.
  describe('a server/convex-auth file, and Better Auth on', () => {
    let nuxt: Nuxt
    let r: Registered
    beforeAll(async () => ({ nuxt, registered: r } = await load({ convexAuth: true }, { serverDir: cookieSessions })), 60_000)
    afterAll(() => nuxt.close())

    it('registers no cookie sessions', () => {
      expect(r.middleware.map(m => m.path)).toEqual([expect.stringMatching(/runtime\/better-auth\/nuxt\/middleware/)])
      // Both integrations register the redirect guard, from one file.
      expect(r.imports.filter(name => name === 'resolveAuthRedirect')).toHaveLength(1)
      expect(pluginsOf(r).some(p => p.includes('convex-auth'))).toBe(false)
      expect(r.options.serverHandlers.some(h => h.route === '/api/_convex/auth/:action')).toBe(false)
    })
  })
})

// The counterpart of an upstream app passing `ConvexReactSessionClient` to
// `<ConvexProvider>`.
describe('with convex.convexHelpers.sessionClient', () => {
  let nuxt: Nuxt
  let r: Registered
  beforeAll(async () => ({ nuxt, registered: r } = await load({ convexHelpers: { sessionClient: true } })), 60_000)
  afterAll(() => nuxt.close())

  it('constructs the app\'s client as a ConvexVueSessionClient', () => {
    expect(r.options.alias['#convex/client-class']).toMatch(/runtime\/convex-helpers\/vue\/session-client/)
  })
})
