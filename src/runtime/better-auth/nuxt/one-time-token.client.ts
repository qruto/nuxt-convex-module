import { defineNuxtPlugin } from '#app'
import { takeOneTimeToken } from '../vue/one-time-token'

// PARITY: A-13
// Before `nuxt:router` (order -20), which takes its first URL from the address
// bar or the payload, and after `nuxt:revive-payload:client` (-30), which
// fills the payload. Better Auth's client plugin exchanges the token.
export default defineNuxtPlugin({
  name: 'nuxt-convex-module:better-auth:one-time-token',
  order: -25,
  setup(nuxtApp) {
    nuxtApp.payload.path = takeOneTimeToken(nuxtApp.payload.path)
  },
})
