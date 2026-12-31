# Changelog

## v0.17.2

[compare changes](https://github.com/qruto/nuxt-convex-module/compare/v0.17.1...v0.17.2)

### 🩹 Fixes

#### Queries

- Load page queries with extractAsyncDataHandlers on ([#248](https://github.com/qruto/nuxt-convex-module/pull/248))

### 🏡 Chore

#### Dev dependencies

- Bump the all-non-major group with 3 updates ([#246](https://github.com/qruto/nuxt-convex-module/pull/246))
- Bump fallow from 3.59.1 to 4.0.1 ([#247](https://github.com/qruto/nuxt-convex-module/pull/247))

### 🤖 CI

#### Dependencies

- Bump the actions group across 1 directory with 2 updates ([#245](https://github.com/qruto/nuxt-convex-module/pull/245))

### ❤️ Contributors

- Slava Razum ([@slavarazum](https://github.com/slavarazum))

## v0.17.1

[compare changes](https://github.com/qruto/nuxt-convex-module/compare/v0.17.0...v0.17.1)

### 🩹 Fixes

- Keep sessions out of caches, URLs and logs, and fix stale query state ([#240](https://github.com/qruto/nuxt-convex-module/pull/240))

#### Rate Limiter

- Accept the rate limiter that Convex Auth brings ([#241](https://github.com/qruto/nuxt-convex-module/pull/241))

#### Auth

- Keep one visitor's session and data from reaching the next ([#243](https://github.com/qruto/nuxt-convex-module/pull/243))

### 📖 Documentation

#### Skills

- Bring the upstream-parity skill in line with PARITY.md ([#237](https://github.com/qruto/nuxt-convex-module/pull/237))
- Ask before logging in to Convex, instead of never ([#238](https://github.com/qruto/nuxt-convex-module/pull/238))

### 🏡 Chore

#### Dependencies

- Update node-forge to 1.5.0 ([#242](https://github.com/qruto/nuxt-convex-module/pull/242))

#### Dev dependencies

- Bump the all-non-major group across 1 directory with 4 updates ([#233](https://github.com/qruto/nuxt-convex-module/pull/233))

#### Website

- Deploy only on purpose ([#236](https://github.com/qruto/nuxt-convex-module/pull/236))

### ⬆️ Upgrading from 0.17.0

No name, option or default changed, so there is nothing to rename. These behave differently:

- **A page stored for every visitor renders signed out.** On a route with an `swr`, `isr`, `cache` or `prerender` rule the server no longer reads the session, so one visitor's token cannot reach the next. The browser loads the session after hydration. A `cache` rule with `varies: ['cookie']` still renders signed in. Under any other of these rules, the `convex-auth` middleware sends everyone to the login page, so take the rule off a guarded page. See [auth tokens in SSR payloads](https://nuxt-convex-module.dev/getting-started/security#auth-tokens-in-ssr-payloads).
- **`private, no-store` is final.** Every response that carries a visitor's token or sets their session cookies is sent with it. A caching header that the page or a route rule sets is replaced.
- **`?ott=` is reserved in an app with Better Auth.** It leaves the URL before the router starts. Give a query parameter of your own another name.
- **With Convex Auth's cookie sessions, a sign-in waits for a token refresh already under way.** The two used to overwrite each other's cookies.
- **`useAsyncQuery` no longer falls back to the first load.** `data` is empty after the args change, until the new query answers. It is also empty when a live query fails after it had a value, and `error` has the failure. With `live: false`, `data` still keeps the fetched value until `refresh()`, unless the args are `'skip'`.
- **With Better Auth's `jwtCache`, `isAuthenticated()` on the server costs one request.** It asks the deployment before it answers `true`, where it used to trust the cookie.

`@convex-dev/auth` 2.x now installs with npm next to the module. The optional `@convex-dev/rate-limiter` peer is `>=0.3.2 <0.6.0`; it was `>=0.5.0 <0.6.0`, which npm refused.

### ❤️ Contributors

- Slava Razum ([@slavarazum](https://github.com/slavarazum))

## v0.17.0

[compare changes](https://github.com/qruto/nuxt-convex-module/compare/v0.16.1...v0.17.0)

### 🚀 Enhancements

#### Parity

- ⚠️  Track convex 1.52, polar 0.10 and rate-limiter 0.5 ([#225](https://github.com/qruto/nuxt-convex-module/pull/225))

### 💅 Refactors

- ⚠️  Remove the auth names deprecated in 0.15 ([#223](https://github.com/qruto/nuxt-convex-module/pull/223))

### 🏡 Chore

#### Dependencies

- Update dependencies and fix open advisories ([#230](https://github.com/qruto/nuxt-convex-module/pull/230))
- Update hono, es-toolkit and postcss-selector-parser ([#234](https://github.com/qruto/nuxt-convex-module/pull/234))

#### ⚠️ Breaking Changes

- **parity:** ⚠️  Track convex 1.52, polar 0.10 and rate-limiter 0.5 ([#225](https://github.com/qruto/nuxt-convex-module/pull/225)). Only apps that use one of these two components have to update:
  - `@convex-dev/polar` is now `>=0.10.0 <0.11.0`. Update `@polar-sh/sdk` to 1.x with it, set the webhook endpoint's API version to `2026-10` in Polar, and use snake_case fields when you read webhook payloads or the results of `createCheckoutSession`, `changeSubscription` and `cancelSubscription`.
  - `@convex-dev/rate-limiter` is now `>=0.5.0 <0.6.0`. It throws on a `count` that is negative or not a finite number. Use `credit` to give capacity back.
- ⚠️  Remove the auth names deprecated in 0.15 ([#223](https://github.com/qruto/nuxt-convex-module/pull/223)). Each was the new name under its old one, so rename:
  - `provideConvexAuthFromClerk` → `provideConvexWithClerk`
  - `provideConvexAuthFromAuth0` → `provideConvexWithAuth0`
  - `convexAuth` (Better Auth server helper) → `convexBetterAuthNuxt`
  - `ConvexAuthEvent`, `ConvexAuthOptions`, `ConvexAuthService` → `ConvexBetterAuthEvent`, `ConvexBetterAuthOptions`, `ConvexBetterAuthService`

### ❤️ Contributors

- Slava Razum ([@slavarazum](https://github.com/slavarazum))

## v0.16.1

[compare changes](https://github.com/qruto/nuxt-convex-module/compare/v0.16.0...v0.16.1)

### 📖 Documentation

#### Release

- Recover a tag push refused for workflow changes ([#219](https://github.com/qruto/nuxt-convex-module/pull/219))

### 🏡 Chore

#### Dependencies

- Update glob, minimatch, cross-spawn and terser past open advisories ([#218](https://github.com/qruto/nuxt-convex-module/pull/218))
- Update node-forge, record the OSV findings that wait on upstream ([#221](https://github.com/qruto/nuxt-convex-module/pull/221))

#### Dev dependencies

- Bump the all-non-major group across 1 directory with 11 updates ([#215](https://github.com/qruto/nuxt-convex-module/pull/215))
- Bump vue-tsc ([#220](https://github.com/qruto/nuxt-convex-module/pull/220))

#### Parity

- Track convex 1.51.1 ([#217](https://github.com/qruto/nuxt-convex-module/pull/217))

### 🤖 CI

#### Dependencies

- Bump the actions group across 1 directory with 3 updates ([#213](https://github.com/qruto/nuxt-convex-module/pull/213))

### ❤️ Contributors

- Slava Razum ([@slavarazum](https://github.com/slavarazum))

## v0.16.0

[compare changes](https://github.com/qruto/nuxt-convex-module/compare/v0.15.2...v0.16.0)

### 🚀 Enhancements

#### Parity

- ⚠️  Track r2 0.11 and better-auth 0.13.1, on Convex 1.49 and Better Auth 1.7.25 ([#211](https://github.com/qruto/nuxt-convex-module/pull/211))

### 📖 Documentation

#### Parity

- Name what agent 0.7.11 exports for reading a stream without React ([#201](https://github.com/qruto/nuxt-convex-module/pull/201))

### 🏡 Chore

#### Dependencies

- Bump fast-xml-parser ([#209](https://github.com/qruto/nuxt-convex-module/pull/209))

### 🤖 CI

#### Dependencies

- Bump the actions group across 1 directory with 4 updates ([#206](https://github.com/qruto/nuxt-convex-module/pull/206))

#### ⚠️ Breaking Changes

- **parity:** ⚠️  Track r2 0.11 and better-auth 0.13.1, on Convex 1.49 and Better Auth 1.7.25 ([#211](https://github.com/qruto/nuxt-convex-module/pull/211))

### ❤️ Contributors

- Slava Razum ([@slavarazum](https://github.com/slavarazum))

## v0.15.2

[compare changes](https://github.com/qruto/nuxt-convex-module/compare/v0.15.1...v0.15.2)

### 🚀 Enhancements

#### Parity

- Track @convex-dev/auth 2.1.0, with magic link and Discord sign-in ([#195](https://github.com/qruto/nuxt-convex-module/pull/195))

### 🩹 Fixes

#### Convex Auth

- Present the code a link page opened with in the email and password flows ([#197](https://github.com/qruto/nuxt-convex-module/pull/197))

### 📖 Documentation

#### Guide

- Name the component entries that work without Nuxt ([#194](https://github.com/qruto/nuxt-convex-module/pull/194))

#### Parity

- Note what the upstream entry PRs change for the port ([#191](https://github.com/qruto/nuxt-convex-module/pull/191))
- Link the upstream PR for the R2 upload helper ([#192](https://github.com/qruto/nuxt-convex-module/pull/192))
- Link the upstream PR for the agent's stream helpers ([#193](https://github.com/qruto/nuxt-convex-module/pull/193))
- Name the client entries convex-auth#933 now publishes ([#198](https://github.com/qruto/nuxt-convex-module/pull/198))

### 🏡 Chore

- Accept three Nuxt advisories osv.dev misreads, drop a withdrawn one ([#196](https://github.com/qruto/nuxt-convex-module/pull/196))

### ❤️ Contributors

- Slava Razum ([@slavarazum](https://github.com/slavarazum))

## v0.15.1

[compare changes](https://github.com/qruto/nuxt-convex-module/compare/v0.15.0...v0.15.1)

### 🚀 Enhancements

#### Convex Auth

- Close the gaps to upstream's client and Next.js provider ([#186](https://github.com/qruto/nuxt-convex-module/pull/186))

#### convex-helpers

- Follow changed options, fix refreshSessionId, add the Nuxt session client ([#188](https://github.com/qruto/nuxt-convex-module/pull/188))

### 🩹 Fixes

#### Convex Auth

- Watch the session on the provider's client, and two edge cases ([#189](https://github.com/qruto/nuxt-convex-module/pull/189))

#### Components

- Presence recovers from a failed heartbeat, and the rate limit's retry timer re-arms ([#187](https://github.com/qruto/nuxt-convex-module/pull/187))

### 🏡 Chore

#### Dependencies

- Bump nuxt to 4.6.4 ([#183](https://github.com/qruto/nuxt-convex-module/pull/183))

#### Dev dependencies

- Bump the all-non-major group across 1 directory with 11 updates ([#185](https://github.com/qruto/nuxt-convex-module/pull/185))

### 🤖 CI

#### Dependencies

- Bump the actions group across 2 directories with 3 updates ([#180](https://github.com/qruto/nuxt-convex-module/pull/180))

### ❤️ Contributors

- Slava Razum ([@slavarazum](https://github.com/slavarazum))

## v0.15.0

[compare changes](https://github.com/qruto/nuxt-convex-module/compare/v0.14.3...v0.15.0)

### 🚀 Enhancements

#### Convex Auth

- ⚠️  Port the Convex Auth client and username and password sign-in ([#168](https://github.com/qruto/nuxt-convex-module/pull/168))
- Cookie sessions with server rendering ([#169](https://github.com/qruto/nuxt-convex-module/pull/169))
- Protect pages with the convex-auth route middleware ([#170](https://github.com/qruto/nuxt-convex-module/pull/170))
- Sign in with an email and password ([#171](https://github.com/qruto/nuxt-convex-module/pull/171))
- Sign in with Google, Apple or GitHub ([#172](https://github.com/qruto/nuxt-convex-module/pull/172))
- Sign in with a passkey ([#173](https://github.com/qruto/nuxt-convex-module/pull/173))

#### convex-helpers

- Port sessions, the query cache and the status query ([#178](https://github.com/qruto/nuxt-convex-module/pull/178))

#### Text Streaming

- Port useStream ([#177](https://github.com/qruto/nuxt-convex-module/pull/177))

#### Presence

- Port usePresence and FacePile ([#175](https://github.com/qruto/nuxt-convex-module/pull/175))

#### R2

- Port useUploadFile ([#176](https://github.com/qruto/nuxt-convex-module/pull/176))

#### Rate Limiter

- Port useRateLimit ([#174](https://github.com/qruto/nuxt-convex-module/pull/174))

### 💅 Refactors

- Name the auth providers by one rule, and deprecate the old names ([#167](https://github.com/qruto/nuxt-convex-module/pull/167))

### 📖 Documentation

- List what the module supports, and add a WorkOS AuthKit recipe ([#179](https://github.com/qruto/nuxt-convex-module/pull/179))

### 🏡 Chore

#### Dependencies

- Bump the security group across 1 directory with 2 updates ([#165](https://github.com/qruto/nuxt-convex-module/pull/165))

#### Parity

- Track convex 1.50.0 ([#166](https://github.com/qruto/nuxt-convex-module/pull/166))

#### ⚠️ Breaking Changes

- **Convex Auth:** ⚠️  Port the Convex Auth client and username and password sign-in ([#168](https://github.com/qruto/nuxt-convex-module/pull/168))

### ⬆️ Upgrading from 0.14

- **`provideConvexAuth` is now Convex Auth's provider.** The generic provider it named in 0.14 is `provideConvexWithAuth`, with the options type `ConvexProviderWithAuthOptions` (was `ConvexAuthProviderOptions`). An app that calls `provideConvexAuth({ client, useAuth })` renames the call.
- **The Clerk, Auth0 and Better Auth helpers have their upstream names.** `provideConvexWithClerk` (was `provideConvexAuthFromClerk`), `provideConvexWithAuth0` (was `provideConvexAuthFromAuth0`), and on the server `convexBetterAuthNuxt(event)` (was `convexAuth(event)`) with the `ConvexBetterAuthEvent`, `ConvexBetterAuthOptions` and `ConvexBetterAuthService` types. The old names still work and are marked deprecated; 0.16 removes them.
- **New auto-imports switch on with their package.** An app that already has `convex-helpers` (common for its server helpers) now gets `provideSession`, `useSessionQuery` and the other session composables, `provideConvexQueryCache` and `makeUseQueryWithStatus` auto-imported, and the same holds for the components' packages. If your own code uses one of those names, set the package's option to `false` (for example `convex.convexHelpers: false`) or `convex.autoImports: 'prefixed'`.

### ❤️ Contributors

- Slava Razum ([@slavarazum](https://github.com/slavarazum))

## v0.14.3

[compare changes](https://github.com/qruto/nuxt-convex-module/compare/v0.14.2...v0.14.3)

### 🩹 Fixes

#### Module

- Pre-bundle peers that only the module's folder has ([#163](https://github.com/qruto/nuxt-convex-module/pull/163))

### 🏡 Chore

#### Dependencies

- Bump fast-xml-parser ([#162](https://github.com/qruto/nuxt-convex-module/pull/162))

### ❤️ Contributors

- Slava Razum ([@slavarazum](https://github.com/slavarazum))

## v0.14.2

[compare changes](https://github.com/qruto/nuxt-convex-module/compare/v0.14.1...v0.14.2)

### 🚀 Enhancements

#### Storage

- Let useUploadQueue().enqueue attach data to each item ([#159](https://github.com/qruto/nuxt-convex-module/pull/159))

### 🩹 Fixes

#### Better Auth

- Reload the page once a deploy removed the client chunk ([#160](https://github.com/qruto/nuxt-convex-module/pull/160))

### 🏡 Chore

#### Dev dependencies

- Bump the all-non-major group with 4 updates ([#158](https://github.com/qruto/nuxt-convex-module/pull/158))

### 🤖 CI

#### Dependencies

- Bump step-security/harden-runner ([#157](https://github.com/qruto/nuxt-convex-module/pull/157))

### ❤️ Contributors

- Slava Razum ([@slavarazum](https://github.com/slavarazum))

## v0.14.1

[compare changes](https://github.com/qruto/nuxt-convex-module/compare/v0.14.0...v0.14.1)

### 🩹 Fixes

#### Better Auth

- Drop a one-time token the client could not load for, and keep a read-only stack ([#152](https://github.com/qruto/nuxt-convex-module/pull/152))

#### Storage

- Keep a finished after done, hold the queue on cancel, and call onComplete once ([#154](https://github.com/qruto/nuxt-convex-module/pull/154))

### 🏡 Chore

#### Dependencies

- Update node-forge to 1.4.3, and accept three build-only OSV findings ([#153](https://github.com/qruto/nuxt-convex-module/pull/153))

### ✅ Tests

#### Better Auth

- Retry a failed client chunk in the browser, and check the e2e detector ([#151](https://github.com/qruto/nuxt-convex-module/pull/151))
- Wait for the prefetched client chunk, not for the first quiet network ([#155](https://github.com/qruto/nuxt-convex-module/pull/155))

### ❤️ Contributors

- Slava Razum ([@slavarazum](https://github.com/slavarazum))

## v0.14.0

[compare changes](https://github.com/qruto/nuxt-convex-module/compare/v0.13.0...v0.14.0)

### 🚀 Enhancements

- Add a testing export, name the function on server fetch errors, and an exclude option ([#147](https://github.com/qruto/nuxt-convex-module/pull/147))

#### Storage

- Give useUploadQueue prepare and after hooks, refusals, and retry ([#148](https://github.com/qruto/nuxt-convex-module/pull/148))

### 🔥 Performance

#### Better Auth

- ⚠️  Load the Better Auth client on first use ([#149](https://github.com/qruto/nuxt-convex-module/pull/149))

#### ⚠️ Breaking Changes

- **Better Auth:** ⚠️  Load the Better Auth client on first use ([#149](https://github.com/qruto/nuxt-convex-module/pull/149))

### ⬆️ Upgrading from 0.13

- **The Better Auth client loads on first use.** It is no longer in the entry chunk. Code that needs the client itself awaits `loadAuthClient()`. Until it loads, calls through `useBetterAuth().client` return promises and its `use*` hooks return a pending ref. Your own `authClient` module needs no change.
- **Tests.** A test that signs in and reads the session right away should `await loadAuthClient()` first.
- **Server fetch errors name the function.** Errors from `fetchQuery`, `fetchMutation` and `fetchAction` now start with `[CONVEX Q(module:fn)]` (`M` for mutations, `A` for actions), as the browser client's do. A check anchored to the start of the message, like `/^Unauthenticated/`, needs updating. A `ConvexError` keeps its class and `data`.

### ❤️ Contributors

- Slava Razum ([@slavarazum](https://github.com/slavarazum))

## v0.13.0

[compare changes](https://github.com/qruto/nuxt-convex-module/compare/v0.12.3...v0.13.0)

### 🚀 Enhancements

#### Parity

- ⚠️  Track @convex-dev/better-auth 0.13.0 and Better Auth 1.7 ([#142](https://github.com/qruto/nuxt-convex-module/pull/142))

### 🩹 Fixes

- Stop reporting a failed server read once the live query has a value ([#137](https://github.com/qruto/nuxt-convex-module/pull/137))
- Stop reporting a failed server read once the live page arrives ([#138](https://github.com/qruto/nuxt-convex-module/pull/138))

#### Better Auth

- Keep the token when a refresh fails ([#136](https://github.com/qruto/nuxt-convex-module/pull/136))

#### Auth

- Keep a live connection signed in across auth changes ([#135](https://github.com/qruto/nuxt-convex-module/pull/135))

#### Polar

- ⚠️  Raise the @polar-sh/checkout peer to ^0.6.0 ([#144](https://github.com/qruto/nuxt-convex-module/pull/144))

#### Security

- Keep what default-src allowed in the directives the module writes ([#141](https://github.com/qruto/nuxt-convex-module/pull/141))
- Turn off the limiter, the upgrade and HSTS on nuxt dev ([#145](https://github.com/qruto/nuxt-convex-module/pull/145))

### 🏡 Chore

#### Dependencies

- Bump the all-non-major group with 11 updates ([#133](https://github.com/qruto/nuxt-convex-module/pull/133))

#### Parity

- Track convex 1.49.0 ([#132](https://github.com/qruto/nuxt-convex-module/pull/132))
- Record upstream bug fixes as F-* entries ([#139](https://github.com/qruto/nuxt-convex-module/pull/139))

#### Website

- Drop the dev server's port 24678 workaround ([#134](https://github.com/qruto/nuxt-convex-module/pull/134))

### 🤖 CI

#### Dependencies

- Bump the actions group across 1 directory with 2 updates ([#143](https://github.com/qruto/nuxt-convex-module/pull/143))

#### ⚠️ Breaking Changes

- **parity:** ⚠️  Track @convex-dev/better-auth 0.13.0 and Better Auth 1.7 ([#142](https://github.com/qruto/nuxt-convex-module/pull/142))
- **polar:** ⚠️  Raise the @polar-sh/checkout peer to ^0.6.0 ([#144](https://github.com/qruto/nuxt-convex-module/pull/144))

### ⬆️ Upgrading from 0.12

- **Better Auth 1.7 and `@convex-dev/better-auth` 0.13.** Install `@convex-dev/better-auth@~0.13.0 better-auth@~1.7.16`. Every 1.6 release carries GHSA-965c-763c-88jm (critical), GHSA-r4xp-prcw-77qf and GHSA-q84f-53jg-9ppm (high), and GHSA-44jh-23m7-hpcf (low).
- **Convex side.** Follow the add-on's [upgrade guide](https://labs.convex.dev/better-auth/upgrading/from-0-12). Local Install apps need the new `consumeOne` and `incrementOne` adapter exports and a regenerated schema. Nothing changes in `nuxt.config.ts`.
- **Polar.** Apps with the Polar integration need `@polar-sh/checkout@^0.6.0`. The embedded checkout works the same way.

### ❤️ Contributors

- Slava Razum ([@slavarazum](https://github.com/slavarazum))

## v0.12.3

[compare changes](https://github.com/qruto/nuxt-convex-module/compare/v0.12.2...v0.12.3)

### 🩹 Fixes

- Open no WebSocket from a server render, and close its client ([#129](https://github.com/qruto/nuxt-convex-module/pull/129))

#### Better Auth

- Fetch the server's token under the app's auth route ([#130](https://github.com/qruto/nuxt-convex-module/pull/130))
- Render a signed-in visitor as signed in on the server ([#128](https://github.com/qruto/nuxt-convex-module/pull/128))

### 📖 Documentation

#### Better Auth

- Document workarounds for the 1.6 advisories ([#126](https://github.com/qruto/nuxt-convex-module/pull/126))

### ❤️ Contributors

- Slava Razum ([@slavarazum](https://github.com/slavarazum))

## v0.12.2

[compare changes](https://github.com/qruto/nuxt-convex-module/compare/v0.12.1...v0.12.2)

### 🚀 Enhancements

#### DevTools

- Show Convex health on the DevTools 4 dock ([#119](https://github.com/qruto/nuxt-convex-module/pull/119))

### 🔥 Performance

#### Module

- Pre-bundle convex deps and scope codegen template rebuilds ([#120](https://github.com/qruto/nuxt-convex-module/pull/120))

### 🩹 Fixes

#### Better Auth

- Drop hop-by-hop headers from the proxied auth response ([#114](https://github.com/qruto/nuxt-convex-module/pull/114))

#### CI

- Never cancel a CI run on main ([#123](https://github.com/qruto/nuxt-convex-module/pull/123))

#### Dependencies

- Move vulnerable transitive packages to patched releases ([#125](https://github.com/qruto/nuxt-convex-module/pull/125))

#### Parity

- Track @convex-dev/better-auth 0.12.6 ([#117](https://github.com/qruto/nuxt-convex-module/pull/117))

### 📖 Documentation

- Drop the README link images ([#109](https://github.com/qruto/nuxt-convex-module/pull/109))
- Explain why q leaves convex dev running ([#110](https://github.com/qruto/nuxt-convex-module/pull/110))

### 🏡 Chore

#### Dependencies

- Bump nuxt to 4.6.3 ([#116](https://github.com/qruto/nuxt-convex-module/pull/116))
- Bump the security group across 1 directory with 2 updates ([#122](https://github.com/qruto/nuxt-convex-module/pull/122))
- Move Nuxt DevTools to 4.0.0 stable ([#118](https://github.com/qruto/nuxt-convex-module/pull/118))
- Bump the all-non-major group across 1 directory with 9 updates ([#124](https://github.com/qruto/nuxt-convex-module/pull/124))

### 🤖 CI

- Cut runner time and test the Node floor ([#115](https://github.com/qruto/nuxt-convex-module/pull/115))

#### Dependencies

- Bump the actions group across 1 directory with 3 updates ([#121](https://github.com/qruto/nuxt-convex-module/pull/121))

### ❤️ Contributors

- Slava Razum ([@slavarazum](https://github.com/slavarazum))

## v0.12.1

[compare changes](https://github.com/qruto/nuxt-convex-module/compare/v0.12.0...v0.12.1)

### 📖 Documentation

- Drop the README images 0.11 used ([#104](https://github.com/qruto/nuxt-convex-module/pull/104))
- Theme the README wordmark and use plain links ([#106](https://github.com/qruto/nuxt-convex-module/pull/106))

### 🏡 Chore

#### Dependencies

- Bump body-parser ([#105](https://github.com/qruto/nuxt-convex-module/pull/105))
- Dedupe qs ([#107](https://github.com/qruto/nuxt-convex-module/pull/107))

### ❤️ Contributors

- Slava Razum ([@slavarazum](https://github.com/slavarazum))

## v0.12.0

[compare changes](https://github.com/qruto/nuxt-convex-module/compare/v0.11.0...v0.12.0)

### 🚀 Enhancements

- ⚠️  Require Nuxt 4.6 and run the server code on nuxt/server ([#92](https://github.com/qruto/nuxt-convex-module/pull/92))
- ⚠️  Simplify the public surface ([#93](https://github.com/qruto/nuxt-convex-module/pull/93))
- Warn when the app calls another deployment than convex dev ([#100](https://github.com/qruto/nuxt-convex-module/pull/100))
- Run the Convex panel as a Vite DevTools dock on Nuxt DevTools 4 ([#99](https://github.com/qruto/nuxt-convex-module/pull/99))

### 📖 Documentation

- Draw the README's npm and GitHub links as single images ([#101](https://github.com/qruto/nuxt-convex-module/pull/101))
- Store a small file from a mutation ([#102](https://github.com/qruto/nuxt-convex-module/pull/102))

### 🏡 Chore

- Track convex 1.47 and nuxt 4.6, adopt the registry description ([#87](https://github.com/qruto/nuxt-convex-module/pull/87))
- Accept the Nuxt route-rules advisory osv.dev misreads ([#98](https://github.com/qruto/nuxt-convex-module/pull/98))

#### Dependencies

- Patch zod and ip-address, accept zod 3 in the osv scan ([#97](https://github.com/qruto/nuxt-convex-module/pull/97))
- Bump convex from 1.47.0 to 1.48.0 in the upstream group across 1 directory ([#95](https://github.com/qruto/nuxt-convex-module/pull/95))
- Bump markdown-it ([#96](https://github.com/qruto/nuxt-convex-module/pull/96))
- Bump the all-non-major group across 1 directory with 17 updates ([#94](https://github.com/qruto/nuxt-convex-module/pull/94))

#### Dev dependencies

- Bump happy-dom from 20.14.5 to 21.0.4 ([#85](https://github.com/qruto/nuxt-convex-module/pull/85))

### 🤖 CI

- Serve an app with every integration in the consumer smoke test ([#88](https://github.com/qruto/nuxt-convex-module/pull/88))

#### Dependencies

- Bump the actions group across 2 directories with 9 updates ([#89](https://github.com/qruto/nuxt-convex-module/pull/89))

#### ⚠️ Breaking Changes

- ⚠️  Require Nuxt 4.6 and run the server code on nuxt/server ([#92](https://github.com/qruto/nuxt-convex-module/pull/92))
- ⚠️  Simplify the public surface ([#93](https://github.com/qruto/nuxt-convex-module/pull/93))

### ⬆️ Upgrading from 0.11

- **Nuxt 4.6 or newer.** The module's server code now runs on `nuxt/server`, which ships in Nuxt 4.6, and `h3` is no longer a dependency. Moving within Nuxt 4 needs no code changes. Apps that can't move yet stay on 0.11.
- **Polar components take the API as a prop**, as `@convex-dev/polar/react` does: `<CheckoutLink :polar-api="api.billing">` and `<CustomerPortalLink :polar-api="api.billing">`. `provideConvexApi`, `useConvexApi`, `useConvexNamespace`, `ConvexApiKey` and `ConvexApi` are removed, along with the plugin that provided them. Import `api` from `#convex/api` where you need it.
- **`convex.authRoute` is now `convex.betterAuth.authRoute`.** The old key logs an error naming the new one.
- **`NUXT_CONVEX_SITE_URL` is no longer read.** Use `NUXT_PUBLIC_CONVEX_SITE_URL` or `convex.siteUrl`.
- **`convexAuth(event)` takes a `ConvexAuthEvent`**: the `nuxt/server` event, or the h3 event Nuxt 4 routes and `useRequestEvent()` pass. Existing calls keep working; `handler()` needs the `nuxt/server` event.
- **`autoImports: 'prefixed'` now prefixes every name.** Components and types gain `Convex` in front (`<ConvexAuthenticated>`), functions after their first word (`useConvexPreloadedQuery`, `fetchConvexQuery`, `uploadConvexFile`). The default mode is unchanged.
- **Peer ranges are capped:** `@clerk/vue` and `@auth0/auth0-vue` at `^2.0.0`, `nuxt-security` at `^2.6.0`, `@polar-sh/checkout` at `^0.4.0`.

### ❤️ Contributors

- Slava Razum ([@slavarazum](https://github.com/slavarazum))

## v0.11.0

[compare changes](https://github.com/qruto/nuxt-convex-module/compare/v0.10.0...v0.11.0)

### 🚀 Enhancements

- Add an unbranded starter template and find the dev deployment on the first run ([#55](https://github.com/qruto/nuxt-convex-module/pull/55))
- ⚠️  Sync with convex 1.46.0 and shrink what the package ships ([#61](https://github.com/qruto/nuxt-convex-module/pull/61))
- Lead installation with an AI agent and publish an agent skill ([#65](https://github.com/qruto/nuxt-convex-module/pull/65))

#### Website

- Brand social cards for the landing and docs pages ([#51](https://github.com/qruto/nuxt-convex-module/pull/51))
- Protect the live demos from abuse ([#56](https://github.com/qruto/nuxt-convex-module/pull/56))
- Open the install prompt in every agent, and an accessibility and performance pass ([#71](https://github.com/qruto/nuxt-convex-module/pull/71))

### 🩹 Fixes

- Support Nuxt 4.6 production builds and smooth the install flow ([#81](https://github.com/qruto/nuxt-convex-module/pull/81))

#### Dependencies

- Patch transitive security advisories and group Dependabot's CVE fixes ([#76](https://github.com/qruto/nuxt-convex-module/pull/76))

### 📖 Documentation

- Start a new app from an example in one command ([#54](https://github.com/qruto/nuxt-convex-module/pull/54))

### 🏡 Chore

- Track the Claude Code project settings ([#60](https://github.com/qruto/nuxt-convex-module/pull/60))

#### Dependencies

- Patch the open Dependabot advisories ([#66](https://github.com/qruto/nuxt-convex-module/pull/66))
- Bump the all-non-major group with 10 updates ([#69](https://github.com/qruto/nuxt-convex-module/pull/69))
- Bump @clerk/vue, @convex-dev/rate-limiter and docus ([#78](https://github.com/qruto/nuxt-convex-module/pull/78))

#### Dev dependencies

- Bump pkg-pr-new from 0.0.88 to 0.0.90 in the all-non-major group across 1 directory ([#79](https://github.com/qruto/nuxt-convex-module/pull/79))

### 🤖 CI

- Clear the duplication findings failing main and hold nuxt 4.6 too ([#80](https://github.com/qruto/nuxt-convex-module/pull/80))

#### Dependencies

- Bump the actions group across 1 directory with 4 updates ([#52](https://github.com/qruto/nuxt-convex-module/pull/52))
- Bump fallow-rs/fallow ([#68](https://github.com/qruto/nuxt-convex-module/pull/68))
- Bump step-security/harden-runner ([#77](https://github.com/qruto/nuxt-convex-module/pull/77))

#### Website

- Turn off Vercel preview deployments ([#59](https://github.com/qruto/nuxt-convex-module/pull/59))

#### ⚠️ Breaking Changes

- ⚠️  Sync with convex 1.46.0 and shrink what the package ships ([#61](https://github.com/qruto/nuxt-convex-module/pull/61))

### ❤️ Contributors

- Slava Razum ([@slavarazum](https://github.com/slavarazum))

## v0.10.0

[compare changes](https://github.com/qruto/nuxt-convex-module/compare/v0.9.1...v0.10.0)

### 🚀 Enhancements

- ⚠️  Add the autoImports option and rename the auth middleware to convex-auth ([#49](https://github.com/qruto/nuxt-convex-module/pull/49))

#### ⚠️ Breaking Changes

- ⚠️  Add the autoImports option and rename the auth middleware to convex-auth ([#49](https://github.com/qruto/nuxt-convex-module/pull/49))

### ❤️ Contributors

- Slava Razum ([@slavarazum](https://github.com/slavarazum))

## v0.9.1

[compare changes](https://github.com/qruto/nuxt-convex-module/compare/v0.9.0...v0.9.1)

### 🩹 Fixes

#### Website

- Production font and version defects, docs aside widths, hero mark relief ([#47](https://github.com/qruto/nuxt-convex-module/pull/47))

### 🤖 CI

- Resolve the Scorecard action-pinning and weekly link-check findings ([#46](https://github.com/qruto/nuxt-convex-module/pull/46))

#### Release

- Allow the attestation blob host in the publish egress list ([11f2b88](https://github.com/qruto/nuxt-convex-module/commit/11f2b88))

### ❤️ Contributors

- Slava Razum ([@slavarazum](https://github.com/slavarazum))

## v0.9.0

[compare changes](https://github.com/qruto/nuxt-convex-module/compare/v0.0.1...v0.9.0)

### 🚀 Enhancements

- ⚠️  Settle the published surface and fix the runtime ([#31](https://github.com/qruto/nuxt-convex-module/pull/31))
- Add useAsyncPaginatedQuery and <ConvexImage> ([#34](https://github.com/qruto/nuxt-convex-module/pull/34))
- Run Convex beside Nuxt with one dev script ([#35](https://github.com/qruto/nuxt-convex-module/pull/35))

#### Website

- Redesign the landing page and rewrite Getting Started ([#38](https://github.com/qruto/nuxt-convex-module/pull/38))

### 🩹 Fixes

#### Website

- Dedupe the landing's rail lamp cell and band fill ([#43](https://github.com/qruto/nuxt-convex-module/pull/43))

### 📖 Documentation

- Link the npm package under the hero in the README and Introduction ([#41](https://github.com/qruto/nuxt-convex-module/pull/41))
- Make the README point at the docs site as the single source of truth ([#42](https://github.com/qruto/nuxt-convex-module/pull/42))

### 🏡 Chore

#### Dev dependencies

- Bump the all-non-major group across 1 directory with 2 updates ([#39](https://github.com/qruto/nuxt-convex-module/pull/39))

#### Package

- Say what the module does, widen keywords, point at the docs domain ([#29](https://github.com/qruto/nuxt-convex-module/pull/29))

### 🤖 CI

- Move to pnpm 11.26 and group the changelog by scope ([#28](https://github.com/qruto/nuxt-convex-module/pull/28))

#### Dependencies

- Bump fallow-rs/fallow in the actions group across 1 directory ([#36](https://github.com/qruto/nuxt-convex-module/pull/36))

#### ⚠️ Breaking Changes

- ⚠️  Settle the published surface and fix the runtime ([#31](https://github.com/qruto/nuxt-convex-module/pull/31))

### ❤️ Contributors

- Slava Razum ([@slavarazum](https://github.com/slavarazum))

## v0.0.1

[compare changes](https://github.com/qruto/nuxt-convex-module/compare/v0.0.0...v0.0.1)

The first published build, cut to prove the release pipeline end to end; the public surface it
carries is the one v1.0.0 defines.

### 🚀 Enhancements

- **security:** Auto-detect nuxt-security and apply the CSP at runtime ([d08dba2](https://github.com/qruto/nuxt-convex-module/commit/d08dba2))
- **better-auth:** Guard post-sign-in redirects against open redirect ([97dbbab](https://github.com/qruto/nuxt-convex-module/commit/97dbbab))
- **better-auth:** Reject a non-HTTP Convex site URL at startup ([55b0312](https://github.com/qruto/nuxt-convex-module/commit/55b0312))
- **examples:** Give every pull request a runnable playground ([2cfde59](https://github.com/qruto/nuxt-convex-module/commit/2cfde59))

### 🩹 Fixes

- **better-auth:** Stop nuxt-security rejecting valid credentials ([5f69fb5](https://github.com/qruto/nuxt-convex-module/commit/5f69fb5))
- **polar:** Open the checkout tab with noopener ([1999df1](https://github.com/qruto/nuxt-convex-module/commit/1999df1))
- Strip trailing slashes without quadratic backtracking ([ea8be67](https://github.com/qruto/nuxt-convex-module/commit/ea8be67))

### 📖 Documentation

- Rebuild PARITY.md as the port's ledger ([c4238d6](https://github.com/qruto/nuxt-convex-module/commit/c4238d6))
- **security:** Gather every security aspect into one guide ([ee63517](https://github.com/qruto/nuxt-convex-module/commit/ee63517))
- **website:** Restructure the docs into four sections in one sidebar tree ([5e7ecff](https://github.com/qruto/nuxt-convex-module/commit/5e7ecff))

### ❤️ Contributors

- Slava Razum ([@slavarazum](https://github.com/slavarazum))
