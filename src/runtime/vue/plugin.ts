import { defineNuxtPlugin, useRuntimeConfig } from '#app'
import ConvexClientClass from '#convex/client-class'
import { ConvexClientKey } from './client'
import { closeAfterRender } from '../nuxt/config'
import { stripTrailingSlashes } from '../nuxt/strip-trailing-slashes'

/**
 * Base Convex client bootstrap.
 *
 * Creates a {@link ConvexVueClient} from the configured deployment URL and
 * provides it app-wide (server and client) so the data composables
 * (`useQuery`, `useMutation`, `useAction`, ...) — and the Clerk / Auth0 auth
 * adapters — can resolve a client via `useConvex()`.
 *
 * This runs only when no auth integration is managing the client. When Better
 * Auth is installed, its own `plugin.client` / `plugin.server` create and
 * provide the client (alongside session hydration), so the module registers
 * those instead of this one — see `registerIntegrations` in `src/module.ts`.
 *
 * The WebSocket opens lazily on the first subscription; on the server the
 * preloaded-query helpers short-circuit, so no socket is opened during SSR,
 * and a server render's client is closed when its request is done.
 */
export default defineNuxtPlugin({
  name: 'nuxt-convex-module:client',
  setup(nuxtApp) {
    const url = stripTrailingSlashes(useRuntimeConfig().public.convex.url || '')

    if (!url) {
      if (import.meta.client) {
        console.warn('[nuxt-convex-module] No Convex deployment URL configured — client not created. Set NUXT_PUBLIC_CONVEX_URL or `convex.url` in nuxt.config.')
      }
      return
    }

    // `ConvexVueClient`, or the session client `convex.convexHelpers.sessionClient` asks for.
    const client = new ConvexClientClass(url)
    nuxtApp.vueApp.provide(ConvexClientKey, client)
    // PARITY: D-14
    if (import.meta.server) closeAfterRender(nuxtApp, client)

    // No teardown on `beforeunload` — upstream never closes the client there.
    // The event is cancelable: it fires BEFORE the user answers the
    // unsaved-changes dialog (the client's own `unsavedChangesWarning`), so
    // closing here would drop in-flight mutations exactly when the user chose
    // to stay. The browser tears the socket down on a real navigation anyway.
  },
})
