import MyModule from '../../../src/module'

// Convex Auth with cookie sessions (test/e2e/convex-auth-session.test.ts).
// Placeholders only: the e2e run points both URLs at the Convex stub.
export default defineNuxtConfig({
  modules: [MyModule],
  routeRules: {
    '/prerendered': { prerender: true },
    // Rendered once and served to everyone.
    '/cached': { swr: 60 },
  },
  convex: {
    url: 'https://example.convex.cloud',
    siteUrl: 'https://example.convex.site',
  },
})
