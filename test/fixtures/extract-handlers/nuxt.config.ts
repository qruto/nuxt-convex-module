import MyModule from '../../../src/module'

export default defineNuxtConfig({
  modules: [
    MyModule,
  ],
  experimental: {
    // Off by default in Nuxt. A production client build then moves every inline
    // `useAsyncData` handler into a chunk of its own.
    extractAsyncDataHandlers: true,
  },
  convex: {
    // Placeholder only: the e2e run overrides it with the stub's URL.
    url: 'https://example.convex.cloud',
  },
})
