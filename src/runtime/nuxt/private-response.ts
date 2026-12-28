// PARITY: A-22
import { CACHING_HEADERS } from '../better-auth/nuxt/shared-render'

/**
 * The slice of a response event the Nitro plugins read and write: Nitro 2's
 * node response, or Nitro 3's web headers. Typed locally, so the published
 * types don't depend on how the app resolves `nitropack`.
 */
export interface ResponseEvent {
  context: Record<string, unknown>
  node?: { res?: { getHeader?: (name: string) => unknown, setHeader?: (name: string, value: string) => unknown } }
  res?: { headers?: { get: (name: string) => string | null, set: (name: string, value: string) => void } }
}

/** The Nitro app hook the plugins listen on. */
export interface ResponseNitroApp {
  hooks: { hook: (name: 'beforeResponse', fn: (event: ResponseEvent, response?: { body?: unknown }) => void) => unknown }
}

/** @internal */
export function readHeader(event: ResponseEvent, name: string): unknown {
  return event.node?.res?.getHeader?.(name) ?? event.res?.headers?.get(name) ?? undefined
}

/** @internal */
export function writeHeader(event: ResponseEvent, name: string, value: string): void {
  if (event.node?.res?.setHeader) event.node.res.setHeader(name, value)
  else event.res?.headers?.set(name, value)
}

/** What marking a response touches on Nitro 2's node request and response. */
interface NodeExchange {
  req?: { headers?: Record<string, unknown> }
  res?: { headersSent?: boolean, writeHead?: (...args: unknown[]) => unknown }
}

/** Set on a request whose response carries one visitor's session (`event.context`). */
const PRIVATE_RESPONSE_KEY = 'convexPrivateResponse'

const PRIVATE = 'private, no-store'

/**
 * Mark a response as one visitor's own: it carries their access token or
 * their session cookies. The plugin below then keeps it out of every cache.
 *
 * @internal
 */
export function markPrivateResponse(event: { context: object }): void {
  (event.context as Record<string, unknown>)[PRIVATE_RESPONSE_KEY] = true
  // Nitro's cached handler answers a conditional request with a 304 that
  // skips `beforeResponse`. Without these headers it answers in full.
  const { req, res } = (event as { node?: NodeExchange }).node ?? {}
  const headers = req?.headers
  if (headers) {
    delete headers['if-none-match']
    delete headers['if-modified-since']
  }
  // A proxied response or a redirect is sent by its handler, before
  // `beforeResponse`. Node calls `writeHead` for those as well.
  const writeHead = res?.writeHead
  if (res && writeHead) {
    res.writeHead = (...args) => {
      if (!res.headersSent) keepPrivate(event as ResponseEvent)
      // Headers passed here win over the ones set before.
      const own = args.at(-1)
      if (own && typeof own === 'object' && !Array.isArray(own)) args[args.length - 1] = withPrivateCaching(own)
      return writeHead.apply(res, args)
    }
  }
}

/** `headers` with every caching header replaced. */
function withPrivateCaching(headers: object): Record<string, unknown> {
  const caching: readonly string[] = CACHING_HEADERS
  return Object.fromEntries(Object.entries(headers).map(([name, value]) => [name, caching.includes(name.toLowerCase()) ? PRIVATE : value]))
}

/**
 * Write every caching header, not only the ones set so far. Nuxt renders an
 * error page in a request of its own and copies its headers onto the response,
 * and Netlify adds its header for an `isr` rule to a response without one.
 */
function keepPrivate(event: ResponseEvent): void {
  for (const name of CACHING_HEADERS) writeHeader(event, name, PRIVATE)
}

/**
 * Nitro plugin: a response marked private is sent `private, no-store`,
 * whatever caching header the page, a route rule or Nitro's cached handler
 * set after the mark. Runs on `beforeResponse`, once those are all in.
 */
export default function privateResponsePlugin(nitroApp: ResponseNitroApp): void {
  nitroApp.hooks.hook('beforeResponse', (event, response) => {
    if (event.context[PRIVATE_RESPONSE_KEY] !== true || (event as { node?: NodeExchange }).node?.res?.headersSent) return
    keepPrivate(event)
    // A web `Response` brings its own headers, which win over the event's.
    const body = response?.body
    if (response && body instanceof Response) {
      const headers = new Headers(body.headers)
      for (const name of CACHING_HEADERS) {
        if (headers.has(name)) headers.set(name, PRIVATE)
      }
      response.body = new Response(body.body, { status: body.status, statusText: body.statusText, headers })
    }
  })
}
