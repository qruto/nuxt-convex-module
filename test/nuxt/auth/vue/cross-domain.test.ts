// This suite exercises a pure browser-side helper (it mocks its only
// dependency and touches only `window`/`URL`), so it runs in a plain happy-dom
// environment rather than the full `nuxt` one. That avoids Nuxt's app entry
// trying — and failing — to auto-mount onto `#__nuxt`, which otherwise emits a
// benign "[Vue warn]: Failed to mount app" line into the test output.
// @vitest-environment happy-dom
// @vitest-environment-options { "url": "https://nuxt-convex-module.localhost/" }
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockGetSession, mockUpdateSession, mockVerify, mockAuthClient } = vi.hoisted(() => {
  const mockGetSession = vi.fn()
  const mockUpdateSession = vi.fn()
  const mockVerify = vi.fn()
  return {
    mockGetSession,
    mockUpdateSession,
    mockVerify,
    // Mutable so tests can uninstall `crossDomain` (the plugin is optional on
    // the aliased client); `beforeEach` restores it.
    mockAuthClient: {
      getSession: mockGetSession,
      // `updateSession` is a top-level action of the cross-domain client plugin
      // (matches `convex/react`'s `authClientWithCrossDomain.updateSession()`).
      updateSession: mockUpdateSession,
      crossDomain: {
        oneTimeToken: {
          verify: mockVerify,
        },
      } as { oneTimeToken: { verify: typeof mockVerify } } | undefined,
    },
  }
})

vi.mock('#convex/auth-client', () => ({
  authClient: mockAuthClient,
}))

async function loadModule() {
  return import('../../../../src/runtime/better-auth/vue/cross-domain')
}

describe('auth/vue/cross-domain', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockAuthClient.crossDomain = { oneTimeToken: { verify: mockVerify } }
    window.history.replaceState({}, '', 'https://nuxt-convex-module.localhost/profile')
  })

  it('exchanges the cross-domain one-time token and refreshes the auth session', async () => {
    const { consumeCrossDomainOneTimeToken } = await loadModule()
    mockVerify.mockResolvedValue({
      data: {
        session: {
          token: 'session-token',
        },
      },
    })
    window.history.replaceState({}, '', 'https://nuxt-convex-module.localhost/profile?ott=one-time-token&next=%2Fdashboard')

    await consumeCrossDomainOneTimeToken()

    expect(mockVerify).toHaveBeenCalledWith({ token: 'one-time-token' })
    expect(mockGetSession).toHaveBeenCalledWith({
      fetchOptions: {
        headers: {
          Authorization: 'Bearer session-token',
        },
      },
    })
    expect(mockUpdateSession).toHaveBeenCalledTimes(1)
    expect(new URL(window.location.href).searchParams.get('ott')).toBeNull()
    expect(new URL(window.location.href).searchParams.get('next')).toBe('/dashboard')
  })

  // PARITY: D-18 — the client is a chunk of its own now: the address must
  // not carry the live token while it is fetched (`Referer`).
  it('scrubs the token from the address before the client loads', async () => {
    let seen = ''
    vi.resetModules()
    vi.doMock('#convex/auth-client', () => {
      seen = window.location.href
      return { authClient: mockAuthClient }
    })
    try {
      const { consumeCrossDomainOneTimeToken } = await loadModule()
      mockVerify.mockResolvedValue({ data: { session: { token: 'session-token' } } })
      window.history.replaceState({}, '', 'https://nuxt-convex-module.localhost/profile?ott=one-time-token')

      await consumeCrossDomainOneTimeToken()

      expect(new URL(seen).searchParams.get('ott')).toBeNull()
      expect(mockVerify).toHaveBeenCalledWith({ token: 'one-time-token' })
    }
    finally {
      vi.doMock('#convex/auth-client', () => ({ authClient: mockAuthClient }))
      vi.resetModules()
    }
  })

  it('drops the token when the client cannot load, and leaves the client that loads later alone', async () => {
    vi.resetModules()
    vi.doMock('#convex/auth-client', () => {
      throw new Error('chunk failed')
    })
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      const { consumeCrossDomainOneTimeToken } = await loadModule()
      const { registerAuthClient } = await import('../../../../src/runtime/better-auth/vue/auth-client-loader')
      window.history.replaceState({}, '', 'https://nuxt-convex-module.localhost/profile?ott=one-time-token')

      await consumeCrossDomainOneTimeToken()
      expect(new URL(window.location.href).searchParams.get('ott')).toBeNull()
      expect(warn).toHaveBeenCalledWith('[nuxt-convex-module] Failed to load the Better Auth client:', expect.anything())

      // A later use brings the client, perhaps for a sign-in: no old token
      // may race it.
      registerAuthClient(mockAuthClient as never)
      await new Promise(resolve => setTimeout(resolve))
      expect(mockGetSession).not.toHaveBeenCalled()
      expect(mockVerify).not.toHaveBeenCalled()
    }
    finally {
      warn.mockRestore()
      vi.doMock('#convex/auth-client', () => ({ authClient: mockAuthClient }))
      vi.resetModules()
    }
  })

  it('warns when the exchange completes with no callback route configured', async () => {
    const { consumeCrossDomainOneTimeToken } = await loadModule()
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    mockVerify.mockResolvedValue({ data: { session: { token: 'session-token' } } })
    window.history.replaceState({}, '', 'https://nuxt-convex-module.localhost/anywhere?ott=one-time-token')

    await consumeCrossDomainOneTimeToken()

    expect(mockVerify).toHaveBeenCalledTimes(1)
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('crossDomainCallbackRoute'))
    warnSpy.mockRestore()
  })

  // The router writes the first URL it read back into the history.
  it('exchanges a token taken out of the URL and the payload before the router ran', async () => {
    const { takeOneTimeToken, hasOneTimeToken } = await import('../../../../src/runtime/better-auth/vue/one-time-token')
    const { consumeCrossDomainOneTimeToken } = await loadModule()
    mockVerify.mockResolvedValue({ data: { session: { token: 'session-token' } } })
    window.history.replaceState({ position: 3 }, '', 'https://nuxt-convex-module.localhost/auth/callback?ott=one-time-token&next=1')

    expect(takeOneTimeToken('/auth/callback?ott=one-time-token&next=1')).toBe('/auth/callback?next=1')
    expect(window.location.search).toBe('?next=1')
    expect(window.history.state).toEqual({ position: 3 })
    expect(hasOneTimeToken()).toBe(true)

    await consumeCrossDomainOneTimeToken({ callbackRoute: '/auth/callback' })
    expect(mockVerify).toHaveBeenCalledWith({ token: 'one-time-token' })
    expect(hasOneTimeToken()).toBe(false)
  })

  it('leaves a URL without a token as it is', async () => {
    const { takeOneTimeToken, hasOneTimeToken } = await import('../../../../src/runtime/better-auth/vue/one-time-token')
    expect(takeOneTimeToken('/profile?tab=%20a')).toBe('/profile?tab=%20a')
    expect(takeOneTimeToken(undefined)).toBeUndefined()
    expect(takeOneTimeToken('//')).toBe('//')
    expect(hasOneTimeToken()).toBe(false)
  })

  it('no-ops when the OTT exchange does not return a session token', async () => {
    const { consumeCrossDomainOneTimeToken } = await loadModule()
    mockVerify.mockResolvedValue({ data: { session: null } })
    window.history.replaceState({}, '', 'https://nuxt-convex-module.localhost/profile?ott=missing-token')

    await consumeCrossDomainOneTimeToken()

    expect(mockVerify).toHaveBeenCalledWith({ token: 'missing-token' })
    expect(mockGetSession).not.toHaveBeenCalled()
    expect(mockUpdateSession).not.toHaveBeenCalled()
    expect(new URL(window.location.href).searchParams.get('ott')).toBeNull()
  })

  it('returns early when the cross-domain plugin is not installed on the auth client', async () => {
    const { consumeCrossDomainOneTimeToken } = await loadModule()
    mockAuthClient.crossDomain = undefined
    window.history.replaceState({}, '', 'https://nuxt-convex-module.localhost/profile?ott=orphan-token')

    await consumeCrossDomainOneTimeToken()

    expect(mockVerify).not.toHaveBeenCalled()
    expect(mockGetSession).not.toHaveBeenCalled()
    expect(mockUpdateSession).not.toHaveBeenCalled()
    // The token is still scrubbed from the URL before the plugin guard runs.
    expect(new URL(window.location.href).searchParams.get('ott')).toBeNull()
  })

  it('consumes the token on the configured callback route, ignoring trailing slashes', async () => {
    const { consumeCrossDomainOneTimeToken } = await loadModule()
    mockVerify.mockResolvedValue({ data: { session: { token: 'session-token' } } })
    window.history.replaceState({}, '', 'https://nuxt-convex-module.localhost/auth/callback/?ott=one-time-token')

    await consumeCrossDomainOneTimeToken({ callbackRoute: '/auth/callback' })

    expect(mockVerify).toHaveBeenCalledWith({ token: 'one-time-token' })
    expect(mockUpdateSession).toHaveBeenCalledTimes(1)
    expect(new URL(window.location.href).searchParams.get('ott')).toBeNull()
  })

  it('scrubs but does not exchange the token outside the configured callback route', async () => {
    const { consumeCrossDomainOneTimeToken } = await loadModule()
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    window.history.replaceState({}, '', 'https://nuxt-convex-module.localhost/profile?ott=one-time-token')

    await consumeCrossDomainOneTimeToken({ callbackRoute: '/auth/callback' })

    expect(mockVerify).not.toHaveBeenCalled()
    expect(mockGetSession).not.toHaveBeenCalled()
    expect(mockUpdateSession).not.toHaveBeenCalled()
    // Still scrubbed so the ignored token never lingers in history/referrers.
    expect(new URL(window.location.href).searchParams.get('ott')).toBeNull()
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('restricted to "/auth/callback"'))
    warnSpy.mockRestore()
  })

  it('warns instead of throwing when the OTT exchange fails, so app bootstrap survives', async () => {
    const { consumeCrossDomainOneTimeToken } = await loadModule()
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const failure = new Error('verify failed')
    mockVerify.mockRejectedValue(failure)
    window.history.replaceState({}, '', 'https://nuxt-convex-module.localhost/profile?ott=bad-token')

    await expect(consumeCrossDomainOneTimeToken()).resolves.toBeUndefined()

    expect(mockVerify).toHaveBeenCalledWith({ token: 'bad-token' })
    expect(warnSpy).toHaveBeenCalledWith(
      '[nuxt-convex-module] Failed to consume cross-domain one-time token:',
      failure,
    )
    expect(mockGetSession).not.toHaveBeenCalled()
    expect(mockUpdateSession).not.toHaveBeenCalled()
    warnSpy.mockRestore()
  })

  // PARITY: A-13 — `updateSession()` is awaited here, where upstream fires and
  // forgets. The exchange sits inside a try/catch so a failure cannot break app
  // startup, and a promise nobody awaits escapes that catch: it turns up as an
  // unhandled rejection instead. This test fails if the `await` is dropped.
  it('warns instead of throwing when updating the session fails', async () => {
    const { consumeCrossDomainOneTimeToken } = await loadModule()
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const failure = new Error('updateSession failed')
    mockVerify.mockResolvedValue({ data: { session: { token: 'session-token' } } })
    mockUpdateSession.mockRejectedValue(failure)
    window.history.replaceState({}, '', 'https://nuxt-convex-module.localhost/profile?ott=one-time-token')

    await expect(consumeCrossDomainOneTimeToken()).resolves.toBeUndefined()

    expect(mockUpdateSession).toHaveBeenCalled()
    expect(warnSpy).toHaveBeenCalledWith(
      '[nuxt-convex-module] Failed to consume cross-domain one-time token:',
      failure,
    )
    warnSpy.mockRestore()
  })
})
