// PARITY: A-14
import { createError, defineEventHandler, getRouterParam, useRuntimeConfig } from 'nuxt/server'
import { getConvexRuntimeConfig } from '../../nuxt/config'
import { convexBetterAuthNuxt } from './server'

const METHODS = ['GET', 'HEAD', 'POST', 'OPTIONS']

/**
 * Proxy all `${convex.betterAuth.authRoute}/**` requests (default `/api/auth/**`) to the
 * Convex site URL. This keeps auth cookies on the same origin (no CORS issues).
 *
 * The site URL is `convexBetterAuthNuxt`'s to resolve: `runtimeConfig.public.convex.siteUrl`,
 * then the environment — so a container built without it and started with
 * `NUXT_PUBLIC_CONVEX_SITE_URL` works.
 *
 * The method list matches the nuxt-security route rule the module registers on this
 * route; enforcing it here too keeps the proxy closed to `PUT`/`DELETE` probes when
 * nuxt-security is not installed.
 *
 * The path check: Nitro 2 routes the request's decoded path, and the handler forwards
 * the URL-normalised one. `/api/auth/../../x` (or its `%2e%2e` spelling) matches
 * this route and normalises to `/x`, which the proxy would send to the site
 * origin — any HTTP action on the deployment, reached through the app's origin
 * with the app's cookies attached. Next.js normalises before routing, so
 * upstream's handler never sees such a path; Nitro 2 does not, so a dot segment
 * in the part of the path this route matched is refused here. An encoded `?`
 * (`%3f`) ends the matched part early and hides the segments after it, so the
 * path that would be forwarded must also still be under the auth route.
 */
export default defineEventHandler(async (event) => {
  if (!METHODS.includes(event.req.method)) {
    throw createError({ status: 405, statusText: 'Method Not Allowed' })
  }
  const matched = getRouterParam(event, '_', { decode: true }) ?? ''
  const mount = `${useRuntimeConfig().app.baseURL}/${getConvexRuntimeConfig(event).authRoute ?? 'api/auth'}/`.replace(/\/{2,}/g, '/')
  if (
    matched.split(/[/\\]/).some(segment => segment === '.' || segment === '..')
    || !new URL(event.req.url).pathname.startsWith(mount)
  ) {
    throw createError({ status: 400, statusText: 'Bad Request' })
  }
  return convexBetterAuthNuxt(event).handler()
})
