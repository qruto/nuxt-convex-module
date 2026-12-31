import { fileURLToPath } from 'node:url'
import { afterAll, describe, expect, it } from 'vitest'
import { setup, $fetch, fetch } from '@nuxt/test-utils/e2e'
import { startConvexStub } from './helpers/convex-stub'

// Full build + serve of the `basic` fixture (base client path, no auth
// integration): module setup(), auto-imports, SSR behavior of useQuery vs
// useAsyncQuery, Nitro server auto-imports, and the Convex-aware CSP.

const stub = await startConvexStub({ queryValue: 'hello-from-convex' })
afterAll(() => stub.close())

await setup({
  rootDir: fileURLToPath(new URL('../fixtures/basic', import.meta.url)),
  server: true,
  nuxtConfig: {
    convex: {
      url: stub.url,
      betterAuth: false,
    },
  },
})

describe('basic fixture', () => {
  it('builds and server-renders a page through the module', async () => {
    const html = await $fetch('/')
    expect(html).toContain('<h1>basic</h1>')
  })

  it('server-renders the connection state without opening a socket', async () => {
    const before = stub.connections
    for (let i = 0; i < 3; i++) {
      expect(await $fetch('/')).toContain('not-connected')
    }
    // Give a socket the server opened time to reach the stub.
    await new Promise(resolve => setTimeout(resolve, 500))
    expect(stub.connections).toBe(before)
  })

  it('auto-imports resolve: useQuery renders its SSR loading state', async () => {
    const html = await $fetch('/')
    // Plain `useQuery` must render undefined during SSR (no server WebSocket,
    // no data) — the client subscribes after hydration.
    expect(html).toContain('live-loading')
  })

  it('useAsyncQuery embeds server-fetched data in the SSR HTML', async () => {
    stub.requests.length = 0
    const html = await $fetch('/')
    expect(html).toContain('hello-from-convex')
    expect(html).toContain('success')
    // The data came over HTTP from the (stub) deployment during SSR.
    const queryCalls = stub.requests.filter(r => r.url === '/api/query')
    expect(queryCalls.length).toBeGreaterThan(0)
    expect(queryCalls[0]!.body).toContain('greetings')
  })

  // PARITY: A-23
  it('reads a query two components use from the deployment once per render', async () => {
    stub.requests.length = 0
    const html = await $fetch<string>('/')
    expect(html).toMatch(/data-test="async-again">\s*hello-from-convex/)
    expect(stub.requests.filter(r => r.url === '/api/query')).toHaveLength(1)
    await $fetch('/')
    expect(stub.requests.filter(r => r.url === '/api/query')).toHaveLength(2)
  })

  it('serves the Nitro auto-imported fetchQuery from a server route', async () => {
    const result = await $fetch<{ value: string }>('/api/greeting')
    expect(result.value).toBe('hello-from-convex')
  })

  it('applies the Convex-aware CSP in production', async () => {
    const response = await fetch('/')
    const csp = response.headers.get('content-security-policy')
    expect(csp).toBeTruthy()
    const host = new URL(stub.url).host
    // connect-src carries the deployment origin plus its WebSocket form.
    expect(csp).toContain(`http://${host}`)
    expect(csp).toContain(`ws://${host}`)
    // img-src / media-src carry the deployment origin for Convex-served storage.
    expect(csp).toMatch(new RegExp(`img-src[^;]*http://${host}`))
    expect(csp).toMatch(new RegExp(`media-src[^;]*http://${host}`))
  })
})
