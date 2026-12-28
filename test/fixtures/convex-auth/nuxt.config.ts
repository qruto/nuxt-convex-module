import MyModule from '../../../src/module'

// Convex Auth with cookie sessions (test/e2e/convex-auth-session.test.ts).
// Placeholders only: the e2e run points both URLs at the Convex stub.
export default defineNuxtConfig({
  modules: [MyModule],
  routeRules: {
    '/prerendered': { prerender: true },
    // The login page of the docs: guests only, and OAuth comes back to it.
    '/guest': { prerender: true, appMiddleware: 'convex-auth-guest' },
    '/login': { appMiddleware: 'convex-auth-guest' },
    // Rendered once and served to everyone.
    '/cached': { swr: 60 },
  },
  convex: {
    url: 'https://example.convex.cloud',
    siteUrl: 'https://example.convex.site',
  },
})
