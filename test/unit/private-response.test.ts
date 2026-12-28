// PARITY: A-22
import { once } from 'node:events'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { describe, expect, it } from 'vitest'
import { CACHING_HEADERS, isStoredForEveryone } from '../../src/runtime/better-auth/nuxt/shared-render'
import privateResponsePlugin, { markPrivateResponse, type ResponseEvent } from '../../src/runtime/nuxt/private-response'

// A response that carries one visitor's token or cookies stays out of every
// cache, whatever sets a caching header after the token went in.

function send(event: ResponseEvent, response: { body?: unknown } = {}) {
  privateResponsePlugin({ hooks: { hook: (_name, fn) => fn(event, response) } })
  return response
}

function nodeEvent(headers: Record<string, string>) {
  const requestHeaders: Record<string, string> = { 'if-none-match': 'W/"1"', 'cookie': 'a=b' }
  return {
    headers,
    requestHeaders,
    context: {} as Record<string, unknown>,
    node: { req: { headers: requestHeaders }, res: { getHeader: (name: string) => headers[name], setHeader: (name: string, value: string) => headers[name] = value } },
  }
}

describe('a response marked private', () => {
  it('sends every caching header as private, set before or not', () => {
    const event = nodeEvent({ 'cache-control': 's-maxage=600', 'netlify-cdn-cache-control': 'public, max-age=600' })
    markPrivateResponse(event)
    send(event)
    expect(event.headers).toEqual(Object.fromEntries(CACHING_HEADERS.map(name => [name, 'private, no-store'])))
  })

  it('is answered in full, not with a 304 that skips the hook', () => {
    const event = nodeEvent({})
    markPrivateResponse(event)
    expect(event.requestHeaders).toEqual({ cookie: 'a=b' })
  })

  it('overrides the headers of a web Response too', async () => {
    const event = { context: {}, res: { headers: new Headers() } }
    markPrivateResponse(event)
    const { body } = send(event, { body: new Response('mine', { status: 201, headers: { 'cache-control': 'public', 'x-kept': '1' } }) })
    const sent = body as Response
    expect([sent.status, sent.headers.get('cache-control'), sent.headers.get('x-kept'), await sent.text()]).toEqual([201, 'private, no-store', '1', 'mine'])
  })

  it('covers a response its handler sends before the hook runs', async () => {
    const server = createServer((req, res) => {
      const event = { context: {}, node: { req, res } }
      markPrivateResponse(event)
      res.setHeader('cache-control', 'public, max-age=60')
      res.end('proxied')
      send(event as unknown as ResponseEvent)
    }).listen(0, '127.0.0.1')
    await once(server, 'listening')
    const response = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}`)
    server.close()
    expect([response.headers.get('cache-control'), await response.text()]).toEqual(['private, no-store', 'proxied'])
  })

  it('covers the headers a handler passes to `writeHead`', async () => {
    const server = createServer((req, res) => {
      markPrivateResponse({ context: {}, node: { req, res } } as { context: object })
      res.writeHead(203, { 'Cache-Control': 'public, max-age=60', 'x-kept': '1' }).end()
    }).listen(0, '127.0.0.1')
    await once(server, 'listening')
    const { status, headers } = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}`)
    server.close()
    expect([status, headers.get('cache-control'), headers.get('x-kept')]).toEqual([203, 'private, no-store', '1'])
  })

  it('leaves an unmarked response alone', () => {
    const event = nodeEvent({ 'cache-control': 'public, max-age=60' })
    send(event)
    expect(event.headers).toEqual({ 'cache-control': 'public, max-age=60' })
  })
})

describe('isStoredForEveryone', () => {
  const rules = (routeRules: Record<string, unknown>, method = 'GET') => ({ req: { method }, context: { _nitro: { routeRules } } })

  it('is true for each caching rule, and for Nitro\'s cached handler', () => {
    for (const rule of [{ isr: 60 }, { prerender: true }, { swr: true }, { cache: { maxAge: 60 } }]) {
      expect(isStoredForEveryone(rules(rule))).toBe(true)
    }
    expect(isStoredForEveryone({ context: { cache: { options: {} } } })).toBe(true)
  })

  it('is false without one, for a POST, and for a cache with an entry per visitor', () => {
    expect(isStoredForEveryone(rules({ cache: false, ssr: true }))).toBe(false)
    expect(isStoredForEveryone(rules({ cache: { maxAge: 60 } }, 'POST'))).toBe(false)
    expect(isStoredForEveryone(rules({ cache: { maxAge: 60, varies: ['Cookie'] } }))).toBe(false)
    expect(isStoredForEveryone({ context: { cache: { options: { varies: ['cookie'] } } } })).toBe(false)
  })

  it('is true when the host stores by path what Nitro caches per visitor', () => {
    const cache = { maxAge: 60, varies: ['cookie'] }
    expect(isStoredForEveryone(rules({ isr: 60, cache }))).toBe(true)
    expect(isStoredForEveryone({ context: { _nitro: { routeRules: { isr: 60, cache } }, cache: { options: cache } } })).toBe(true)
  })
})
