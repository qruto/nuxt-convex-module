// PARITY: D-18
import { readHeader, writeHeader, type ResponseNitroApp } from '../../nuxt/private-response'
import { CACHING_HEADERS, isSharedRender, NO_SESSION_CONTEXT_KEY } from './shared-render'

/** `vary` with `Cookie` in it, keeping what it named already. */
export function withCookieVary(vary: unknown): string {
  const names = (Array.isArray(vary) ? vary.join(',') : typeof vary === 'string' ? vary : '').split(',').map(name => name.trim()).filter(Boolean)
  if (names.includes('*') || names.some(name => name.toLowerCase() === 'cookie')) return names.join(', ')
  return [...names, 'Cookie'].join(', ')
}

/**
 * Nitro plugin: a response whose payload says the server saw no session, made
 * cacheable after the page rendered (a `render:response` hook, a header set
 * once the payload was written), varies on `Cookie`. The payload can no
 * longer change by then; varying keeps a shared cache from handing that
 * cookie-less render to a visitor whose request carries a session cookie.
 * Runs on `beforeResponse`, after every `render:response` hook and the
 * headers they set.
 */
export default function noSessionVaryPlugin(nitroApp: ResponseNitroApp): void {
  nitroApp.hooks.hook('beforeResponse', (event) => {
    if (event.context[NO_SESSION_CONTEXT_KEY] !== true) return
    const headers = Object.fromEntries(CACHING_HEADERS.map(name => [name, readHeader(event, name)]))
    if (!isSharedRender({ headers })) return
    writeHeader(event, 'vary', withCookieVary(readHeader(event, 'vary')))
  })
}
