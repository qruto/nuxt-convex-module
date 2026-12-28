// PARITY: A-14
import { request } from 'node:http'
import { fileURLToPath } from 'node:url'
import { afterAll, describe, expect, it } from 'vitest'
import { setup, fetch, url } from '@nuxt/test-utils/e2e'
import { startConvexStub } from './helpers/convex-stub'

// Full build + serve of the `better-auth` fixture: the `/api/auth/**`
// same-origin proxy (runtime/better-auth/nuxt/proxy.ts) forwarding requests
// to the Convex site URL and relaying responses back.

const stub = await startConvexStub()
afterAll(() => stub.close())

await setup({
  rootDir: fileURLToPath(new URL('../fixtures/better-auth', import.meta.url)),
  server: true,
  nuxtConfig: {
    convex: {
      url: stub.url,
      siteUrl: stub.url,
    },
  },
})

describe('better-auth proxy', () => {
  it('forwards a GET to the site URL with forwarding headers and relays the response', async () => {
    stub.requests.length = 0
    const response = await fetch('/api/auth/get-session', {
      headers: { cookie: 'session=xyz' },
    })

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ echoed: '/api/auth/get-session' })
    // Upstream Set-Cookie (auth session) is relayed to the browser.
    expect(response.headers.get('set-cookie')).toContain('stub-session=abc')

    const forwarded = stub.requests.find(r => r.url === '/api/auth/get-session')
    expect(forwarded).toBeDefined()
    expect(forwarded!.method).toBe('GET')
    // Auth cookies ride through; only the Better Auth forwarding headers are stamped.
    expect(forwarded!.headers.cookie).toBe('session=xyz')
    expect(forwarded!.headers['x-better-auth-forwarded-proto']).toBe('http')
    expect(forwarded!.headers['x-better-auth-forwarded-host']).toBeTruthy()
    expect(forwarded!.headers['x-forwarded-host']).toBeUndefined()
  })

  it('forwards a POST body verbatim', async () => {
    stub.requests.length = 0
    const response = await fetch('/api/auth/sign-in/email', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'test@example.com' }),
    })

    expect(response.status).toBe(200)
    const forwarded = stub.requests.find(r => r.url === '/api/auth/sign-in/email')
    expect(forwarded).toBeDefined()
    expect(forwarded!.method).toBe('POST')
    expect(JSON.parse(forwarded!.body)).toEqual({ email: 'test@example.com' })
  })

  // nuxt-security is installed here, so its global XSS validator would
  // otherwise HTML-escape the JSON body and answer 400 when that changed
  // anything — rejecting legitimate credentials. The proxy's route rule turns
  // it off; these characters are opaque secrets, never HTML this app renders.
  it('forwards credentials containing HTML metacharacters instead of rejecting them', async () => {
    stub.requests.length = 0
    const credentials = { email: 'test@example.com', password: 'p<ssw0rd>&more', name: 'O<Brien' }
    const response = await fetch('/api/auth/sign-up/email', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(credentials),
    })

    expect(response.status).toBe(200)
    const forwarded = stub.requests.find(r => r.url === '/api/auth/sign-up/email')
    expect(forwarded).toBeDefined()
    // Verbatim — not HTML-escaped in transit.
    expect(JSON.parse(forwarded!.body)).toEqual(credentials)
  })

  it('refuses methods Better Auth never serves, without reaching the deployment', async () => {
    stub.requests.length = 0
    const response = await fetch('/api/auth/sign-in/email', { method: 'DELETE' })

    expect(response.status).toBe(405)
    expect(stub.requests).toHaveLength(0)
  })

  // Sent raw: `fetch` would fold the dot segments before they leave the test.
  it.each(['/api/auth/../../secret', '/api/auth/%2e%2e/%2e%2e/secret', '/api/auth/x%3f/../../../secret'])('refuses the traversal %s without reaching the deployment', async (path) => {
    stub.requests.length = 0
    const { hostname, port } = new URL(url('/'))
    const status = await new Promise<number>((resolve, reject) => {
      request({ hostname, port, path }, (res) => {
        res.resume()
        resolve(res.statusCode!)
      }).on('error', reject).end()
    })

    expect(status).toBe(400)
    expect(stub.requests).toHaveLength(0)
  })
})
