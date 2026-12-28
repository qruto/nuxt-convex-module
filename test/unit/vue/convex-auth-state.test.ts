// Unit coverage for the generic Vue auth wiring that doesn't need a mounted
// component tree: the client's `setAuth` call signature, the missing-provider
// guard of `useConvexAuth` and the scoped variant `createScopedConvexAuthState`
// (used when installing auth state at the Nuxt app level). Component-tree
// behavior lives in test/nuxt/vue/convex-auth-state.test.ts.
import { describe, expect, it, vi } from 'vitest'
import { createApp, nextTick, ref } from 'vue'
import type { AuthTokenFetcher } from 'convex/browser'
import {
  createScopedConvexAuthState,
  useConvexAuth,
  type IConvexVueClient,
} from '../../../src/runtime/vue/auth'
import { ConvexVueClient } from '../../../src/runtime/vue/client'
import { nodeWebSocket, withInMemoryWebSocket } from '../../helpers/in_memory_web_socket'
import { silentConnectLogger } from '../../helpers/silent-logger'

describe('ConvexVueClient.setAuth', () => {
  // Ported from convex-js `react/ConvexAuthState.test.tsx` ("setAuth legacy
  // signature typechecks and doesn't throw"): calling `setAuth` with only a
  // token fetcher — no `onChange` callback — must typecheck and not throw.
  // Upstream's test `await`s the call because older clients returned a
  // backwards-compatibility Promise; convex 1.52.0 (the pinned baseline) and
  // this port both declare `setAuth(): void`, so there is nothing to await.
  it('setAuth legacy signature typechecks and does not throw', async () => {
    await withInMemoryWebSocket(async ({ address }) => {
      const client = new ConvexVueClient(address, {
        webSocketConstructor: nodeWebSocket,
        unsavedChangesWarning: false,
        logger: silentConnectLogger,
      })
      expect(() => client.setAuth(async () => 'foo')).not.toThrow()
      await client.close()
    })
  })
})

describe('useConvexAuth', () => {
  it('throws when no auth provider is above in the tree', () => {
    // Silence Vue's own "injection not found" warning for the missing key.
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

    const app = createApp({ render: () => null })
    expect(() => app.runWithContext(() => useConvexAuth())).toThrow(
      'Could not find Convex auth context',
    )

    warnSpy.mockRestore()
  })
})

describe('createScopedConvexAuthState', () => {
  it('returns reactive auth state and a scope that disposes the watchers', async () => {
    const isLoading = ref(false)
    const isAuthenticated = ref(true)
    const fetchAccessToken: AuthTokenFetcher = vi.fn(async () => 'token')

    let onAuthChange: ((isAuthenticated: boolean) => void) | undefined
    const client: IConvexVueClient = {
      setAuth: vi.fn((_fetchToken, callback) => {
        onAuthChange = callback
      }),
      clearAuth: vi.fn(),
    }

    const { state, scope } = createScopedConvexAuthState({
      client,
      useAuth: () => ({ isLoading, isAuthenticated, fetchAccessToken }),
    })

    // The watchers registered inside the scope: setAuth ran immediately, and
    // the state is loading until the deployment confirms the token.
    expect(client.setAuth).toHaveBeenCalledTimes(1)
    expect(state.isLoading.value).toBe(true)
    expect(state.isAuthenticated.value).toBe(false)

    // The deployment confirms the token → the state reacts.
    onAuthChange?.(true)
    await nextTick()
    expect(state.isLoading.value).toBe(false)
    expect(state.isAuthenticated.value).toBe(true)

    // Stopping the scope runs the setAuth cleanup (clearAuth + reset to
    // loading)…
    scope.stop()
    await nextTick()
    expect(client.clearAuth).toHaveBeenCalledTimes(1)
    expect(state.isLoading.value).toBe(true)

    // …and disposes the watchers: a provider sign-out that live watchers
    // would settle to unauthenticated (isLoading false) is now ignored.
    isAuthenticated.value = false
    await nextTick()
    expect(state.isLoading.value).toBe(true)
    expect(client.setAuth).toHaveBeenCalledTimes(1)
  })

  // Convex 1.44.0 (`b96ea1b`) wrapped `ConvexProviderWithAuth`'s context value
  // in a `useMemo` so `useConvexAuth()` consumers stop re-rendering on every
  // parent render. The port needs no `useMemo` analog — the state object is
  // built once per call and reactivity rides on the three `ComputedRef`s — but
  // that is a property worth pinning: rebuilding the object (or swapping in
  // fresh computeds) on each auth transition would silently reintroduce the
  // churn upstream fixed, and break consumers that captured the object.
  // PARITY: D-15
  it('lets a client close right after its scope stops', async () => {
    const client = {
      setAuth: vi.fn(),
      clearAuth: vi.fn(() => {
        throw new Error('ConvexVueClient has already been closed.')
      }),
    }
    const { scope } = createScopedConvexAuthState({
      client: client as never,
      useAuth: () => ({ isLoading: ref(false), isAuthenticated: ref(true), fetchAccessToken: async () => 'token' }),
    })

    scope.stop()
    await nextTick()
    await nextTick()

    expect(client.clearAuth).toHaveBeenCalledTimes(1)
  })

  it('holds a new state on the same client until the old one has cleared', async () => {
    const order: string[] = []
    const client = {
      setAuth: vi.fn(() => void order.push('setAuth')),
      clearAuth: vi.fn(() => void order.push('clearAuth')),
    }
    const useAuth = () => ({ isLoading: ref(false), isAuthenticated: ref(true), fetchAccessToken: async () => 'token' })
    const first = createScopedConvexAuthState({ client: client as never, useAuth })

    first.scope.stop()
    const second = createScopedConvexAuthState({ client: client as never, useAuth })
    await nextTick()
    await nextTick()

    expect(order).toEqual(['setAuth', 'clearAuth', 'setAuth'])
    second.scope.stop()
    await nextTick()
  })

  it('keeps the state object and its computed refs referentially stable across auth transitions', async () => {
    const isLoading = ref(false)
    const isAuthenticated = ref(true)
    const fetchAccessToken: AuthTokenFetcher = vi.fn(async () => 'token')

    let onAuthChange: ((isAuthenticated: boolean) => void) | undefined
    let onRefreshChange: ((isRefreshing: boolean) => void) | undefined
    const client: IConvexVueClient = {
      setAuth: vi.fn((_fetchToken, callback, refreshCallback) => {
        onAuthChange = callback
        onRefreshChange = refreshCallback
      }),
      clearAuth: vi.fn(),
    }

    const { state, scope } = createScopedConvexAuthState({
      client,
      useAuth: () => ({ isLoading, isAuthenticated, fetchAccessToken }),
    })

    const identity = {
      state,
      isLoading: state.isLoading,
      isAuthenticated: state.isAuthenticated,
      isRefreshing: state.isRefreshing,
    }
    const expectStableIdentity = () => {
      expect(state).toBe(identity.state)
      expect(state.isLoading).toBe(identity.isLoading)
      expect(state.isAuthenticated).toBe(identity.isAuthenticated)
      expect(state.isRefreshing).toBe(identity.isRefreshing)
    }

    // Deployment confirms the token: values change, identities must not.
    onAuthChange?.(true)
    await nextTick()
    expect(state.isAuthenticated.value).toBe(true)
    expectStableIdentity()

    // A rejected token pauses the socket while a replacement is fetched.
    onRefreshChange?.(true)
    await nextTick()
    expect(state.isRefreshing.value).toBe(true)
    expectStableIdentity()

    onRefreshChange?.(false)
    await nextTick()
    expect(state.isRefreshing.value).toBe(false)
    expectStableIdentity()

    // Live sign-out through the external provider.
    isAuthenticated.value = false
    await nextTick()
    expect(state.isAuthenticated.value).toBe(false)
    expect(state.isLoading.value).toBe(false)
    expectStableIdentity()

    scope.stop()
  })
})

// PARITY: D-15
it.each([
  { ends: ['first'], stays: ['second'] },
  { ends: ['second'], stays: ['first'] },
  { ends: ['first', 'second'], stays: [] },
  { ends: ['second', 'first'], stays: [] },
])('auth states ending on a client leave it to the one that stays ($ends end)', async ({ ends, stays }) => {
  const order: string[] = []
  const client = {
    setAuth: vi.fn((fetchToken: () => Promise<string>) => void fetchToken().then(name => order.push(name))),
    clearAuth: vi.fn(() => void order.push('clear')),
  }
  const make = (name: string) => createScopedConvexAuthState({
    client: client as never,
    useAuth: () => ({ isLoading: ref(false), isAuthenticated: ref(true), fetchAccessToken: async () => name }),
  })
  const states: Record<string, ReturnType<typeof make>> = { first: make('first'), second: make('second') }
  await nextTick()
  ends.forEach(name => states[name]!.scope.stop())
  await nextTick()
  await nextTick()
  await nextTick()
  expect(order).toEqual(['first', 'second', 'clear', ...stays])
  stays.forEach(name => states[name]!.scope.stop())
  await nextTick()
})
