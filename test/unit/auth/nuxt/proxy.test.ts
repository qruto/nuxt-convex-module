// PARITY: A-14
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetNuxtRuntimeConfigForTests, setNuxtRuntimeConfigForTests } from '../../../helpers/nuxt-imports'

// The proxy is three lines; both matter. It must hand the site URL to
// convexBetterAuthNuxt's own resolution (runtime config → env) instead of
// reading one key itself, and it must refuse methods outside the Better Auth
// surface on its own, with or without nuxt-security's route rule in front.

const handler = vi.fn(async () => new Response('ok'))
const convexBetterAuthNuxt = vi.fn(() => ({ handler }))
vi.mock('../../../../src/runtime/better-auth/nuxt/server', () => ({ convexBetterAuthNuxt }))

const proxy = (await import('../../../../src/runtime/better-auth/nuxt/proxy')).default

// The `nuxt/server` event: a web Request, which normalises its URL, and the
// router's `**` match, which Nitro 2 takes from the raw path.
const event = (method: string, path = '/api/auth/get-session') => ({
  req: new Request(`https://app.test${path}`, { method }),
  context: { params: { _: path.replace(/^\/api\/auth\//, '').split(/\?|%3f/i)[0] } },
}) as never

describe('auth proxy handler', () => {
  beforeAll(() => setNuxtRuntimeConfigForTests({ app: { baseURL: '/' } } as never))
  afterAll(() => resetNuxtRuntimeConfigForTests())

  beforeEach(() => {
    convexBetterAuthNuxt.mockClear()
    handler.mockClear()
  })

  it.each(['GET', 'HEAD', 'POST', 'OPTIONS'])('%s is forwarded through convexBetterAuthNuxt with no site-URL override', async (method) => {
    await proxy(event(method))
    expect(convexBetterAuthNuxt).toHaveBeenCalledTimes(1)
    expect(convexBetterAuthNuxt.mock.calls[0]).toEqual([expect.anything()])
    expect(handler).toHaveBeenCalledTimes(1)
  })

  it.each(['PUT', 'DELETE', 'PATCH'])('%s is refused with 405 before reaching the deployment', async (method) => {
    await expect(proxy(event(method))).rejects.toMatchObject({ status: 405 })
    expect(convexBetterAuthNuxt).not.toHaveBeenCalled()
  })

  // Nitro 2 routes the raw path and the handler forwards the normalised one, so a
  // dot-segment path that matches /api/auth/** would be sent to the site
  // origin as /secret — any HTTP action on the deployment, through this app.
  it.each(['/api/auth/../../secret', '/api/auth/%2e%2e/%2e%2e/secret', '/api/auth/..%5c..%5csecret', '/api/auth/./get-session', '/api/auth/x%3f/../../../secret'])('%s is refused with 400', async (path) => {
    await expect(proxy(event('GET', path))).rejects.toMatchObject({ status: 400 })
    expect(convexBetterAuthNuxt).not.toHaveBeenCalled()
  })

  it('forwards a path that normalisation leaves alone, query included', async () => {
    await proxy(event('GET', '/api/auth/callback/github?code=abc&state=x%2Fy'))
    expect(handler).toHaveBeenCalledTimes(1)
  })
})
