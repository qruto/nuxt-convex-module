import type { FunctionReference } from 'convex/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { resetNuxtRuntimeConfigForTests, runtimeConfigEvents, setNuxtRuntimeConfigForTests } from '../../../helpers/nuxt-imports'

const {
  mockFetch,
  mockFetchAction,
  mockFetchMutation,
  mockFetchQuery,
  mockRequestHeaders,
  mockGetToken,
  mockPreloadQuery,
  mockRequest,
} = vi.hoisted(() => ({
  mockFetch: vi.fn(),
  mockFetchAction: vi.fn(),
  mockFetchMutation: vi.fn(),
  mockFetchQuery: vi.fn(),
  mockRequestHeaders: vi.fn(),
  mockGetToken: vi.fn(),
  mockPreloadQuery: vi.fn(),
  mockRequest: vi.fn(),
}))

type NamedFunctionReference<Type extends 'query' | 'mutation' | 'action'> = FunctionReference<Type> & {
  _name: string
}

function mockFunctionReference<Type extends 'query' | 'mutation' | 'action'>(
  name: string,
): NamedFunctionReference<Type> {
  return { _name: name } as unknown as NamedFunctionReference<Type>
}

// The two events convexBetterAuthNuxt reads: `nuxt/server`'s, whose `req` is a web
// Request, and the h3 one Nuxt 4 routes and `useRequestEvent()` pass, which
// carries `headers`. A test that sets `mockRequest` gets the first.
function event() {
  const req = mockRequest() as Request | undefined
  return (req ? { context: {}, req } : { context: {}, headers: new Headers(mockRequestHeaders()) }) as never
}

vi.mock('@convex-dev/better-auth/utils', () => ({
  getToken: mockGetToken,
}))

vi.mock('../../../../src/runtime/nuxt/index', () => ({
  fetchAction: mockFetchAction,
  fetchMutation: mockFetchMutation,
  fetchQuery: mockFetchQuery,
  preloadQuery: mockPreloadQuery,
}))

describe('auth/nuxt/server', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockRequest.mockReset()
    resetNuxtRuntimeConfigForTests()
    delete process.env.NUXT_PUBLIC_CONVEX_SITE_URL
    vi.stubGlobal('fetch', mockFetch)
    mockRequestHeaders.mockReturnValue({
      'cookie': 'session=abc',
      'content-length': '123',
      'transfer-encoding': 'chunked',
    })
  })

  it('caches the token per request and forwards it to Convex query helpers', async () => {
    const { convexBetterAuthNuxt } = await import('../../../../src/runtime/better-auth/nuxt/server')
    const queryRef = mockFunctionReference<'query'>('api.tasks.list')
    mockGetToken.mockResolvedValue({ token: 'jwt-1', isFresh: false })
    mockFetchQuery.mockResolvedValue([{ text: 'Buy milk' }])

    const auth = convexBetterAuthNuxt(event(), {
      convexSiteUrl: 'https://example.convex.site',
    })

    await expect(auth.fetchAuthQuery(queryRef, { list: 'default' } as never)).resolves.toEqual([{ text: 'Buy milk' }])
    await expect(auth.fetchAuthQuery(queryRef, { list: 'again' } as never)).resolves.toEqual([{ text: 'Buy milk' }])
    await expect(auth.getToken()).resolves.toBe('jwt-1')
    await expect(auth.isAuthenticated()).resolves.toBe(true)

    expect(mockGetToken).toHaveBeenCalledTimes(1)
    expect(mockFetchQuery).toHaveBeenNthCalledWith(1, queryRef, { list: 'default' }, { token: 'jwt-1' })
    expect(mockFetchQuery).toHaveBeenNthCalledWith(2, queryRef, { list: 'again' }, { token: 'jwt-1' })

    const forwardedHeaders = mockGetToken.mock.calls[0]![1] as Headers
    expect(forwardedHeaders.get('accept-encoding')).toBe('identity')
    expect(forwardedHeaders.has('content-length')).toBe(false)
    expect(forwardedHeaders.has('transfer-encoding')).toBe(false)
  })

  it('shares the token across convexBetterAuthNuxt instances for the same request', async () => {
    // The cache lives on event.context (the Nitro analog of upstream wrapping
    // getToken in React.cache): the server plugin, the auth middleware, and a
    // user route each call convexBetterAuthNuxt(event) but must share one fetch.
    const { convexBetterAuthNuxt } = await import('../../../../src/runtime/better-auth/nuxt/server')
    mockGetToken.mockResolvedValue({ token: 'jwt-shared', isFresh: false })

    const shared = event()
    const opts = { convexSiteUrl: 'https://example.convex.site' }

    await expect(convexBetterAuthNuxt(shared, opts).getToken()).resolves.toBe('jwt-shared')
    await expect(convexBetterAuthNuxt(shared, opts).isAuthenticated()).resolves.toBe(true)

    expect(mockGetToken).toHaveBeenCalledTimes(1)

    // A different request (fresh event.context) fetches its own token.
    await expect(convexBetterAuthNuxt(event(), opts).getToken()).resolves.toBe('jwt-shared')
    expect(mockGetToken).toHaveBeenCalledTimes(2)
  })

  it('reads the cookies from either kind of event', async () => {
    const { convexBetterAuthNuxt } = await import('../../../../src/runtime/better-auth/nuxt/server')
    mockGetToken.mockResolvedValue({ token: 'jwt-1', isFresh: true })
    const opts = { convexSiteUrl: 'https://example.convex.site' }

    await convexBetterAuthNuxt(event(), opts).getToken()
    mockRequest.mockReturnValue(new Request('https://app.example.com/', { headers: { cookie: 'session=web' } }))
    await convexBetterAuthNuxt(event(), opts).getToken()

    const cookies = mockGetToken.mock.calls.map(([, headers]) => (headers as Headers).get('cookie'))
    expect(cookies).toEqual(['session=abc', 'session=web'])
  })

  it('needs the nuxt/server event to proxy a request', async () => {
    const { convexBetterAuthNuxt } = await import('../../../../src/runtime/better-auth/nuxt/server')
    expect(() => convexBetterAuthNuxt(event(), { convexSiteUrl: 'https://example.convex.site' }).handler()).toThrow(/nuxt\/server/)
  })

  // PARITY: F-01 — upstream's `callWithToken` rethrows auth errors and retries
  // every other error. A future upstream sync must not bring that back.
  it('refreshes the token once when jwt cache marks the first error as auth-related', async () => {
    const { convexBetterAuthNuxt } = await import('../../../../src/runtime/better-auth/nuxt/server')
    const queryRef = mockFunctionReference<'query'>('api.tasks.list')
    const authError = new Error('expired')

    mockGetToken
      .mockResolvedValueOnce({ token: 'stale-token', isFresh: false })
      .mockResolvedValueOnce({ token: 'fresh-token', isFresh: true })
    mockFetchQuery
      .mockRejectedValueOnce(authError)
      .mockResolvedValueOnce([{ text: 'Fresh result' }])

    const auth = convexBetterAuthNuxt(event(), {
      convexSiteUrl: 'https://example.convex.site',
      jwtCache: {
        enabled: true,
        isAuthError: error => error === authError,
      },
    })

    await expect(auth.fetchAuthQuery(queryRef, {} as never)).resolves.toEqual([{ text: 'Fresh result' }])

    expect(mockGetToken).toHaveBeenCalledTimes(2)
    expect(mockGetToken.mock.calls[1]![2]).toMatchObject({ forceRefresh: true })
    expect(mockFetchQuery).toHaveBeenNthCalledWith(1, queryRef, {}, { token: 'stale-token' })
    expect(mockFetchQuery).toHaveBeenNthCalledWith(2, queryRef, {}, { token: 'fresh-token' })
  })

  // PARITY: D-17 — the retry check reads the message the server sent: the
  // `[CONVEX A(auth:sendWelcome)]` prefix must not make any failure of a
  // function under `auth/` look like an auth error, and run it twice.
  it('checks for an auth error on the message without the function name', async () => {
    const { convexBetterAuthNuxt } = await import('../../../../src/runtime/better-auth/nuxt/server')
    const { withFunctionName } = await import('../../../../src/runtime/nuxt/function-name')
    const { makeFunctionReference } = await import('convex/server')
    const actionRef = makeFunctionReference<'action'>('auth:sendWelcome')
    const failure = await withFunctionName('action', actionRef, Promise.reject(new Error('Server Error: mailbox full'))).catch((error: Error) => error)
    expect(failure.message).toBe('[CONVEX A(auth:sendWelcome)] Server Error: mailbox full')

    mockGetToken.mockResolvedValue({ token: 'stale-token', isFresh: false })
    mockFetchAction.mockRejectedValueOnce(failure)
    const seen: string[] = []
    const auth = convexBetterAuthNuxt(event(), {
      convexSiteUrl: 'https://example.convex.site',
      jwtCache: {
        enabled: true,
        isAuthError: (error) => {
          seen.push((error as Error).message)
          return /auth/i.test((error as Error).message)
        },
      },
    })

    await expect(auth.fetchAuthAction(actionRef, {} as never)).rejects.toBe(failure)
    expect(seen).toEqual(['Server Error: mailbox full'])
    expect(mockFetchAction).toHaveBeenCalledTimes(1)
    expect(mockGetToken).toHaveBeenCalledTimes(1)
    // What the caller catches still names the function.
    expect(failure.message).toBe('[CONVEX A(auth:sendWelcome)] Server Error: mailbox full')
    expect(failure.stack?.split('\n')[0]).toBe('Error: [CONVEX A(auth:sendWelcome)] Server Error: mailbox full')
  })

  it('passes the auth token through preload, mutation, and action helpers', async () => {
    const { convexBetterAuthNuxt } = await import('../../../../src/runtime/better-auth/nuxt/server')
    const queryRef = mockFunctionReference<'query'>('api.tasks.list')
    const mutationRef = mockFunctionReference<'mutation'>('api.tasks.create')
    const actionRef = mockFunctionReference<'action'>('api.tasks.process')
    mockGetToken.mockResolvedValue({ token: 'jwt-1', isFresh: true })
    mockPreloadQuery.mockResolvedValue({ _name: 'api.tasks.list' })
    mockFetchMutation.mockResolvedValue({ _id: 'task-1' })
    mockFetchAction.mockResolvedValue({ ok: true })

    const auth = convexBetterAuthNuxt(event(), {
      convexSiteUrl: 'https://example.convex.site',
    })

    await auth.preloadAuthQuery(queryRef, { page: 1 } as never)
    await auth.fetchAuthMutation(mutationRef, { text: 'Milk' } as never)
    await auth.fetchAuthAction(actionRef, { id: 'task-1' } as never)

    expect(mockPreloadQuery).toHaveBeenCalledWith(queryRef, { page: 1 }, { token: 'jwt-1' })
    expect(mockFetchMutation).toHaveBeenCalledWith(mutationRef, { text: 'Milk' }, { token: 'jwt-1' })
    expect(mockFetchAction).toHaveBeenCalledWith(actionRef, { id: 'task-1' }, { token: 'jwt-1' })
  })

  it('provides a Nuxt auth route handler adapted from the Next.js helper shape', async () => {
    const { convexBetterAuthNuxt } = await import('../../../../src/runtime/better-auth/nuxt/server')

    mockRequest.mockReturnValue(new Request('https://app.example.com/api/auth/session?foo=bar', {
      method: 'POST',
      headers: {
        cookie: 'session=abc',
      },
    }))
    mockFetch.mockResolvedValue(new Response('ok'))

    const response = await convexBetterAuthNuxt(event(), {
      convexSiteUrl: 'https://example.convex.site',
    }).handler()

    expect(response).toBeInstanceOf(Response)
    expect(mockFetch).toHaveBeenCalledTimes(1)

    // Upstream shape: `fetch(nextUrl, init)` — a URL string plus RequestInit.
    const [proxiedUrl, proxiedInit] = mockFetch.mock.calls[0] as [string, RequestInit]
    const proxiedHeaders = proxiedInit.headers as Headers
    expect(proxiedUrl).toBe('https://example.convex.site/api/auth/session?foo=bar')
    expect(proxiedHeaders.get('host')).toBe('example.convex.site')
    expect(proxiedHeaders.get('x-forwarded-host')).toBeNull()
    expect(proxiedHeaders.get('x-forwarded-proto')).toBeNull()
    expect(proxiedHeaders.get('x-better-auth-forwarded-host')).toBe('app.example.com')
    expect(proxiedHeaders.get('x-better-auth-forwarded-proto')).toBe('https')
  })

  it('drops x-forwarded-* headers the request arrived with', async () => {
    const { convexBetterAuthNuxt } = await import('../../../../src/runtime/better-auth/nuxt/server')

    mockRequest.mockReturnValue(new Request('https://app.example.com/api/auth/session', {
      headers: { 'x-forwarded-host': 'evil.example', 'x-forwarded-proto': 'http' },
    }))
    mockFetch.mockResolvedValue(new Response('ok'))

    await convexBetterAuthNuxt(event(), { convexSiteUrl: 'https://example.convex.site' }).handler()

    const [, proxiedInit] = mockFetch.mock.calls[0] as [string, RequestInit]
    const proxiedHeaders = proxiedInit.headers as Headers
    expect(proxiedHeaders.get('x-forwarded-host')).toBeNull()
    expect(proxiedHeaders.get('x-forwarded-proto')).toBeNull()
    expect(proxiedHeaders.get('x-better-auth-forwarded-host')).toBe('app.example.com')
  })

  it('names the scheme the visitor used, behind a proxy that terminates TLS', async () => {
    const { convexBetterAuthNuxt } = await import('../../../../src/runtime/better-auth/nuxt/server')
    mockFetch.mockImplementation(async () => new Response('ok'))
    const forwardedProto = async (header?: string) => {
      mockRequest.mockReturnValue(new Request('http://app.example.com/api/auth/session', { headers: header ? { 'x-forwarded-proto': header } : {} }))
      await convexBetterAuthNuxt(event(), { convexSiteUrl: 'https://example.convex.site' }).handler()
      return ((mockFetch.mock.lastCall as [string, RequestInit])[1].headers as Headers).get('x-better-auth-forwarded-proto')
    }
    expect(await forwardedProto('https,http')).toBe('https')
    expect(await forwardedProto('javascript')).toBe('http')
    expect(await forwardedProto()).toBe('http')
  })

  // PARITY: F-11 — a cached token is only decoded, so it proves nothing.
  it('isAuthenticated asks the deployment before it trusts a cached token', async () => {
    const { convexBetterAuthNuxt } = await import('../../../../src/runtime/better-auth/nuxt/server')
    mockGetToken.mockImplementation(async (_url, _headers, options) => options?.forceRefresh
      ? { token: undefined, isFresh: true }
      : { token: 'forged-cookie', isFresh: false })
    const auth = convexBetterAuthNuxt(event(), {
      convexSiteUrl: 'https://example.convex.site',
      jwtCache: { enabled: true, isAuthError: () => false },
    })
    await expect(auth.isAuthenticated()).resolves.toBe(false)
  })

  it('keeps a cached token apart from the ones the deployment issued', async () => {
    const { convexBetterAuthNuxt } = await import('../../../../src/runtime/better-auth/nuxt/server')
    mockGetToken.mockResolvedValueOnce({ token: 'forged-cookie', isFresh: false }).mockResolvedValueOnce({ token: 'issued', isFresh: true })
    const request = event()
    const convexSiteUrl = 'https://example.convex.site'
    await convexBetterAuthNuxt(request, { convexSiteUrl, jwtCache: { enabled: true, isAuthError: () => false } }).getToken()
    await expect(convexBetterAuthNuxt(request, { convexSiteUrl }).getToken()).resolves.toBe('issued')
  })

  // PARITY: A-22
  it('has no token on a response stored for every visitor', async () => {
    const { convexBetterAuthNuxt } = await import('../../../../src/runtime/better-auth/nuxt/server')
    mockGetToken.mockResolvedValue({ token: 'jwt-1', isFresh: true })
    const stored = { context: { cache: { options: {} } }, headers: new Headers({ cookie: 'session=abc' }) }
    const auth = convexBetterAuthNuxt(stored, { convexSiteUrl: 'https://example.convex.site' })
    await expect(auth.getToken()).resolves.toBeUndefined()
    await expect(auth.isAuthenticated()).resolves.toBe(false)
    expect(mockGetToken).not.toHaveBeenCalled()
  })

  it('strips hop-by-hop headers from the forwarded request', async () => {
    const { convexBetterAuthNuxt } = await import('../../../../src/runtime/better-auth/nuxt/server')

    const inboundHeaders = new Headers({ 'cookie': 'session=abc', 'content-type': 'application/json' })
    inboundHeaders.set('transfer-encoding', 'chunked')
    inboundHeaders.set('content-length', '42')
    inboundHeaders.set('connection', 'keep-alive')
    mockRequest.mockReturnValue(new Request('https://app.example.com/api/auth/sign-in/email', {
      method: 'POST',
      headers: inboundHeaders,
      body: JSON.stringify({ email: 'test@example.com' }),
    }))
    mockFetch.mockResolvedValue(new Response('ok'))

    await convexBetterAuthNuxt(event(), {
      convexSiteUrl: 'https://example.convex.site',
    }).handler()

    const proxiedInit = mockFetch.mock.calls[0]?.[1] as RequestInit
    const proxiedHeaders = proxiedInit.headers as Headers
    // undici rejects an outbound `transfer-encoding: chunked`; these must be dropped.
    expect(proxiedHeaders.get('transfer-encoding')).toBeNull()
    expect(proxiedHeaders.get('content-length')).toBeNull()
    expect(proxiedHeaders.get('connection')).toBeNull()
    expect(proxiedHeaders.get('accept-encoding')).toBe('application/json')
    // Non-hop-by-hop headers still pass through.
    expect(proxiedHeaders.get('content-type')).toBe('application/json')
  })

  it('buffers the POST body and forwards it to the proxied request', async () => {
    const { convexBetterAuthNuxt } = await import('../../../../src/runtime/better-auth/nuxt/server')

    const body = JSON.stringify({ email: 'test@example.com' })
    mockRequest.mockReturnValue(new Request('https://app.example.com/api/auth/sign-in/email', {
      method: 'POST',
      headers: { cookie: 'session=abc' },
      body,
    }))
    mockFetch.mockResolvedValue(new Response('ok'))

    await convexBetterAuthNuxt(event(), {
      convexSiteUrl: 'https://example.convex.site',
    }).handler()

    const proxiedInit = mockFetch.mock.calls[0]?.[1] as RequestInit
    // The inbound stream is buffered before forwarding, not piped through.
    expect(new TextDecoder().decode(proxiedInit.body as ArrayBuffer)).toBe(body)
  })

  it('does not forward a body for GET requests', async () => {
    const { convexBetterAuthNuxt } = await import('../../../../src/runtime/better-auth/nuxt/server')

    mockRequest.mockReturnValue(new Request('https://app.example.com/api/auth/get-session', {
      method: 'GET',
      headers: { cookie: 'session=abc' },
    }))
    mockFetch.mockResolvedValue(new Response('ok'))

    await convexBetterAuthNuxt(event(), {
      convexSiteUrl: 'https://example.convex.site',
    }).handler()

    const proxiedInit = mockFetch.mock.calls[0]?.[1] as RequestInit
    expect(proxiedInit.body).toBeUndefined()
  })

  it('does not forward a body for an empty POST', async () => {
    const { convexBetterAuthNuxt } = await import('../../../../src/runtime/better-auth/nuxt/server')

    // An empty string still produces a body stream — it buffers to zero bytes.
    mockRequest.mockReturnValue(new Request('https://app.example.com/api/auth/sign-out', {
      method: 'POST',
      headers: { cookie: 'session=abc' },
      body: '',
    }))
    mockFetch.mockResolvedValue(new Response('ok'))

    await convexBetterAuthNuxt(event(), {
      convexSiteUrl: 'https://example.convex.site',
    }).handler()

    const proxiedInit = mockFetch.mock.calls[0]?.[1] as RequestInit
    // A zero-length buffered body is dropped, matching upstream's empty-POST
    // behavior (the `byteLength > 0` guard in the handler).
    expect(proxiedInit.body).toBeUndefined()
  })

  it('strips stale content-encoding/length from the proxied response', async () => {
    const { convexBetterAuthNuxt } = await import('../../../../src/runtime/better-auth/nuxt/server')

    mockRequest.mockReturnValue(new Request('https://app.example.com/api/auth/get-session', {
      headers: { cookie: 'session=abc' },
    }))
    // `fetch` decompresses the body but leaves the encoding headers behind;
    // relaying them makes the browser fail with ERR_CONTENT_DECODING_FAILED.
    mockFetch.mockResolvedValue(new Response('{"user":null}', {
      headers: {
        'content-encoding': 'gzip',
        'content-length': '999',
        'content-type': 'application/json',
      },
    }))

    const response = await convexBetterAuthNuxt(event(), {
      convexSiteUrl: 'https://example.convex.site',
    }).handler()

    expect(response.headers.get('content-encoding')).toBeNull()
    expect(response.headers.get('content-length')).toBeNull()
    expect(response.headers.get('content-type')).toBe('application/json')
    expect(await response.text()).toBe('{"user":null}')
  })

  it('drops the upstream connection\'s hop-by-hop headers from the proxied response, and keeps the rest', async () => {
    const { convexBetterAuthNuxt } = await import('../../../../src/runtime/better-auth/nuxt/server')

    mockRequest.mockReturnValue(new Request('https://app.example.com/api/auth/convex/token', {
      headers: { cookie: 'session=abc' },
    }))
    // What Convex's edge answers: its own chunked keep-alive leg, which a
    // reverse proxy in front of the app must not see on the reply Nitro writes.
    const upstream = new Headers({
      'transfer-encoding': 'chunked',
      'connection': 'keep-alive, x-leg',
      'keep-alive': 'timeout=5',
      'proxy-connection': 'keep-alive',
      'te': 'trailers',
      'trailer': 'x-checksum',
      'upgrade': 'websocket',
      'x-leg': 'upstream-only',
      'content-type': 'application/json',
      'location': '/after',
    })
    upstream.append('set-cookie', 'a=1; Path=/')
    upstream.append('set-cookie', 'b=2; Path=/')
    mockFetch.mockResolvedValue(new Response('{"token":null}', { status: 401, headers: upstream }))

    const response = await convexBetterAuthNuxt(event(), {
      convexSiteUrl: 'https://example.convex.site',
    }).handler()

    for (const name of ['transfer-encoding', 'connection', 'keep-alive', 'proxy-connection', 'te', 'trailer', 'upgrade', 'x-leg']) expect(response.headers.get(name), name).toBeNull()
    expect(response.headers.get('content-type')).toBe('application/json')
    expect(response.headers.get('location')).toBe('/after')
    expect(response.headers.getSetCookie()).toEqual(['a=1; Path=/', 'b=2; Path=/'])
    expect(response.status).toBe(401)
    expect(await response.text()).toBe('{"token":null}')
  })

  it('throws when the Convex site URL is not set anywhere', async () => {
    const { convexBetterAuthNuxt } = await import('../../../../src/runtime/better-auth/nuxt/server')

    // beforeEach cleared the option, runtime config, and env sources.
    expect(() => convexBetterAuthNuxt(event())).toThrow(
      'NUXT_PUBLIC_CONVEX_SITE_URL is not set.\n'
      + 'This is automatically set in the Convex deployment, but must be set in the Nuxt environment.\n'
      + 'For local development, this can be set in the .env file, '
      + 'or via the `convex.siteUrl` option in nuxt.config.',
    )
  })

  it('rejects a .convex.cloud deployment URL where the .convex.site URL is expected', async () => {
    const { convexBetterAuthNuxt } = await import('../../../../src/runtime/better-auth/nuxt/server')

    expect(() => convexBetterAuthNuxt(event(), {
      convexSiteUrl: 'https://x.convex.cloud',
    })).toThrow(
      'NUXT_PUBLIC_CONVEX_SITE_URL should be set to your Convex Site URL, which ends in .convex.site.\n'
      + 'Currently set to https://x.convex.cloud.',
    )
  })

  it('rethrows fetch errors as-is when the jwt cache is disabled', async () => {
    const { convexBetterAuthNuxt } = await import('../../../../src/runtime/better-auth/nuxt/server')
    const queryRef = mockFunctionReference<'query'>('api.tasks.list')
    const failure = new Error('boom')

    mockGetToken.mockResolvedValue({ token: 'jwt-1', isFresh: false })
    mockFetchQuery.mockRejectedValue(failure)

    const auth = convexBetterAuthNuxt(event(), {
      convexSiteUrl: 'https://example.convex.site',
    })

    await expect(auth.fetchAuthQuery(queryRef, {} as never)).rejects.toBe(failure)

    // No second token fetch, no retry — the error surfaces untouched.
    expect(mockGetToken).toHaveBeenCalledTimes(1)
    expect(mockFetchQuery).toHaveBeenCalledTimes(1)
  })

  // The flip side of the retry test above: the port's `callWithToken` only
  // retries genuine auth errors (see the intentional-divergence comment in
  // server.ts) — everything else is rethrown without a token refresh.
  it('rethrows non-auth errors without refreshing even when the jwt cache is enabled', async () => {
    const { convexBetterAuthNuxt } = await import('../../../../src/runtime/better-auth/nuxt/server')
    const queryRef = mockFunctionReference<'query'>('api.tasks.list')
    const failure = new Error('validation failed')

    mockGetToken.mockResolvedValue({ token: 'jwt-1', isFresh: false })
    mockFetchQuery.mockRejectedValue(failure)

    const auth = convexBetterAuthNuxt(event(), {
      convexSiteUrl: 'https://example.convex.site',
      jwtCache: {
        enabled: true,
        isAuthError: () => false,
      },
    })

    await expect(auth.fetchAuthQuery(queryRef, {} as never)).rejects.toBe(failure)

    expect(mockGetToken).toHaveBeenCalledTimes(1)
    expect(mockFetchQuery).toHaveBeenCalledTimes(1)
  })

  it('uses Nuxt runtime config for the Convex site URL when no override or env is set', async () => {
    const { convexBetterAuthNuxt } = await import('../../../../src/runtime/better-auth/nuxt/server')
    setNuxtRuntimeConfigForTests({
      public: {
        convex: {
          siteUrl: 'https://public-runtime.convex.site',
        },
      },
    })
    mockGetToken.mockResolvedValue({ token: 'jwt-1', isFresh: true })

    await convexBetterAuthNuxt(event()).getToken()

    expect(mockGetToken.mock.calls[0]?.[0]).toBe('https://public-runtime.convex.site')
  })

  it('reads the site URL from the request\'s own config', async () => {
    const { convexBetterAuthNuxt } = await import('../../../../src/runtime/better-auth/nuxt/server')
    setNuxtRuntimeConfigForTests({ public: { convex: { siteUrl: 'https://public-runtime.convex.site' } } })
    mockGetToken.mockResolvedValue({ token: 'jwt-1', isFresh: true })
    const request = event()

    await convexBetterAuthNuxt(request).getToken()

    expect(runtimeConfigEvents).toContain(request)
  })

  it('falls back to NUXT_PUBLIC_CONVEX_SITE_URL when the runtime config holds an empty site URL', async () => {
    const { convexBetterAuthNuxt } = await import('../../../../src/runtime/better-auth/nuxt/server')
    // A value never set reaches the runtime config as ''.
    setNuxtRuntimeConfigForTests({ public: { convex: { siteUrl: '' } } })
    process.env.NUXT_PUBLIC_CONVEX_SITE_URL = 'https://from-env.convex.site'
    mockGetToken.mockResolvedValue({ token: 'jwt-1', isFresh: true })

    await convexBetterAuthNuxt(event()).getToken()

    expect(mockGetToken.mock.calls[0]?.[0]).toBe('https://from-env.convex.site')
  })

  it('fetches the token under the app\'s auth route', async () => {
    const { convexBetterAuthNuxt } = await import('../../../../src/runtime/better-auth/nuxt/server')
    setNuxtRuntimeConfigForTests({ public: { convex: { siteUrl: 'https://public-runtime.convex.site', authRoute: '/auth' } } })
    mockGetToken.mockResolvedValue({ token: 'jwt-1', isFresh: true })

    await convexBetterAuthNuxt(event()).getToken()
    // An explicit `basePath` still wins.
    await convexBetterAuthNuxt(event(), { basePath: '/custom' }).getToken()

    expect(mockGetToken.mock.calls[0]?.[2]).toMatchObject({ basePath: '/auth' })
    expect(mockGetToken.mock.calls[1]?.[2]).toMatchObject({ basePath: '/custom' })
  })
})
