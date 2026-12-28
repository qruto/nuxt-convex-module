// PARITY: N-17, A-12, A-22
import { fileURLToPath } from 'node:url'
import { AUTH_JWT_COOKIE } from '@convex-dev/auth/ssr'
import { afterAll, describe, expect, it } from 'vitest'
import { createPage, fetch, setup, url } from '@nuxt/test-utils/e2e'
import { startConvexStub } from './helpers/convex-stub'

// Convex Auth's cookie sessions on a built app: what a server render may carry,
// and an OAuth return to a page Nuxt hydrates without its query.

const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
/** An access token an hour from expiry. The server only decodes it. */
const TOKEN = `${encode({ alg: 'RS256' })}.${encode({ sub: 'session-1', exp: Math.floor(Date.now() / 1000) + 3600 })}.signature`

const stub = await startConvexStub({
  // What `completeSignIn` answers.
  mutationValue: { status: 'complete', tokens: { accessToken: TOKEN, refreshToken: 'refresh-1', refreshTokenExpiresAt: Date.now() + 86_400_000, userId: 'user-1' } },
})
afterAll(() => stub.close())

await setup({
  rootDir: fileURLToPath(new URL('../fixtures/convex-auth', import.meta.url)),
  server: true,
  browser: true,
  nuxtConfig: {
    convex: {
      url: stub.url,
      siteUrl: stub.url,
    },
  },
})

const SIGNED_IN = { headers: { cookie: `${AUTH_JWT_COOKIE}=${TOKEN}` } }

describe('a Convex Auth session on the server', () => {
  it('puts the token in the visitor\'s own page, which no cache may keep', async () => {
    const response = await fetch('/live', SIGNED_IN)
    expect(await response.text()).toContain(TOKEN)
    expect(response.headers.get('cache-control')).toBe('private, no-store')
  })

  it('leaves it out of a page stored for every visitor, whoever asks first', async () => {
    expect(await (await fetch('/cached', SIGNED_IN)).text()).not.toContain(TOKEN)
    expect(await (await fetch('/cached')).text()).not.toContain(TOKEN)
  })

  // Nuxt renders an error page in a request of its own, which no `isr` or `swr`
  // rule matches, and the host adds its caching header for the address asked.
  it('keeps an error page with the token out of the host\'s cache', async () => {
    const response = await fetch('/no/such/page', { headers: { ...SIGNED_IN.headers, accept: 'text/html' } })
    expect(response.status).toBe(404)
    expect(await response.text()).toContain(TOKEN)
    expect(response.headers.get('cache-control')).toBe('private, no-store')
    expect(response.headers.get('netlify-cdn-cache-control')).toBe('private, no-store')
  })
})

describe('an OAuth return', () => {
  it.each(['/live', '/prerendered', '/guest'])('is read on %s, and its parameters leave the URL', async (path) => {
    const page = await createPage()
    await page.goto(url(`${path}?convexAuthError=access_denied&tab=2`), { waitUntil: 'hydration' })

    await page.locator('[data-test="flow"]', { hasText: 'ACCESS_DENIED' }).waitFor()
    await page.locator('[data-test="query"]', { hasText: /^\s*\{"tab":"2"\}\s*$/ }).waitFor()
    expect(page.url()).toBe(url(`${path}?tab=2`))
  })

  // The code leaves the URL with a navigation to the page it is on, and the
  // guest middleware waits there for the sign-in to finish.
  it.each(['/login', '/guest'])('to the guests-only %s goes on to ?redirect=', async (path) => {
    const page = await createPage()
    await page.goto(url('/live'), { waitUntil: 'hydration' })
    await page.evaluate(([key, flow]) => localStorage.setItem(key!, flow!), [
      `__convexAuthProvider_oauth_flow_${stub.url.replace(/[^a-z0-9]/gi, '')}`,
      JSON.stringify({ providerName: 'github', state: 'state-1', completeSignIn: 'auth:completeSignInWithGithub' }),
    ])

    await page.goto(url(`${path}?redirect=/live&convexAuthCode=code-1`))
    await page.waitForURL(url('/live'))
    await page.locator('[data-test="flow"]', { hasText: 'none' }).waitFor()
  })
})
