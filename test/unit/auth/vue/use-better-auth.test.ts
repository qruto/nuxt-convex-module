// PARITY: A-06
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'

const sessionRef = ref<{ data: unknown, isPending: boolean, error?: { status: number }, refetch?: () => Promise<void> }>({
  data: null,
  isPending: true,
})

const tokenMock = vi.fn<
  (opts: { fetchOptions: { throw: boolean } }) => Promise<{ data?: { token?: string | null } | null, error?: { status: number } | null }>
>()

// `useBetterAuth` only consumes the session and the Convex token plugin — auth
// flows (sign-in/out, plugins) live on the exposed `client`, untouched here.
const mockAuthClient = {
  useSession: () => sessionRef,
  get convex() {
    return { token: tokenMock }
  },
}

vi.mock('#convex/auth-client', () => ({
  authClient: mockAuthClient,
}))

async function loadUseAuth() {
  const mod = await import('../../../../src/runtime/better-auth/vue/use-better-auth')
  mod.resetBetterAuthState()
  // The client loads on first use (D-18); load it here, so each case starts
  // with the session mirrored from the mock's store.
  await (await import('../../../../src/runtime/better-auth/vue/auth-client-loader')).loadAuthClient()
  return mod
}

const jwt = (claims: Record<string, string>) => `header.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.signature`

describe('useBetterAuth (Better Auth + Convex)', () => {
  beforeEach(() => {
    sessionRef.value = { data: null, isPending: true }
    tokenMock.mockReset()
  })

  it('reads authVersion as unknown until the session settles', async () => {
    const { useBetterAuth } = await loadUseAuth()
    const { authVersion } = useBetterAuth()
    expect(authVersion.value).toBeUndefined()

    sessionRef.value = { data: { session: { id: 'session-1' }, user: { id: '1' } }, isPending: false }
    expect(authVersion.value).toBe('session-1')

    sessionRef.value = { data: null, isPending: false }
    expect(authVersion.value).toBeNull()
  })

  it('exposes the Better Auth client and session from one service', async () => {
    const { useBetterAuth } = await loadUseAuth()

    const auth = useBetterAuth()

    expect(auth.client).toBe(mockAuthClient)
    // The session mirrors the client's store (D-18): the same state, kept in step.
    expect(auth.session.value).toBe(sessionRef.value)
    sessionRef.value = { data: { session: { id: 'session-2' } }, isPending: false }
    expect(auth.session.value).toBe(sessionRef.value)
  })

  it('caches tokens across calls and dedups concurrent fetches', async () => {
    const { useBetterAuth } = await loadUseAuth()
    tokenMock.mockResolvedValue({ data: { token: 'jwt-1' } })

    const { fetchAccessToken, isAuthenticated } = useBetterAuth()

    const [a, b] = await Promise.all([
      fetchAccessToken({ forceRefreshToken: false }),
      fetchAccessToken({ forceRefreshToken: false }),
    ])
    expect(a).toBe('jwt-1')
    expect(b).toBe('jwt-1')
    expect(tokenMock).toHaveBeenCalledTimes(1)
    expect(isAuthenticated.value).toBe(true)

    await fetchAccessToken({ forceRefreshToken: false })
    expect(tokenMock).toHaveBeenCalledTimes(1)
  })

  it('refetches when forceRefreshToken is true', async () => {
    const { useBetterAuth } = await loadUseAuth()
    tokenMock.mockResolvedValueOnce({ data: { token: 'jwt-1' } })
    tokenMock.mockResolvedValueOnce({ data: { token: 'jwt-2' } })

    const { fetchAccessToken } = useBetterAuth()

    expect(await fetchAccessToken({ forceRefreshToken: false })).toBe('jwt-1')
    expect(await fetchAccessToken({ forceRefreshToken: true })).toBe('jwt-2')
    expect(tokenMock).toHaveBeenCalledTimes(2)
  })

  it('returns null and resets cache when the token fetch fails', async () => {
    const { useBetterAuth } = await loadUseAuth()
    tokenMock.mockRejectedValue(new Error('boom'))

    const { fetchAccessToken, isAuthenticated } = useBetterAuth()
    expect(await fetchAccessToken({ forceRefreshToken: false })).toBeNull()
    expect(isAuthenticated.value).toBe(false)
  })

  // PARITY: F-05
  it('keeps the token when a refresh fails with the session still standing', async () => {
    const { useBetterAuth } = await loadUseAuth()
    sessionRef.value = { data: { session: { id: 'session-1' } }, isPending: false }
    const { fetchAccessToken } = useBetterAuth()
    tokenMock.mockResolvedValueOnce({ data: { token: 'token-a' } })
    await fetchAccessToken({ forceRefreshToken: false })

    tokenMock.mockResolvedValueOnce({ data: null, error: { status: 502 } })
    await expect(fetchAccessToken({ forceRefreshToken: true })).resolves.toBe('token-a')

    tokenMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    await expect(fetchAccessToken({ forceRefreshToken: true })).resolves.toBe('token-a')

    tokenMock.mockResolvedValueOnce({ data: { token: 'token-b' } })
    await expect(fetchAccessToken({ forceRefreshToken: true })).resolves.toBe('token-b')
  })

  it('keeps a seeded server token through a failed refresh once the session settles', async () => {
    const { useBetterAuth } = await loadUseAuth()
    const { fetchAccessToken } = useBetterAuth('server-token')
    sessionRef.value = { data: { session: { id: 'session-1' } }, isPending: false }

    tokenMock.mockResolvedValueOnce({ data: null, error: { status: 503 } })
    await expect(fetchAccessToken({ forceRefreshToken: true })).resolves.toBe('server-token')
  })

  // PARITY: F-18
  it('keeps the server\'s token when the session request fails, until one answers', async () => {
    const { useBetterAuth, clientSessionSettled } = await loadUseAuth()
    const { isAuthenticated, fetchAccessToken } = useBetterAuth('server-token')
    sessionRef.value = { data: null, isPending: false, error: { status: 503 } }

    expect(isAuthenticated.value).toBe(true)
    await expect(fetchAccessToken({ forceRefreshToken: false })).resolves.toBe('server-token')
    await expect(clientSessionSettled()).resolves.toBe(false)

    sessionRef.value = { data: null, isPending: false, error: { status: 401 } }
    expect(isAuthenticated.value).toBe(false)
  })

  it('settles signed out when the token request says the session behind that token is gone', async () => {
    const { useBetterAuth } = await loadUseAuth()
    const { isAuthenticated, isLoading, fetchAccessToken } = useBetterAuth('server-token')
    sessionRef.value = { data: null, isPending: false, error: { status: 503 } }
    tokenMock.mockResolvedValueOnce({ data: null, error: { status: 401 } })

    await expect(fetchAccessToken({ forceRefreshToken: true })).resolves.toBeNull()
    expect([isAuthenticated.value, isLoading.value]).toEqual([false, false])
  })

  it.each([
    { answer: 'answers', state: { data: { session: { id: 'session-1' } }, isPending: false }, settled: true },
    { answer: 'fails', state: { data: null, isPending: false, error: { status: 503 } }, settled: false },
  ])('a guarded route waits while the session request is under way, until it $answer', async ({ state, settled }) => {
    const { useBetterAuth, clientSessionSettled } = await loadUseAuth()
    useBetterAuth('server-token')
    const decided = vi.fn()
    const waiting = clientSessionSettled().then(decided)
    await new Promise(resolve => setTimeout(resolve))
    expect(decided).not.toHaveBeenCalled()

    sessionRef.value = state
    await waiting
    expect(decided).toHaveBeenCalledExactlyOnceWith(settled)
  })

  // PARITY: D-18
  it('asks for the session again before a guarded route decides on a signed-out answer', async () => {
    const { useBetterAuth, clientSessionSettled } = await loadUseAuth()
    const { session } = useBetterAuth()
    const refetch = vi.fn(async () => {
      sessionRef.value = { data: { session: { id: 'session-1' } }, isPending: false }
    })
    sessionRef.value = { data: null, isPending: false, refetch }

    await expect(clientSessionSettled()).resolves.toBe(true)
    expect(refetch).toHaveBeenCalledTimes(1)
    expect(session.value.data).toBeTruthy()
  })

  it('drops the token when the server says the session is gone', async () => {
    const { useBetterAuth } = await loadUseAuth()
    sessionRef.value = { data: { session: { id: 'session-1' } }, isPending: false }
    const { fetchAccessToken } = useBetterAuth()
    tokenMock.mockResolvedValueOnce({ data: { token: 'token-a' } })
    await fetchAccessToken({ forceRefreshToken: false })

    tokenMock.mockResolvedValueOnce({ data: null, error: { status: 401 } })
    await expect(fetchAccessToken({ forceRefreshToken: true })).resolves.toBeNull()
  })

  it('never answers a failed refresh with another session\'s token', async () => {
    const { useBetterAuth } = await loadUseAuth()
    sessionRef.value = { data: { session: { id: 'session-1' } }, isPending: false }
    const { fetchAccessToken } = useBetterAuth()
    tokenMock.mockResolvedValueOnce({ data: { token: 'token-a' } })
    await fetchAccessToken({ forceRefreshToken: false })

    sessionRef.value = { data: { session: { id: 'session-2' } }, isPending: false }
    tokenMock.mockResolvedValueOnce({ data: null, error: { status: 502 } })
    await expect(fetchAccessToken({ forceRefreshToken: true })).resolves.toBeNull()
  })

  it('never answers a failed refresh with a page token that belongs to another user', async () => {
    const { useBetterAuth } = await loadUseAuth()
    const jwt = `header.${Buffer.from(JSON.stringify({ sub: 'user-1' })).toString('base64url')}.signature`
    const { isLoading, fetchAccessToken } = useBetterAuth(jwt)

    sessionRef.value = { data: { session: { id: 'session-2' }, user: { id: 'user-2' } }, isPending: false }
    tokenMock.mockRejectedValue(new Error('offline'))

    await expect(fetchAccessToken({ forceRefreshToken: true })).resolves.toBeNull()
    expect(isLoading.value).toBe(false)
  })

  it('reflects session state for isAuthenticated / isLoading', async () => {
    const { useBetterAuth } = await loadUseAuth()
    sessionRef.value = { data: { user: { id: '1' } }, isPending: false }

    const { isAuthenticated, isLoading } = useBetterAuth()
    expect(isAuthenticated.value).toBe(true)
    expect(isLoading.value).toBe(false)

    sessionRef.value = { data: null, isPending: true }
    expect(isAuthenticated.value).toBe(false)
    expect(isLoading.value).toBe(true)
  })

  it('accepts an initialToken and uses it exactly once across the app lifetime', async () => {
    const { useBetterAuth } = await loadUseAuth()

    const first = useBetterAuth('preloaded-token')
    expect(first.isAuthenticated.value).toBe(true)
    expect(await first.fetchAccessToken({ forceRefreshToken: false })).toBe('preloaded-token')
    expect(tokenMock).not.toHaveBeenCalled()

    tokenMock.mockResolvedValue({ data: { token: 'fresh' } })
    const second = useBetterAuth('ignored')
    expect(await second.fetchAccessToken({ forceRefreshToken: true })).toBe('fresh')
  })

  it('treats a settled missing session as unauthenticated even with a stale cached token', async () => {
    const { useBetterAuth } = await loadUseAuth()
    sessionRef.value = {
      data: { session: { id: 'session-1' }, user: { id: 'user-1' } },
      isPending: false,
    }
    tokenMock.mockResolvedValue({ data: { token: 'jwt-1' } })

    const { fetchAccessToken, isAuthenticated } = useBetterAuth()

    expect(await fetchAccessToken({ forceRefreshToken: false })).toBe('jwt-1')
    expect(isAuthenticated.value).toBe(true)

    sessionRef.value = { data: null, isPending: false }
    await nextTick()

    expect(isAuthenticated.value).toBe(false)
    expect(await fetchAccessToken({ forceRefreshToken: false })).toBeNull()
    expect(tokenMock).toHaveBeenCalledTimes(1)
  })

  it('reads loading while a token from before the session belongs to another user', async () => {
    const { useBetterAuth } = await loadUseAuth()
    const jwt = (sub: string) => `header.${Buffer.from(JSON.stringify({ sub })).toString('base64url')}.signature`
    const { isLoading, fetchAccessToken } = useBetterAuth(jwt('user-1'))
    expect(isLoading.value).toBe(false)

    sessionRef.value = { data: { session: { id: 'session-2' }, user: { id: 'user-2' } }, isPending: false }
    expect(isLoading.value).toBe(true)

    tokenMock.mockResolvedValue({ data: { token: jwt('user-2') } })
    await expect(fetchAccessToken({ forceRefreshToken: false })).resolves.toBe(jwt('user-2'))
    expect(isLoading.value).toBe(false)
  })

  it('reads the settled session as loaded when the token is that user\'s or unreadable', async () => {
    const { useBetterAuth } = await loadUseAuth()
    const jwt = `header.${Buffer.from(JSON.stringify({ sub: 'user-1' })).toString('base64url')}.signature`
    const { isLoading } = useBetterAuth(jwt)

    sessionRef.value = { data: { session: { id: 'session-1' }, user: { id: 'user-1' } }, isPending: false }
    expect(isLoading.value).toBe(false)

    const { useBetterAuth: again } = await loadUseAuth()
    sessionRef.value = { data: null, isPending: true }
    const opaque = again('opaque-token')
    sessionRef.value = { data: { session: { id: 'session-1' }, user: { id: 'user-1' } }, isPending: false }
    expect(opaque.isLoading.value).toBe(false)
  })

  it('stops reading loading when the fetch brings the same token under a custom subject', async () => {
    const { useBetterAuth } = await loadUseAuth()
    const jwt = `header.${Buffer.from(JSON.stringify({ sub: 'custom-subject' })).toString('base64url')}.signature`
    const { isLoading, fetchAccessToken } = useBetterAuth(jwt)

    sessionRef.value = { data: { session: { id: 'session-1' }, user: { id: 'user-1' } }, isPending: false }
    expect(isLoading.value).toBe(true)

    tokenMock.mockResolvedValue({ data: { token: jwt } })
    await fetchAccessToken({ forceRefreshToken: false })
    expect(isLoading.value).toBe(false)
  })

  it('does not bring a token back when a signed-out session refetches', async () => {
    const { useBetterAuth } = await loadUseAuth()
    const { isAuthenticated, fetchAccessToken } = useBetterAuth('server-token')
    sessionRef.value = { data: { session: { id: 'session-1' } }, isPending: false }
    sessionRef.value = { data: null, isPending: false }

    // Better Auth reads pending again on a refetch while `data` is null.
    sessionRef.value = { data: null, isPending: true }

    expect(isAuthenticated.value).toBe(false)
    tokenMock.mockResolvedValue({ data: null, error: { status: 401 } })
    await expect(fetchAccessToken({ forceRefreshToken: false })).resolves.toBeNull()
  })

  it('trusts a server token once the session it names settles', async () => {
    const { useBetterAuth } = await loadUseAuth()
    const token = jwt({ sub: 'user-1', sessionId: 'session-1' })
    const { isLoading, fetchAccessToken } = useBetterAuth(token)

    sessionRef.value = { data: { session: { id: 'session-1' }, user: { id: 'user-1' } }, isPending: false }

    expect(isLoading.value).toBe(false)
    await expect(fetchAccessToken({ forceRefreshToken: false })).resolves.toBe(token)
    expect(tokenMock).not.toHaveBeenCalled()
  })

  it('does not trust a server token from another session of the same user', async () => {
    const { useBetterAuth } = await loadUseAuth()
    const token = jwt({ sub: 'user-1', sessionId: 'session-1' })
    const { isLoading, fetchAccessToken } = useBetterAuth(token)

    sessionRef.value = { data: { session: { id: 'session-2' }, user: { id: 'user-1' } }, isPending: false }
    expect(isLoading.value).toBe(true)

    tokenMock.mockRejectedValueOnce(new Error('offline'))
    await expect(fetchAccessToken({ forceRefreshToken: false })).resolves.toBeNull()

    tokenMock.mockResolvedValueOnce({ data: { token: 'token-b' } })
    await expect(fetchAccessToken({ forceRefreshToken: false })).resolves.toBe('token-b')
    expect(isLoading.value).toBe(false)
  })

  it('answers with a refresh in flight rather than the token it replaces', async () => {
    const { useBetterAuth } = await loadUseAuth()
    sessionRef.value = { data: { session: { id: 'session-1' } }, isPending: false }
    const { fetchAccessToken } = useBetterAuth()
    tokenMock.mockResolvedValueOnce({ data: { token: 'token-a' } })
    await fetchAccessToken({ forceRefreshToken: false })

    tokenMock.mockResolvedValueOnce({ data: { token: 'token-b' } })
    const refresh = fetchAccessToken({ forceRefreshToken: true })

    await expect(fetchAccessToken({ forceRefreshToken: false })).resolves.toBe('token-b')
    await refresh
    expect(tokenMock).toHaveBeenCalledTimes(2)
  })

  it('keeps sharing the newest request when an older one finishes first', async () => {
    const { useBetterAuth } = await loadUseAuth()
    sessionRef.value = { data: { session: { id: 'session-1' } }, isPending: false }
    const { fetchAccessToken } = useBetterAuth()
    let finishOlder!: (value: { data: { token: string } }) => void
    let finishNewer!: (value: { data: { token: string } }) => void
    tokenMock.mockReturnValueOnce(new Promise((resolve) => {
      finishOlder = resolve
    }))
    tokenMock.mockReturnValueOnce(new Promise((resolve) => {
      finishNewer = resolve
    }))

    const older = fetchAccessToken({ forceRefreshToken: true })
    const newer = fetchAccessToken({ forceRefreshToken: true })
    finishOlder({ data: { token: 'token-old' } })
    await older

    const shared = fetchAccessToken({ forceRefreshToken: false })
    finishNewer({ data: { token: 'token-new' } })

    await expect(shared).resolves.toBe('token-new')
    await expect(newer).resolves.toBe('token-new')
    expect(tokenMock).toHaveBeenCalledTimes(2)
  })

  // PARITY: D-16
  it('ignores a token that arrives after the session signed out', async () => {
    const { useBetterAuth } = await loadUseAuth()
    const { isAuthenticated, fetchAccessToken } = useBetterAuth('server-token')
    let finish!: (value: { data: { token: string } }) => void
    tokenMock.mockReturnValueOnce(new Promise((resolve) => {
      finish = resolve
    }))
    const inFlight = fetchAccessToken({ forceRefreshToken: true })

    sessionRef.value = { data: null, isPending: false }
    finish({ data: { token: 'late-token' } })
    await inFlight

    sessionRef.value = { data: null, isPending: true }
    expect(isAuthenticated.value).toBe(false)
  })

  it('exposes the session user and returns null when signed out', async () => {
    const { useBetterAuth } = await loadUseAuth()
    const sessionUser = { id: 'user-1', email: 'user@example.com', name: 'User One' }
    sessionRef.value = { data: { user: sessionUser }, isPending: false }

    const { user } = useBetterAuth()
    expect(user.value).toEqual(sessionUser)

    sessionRef.value = { data: null, isPending: false }
    expect(user.value).toBeNull()
  })

  it('invalidates the cached token when the Better Auth session changes', async () => {
    const { useBetterAuth } = await loadUseAuth()
    sessionRef.value = {
      data: { session: { id: 'session-1' }, user: { id: 'user-1' } },
      isPending: false,
    }
    tokenMock.mockResolvedValueOnce({ data: { token: 'jwt-1' } })
    tokenMock.mockResolvedValueOnce({ data: { token: 'jwt-2' } })

    const { fetchAccessToken } = useBetterAuth()

    expect(await fetchAccessToken({ forceRefreshToken: false })).toBe('jwt-1')

    sessionRef.value = {
      data: { session: { id: 'session-2' }, user: { id: 'user-2' } },
      isPending: false,
    }
    await nextTick()

    expect(await fetchAccessToken({ forceRefreshToken: false })).toBe('jwt-2')
    expect(tokenMock).toHaveBeenCalledTimes(2)
  })

  it('subscribes to the session store once for the app, however many calls read it', async () => {
    const { useBetterAuth } = await loadUseAuth()
    const useSession = vi.spyOn(mockAuthClient, 'useSession')

    // Calls outside any component, as a route middleware makes on each navigation.
    const first = useBetterAuth()
    const second = useBetterAuth()

    expect(useSession).toHaveBeenCalledTimes(1)
    expect(second.session).toBe(first.session)
    useSession.mockRestore()
  })

  it('forgets the cached token and the session subscription on resetBetterAuthState', async () => {
    const { useBetterAuth } = await loadUseAuth()
    const { resetBetterAuthState } = await import('../../../../src/runtime/nuxt/testing')
    sessionRef.value = { data: { session: { id: 'session-1' }, user: { id: 'user-1' } }, isPending: false }
    tokenMock.mockResolvedValueOnce({ data: { token: 'jwt-1' } })
    tokenMock.mockResolvedValueOnce({ data: { token: 'jwt-2' } })
    const nextSession = ref(sessionRef.value)
    const useSession = vi.spyOn(mockAuthClient, 'useSession').mockReturnValueOnce(sessionRef as never).mockReturnValueOnce(nextSession as never)

    expect(await useBetterAuth().fetchAccessToken({ forceRefreshToken: false })).toBe('jwt-1')
    resetBetterAuthState()

    expect(await useBetterAuth().fetchAccessToken({ forceRefreshToken: false })).toBe('jwt-2')
    // The old subscription is gone: its session signing out clears nothing.
    sessionRef.value = { data: null, isPending: false }
    expect(await useBetterAuth().fetchAccessToken({ forceRefreshToken: false })).toBe('jwt-2')
    expect(tokenMock).toHaveBeenCalledTimes(2)
    expect(useSession).toHaveBeenCalledTimes(2)
    useSession.mockRestore()
  })

  it('keeps the old reset name, which test helpers reach by path, as the same function', async () => {
    const mod = await loadUseAuth()
    expect(mod.__resetUseBetterAuthForTests).toBe(mod.resetBetterAuthState)
  })
})
