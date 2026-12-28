// PARITY: A-19
import { AuthClient } from '@convex-dev/auth/browser'
import { getFunctionName, makeFunctionReference } from 'convex/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, effectScope, hasInjectionContext, inject, nextTick, ref } from 'vue'
import { silentConnectLogger } from '../../helpers/silent-logger'

// The cookie-session plugin, driven with a stubbed `#app` (the pattern from
// auth/vue/plugin-client.test.ts). It stands in for upstream's
// `<ConvexAuthNextjsProvider>`: an `AuthClient` in SSR mode that signs in,
// refreshes and signs out through the module's routes, provided app-wide.

const states = new Map<string, { value: unknown }>()
const router = {
  replace: vi.fn(async (_to: string) => {}),
  options: { history: { base: '', location: '/' } },
  currentRoute: { value: { query: {} as Record<string, string> } },
  afterEach: vi.fn((guard: () => void) => {
    routed = guard
    return () => {}
  }),
}
let routed: () => void = () => {}
const app = { baseURL: '/' }
vi.mock('#app', () => ({
  useRuntimeConfig: () => ({ app }),
  defineNuxtPlugin: (plugin: { setup: unknown }) => plugin.setup,
  useState: (key: string, init?: () => unknown) => {
    if (!states.has(key)) states.set(key, { value: init?.() ?? null })
    return states.get(key)
  },
  useRequestEvent: () => undefined,
  useResponseHeader: () => ({ value: undefined }),
  useRouter: () => router,
}))

// What an app's `app/convex-auth.ts` exports.
const appOptions = vi.hoisted(() => ({}) as { storage?: unknown, ambientSignIns?: unknown })
vi.mock('#convex/auth-app', () => ({ default: appOptions }))

const useSessionWatcher = vi.fn()
// Whether each watcher could inject: its query reads the client that way.
const injectable: boolean[] = []
vi.mock('../../../src/runtime/convex-auth/vue/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../src/runtime/convex-auth/vue/client')>()
  return {
    ...actual,
    useSessionWatcher: (...args: unknown[]) => {
      injectable.push(hasInjectionContext())
      return useSessionWatcher(...args)
    },
  }
})

const { useAuthSignInApi } = await import('../../../src/runtime/convex-auth/vue/client')
const { useSessionWatcher: watchSession } = await vi.importActual<typeof import('../../../src/runtime/convex-auth/vue/client')>('../../../src/runtime/convex-auth/vue/client')
const { useAuthActions, useAuthToken } = await import('../../../src/runtime/convex-auth/vue/index')
const { ConvexAuthStateKey, useConvexAuth } = await import('../../../src/runtime/vue/auth/index')
const { ConvexClientKey, ConvexVueClient } = await import('../../../src/runtime/vue/client')
const plugin = (await import('../../../src/runtime/convex-auth/nuxt/plugin')).default as unknown as (nuxtApp: unknown) => void

const URL = 'https://happy-animal-123.convex.cloud'

/** An unsigned JWT that expires in ten minutes. */
const TOKEN = (() => {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
  return `${encode({ alg: 'RS256' })}.${encode({ exp: Math.floor(Date.now() / 1000) + 600, sub: 'user-1' })}.signature`
})()

function run({ token = null as string | null, name = 'auth:isAuthenticated' as string | null, client = true, hydrating = true } = {}) {
  states.set('convex:initialToken', { value: token })
  states.set('convex:auth:isAuthenticated', { value: name })
  const vueApp = createApp({ render: () => null })
  if (client) vueApp.provide(ConvexClientKey, new ConvexVueClient(URL, { logger: silentConnectLogger }))
  const hooks = new Map<string, Set<() => void>>()
  const nuxtApp = {
    vueApp,
    isHydrating: hydrating,
    payload: { serverRendered: hydrating },
    hook: (hook: string, fn: () => void) => {
      if (!hooks.has(hook)) hooks.set(hook, new Set())
      hooks.get(hook)!.add(fn)
      return () => hooks.get(hook)!.delete(fn)
    },
  }
  vueApp.runWithContext(() => plugin(nuxtApp))
  const call = (hook: string) => [...(hooks.get(hook) ?? [])].forEach(fn => fn())
  call('app:created')
  return {
    /** Run a composable as a component anywhere in the app would. */
    use: <T>(composable: () => T) => vueApp.runWithContext(composable),
    call,
  }
}

/** A `fetch` that answers every request with `body`, and records the calls. */
function stubFetch(body: unknown) {
  const fetch = vi.fn(async (_url: string, _init?: RequestInit) => new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } }))
  vi.stubGlobal('fetch', fetch)
  return fetch
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
  states.clear()
  injectable.length = 0
  app.baseURL = '/'
  router.options.history.base = ''
  router.currentRoute.value.query = {}
  delete appOptions.storage
  delete appOptions.ambientSignIns
})

describe('convex-auth cookie-session plugin', () => {
  it('provides the actions, the sign-in api, the token and the auth state to the whole app', () => {
    const { use } = run()
    expect(use(() => useAuthActions())).toEqual({ setSession: expect.any(Function), signOut: expect.any(Function) })
    expect(use(() => useAuthSignInApi())).toBeDefined()
    expect(use(() => useAuthToken()).value).toBeNull()
    expect(use(() => useConvexAuth()).isLoading.value).toBe(true)
  })

  // A page with an async `setup` hydrates when the root Suspense resolves,
  // after `app:mounted`. A session loaded before that renders a signed-in page
  // over the server's loading one.
  it('loads the session when the root Suspense resolves, once', () => {
    stubFetch({ tokens: null })
    const init = vi.spyOn(AuthClient.prototype, 'init')
    const { call } = run()

    call('app:mounted')
    expect(init).not.toHaveBeenCalled()

    call('app:suspense:resolve')
    expect(init).toHaveBeenCalledTimes(1)

    // The hook fires again on each navigation.
    call('app:suspense:resolve')
    expect(init).toHaveBeenCalledTimes(1)
  })

  // Nuxt hydrates a prerendered page without its query and restores it once the
  // page has, so an OAuth code is not in the address yet.
  it('waits for the query of a prerendered page before it loads the session', () => {
    stubFetch({ tokens: null })
    const init = vi.spyOn(AuthClient.prototype, 'init')
    router.currentRoute.value.query = { convexAuthCode: 'code' }
    const { call } = run()

    call('app:suspense:resolve')
    expect(init).not.toHaveBeenCalled()

    routed()
    expect(init).toHaveBeenCalledTimes(1)
  })

  // Nothing to hydrate, and the route middleware waits for the session.
  it('loads the session at once on a page the server did not render', () => {
    stubFetch({ tokens: null })
    const init = vi.spyOn(AuthClient.prototype, 'init')
    run({ hydrating: false })
    expect(init).toHaveBeenCalledTimes(1)
  })

  it('adopts the token the server put in the payload', async () => {
    const { use, call } = run({ token: TOKEN })
    const token = use(() => useAuthToken())
    expect(token.value).toBeNull()

    call('app:suspense:resolve')
    await vi.waitFor(() => expect(token.value).toBe(TOKEN))
  })

  it('signs in through the auth route, not the deployment', async () => {
    const fetch = stubFetch({ status: 'success', value: { status: 'error', userError: { error: 'INVALID_CREDENTIALS' } } })
    const { use } = run()
    const signIn = makeFunctionReference<'mutation'>('auth:signInWithUsernamePassword') as never

    const result = await use(() => useAuthSignInApi()).mutation(signIn, { username: 'alice' } as never)

    expect(result).toEqual({ status: 'error', userError: { error: 'INVALID_CREDENTIALS' } })
    expect(fetch.mock.calls[0]![0]).toBe('/api/_convex/auth/signin?path=/api/mutation')
  })

  it('signs out through the auth route', async () => {
    const fetch = stubFetch({ tokens: null })
    const { use, call } = run({ token: TOKEN })
    call('app:suspense:resolve')
    await vi.waitFor(() => expect(use(() => useAuthToken()).value).toBe(TOKEN))

    await use(() => useAuthActions()).signOut()

    expect(fetch).toHaveBeenCalledWith('/api/_convex/auth/signout', expect.objectContaining({ method: 'POST' }))
    expect(use(() => useAuthToken()).value).toBeNull()
  })

  // PARITY: F-21
  // Each of the three answers with cookies, so the last answer wins.
  it('refreshes, signs in and signs out one at a time', async () => {
    const answers: Array<(body: unknown) => void> = []
    const asked: string[] = []
    vi.stubGlobal('fetch', vi.fn((address: string) => new Promise<Response>((resolve) => {
      asked.push(address.replace('/api/_convex/auth/', ''))
      answers.push(body => resolve(new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } })))
    })))
    const { use, call } = run({ token: TOKEN })
    call('app:suspense:resolve')
    await vi.waitFor(() => expect(use(() => useAuthToken()).value).toBe(TOKEN))
    const authClient = useSessionWatcher.mock.calls[0]![0] as AuthClient
    const signIn = makeFunctionReference<'mutation'>('auth:signInWithUsernamePassword') as never
    const settle = () => new Promise(resolve => setTimeout(resolve, 20))

    const refreshed = authClient.fetchAccessToken({ forceRefreshToken: true })
    await vi.waitFor(() => expect(asked).toEqual(['refresh']))
    const signedIn = use(() => useAuthSignInApi()).mutation(signIn, {} as never)
    const signedOut = use(() => useAuthActions()).signOut()
    await settle()
    expect(asked).toEqual(['refresh'])

    answers[0]!({ tokens: { accessToken: TOKEN } })
    await refreshed
    await vi.waitFor(() => expect(asked).toEqual(['refresh', 'signin?path=/api/mutation']))
    await settle()
    expect(asked).toHaveLength(2)

    answers[1]!({ status: 'success', value: null })
    await signedIn
    await vi.waitFor(() => expect(asked.at(-1)).toBe('signout'))
    answers[2]!({ tokens: null })
    await signedOut
  })

  // PARITY: F-20
  // The app's query turns the session away, but the session still refreshes.
  // Another tab signs in at the same time, and its cookies must survive.
  it('ends a session the server turned away before another tab can sign in', async () => {
    let cookie: string | null = 'session-1'
    const asked: string[] = []
    let signedIn!: Promise<unknown>
    vi.stubGlobal('fetch', vi.fn(async (address: string) => {
      const route = address.replace('/api/_convex/auth/', '').split('?')[0]!
      asked.push(`${route}:${cookie}`)
      if (route === 'refresh') signedIn = use(() => useAuthSignInApi()).mutation(signIn, {} as never)
      await new Promise(resolve => setTimeout(resolve, 5))
      if (route === 'signin') cookie = 'session-2'
      if (route === 'signout') cookie = null
      return new Response(JSON.stringify(route === 'signin' ? { status: 'success', value: null } : { tokens: route === 'refresh' ? { accessToken: TOKEN } : null }))
    }))
    const signIn = makeFunctionReference<'mutation'>('auth:signInWithUsernamePassword') as never
    const { use, call } = run({ token: TOKEN })
    call('app:suspense:resolve')
    const token = use(() => useAuthToken())
    await vi.waitFor(() => expect(token.value).toBe(TOKEN))

    const [authClient, reference] = useSessionWatcher.mock.calls[0]!
    const accepted = ref(false)
    const scope = effectScope()
    const convex = { watchQuery: () => ({ localQueryResult: () => false, onUpdate: () => () => {}, journal: () => undefined }) }
    scope.run(() => watchSession(authClient, reference, { isAuthenticated: accepted } as never, convex as never))
    accepted.value = true
    await nextTick()
    await vi.waitFor(() => expect(token.value).toBeNull())
    await signedIn

    expect(asked).toEqual(['refresh:session-1', 'signout:session-1', 'signin:null'])
    expect(cookie).toBe('session-2')
    scope.stop()
  })

  // The route keeps the callback params after a bare `history.replaceState`.
  it('strips an OAuth callback from the URL through the router', async () => {
    const storage = new Map<string, string>()
    vi.stubGlobal('window', {
      location: { href: 'http://localhost/welcome?convexAuthError=access_denied&keep=1#top' },
      localStorage: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => void storage.set(key, value),
        removeItem: (key: string) => void storage.delete(key),
      },
      addEventListener: () => {},
      removeEventListener: () => {},
    })
    stubFetch({ tokens: null })
    const { call } = run()

    call('app:suspense:resolve')

    await vi.waitFor(() => expect(router.replace).toHaveBeenCalledWith('/welcome?keep=1#top'))
  })

  it('watches the session through the query the payload names', () => {
    const { use } = run({ name: 'users:isSignedIn' })
    expect(useSessionWatcher).toHaveBeenCalledTimes(1)
    const [authClient, reference, state] = useSessionWatcher.mock.calls[0]!
    expect(authClient).toBeInstanceOf(AuthClient)
    expect(getFunctionName(reference)).toBe('users:isSignedIn')
    expect(state).toBe(use(() => useConvexAuth()))
  })

  // PARITY: N-17
  // A page the server did not render has no payload. Upstream's server
  // provider renders on every page, so its watcher always runs.
  it('asks the auth routes for the query\'s name on a page the server did not render', async () => {
    const fetch = stubFetch({ isAuthenticatedFunctionName: 'users:isSignedIn' })
    run({ name: null, hydrating: false })
    await vi.waitFor(() => expect(useSessionWatcher).toHaveBeenCalledTimes(1))
    expect(fetch).toHaveBeenCalledWith('/api/_convex/auth/session', expect.objectContaining({ method: 'POST' }))
    expect(getFunctionName(useSessionWatcher.mock.calls[0]![1])).toBe('users:isSignedIn')
    expect(injectable).toEqual([true])
  })

  it('starts no watcher when the auth routes can\'t name the query', async () => {
    const fetch = stubFetch({})
    run({ name: null })
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled())
    await Promise.resolve()
    expect(useSessionWatcher).not.toHaveBeenCalled()
  })

  // Nitro mounts the routes under `app.baseURL`, and the router prepends it.
  it('calls the auth routes and replaces the URL under the app\'s base URL', async () => {
    app.baseURL = '/app/'
    router.options.history.base = '/app'
    vi.stubGlobal('window', {
      location: { href: 'http://localhost/app/welcome?convexAuthError=access_denied&keep=1' },
      localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
      addEventListener: () => {},
      removeEventListener: () => {},
    })
    const fetch = stubFetch({ tokens: null })
    const { use, call } = run()

    call('app:suspense:resolve')
    await vi.waitFor(() => expect(router.replace).toHaveBeenCalledWith('/welcome?keep=1'))

    await use(() => useAuthActions()).signOut()
    expect(fetch).toHaveBeenCalledWith('/app/api/_convex/auth/signout', expect.anything())
  })

  // Upstream's `storage` and `ambientSignIns` props of
  // `ConvexAuthNextjsProvider`, from the app's `app/convex-auth.ts`.
  it('takes the storage and the ambient sign-ins from app/convex-auth.ts', async () => {
    const stored = new Map<string, string>()
    appOptions.storage = {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => void stored.set(key, value),
      removeItem: (key: string) => void stored.delete(key),
    }
    const setup = vi.fn()
    appOptions.ambientSignIns = [{ id: 'custom', setup }]
    const { use, call } = run({ token: TOKEN })

    expect(setup).toHaveBeenCalledTimes(1)
    call('app:suspense:resolve')
    await vi.waitFor(() => expect(use(() => useAuthToken()).value).toBe(TOKEN))
    expect([...stored.values()]).toContain(TOKEN)
  })

  it('does nothing without a Convex client', () => {
    const { use } = run({ client: false })
    expect(use(() => inject(ConvexAuthStateKey, null))).toBeNull()
  })
})
