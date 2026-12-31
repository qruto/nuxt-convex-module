# Upstream parity manifest

`nuxt-convex-module` is a **faithful Vue/Nuxt port** of Convex's own client code, kept
**diffable against upstream** so each release can be tracked file-for-file. This file is the
contract and the ledger: what is ported, the rules it is held to, every place it deliberately
bends, and what moves on a sync. The sync procedure itself is the
[`upstream-parity` skill](./website/skills/upstream-parity/SKILL.md); repository conventions
are in [AGENTS.md](./AGENTS.md).

---

## 1. What is ported

| Upstream package | Baseline version | Diffed against |
|---|---|---|
| `convex` (`/react`, `/nextjs`, `/react-clerk`, `/react-auth0`) | **1.52.0** | tag `npm/1.52.0` in [convex/convex-js](https://github.com/convex/convex-js) |
| `convex-helpers` (`/react`, `/react/cache`, `/react/sessions`) | **0.1.140** | tag `v0.1.140` in [convex/convex-helpers](https://github.com/convex/convex-helpers), under `packages/convex-helpers` |
| `@convex-dev/better-auth` | **0.13.1** | tag `v0.13.1` in [convex/better-auth](https://github.com/convex/better-auth) |
| `@convex-dev/auth` | **2.1.0** | tag `v2.1.0` in [convex/convex-auth](https://github.com/convex/convex-auth), under `packages/core` |
| `@convex-dev/persistent-text-streaming` | **0.3.5** | tag `v0.3.5` in [convex/persistent-text-streaming](https://github.com/convex/persistent-text-streaming) |
| `@convex-dev/polar` | **0.10.0** | tag `v0.10.0` in [convex/polar](https://github.com/convex/polar) |
| `@convex-dev/presence` | **0.4.1** | tag `v0.4.1` in [convex/presence](https://github.com/convex/presence) |
| `@convex-dev/r2` | **0.11.1** | tag `v0.11.1` in [convex/r2](https://github.com/convex/r2) |
| `@convex-dev/rate-limiter` | **0.5.0** | tag `v0.5.0` in [convex/rate-limiter](https://github.com/convex/rate-limiter) |

A baseline is the version the ported files were diffed against — not what a consumer may
install, which is the wider `peerDependencies` range in `package.json`.

The port draws on two distinct upstream sources, pinned separately.

### Convex's own client

The framework integrations Convex ships **inside the `convex` package**. All four are ported in
full, always part of the module, and covered by the one `convex` baseline.

| Upstream entry point | Ported to | Status |
|---|---|---|
| [`convex/react`](https://docs.convex.dev/client/react) — the client, every hook, auth state, helper components | `src/runtime/vue/**` | Complete + additive · D-01, D-02, D-05, D-06, D-07, F-03 |
| [`convex/nextjs`](https://docs.convex.dev/client/react/nextjs/server-rendering) — `fetchQuery` / `fetchMutation` / `fetchAction`, `preloadQuery` | `src/runtime/nuxt/index.ts` | Complete + additive · D-10, D-17 |
| [`convex/react-clerk`](https://docs.convex.dev/auth/clerk) — the official Clerk adapter | `src/runtime/clerk/vue/index.ts` | Complete |
| [`convex/react-auth0`](https://docs.convex.dev/auth/auth0) — the official Auth0 adapter | `src/runtime/auth0/vue/index.ts` | Complete |
| `convex/react-start` | — | Out of scope (X-02) |

### Convex components

[Components](https://www.convex.dev/components) are backend modules published as their own
npm packages. Some ship a React/Next client alongside the backend half; those clients get the
same treatment — a Vue/Nuxt port on the upstream's own API — but each is **opt-in**, activating
when the component is installed, and each sits on **its own** baseline.

| Upstream | Ported to | Status |
|---|---|---|
| `@convex-dev/better-auth` — `react` client | `src/runtime/better-auth/vue/**` | Complete + additive · D-03, F-04 |
| `@convex-dev/better-auth` — `nextjs` server helpers | `src/runtime/better-auth/nuxt/**` | Complete + additive · D-04, D-17, F-01 |
| `@convex-dev/better-auth` — client plugins (`convexClient`, `crossDomainClient`) | imported as-is from `@convex-dev/better-auth/client/plugins` | Reused, never reimplemented |
| `@convex-dev/better-auth` — `react-start` | — | Out of scope (X-02) |
| `@convex-dev/auth` — `react` client: the provider, `useAuthActions`, `useAuthToken` | `src/runtime/convex-auth/vue/{index,client}.ts` | Complete · N-16 |
| `@convex-dev/auth` — `methods/username-password/react` | `src/runtime/convex-auth/vue/methods/username-password.ts` | Complete |
| `@convex-dev/auth` — `methods/email-password/react` | `src/runtime/convex-auth/vue/methods/email-password.ts` | Complete |
| `@convex-dev/auth` — `methods/email-magic-link/react` | `src/runtime/convex-auth/vue/methods/email-magic-link.ts` | Complete |
| `@convex-dev/auth` — the OAuth client `oauth()`, and the passkey ceremonies and flows | `src/runtime/convex-auth/upstream/**` | Copied until upstream exports them · D-20 |
| `@convex-dev/auth` — `ssr/nextjs`: the server helpers and the client provider | `src/runtime/convex-auth/nuxt/**` | Complete + additive · N-17, X-07, A-19 |
| `@convex-dev/auth` — `ssr`: the auth handlers, the server session, the auth checker | imported as-is from `@convex-dev/auth/ssr` | Reused, never reimplemented |
| `@convex-dev/auth` — `methods/oauth/react`, `methods/{google,apple,github,discord}/react` | `src/runtime/convex-auth/vue/methods/{oauth,google,apple,github,discord}.ts` | Complete |
| `@convex-dev/auth` — `methods/username-passkey/react` and `react-custom` | `src/runtime/convex-auth/vue/methods/username-passkey/**` | Complete |
| `@convex-dev/polar` — `react` components | `src/runtime/polar/vue/components.ts` | Complete + additive · F-02 |
| `@convex-dev/persistent-text-streaming` — `svelte` and `react`: `useStream` | `src/runtime/persistent-text-streaming/vue/index.ts` | Complete · D-01, D-22 |
| `@convex-dev/presence` — `react`: `usePresence`; `facepile`: `<FacePile>` | `src/runtime/presence/vue/**` | Complete · D-01, F-06 |
| `@convex-dev/presence` — `react-native` | — | Out of scope: the module has no React Native target |
| `@convex-dev/r2` — `vue`, `react`, `svelte`: `useUploadFile` | `src/runtime/r2/vue/index.ts` | Complete |
| `@convex-dev/rate-limiter` — `react`: `useRateLimit` | `src/runtime/rate-limiter/vue/index.ts` | Complete · D-01 |
| `convex-helpers` — `react/sessions`: `<SessionProvider>`, the `useSession*` hooks, `ConvexReactSessionClient` | `src/runtime/convex-helpers/vue/sessions.ts` | Complete · N-19, D-01 |
| `convex-helpers` — `react/cache`: `<ConvexQueryCacheProvider>` and the cached `useQuery`, `useQueries`, `usePaginatedQuery` | `src/runtime/convex-helpers/vue/cache/**` | Complete · N-18, N-19, D-01 |
| `convex-helpers` — `react`: `makeUseQueryWithStatus`, `useQuery`, `usePaginatedQuery` | `src/runtime/convex-helpers/vue/{index,paginated}.ts` | Complete · N-18 |
| `@convex-dev/resend` | — | Out of scope (X-01) — ships no client |

**Status** · *Complete*: the whole public surface, same names, same arguments, same return
shapes; the only differences are shape changes [§2.2](#22-translation-rules) sanctions.
*+ additive*: plus Vue/Nuxt extras upstream lacks ([§3.3](#33-port-only-additions-a-)); nothing
upstream ships is missing or renamed. *D-nn*: the port deliberately *behaves* differently
there, each explained in [§3.2](#32-behaviour-d-). *F-nn*: the port fixes an upstream bug there,
each explained in [§3.5](#35-upstream-bugs-fixed-in-the-port-f-).

### Not ported (`X-*`)

Each reason is expected to stay true across releases. If one stops being true, that is a scope
decision to revisit, not a gap to quietly fill.

#### X-01 — `@convex-dev/resend`

Server-only component; no client surface exists. Install it in the Convex deployment and call
its functions with the ordinary `useMutation` / `useAction`.

#### X-08 — `@convex-dev/agent`

The `react` entry: chat hooks over the AI SDK, about 1,300 lines, plus about 900 lines the port
would copy because the package exports them from no React-free entry. Not ported yet; a scope
decision, not a gap. Its server half works in any app.
Since 0.7.11 the root entry exports `deriveUIMessagesFromDeltas`, which turns stream deltas into
UIMessages ([convex/agent#492](https://github.com/convex/agent/pull/492)). The helpers beside it,
such as `getParts`, are not exported, and `resolveStreams` and `mergeUIMessages` stay in files that
import React, so a port would still copy those.

#### X-09 — `@convex-dev/prosemirror-sync`

The `tiptap` and `blocknote` entries. The Tiptap sync extension is React-free but exported only
from an entry that imports React; [convex/prosemirror-sync#291](https://github.com/convex/prosemirror-sync/pull/291)
adds a React-free entry that takes a `ConvexClient` from `convex/browser`. The port will adapt
`ConvexVueClient` to the three methods the entry calls (`query`, `mutation`, `onUpdate`), as that
PR's React entry adapts `ConvexReactClient`. BlockNote has no Vue renderer. Not ported yet.

#### X-10 — `@convex-dev/static-hosting`, `@convex-dev/batched-replay`

Small, young `react` entries (`useDeploymentUpdates` and `<UpdateBanner>`; `useSender`,
`usePlayback`, `useHistory`). Not ported yet. The `react` entries of `@convex-dev/rag`,
`@convex-dev/mastra`, `@convex-dev/table-history` and `@convex-dev/workos-authkit` hold no code yet.

#### X-11 — `@convex-dev/workos`

`ConvexProviderWithAuthKit` takes a React hook from `@workos-inc/authkit-react`, and WorkOS has
no Vue SDK. The docs' WorkOS AuthKit recipe passes `@workos-inc/authkit-js`'s client to
`provideConvexWithAuth` the way the adapter does.

#### X-02 — TanStack Start adapters

`convex/react-start` and `@convex-dev/better-auth` `src/react-start`. Adapters for a different
React meta-framework; Nuxt is the analog this package already is.

#### X-03 — `convexQueryOptions`

`@internal` upstream (TanStack Query interop). The public `QueryOptions` type **is** re-exported.

#### X-04 — `baseClient` option and `BaseConvexClientInterface`

Added upstream in 1.42.2 (`react/client.ts`, `browser/sync/client.ts`), both `@internal` and
stripped from the published types. Injecting a pre-built `BaseConvexClient` is not public
surface; `ConvexVueClient` constructs its own.

#### X-05 — `PaginatedQueryClient`

`browser/sync/paginated_query_client.ts`. `@internal` and absent from `convex`'s `exports` map,
so a third-party package cannot import it at all. The port re-implements page management from
`react/use_paginated_query.ts` instead, and **both** `usePaginatedQuery` and
`usePaginatedQuery_experimental` run on that — only the experimental single-request network
path is not reproduced. Consequences: D-05, D-06, D-07.

#### X-06 — `@internal` paginated-query symbols

`includePage` / `page`, the `usePaginatedQueryInternal` export, `UsePaginatedQueryInternalResult`
(`react/use_paginated_query.ts`). All `@internal` and stripped from the published `.d.ts` —
reachable at runtime via `export *`, not importable in TypeScript. The public typed
`usePaginatedQuery(query, args, { initialNumItems })` surface is fully ported. The port's own
`usePaginatedQueryInternal` is a private, Vue-shaped detail: reactive inputs, a `ComputedRef`
result, no `throwOnError` parameter (D-02 covers the error path).

#### X-07 — the proxy's redirect handler and `nextjsProxyRedirect`

`@convex-dev/auth` `ssr/nextjs/index.tsx`. `convexAuthNextjsProxy(handler)` takes a function that
may answer a request with a redirect, and `nextjsProxyRedirect` builds one. Here the module mounts
the proxy itself (A-19), so an app has nowhere to pass a handler. What upstream's handler is for
is covered by route middleware instead (A-12): `convex-auth` sends a signed-out visitor to the
login page, and `convex-auth-guest` sends a signed-in one away from pages such as the login page,
as upstream's example does. A server route decides by `isAuthenticatedNuxt(event)`.

### File by file

Verified `@internal` claims above are against the *published* `.d.ts` of convex 1.52.0, not the
source.

**Convex's own client** (`convex/src/…` → `src/runtime/…`)

| Upstream | Ported |
|---|---|
| `react/client.ts` | `vue/client.ts` — hooks split out into `vue/composables/*` (N-12) |
| `react/ConvexAuthState.tsx` | `vue/auth/index.ts` |
| `react/auth_helpers.tsx` | `vue/auth/helpers.ts` |
| `react/hydration.tsx` | `vue/hydration.ts` |
| `react/index.ts` | `vue/index.ts` |
| `react/use_queries.ts` | `vue/composables/use-queries.ts` |
| `react/queries_observer.ts` | `vue/queries-observer.ts` |
| `react/use_subscription.ts` | `vue/composables/use-subscription.ts` |
| `react/use_paginated_query.ts` + `react/use_paginated_query2.ts` | `vue/composables/use-paginated-query.ts` — merged (N-11) |
| `common/index.ts` — `validateDeploymentUrl` | mirrored verbatim inside `nuxt/index.ts`; `convex` has no `convex/common` export |
| `nextjs/index.ts` | `nuxt/index.ts` |
| `react-clerk/{ConvexProviderWithClerk.tsx,index.ts}` | `clerk/vue/index.ts` |
| `react-auth0/{ConvexProviderWithAuth0.tsx,index.ts}` | `auth0/vue/index.ts` |

**Convex components** (`<package>/src/…` → `src/runtime/…`)

| Upstream | Ported |
|---|---|
| better-auth `react/index.tsx` — export surface | `better-auth/vue/index.ts` |
| better-auth `react/index.tsx` — `AuthBoundary`, provider's `useUseAuthFromBetterAuth` | `better-auth/vue/{auth-boundary,plugin.client,plugin.server,token-store,use-better-auth}.ts` |
| better-auth `react/index.tsx` — provider's `?ott=` `useEffect` | `better-auth/vue/cross-domain.ts` |
| better-auth `nextjs/index.ts` — `convexBetterAuthNextJs` | `better-auth/nuxt/server.ts` — `convexBetterAuthNuxt` |
| better-auth `nextjs/client.tsx` — `usePreloadedAuthQuery` | `better-auth/vue/hydration.ts` |
| better-auth — the user-authored `createAuthClient({ plugins: [convexClient(), …] })` passed to `ConvexBetterAuthProvider` | `better-auth/vue/client.ts` — bundled default, overridden by pointing `convex.betterAuth.authClient` at your own module (resolved through the `#convex/auth-client` alias) |
| auth `react/index.tsx` | `convex-auth/vue/index.ts` |
| auth `react/client.tsx` | `convex-auth/vue/client.ts` (N-16) |
| auth `react/functionReference.ts` | none: it keeps a reference stable between renders, and a composable's `setup` runs once |
| auth `react/methods.ts` | `convex-auth/vue/methods.ts` |
| auth `methods/username-password/react.tsx` | `convex-auth/vue/methods/username-password.ts` |
| auth `methods/email-password/react.tsx` | `convex-auth/vue/methods/email-password.ts` — the landing-page hooks return a ref of their state (N-06) and take `emailCode` as a value, a ref or a getter (N-05) |
| auth `methods/email-magic-link/react.tsx` | `convex-auth/vue/methods/email-magic-link.ts` — `pending` is a ref and the landing-page hook returns a ref of its state (N-06), and it takes `emailCode` as a value, a ref or a getter (N-05) |
| auth `methods/oauth/react.ts` | `convex-auth/vue/methods/oauth.ts` — `flowError` is a ref (N-06) |
| auth `methods/{google,apple,github,discord}/react.ts` | `convex-auth/vue/methods/{google,apple,github,discord}.ts` |
| auth `methods/username-passkey/react.tsx` | `convex-auth/vue/methods/username-passkey/index.ts` |
| auth `methods/username-passkey/react-custom.tsx` | `convex-auth/vue/methods/username-passkey/custom.ts` |
| auth `methods/username-passkey/hooks.tsx` | `convex-auth/vue/methods/username-passkey/hooks.ts` — `pending` and the `autofill` fields are refs (N-06) |
| auth `methods/username-passkey/react_impl.tsx` | `convex-auth/vue/methods/username-passkey/impl.ts` — `enabled` is a value, a ref or a getter (N-05), the state fields are refs (N-06), and the autofill loop runs in a watcher that starts when the component mounts, where upstream's runs in an effect |
| auth `methods/username-passkey/management/react.tsx` | `convex-auth/vue/methods/username-passkey/management.ts` — `pending` is a ref (N-06) |
| auth `ssr/nextjs/index.tsx` — `setupConvexAuthNextjs` | `convex-auth/nuxt/server.ts` — `setupConvexAuthNuxt` (N-17) |
| auth `ssr/nextjs/client.tsx` — `ConvexAuthNextjsProvider`, and `index.tsx` — `ConvexAuthNextjsServerProvider` | `convex-auth/nuxt/plugin.ts` (N-17) |
| auth `methods/oauth/client.ts`, `browser/retry.ts`, `lib/oauthParams.ts` | `convex-auth/upstream/{methods/oauth/client,browser/retry,lib/oauthParams}.ts`, copied (D-20) |
| auth `methods/username-passkey/{client,ceremonies,flows,base64url}.ts`, `methods/username-passkey/management/flows.ts` | `convex-auth/upstream/methods/username-passkey/{client,ceremonies,flows,base64url}.ts`, `convex-auth/upstream/methods/username-passkey/management/flows.ts`, copied (D-20) |
| polar `react/index.tsx` — `CheckoutLink`, `CustomerPortalLink` | `polar/vue/components.ts` |
| convex-helpers `react/sessions.ts` | `convex-helpers/vue/sessions.ts` — `SessionProvider` is `provideSession` plus a thin component (N-04's rule), and the storage and session ID are refs (N-19) |
| convex-helpers `react/cache/provider.tsx` | `convex-helpers/vue/cache/provider.ts` — `ConvexQueryCacheProvider` is `provideConvexQueryCache` plus a thin component |
| convex-helpers `react/cache/hooks.ts`, `react/cache.ts` | `convex-helpers/vue/cache/{hooks,index}.ts` |
| convex-helpers `react.ts` | `convex-helpers/vue/index.ts`; both copies of the paginated hook in `convex-helpers/vue/paginated.ts` (N-18) |
| persistent-text-streaming `svelte/index.svelte.ts` — `useStream` | `persistent-text-streaming/vue/index.ts` — the arguments of the React hook, as values, refs or getters (N-05), and a ref of its result (N-06); the behaviour of the Svelte entry (D-22) |
| presence `react/index.ts` — `usePresence` | `presence/vue/index.ts` — `roomId`, `userId`, `interval` and `convexUrl` are values, refs or getters (N-05), the result is a ref (N-06), and one watcher runs what upstream splits across three effects |
| presence `react/useSingleFlight.ts` | `presence/vue/use-single-flight.ts` |
| presence `facepile/index.tsx` — `FacePile` | `presence/vue/facepile.ts` — the stylesheet is the package's own `@convex-dev/presence/facepile.css` |
| r2 `vue/index.ts` — `useUploadFile` | `r2/vue/index.ts` — the module's client where upstream imports `convex-vue`'s |
| rate-limiter `react/index.ts` — `useRateLimit` | `rate-limiter/vue/index.ts` — `opts` is a value, a ref or a getter (N-05), `status` is a ref (N-06) |

**Port-only files** — no upstream origin; each is an `A-*` entry in [§3.3](#33-port-only-additions-a-)

| Ported | Role | Entry |
|---|---|---|
| `vue/composables/{use-query,use-mutation,use-action,use-connection-state}.ts` | homes for hooks upstream declares in `client.ts` | N-12 |
| `vue/composables/{use-upload,use-upload-queue,use-storage-url}.ts` | file-storage helpers | A-02 |
| `vue/plugin.ts`, `better-auth/vue/plugin.{client,server}.ts` | Nuxt plugins standing in for provider components | A-07 |
| `vue/client-class.ts`, `convex-helpers/vue/session-client.ts` | what `#convex/client-class` names: the class the plugins construct the app's client from | A-21 |
| `nuxt/composables/use-async-query.ts`, `nuxt/app.ts` | `useAsyncQuery` and its `nuxt-convex-module/app` barrel | A-04 |
| `nuxt/function-name.ts` | names the function in a server fetch error, and gives F-01's check the message without it | D-17 |
| `nuxt/testing.ts` | the `nuxt-convex-module/testing` barrel: resets the state the Better Auth integration keeps for the app's lifetime, for an app's own tests | A-18 |
| `nuxt/composables/use-async-paginated-query.ts` | `useAsyncPaginatedQuery` — the paginated `useAsyncQuery` | A-16 |
| `vue/components/convex-image.ts` | `<ConvexImage>` over `useStorageUrl` | A-17 |
| `nuxt/csp.ts`, `nuxt/security.ts` | Convex-aware CSP + `nuxt-security` route rules | A-11 |
| `nuxt/config.ts`, `nuxt/strip-trailing-slashes.ts`, `src/module.ts`, `src/functions-dir.ts` | module wiring | A-09 |
| `nuxt/read-once.ts` | one server read per query and render, for `useAsyncQuery` and `useAsyncPaginatedQuery` | A-23 |
| `nuxt/private-response.ts` | the Nitro hook that keeps a response with a visitor's session out of every cache | A-22 |
| `vue/query-values.ts` | `plainArgs`, the copy of a query's args the composables keep, and `throwingComputed`, a computed that throws on every read | D-24, D-02 |
| `vue/random-id.ts` | a UUID without `crypto.randomUUID` | F-10 |
| `vue/token-claims.ts` | reads the session and user an access token names | F-19 |
| `better-auth/vue/one-time-token.ts`, `better-auth/nuxt/one-time-token.client.ts` | take a `?ott=` token out of the URL before the router reads it | A-13 |
| `runtime/devtools/**`, `devtools/**`, `devtools-client-app/` | DevTools panel (dev-only) | A-15 |
| `better-auth/nuxt/middleware.ts`, `better-auth/nuxt/server-guard.ts`, `better-auth/vue/redirect.ts` | `convex-auth` route middleware + its redirect guard | A-12 |
| `better-auth/nuxt/proxy.ts` | the `${betterAuth.authRoute}/**` server handler | A-14 |
| `better-auth/nuxt/shared-render.ts`, `better-auth/nuxt/no-session-vary.ts` | whether a render may be served to other visitors, and the Nitro hook that has a no-session response made cacheable late vary on `Cookie` | D-18 |
| `better-auth/vue/auth-client-loader.ts` | loads `#convex/auth-client` on first use: `loadAuthClient`, and the forwarding client `useBetterAuth().client` holds until then | D-18 |
| `better-auth/nuxt/chunk-reload.client.ts` | reloads the page once a deploy removed the client's chunk | D-19 |
| `convex-auth/upstream/{browser/ambientSignInClient,browser/storage,lib/types,lib/oauth/redemption}.ts`, `convex-auth/upstream/components/passkey/validation.ts`, `convex-auth/upstream/methods/username-passkey/server.ts`, `convex-auth/upstream/methods/username-passkey/management/{add,remove,rename}.ts` | the types the copied files import, read off the package's public types | D-20 |
| `convex-auth/nuxt/{middleware,guest-middleware,page-session}.ts` | the `convex-auth` and `convex-auth-guest` route middleware for Convex Auth's cookie sessions, and the session check they share | A-12 |
| `convex-auth/nuxt/{handler,proxy,route,no-server,no-app}.ts` | the auth routes and the refresh middleware the module mounts, their prefix, and what `#convex/auth-server` and `#convex/auth-app` name in an app without the files | A-19 |
| `convex-auth/vue/router.ts` | the `replaceUrl` that strips the OAuth callback through the app's router, and `afterDeferredRoute`, which starts the auth client once a prerendered page has its query back | N-17 |

---

## 2. How parity is held

### 2.1 The contract

Public interface names match upstream **verbatim** unless a rule in
[§2.2](#22-translation-rules) sanctions the difference. Vue conveniences are strictly additive:
a required upstream prop may become optional with an auto-provided default; nothing is renamed,
nothing is dropped. User-facing error and warning texts stay verbatim too, modulo the sanctioned
name substitutions, so tests and log-matching written against upstream keep working.

The same goes for code *shape*. Keep upstream's destructuring, branch order and early returns
wherever Vue doesn't force a change, so a side-by-side diff shows only the sanctioned
translations, never stylistic drift. This extends to **internal** symbols: keep upstream's
names even when unexported (`splitQuery`, `createInitialState`) and declare them in the same
order as the upstream file. When a lint or complexity rule conflicts with an upstream line,
scope the rule off for `src/runtime/**` — never rewrite the line.

### 2.2 Translation rules

The sanctioned translations. Anything a rule here covers is a shape change, not a divergence —
it is recorded as an `N-*` row in [§3.1](#31-naming-and-shape-n-), never as a `D-*` entry.

| React / Next | Vue / Nuxt |
|---|---|
| Hook `useX()` | Composable `useX()` (auto-imported); add a `useConvexX` alias to avoid name clashes |
| `ConvexReactClient` | `ConvexVueClient` |
| `ReactMutation` / `ReactAction` | `VueMutation` / `VueAction` |
| `<ConvexProvider client>` component | Plugin provides the client via `ConvexClientKey`; read with `useConvex()` |
| Any other provider component `<XProvider>` / `<XProviderWithY>` | `provideX` / `provideXWithY`: the same words in the same order, minus `Provider`. A component wrapper keeps upstream's name |
| `<ConvexProviderWithAuth useAuth>` | `provideConvexWithAuth({ client, useAuth })` composable, which provides `client` to the descendants as upstream's `<ConvexProvider client>` does |
| `<ConvexProviderWithClerk>` / `<ConvexProviderWithAuth0>` | `provideConvexWithClerk` / `provideConvexWithAuth0` composables (+ thin component wrappers) |
| `useState` / `useEffect` reconciliation | `ref` + `watch` / `watchEffect` (see `vue/auth/index.ts` for the auth-state port and the comments explaining the live-sign-out edge case) |
| `useEffect` (never runs during SSR) | `if (!import.meta.server) watch(…)` — the **negative** guard. In a plain Vue app neither `import.meta.client` nor `import.meta.server` is defined, so `import.meta.client && …` fails closed and the effect never runs; `!import.meta.server` fails open. Pinned by the `plain-vue` vitest project |
| `setState(updater)` functional update | `state.value = updater(state.value)` — keep upstream's module-level curried updaters as-is (see `splitQuery` / `completeSplitQuery`) |
| Static hook arguments | `MaybeRefOrGetter` inputs, read via `toValue` |
| Returns a plain value | Returns `ComputedRef` / `ShallowRef` (VueUse convention) |
| JSX helper components (`<Authenticated>`, …) | `/* @__PURE__ */ defineComponent(…)` render functions in `vue/auth/helpers.ts`. The annotation lets a bundler drop an unused component; a module-scope call is otherwise kept, because Rolldown doesn't apply Vue's own `@__NO_SIDE_EFFECTS__` marker across modules. Every module-scope `defineComponent` in the runtime carries it |
| Function-component name (automatic in React) | Explicit `name:` option — a plain-`.ts` `defineComponent` is otherwise `<Anonymous>` in devtools/warnings |
| `{ children: ReactNode }` typing | Nothing — Vue components accept a default slot implicitly; do **not** add `slots: SlotsType<…>` declarations |
| Next.js server helpers (`preloadQuery`, `fetchQuery`, …) | Nitro server utils in `nuxt/index.ts` (auto-imported on the server); helper names stay verbatim |
| Framework-qualified names (`NextjsOptions`, `convexBetterAuthNextJs`) | Substitute the framework part only: `NuxtOptions`, `convexBetterAuthNuxt` |
| Ambient per-request context (`next/headers` + `React.cache`) | Explicit `event` parameter, the `nuxt/server` event or the h3 one (Nitro has no ambient request context) |
| `React.cache` per-request memoization | Memoize on `event.context` (see `convexBetterAuthNuxt`'s token cache) |
| `fetchAccessToken` identity change between renders (re-auth trigger) | Pass the fetcher as a `Ref`/`ComputedRef` whose identity changes (or bump the port-only `authVersion` key) |

Reuse the generic primitives instead of writing new auth cores: the Clerk and Auth0 adapters
are thin shims over `provideConvexWithAuth` / `createConvexAuthState` (`vue/auth/index.ts`). When
an upstream "provider" component takes a `useAuth` prop, port it as a `useAuthFromX` shim
feeding `provideConvexWithAuth`.

### 2.3 Enforcement

What makes the contract a property of the repo rather than a promise:

- **Upstream types are imported, never redeclared.** `UseQueryResult`, `RequestForQueries`,
  the paginated-query types, `Watch`, `MutationOptions` are re-exported type-only from
  `convex/react`. `vue-tsc` breaks if upstream changes a shape the port claims to mirror — the
  closest thing to an automated surface check.
- **Lint is scoped off, not satisfied.** [`eslint.config.js`](./eslint.config.js) disables five
  rules under `src/runtime/**` (`no-dynamic-delete`, `no-explicit-any`, `no-empty-object-type`,
  `prefer-type-error`, `check-param-names`) so upstream lines survive as written.
- **Complexity ceilings are raised for verbatim ports.** [`.fallowrc.jsonc`](./.fallowrc.jsonc)
  lifts the cyclomatic and cognitive limits for `use-paginated-query.ts` and
  `queries-observer.ts`, with a `reason` citing this file.
- **Upstream's tests are the safety net.** The React suite (last present at tag `npm/1.35.0`,
  removed later) was ported into `test/` and extended for Nuxt — `test/unit/vue/auth-websocket.test.ts`
  and `test/unit/vue/convex-auth-state.test.ts` name their upstream origin. Three guards sit on
  top:

| Guard | Fails when |
|---|---|
| `test/unit/upstream-baselines.test.ts` | a baseline bump misses one of the three version sites ([§4](#4-keeping-parity)) |
| `test/unit/parity-manifest.test.ts` | this file stops describing the source tree — a runtime file with no row, a mapped path that no longer exists, a `PARITY:` marker with no entry, a `D-*` or `F-*` entry with no marker, a cited test that is gone |
| `test/unit/devtools-bridge.test.ts` | an upstream sync renames a client internal the DevTools bridge reads |

---

## 3. Where the port bends

Every deliberate difference from upstream, and every upstream bug the port fixes, has a stable
ID here, a `PARITY: <ID>` comment marker at the source site, and a named test that pins it.
Entries are grouped by *kind*, because that is what decides how to treat one on a sync.

- **`N-*` — naming and shape.** Vue expresses the same thing differently; behaviour is
  unchanged. Each cites the [§2.2](#22-translation-rules) rule that sanctions it.
- **`D-*` — behaviour.** The port deliberately does something upstream does not. Each says why,
  and what to do on the next sync.
- **`A-*` — port-only additions.** No upstream origin. Strictly additive; never "sync away".
- **`F-*` — upstream bugs fixed.** Upstream's code is wrong, and the port does the correct thing.
  Each links its upstream report; the entry goes away once upstream ships the fix.

### 3.1 Naming and shape (`N-*`)

| ID | Upstream | Port | Sanctioned by · port-specific notes |
|---|---|---|---|
| <a id="n-01"></a>**N-01** | `ConvexReactClient` | `ConvexVueClient` | *Framework-qualified names* |
| <a id="n-02"></a>**N-02** | `ReactMutation` / `ReactAction` | `VueMutation` / `VueAction` | *`ReactMutation` / `ReactAction`*. `MutationOptions` keeps its upstream name; `VueMutationOptions` is an additive alias in the same family |
| <a id="n-03"></a>**N-03** | `<ConvexProvider client>` component | Nuxt plugin + `ConvexClientKey` + `useConvex()` | *`<ConvexProvider client>` component* |
| <a id="n-04"></a>**N-04** | `<ConvexProviderWithAuth>` / `WithClerk` / `WithAuth0` | `provideConvexWithAuth` / `provideConvexWithClerk` / `provideConvexWithAuth0` | *Any other provider component*. Thin component wrappers are kept for drop-in parity. Until 0.15 these were `provideConvexAuth` / `provideConvexAuthFromClerk` / `provideConvexAuthFromAuth0`. The last two were removed in 0.17; the first now names Convex Auth's provider (N-16) |
| <a id="n-05"></a>**N-05** | Static hook arguments | `MaybeRefOrGetter`, read via `toValue` | *Static hook arguments* |
| <a id="n-06"></a>**N-06** | Returns a plain value | Returns `ComputedRef` / `ShallowRef` | *Returns a plain value*. Applies to `ConvexAuthState` and to `UsePaginatedQueryReturnType`, redefined as `{ results, status, isLoading: ComputedRef, loadMore }` with a stable `loadMore`; upstream's plain union stays exported as `UsePaginatedQueryResult` |
| <a id="n-07"></a>**N-07** | `NextjsOptions`, `convexBetterAuthNextJs` | `NuxtOptions`, `convexBetterAuthNuxt` | *Framework-qualified names* + *Ambient per-request context*. `handler` returns `() => Promise<Response>` rather than a `{ GET, POST }` pair |
| <a id="n-09"></a>**N-09** | better-auth `convexSiteUrl`, required | Optional; falls back to runtime config / `NUXT_PUBLIC_CONVEX_SITE_URL` | [§2.1](#21-the-contract): a required option may become optional with an auto-provided default. An upstream call site passing it behaves identically, and a missing value still throws. Its sibling `convexUrl` is accepted and ignored — upstream requires but never reads it either. Pinned by `test/unit/auth/nuxt/server.test.ts` |
| <a id="n-10"></a>**N-10** | `useAuthFromBetterAuth` | `useBetterAuth` | The provider prop it fed does not exist here; the service is consumed directly |
| <a id="n-11"></a>**N-11** | `use_paginated_query.ts` + `use_paginated_query2.ts` | one `use-paginated-query.ts` | Both files' exports form one composable surface; splitting them in Vue would duplicate the state machine |
| <a id="n-12"></a>**N-12** | Hooks declared in `react/client.ts` | `vue/composables/{use-query,use-mutation,use-action,use-connection-state}.ts` | *Hook `useX()`*. `vue/index.ts` re-exports them in upstream's order; `vue/client.ts` carries a header naming the split |
| <a id="n-13"></a>**N-13** | New `fetchAccessToken` identity between renders re-triggers auth | Pass the fetcher as a `Ref`/`ComputedRef`, or bump the additive `authVersion` key | *`fetchAccessToken` identity change between renders* |
| <a id="n-14"></a>**N-14** | `RequestForQueries`, `EmptyObject`, `LoadMoreOfPaginatedQuery`, `PaginatedQueryResult` | Re-exported from `convex/react`, or inlined where upstream imports from a non-exported path | [§2.3](#23-enforcement) — never redeclared where an import is possible |
| <a id="n-15"></a>**N-15** | `usePaginatedQuery_experimental` object form | Returns `ComputedRef<UsePaginatedQueryObjectReturnType>` whole | Splitting it into refs would lose the `status`/`data`/`error` discriminated-union narrowing |
| <a id="n-16"></a>**N-16** | `<ConvexAuthProvider>`, and inside it `<AuthProvider>` and `<SessionWatcher>` | `provideConvexAuth` (+ a thin `<ConvexAuthProvider>` wrapper), `provideAuth`, `useSessionWatcher` | *Any other provider component*. All three run in one `setup`, and a Vue component cannot inject what it provides itself. So `provideAuth` returns the auth state that upstream's module-level `useAuth` reads from `ConvexAuthInternalContext`, as well as providing it for `useAuth` below the provider, and `useSessionWatcher` takes the auth client, the Convex auth state and the Convex client as arguments, so its `isAuthenticated` query runs on the client the provider authenticates rather than on an ancestor's. `client` is optional and defaults to the injected client ([§2.1](#21-the-contract)) |
| <a id="n-17"></a>**N-17** | `setupConvexAuthNextjs` with `setupConvexAuthServer`; `convexAuthNextjsProxy`, `convexAuthNextjsAccessToken`, `isAuthenticatedNextjs`; `<ConvexAuthNextjsServerProvider>` rendering `<ConvexAuthNextjsProvider>` | `setupConvexAuthNuxt`; `convexAuthNuxtProxy(event)`, `convexAuthNuxtAccessToken(event)`, `isAuthenticatedNuxt(event)`; a Nuxt plugin | *Framework-qualified names* + *Ambient per-request context* + *`<ConvexProvider client>` component*. One config feeds both upstream setups, because the module mounts the routes from the same file, and the result carries the three handlers too. `convexUrl` is optional and `secure` defaults to on outside `nuxt dev` ([§2.1](#21-the-contract)). The proxy leaves the token on `event.context` (*`React.cache` per-request memoization*), which is where a render after a refresh reads it: the request still carries the old cookie. The server provider's props reach the browser in the payload. The session loads when the root `<Suspense>` resolves, the first moment the tree has hydrated, as upstream's effect does. Nuxt hydrates a prerendered page without its query and restores it right after, so there the session loads once the query is back, or an OAuth code would be missed (`test/e2e/convex-auth-session.test.ts`). Upstream's `replaceUrl`, a workaround for Next's router keeping its own copy of the URL, becomes `router.replace` on the app's router, which keeps one too. That holds for browser-storage sessions as well, where upstream's React provider keeps its bare `history.replaceState`: without it the router's next navigation writes the OAuth callback params back into history. The router's base is stripped first, and the auth routes sit under `app.baseURL`. Upstream's server provider renders on every page, so its session watcher always runs. A page the server did not render carries no payload, so the plugin asks the module's `session` route for the query's name |

| <a id="n-18"></a>**N-18** | convex-helpers' `usePaginatedQuery` in `react.ts` and again in `react/cache/hooks.ts` | one `makeUsePaginatedQuery(useQueries, nextPaginationId?)` in `convex-helpers/vue/paginated.ts` | Same as N-11. The two copies differ only in `customPagination` (always on in `react.ts`, an option in the cached one) and in the pagination id (none, and always `0`). Pinned by `test/plain-vue/convex-helpers.test.ts` — "sends pagination id 0, so every mount shares the cached pages" |
| <a id="n-19"></a>**N-19** | convex-helpers' `useStorage` and `useSessionStorage` return `[value, setValue]`; `useSessionId` returns `[sessionId, refresh, promise]`; `SessionContext`, `ConvexQueryCacheContext` | `useStorage` and `useSessionStorage` return a writable ref, so VueUse's `useLocalStorage` fits as it is; `useSessionId` returns `[ComputedRef, refresh, ComputedRef<Promise>]`; `SessionKey`, `ConvexQueryCacheKey` | *Returns a plain value* (N-06): a state pair is one writable ref, and a store's `remove` (upstream's optional third element) is writing `undefined`. A context becomes an injection key. `ConvexReactSessionClient` is `ConvexVueSessionClient` (N-01). Upstream reads its props and hook arguments on every render, so the query, the options and the provider props are values, refs or getters (N-05): a new `useStorage` or `storageKey` reads a new store, new cache options build a new cache, a new query resets a pagination, and `useSessionId`'s ref checks the ID on every read, where upstream checks on every render. The session functions keep one identity and read the ID when called, where upstream's change with it. `useSessionStorage` is not auto-imported, because VueUse auto-imports the same name. Upstream's `react/cache/hooks` and `react/cache/provider` subpaths are both reached through `convex-helpers/cache` |

### 3.2 Behaviour (`D-*`)

#### Forced by the Vue/Nitro runtime

The port had no choice. Each of these *preserves* an upstream invariant that React or Next gets
for free — removing one would break the behaviour, not restore it.

##### D-01 — subscriptions and `setAuth` are skipped during SSR

- **Kind** · Vue runs `watchEffect` bodies during SSR setup; React never runs passive effects
- **Upstream** · `convex@1.52.0` `react/use_subscription.ts`, `react/use_queries.ts`, `react/ConvexAuthState.tsx` — all subscribe inside `useEffect`
- **Port** · [`vue/composables/use-subscription.ts`](./src/runtime/vue/composables/use-subscription.ts), [`vue/composables/use-queries.ts`](./src/runtime/vue/composables/use-queries.ts), [`vue/auth/index.ts`](./src/runtime/vue/auth/index.ts); the components' effects, such as the clock sync and retry timer of [`rate-limiter/vue/index.ts`](./src/runtime/rate-limiter/vue/index.ts) and the heartbeats of [`presence/vue/index.ts`](./src/runtime/presence/vue/index.ts), the stream request of [`persistent-text-streaming/vue/index.ts`](./src/runtime/persistent-text-streaming/vue/index.ts), the cached subscriptions of [`convex-helpers/vue/cache/hooks.ts`](./src/runtime/convex-helpers/vue/cache/hooks.ts) and the session ID of [`convex-helpers/vue/sessions.ts`](./src/runtime/convex-helpers/vue/sessions.ts)
- **Pinned by** · `test/unit-server/ssr-subscription-guard.test.ts`, `test/unit-server/ssr-auth-guard.test.ts`, `test/unit-server/rate-limiter.test.ts`, `test/unit-server/presence.test.ts`, `test/unit-server/persistent-text-streaming.test.ts`, `test/unit-server/convex-helpers.test.ts`
- **On sync** · keep every `import.meta.server` short-circuit
- **Why** · `onCleanup` never fires during SSR setup, so without the guard each request would
  open a WebSocket on the server that nothing closes. The render-time reads upstream performs
  (`getLocalResults`, the initial `getCurrentValue()`) still happen.

##### D-02 — `useQuery` returns a lazy computed that throws when read

- **Kind** · a composable body runs once — there is no render phase to throw in
- **Upstream** · `convex@1.52.0` `react/client.ts` — `useQuery` throws inside the hook call
- **Port** · [`vue/composables/use-query.ts`](./src/runtime/vue/composables/use-query.ts), and every other
  composable that throws on read, through `throwingComputed` in
  [`vue/query-values.ts`](./src/runtime/vue/query-values.ts)
- **Pinned by** · `test/unit/use-query.test.ts` — "a failed query throws on every read, not only the first",
  `test/nuxt/auth/vue/auth-boundary.test.ts`
- **On sync** · keep. Knock-on: `AuthBoundary` must read `user.value` during render, where
  upstream discards the hook result because its throw already happened
- **Why** · the error surfaces when `.value` is read during render and propagates to the nearest
  `errorCaptured` boundary — React's `<ErrorBoundary>` analog. Vue marks a computed clean before its
  getter runs, so a plain computed that threw hands its previous value to the next reader.
  `throwingComputed` keeps the error as the computed value and throws it on every read.

##### D-03 — `isAuthenticated` counts session data without a nested `session`

- **Kind** · a wider reading of Better Auth's session data
- **Upstream** · `@convex-dev/better-auth@0.13.1` `react/index.tsx` — `Boolean(session?.session) || isSsrTokenActive`
- **Port** · [`better-auth/vue/use-better-auth.ts`](./src/runtime/better-auth/vue/use-better-auth.ts)
- **Pinned by** · `test/unit/auth/vue/use-better-auth.test.ts` — "treats a settled missing session as
  unauthenticated even with a stale cached token", "does not bring a token back when a signed-out
  session refetches"
- **On sync** · keep the predicate; port changes to the *inputs*, not the shape
- **Why** · Better Auth session data without a nested `session` object still means signed in, which
  `session?.session` misses. The port's `isServerTokenActive` is upstream's `isSsrTokenActive`: it
  counts only the prefetched token, and only while the session is pending. Upstream drops that token
  in an effect once the session loads; the port drops it in a synchronous watcher when the session
  settles signed out, so a refetch that reads pending again cannot bring it back.

##### D-04 — stale `Content-Encoding` / `Content-Length` and hop-by-hop headers are stripped from the proxied response

- **Kind** · undici decompresses transparently but leaves the headers describing the compressed body;
  the upstream connection's hop-by-hop headers describe the Convex leg, not the relayed reply
- **Upstream** · `@convex-dev/better-auth@0.13.1` `nextjs/index.ts` — `return fetch(nextUrl, init)`
- **Port** · [`better-auth/nuxt/server.ts`](./src/runtime/better-auth/nuxt/server.ts) — `handler`
- **Pinned by** · `test/unit/auth/nuxt/server.test.ts` — "strips stale content-encoding/length
  from the proxied response" and "drops the upstream connection's hop-by-hop headers from the proxied
  response, and keeps the rest"
- **On sync** · keep; forwarding these headers verbatim is a correctness bug here
- **Why** · relaying the encoding headers makes the browser decode an already-decoded response
  (`ERR_CONTENT_DECODING_FAILED`). Relaying the hop-by-hop headers (RFC 9110 §7.6.1 forbids a
  proxy to) broke every second `/api/auth/*` request in `nuxt dev` when the client sends
  `Connection: close`, as portless always does. Convex's `Connection: keep-alive` keeps the Nitro
  worker's socket open after Node has stopped reading it, Nitro's dev proxy reuses that socket from
  its keep-alive pool, and the worker answers 400 (`HPE_CLOSED_CONNECTION`). The fixed hop-by-hop
  set and any header the upstream `Connection` names are dropped. Every other header is preserved,
  `Set-Cookie` and `Location` included.

##### D-13 — a server render reads its own token store and a pending session

- **Kind** · React state is per render; a Vue composable's module scope is per Nitro process
- **Upstream** · `@convex-dev/better-auth@0.13.1` `react/index.tsx` — `useState(...)` for the SSR token inside
  `useUseAuthFromBetterAuth`, and better-auth's `useSession()` store
- **Port** · [`better-auth/vue/use-better-auth.ts`](./src/runtime/better-auth/vue/use-better-auth.ts) —
  `useTokenStore`, `serverSession`; [`better-auth/vue/token-store.ts`](./src/runtime/better-auth/vue/token-store.ts) —
  the store; [`better-auth/vue/plugin.server.ts`](./src/runtime/better-auth/vue/plugin.server.ts)
  provides each request's store and seeds it with the prefetched token
- **Pinned by** · `test/unit-server/ssr-better-auth.test.ts`, `test/unit/auth/vue/plugin-server.test.ts` —
  "hands the prefetched token to the token store of this request", `test/e2e/ssr-auth.test.ts`
- **On sync** · keep; port changes to how upstream seeds or clears its token into the store
- **Why** · upstream's provider holds the prefetched token in state of its own, so a signed-in
  visitor's server render already reads authenticated. Kept at module scope, the token could not
  reach a server render without reaching every visitor's, so the server rendered signed-in visitors
  as loading while the browser hydrated them signed in: a hydration mismatch Vue leaves in the DOM.
  The browser runs one app, so its store stays at module scope; each server request gets its own.
  Better Auth's session store never fetches on the server, so it reads pending for the whole
  render, but it is one store for every request, and subscribing to it in a component scope no
  server render disposes kept one listener per call, for good. A server render reads the same
  pending state from a ref of its own.

##### D-14 — a server render opens no WebSocket, and its client is closed after the request

- **Kind** · a Nitro process renders every request with a client of its own; React renders one app
- **Upstream** · `convex@1.52.0` `react/client.ts` — `connectionState()` reads `this.sync`, which
  creates the WebSocket client
- **Port** · [`vue/client.ts`](./src/runtime/vue/client.ts) — `connectionState()`;
  [`nuxt/config.ts`](./src/runtime/nuxt/config.ts) — `closeAfterRender`, called by
  [`vue/plugin.ts`](./src/runtime/vue/plugin.ts) and
  [`better-auth/vue/plugin.server.ts`](./src/runtime/better-auth/vue/plugin.server.ts)
- **Pinned by** · `test/unit-server/ssr-convex-client.test.ts`, `test/e2e/basic.test.ts` —
  "server-renders the connection state without opening a socket"
- **On sync** · keep both
- **Why** · `useConvexConnectionState()` reads the state once during setup (D-01 keeps that read),
  and upstream's `connectionState()` creates the sync client to answer, which connects from its
  constructor. Each server render then opened a WebSocket to the deployment, and nothing closed
  the per-request client, so the sockets stayed open: memory and connections grew with traffic,
  and `nuxt generate` could not exit. A server render now reports a connection not yet made, the
  state the browser's client starts in, and each request's client is closed once the page is
  rendered or the request fails.

##### D-16 — only the latest token request writes the cache

- **Kind** · one token store where upstream keeps the SSR token in state of its own
- **Upstream** · `@convex-dev/better-auth@0.13.1` `react/index.tsx` — `fetchAccessToken`, which caches
  every answer under the session it was asked for
- **Port** · [`better-auth/vue/use-better-auth.ts`](./src/runtime/better-auth/vue/use-better-auth.ts) — `isLatest`
- **Pinned by** · `test/unit/auth/vue/use-better-auth.test.ts` — "ignores a token that arrives after
  the session signed out", "keeps sharing the newest request when an older one finishes first"
- **On sync** · keep while the prefetched token and fetched tokens share one store
- **Why** · a token fetched while the session is pending carries the pending version, the one
  `isServerTokenActive` trusts. Left to land after the session settled signed out, it would read as
  signed in on the next refetch. Upstream's fetched tokens can't reach `isSsrTokenActive`.

##### D-15 — `clearAuth` and the next `setAuth` wait for the flush

- **Kind** · a Vue watcher has no first-child and last-child effect order
- **Upstream** · `convex@1.52.0` `react/ConvexAuthState.tsx` — `ConvexAuthStateFirstEffect`,
  `ConvexAuthStateLastEffect`
- **Port** · [`vue/auth/index.ts`](./src/runtime/vue/auth/index.ts) — `clearAuthLast`
- **Pinned by** · `test/nuxt/vue/convex-auth-state.test.ts` — "clears auth after the queries gated on
  it have left", `test/unit/vue/auth-over-socket.test.ts`, `test/unit/vue/convex-auth-state.test.ts` — "one
  auth state ending on a client registers the other one again"
- **On sync** · keep; port changes to what the effects depend on
- **Why** · `clearAuth` makes the server re-run every subscribed query signed out, so upstream runs
  it from a last child, after its siblings' queries unsubscribe. A watcher can't sit after its
  children: it runs first, so the port waits for the flush, and a registration made in that flush
  waits behind the clear, in upstream's order. Don't skip the clear to save the wait: `setAuth`
  pauses the socket, and if the new token never comes, a clear sent while paused is dropped and
  the server keeps the old identity. When two auth states share a client and one ends, its clear
  removes the other's token too, so the latest one still live registers again after the clear.

##### D-18 — the Better Auth client loads on first use

- **Kind** · a client upstream's app builds at import, here behind a dynamic import
- **Upstream** · `@convex-dev/better-auth@0.13.1` `react/index.tsx` — `ConvexBetterAuthProvider` takes the `authClient` the
  app created at module scope, and `useUseAuthFromBetterAuth` calls `authClient.useSession()` and `authClient.convex.token()`
- **Port** · [`better-auth/vue/auth-client-loader.ts`](./src/runtime/better-auth/vue/auth-client-loader.ts) —
  `loadAuthClient`, `lazyAuthClient`, `deferAuthClient`;
  [`better-auth/vue/use-better-auth.ts`](./src/runtime/better-auth/vue/use-better-auth.ts) — the mirrored session,
  `settleSessionWithoutClient`, the token request; [`better-auth/vue/cross-domain.ts`](./src/runtime/better-auth/vue/cross-domain.ts);
  [`better-auth/vue/plugin.client.ts`](./src/runtime/better-auth/vue/plugin.client.ts) and
  [`better-auth/vue/plugin.server.ts`](./src/runtime/better-auth/vue/plugin.server.ts) — the no-session flag, `isSharedRender`;
  [`better-auth/nuxt/middleware.ts`](./src/runtime/better-auth/nuxt/middleware.ts) — a guarded route loads the client;
  [`better-auth/nuxt/shared-render.ts`](./src/runtime/better-auth/nuxt/shared-render.ts) — `isSharedRender`;
  [`better-auth/nuxt/no-session-vary.ts`](./src/runtime/better-auth/nuxt/no-session-vary.ts) — `Vary: Cookie` on a late-cacheable no-session response;
  [`src/auth-client-registration.ts`](./src/auth-client-registration.ts) — `keepAuthClientOffPrefetch` and
  `registerAuthClientOnEvaluation`, called from [`src/module.ts`](./src/module.ts)
- **Pinned by** · `test/unit/auth/vue/auth-client-loader.test.ts` (among them "keeps a client module that ran during the
  deferral unused, until Better Auth signals a session change", "keeps the server's token after a second failure, and asks
  again when the browser is back online", "tells every listener when one throws, and
  stays loaded", "follows a client that a static import evaluated, with no call through the loader", "keeps a settled
  session settled while the client's store reads pending, then follows its answer", "settles the session signed out, with
  the error, after a second failure", "answers useSession(useFetch) with a promise, as Better Auth does, not a pending ref",
  "returns from a refetch whose hook never followed, instead of calling itself", "calls a method read off the loaded client
  with the client as this", "calls a method two owners share with the owner it was read off", "keeps a store subscription
  made before the load through a failed load", "answers a hook with
  the error when its load fails twice, and stops waiting when its scope ends", "lets a guarded route wait out a failed first
  load that the retry recovers", "tries again on the next visit to the tab
  after a failed load", "answers a store subscription made before the load with an unsubscribe that works at once", "asks
  the client for a forced token request on a session settled without it", "waits for the client's own answer before a
  guarded route decides"), `test/unit/auth/nuxt/no-session-vary.test.ts`, `test/unit/auth-client-registration.test.ts` — "matches the file the alias
  resolved to, never a sibling of another extension", "matches a posix manifest key against a Windows
  target and root", "matches an alias that names a directory, by the index file it resolves to", "matches an alias
  under a symlinked root, by the real path Vite transforms", "finds the client in a chunk it shares with a page that
  imports it statically, which the manifest names by file alone", `test/unit/auth/nuxt/middleware.test.ts` — "decides
  on the client's answer, not on a session settled without it", "lets a visitor the server's token covers through when the
  client cannot load", `test/unit/auth/vue/plugin-client.test.ts` — "loads it at
  startup for a cross-domain session kept in sessionStorage", `test/nuxt/auth/vue/cross-domain.test.ts` — "scrubs the token
  from the address before the client loads", "drops the token when the client cannot load, and leaves the client that loads
  later alone",
  `test/unit/auth/vue/plugin-server.test.ts` — "stays off on a render a %s route rule may serve to others", "stays off on the
  render Nitro's cached handler makes", "is taken back when the page sets a shared caching header as it renders", "stays off on a render whose %s lets a shared cache keep it", `test/unit/auth/vue/use-better-auth.test.ts` — "exposes the
  Better Auth client and session from one service", "asks for the session again before a guarded route decides on a
  signed-out answer", `test/e2e/lazy-auth-client.test.ts` — "opens a guarded page straight after a sign-in", "follows a statically imported
  client through a sign-in to a guarded page", "loads at startup on an swr page, whose render other visitors are served",
  "asks nothing of the server when a link prefetches a page that imports the client", "loads the client after its chunk
  failed once, in the same document"
- **On sync** · keep; port changes to how upstream reads the session or the token onto the loaded client
- **Why** · a Nuxt plugin runs on every page, so a client the plugin imports is in the entry chunk of every
  page: 28 to 42 KB of the fixture's entry (`test/fixtures/lazy-auth`), more with an app's plugins. The runtime
  reaches `#convex/auth-client` only through `import()`, so the module behind the alias, and with it the
  one instance, is unchanged. Until it loads, the session reads pending, as Better Auth's store reads before
  its first fetch, so hydration matches the server render; `useBetterAuth().client` is a forwarding client
  whose calls wait for the load and whose `use*` hooks answer with a pending ref that follows the real one. The server plugin flags a request that carried no session cookie and got no
  token; there the browser waits for a first use (a call, a token request, a guarded route, the tab coming
  back into view) and settles the session signed out after hydration, so a page that never needs the
  client never downloads it. A `?ott=` token or a session the cross-domain plugin saved in storage loads it
  at startup, and the chunk is kept off Nuxt's prefetch list, also when a page that imports the client statically
  shares it and the manifest names that chunk by its file alone. An app that imports `authClient` statically
  opts that page back in: the browser build appends a line to the client module that hands the client to the
  loader as it evaluates, so the session follows it either way. The flag is never set on a render other
  visitors may be served (Nitro's cached handler marks the render, a `cache`, `swr`, `isr` or `prerender` rule
  matches in Nitro's own rules, or a caching header lets a shared cache keep it): the cached handler renders
  without the cookie, so a cached render always looks signed out. `getRouteRules()` from `#app` is not read:
  Nuxt folds the caching rules into `payload` there. A client module that merely ran while the load waits (a
  `<NuxtLink>` prefetching a page that imports it) is kept unused until a first use or a session signal. A
  settled session stays settled while the client's store reads pending before its first answer, and a chunk
  that fails to load is asked for once more, then the session settles signed out with the error, unless the
  server's token still covers it; the chunk is asked for again when the browser is back online or the tab
  back in view. The deferral only runs on Vite, where the registration transform sees a static import; on
  webpack or rspack the client loads at startup as before. A flag set before a page sets a caching header is
  taken back on `app:rendered`, before the payload is written. A method read off the forwarding client is
  called with the real client as `this`; a subscription or hook made before the load waits through failed
  loads, and a hook stops waiting when its scope ends. A response made cacheable after the payload was written (a
  `render:response` hook) varies on `Cookie` instead, so a shared cache never hands it to a visitor whose request
  carries a session cookie. A session settled
  without the client is the server's word, which a sign-in since then outdates: a guarded route and a forced
  token request wait for the client's own answer. A guarded route asks for the session once more when that
  answer is signed out: Better Auth fetches the session a moment after a sign-in, and a navigation right
  behind one still finds the old answer. A `?ott=` token leaves the address before the chunk is
  fetched, and is dropped when the chunk cannot load: exchanged later, it could replace a sign-in made since.
  A chunk a deploy removed is not asked for until the page is reloaded: [D-19](#d-19--a-client-chunk-a-deploy-removed-reloads-the-page).

##### D-19 — a client chunk a deploy removed reloads the page

- **Kind** · a reload where upstream has nothing to load, following Nuxt's own route-chunk reload
- **Upstream** · `@convex-dev/better-auth@0.13.1` `react/index.tsx` — the client is in the app's bundle, so a deploy
  never leaves a page without it
- **Port** · [`better-auth/nuxt/chunk-reload.client.ts`](./src/runtime/better-auth/nuxt/chunk-reload.client.ts) —
  `newerBuild`, `latestBuildURL`, registered from [`src/module.ts`](./src/module.ts) `registerBetterAuth`;
  [`better-auth/vue/auth-client-loader.ts`](./src/runtime/better-auth/vue/auth-client-loader.ts) —
  `onAuthClientLoadFailure`, `AuthClientLoadFailure`, and `load`, which the tab and network triggers call without
  counting as a use
- **Pinned by** · `test/unit/auth/nuxt/chunk-reload.test.ts` — "reloads once a chunk error meets a build the server
  replaced", "reloads when Nuxt reports the chunk error after the loader heard of it", "leaves a load no use asked for
  to reload on the next navigation, as Nuxt does for a newer build", "stays on a page whose build the server still
  serves: a dropped request the next load recovers", "leaves a failed load Nuxt did not report as a chunk error alone",
  "asks the server once while a check is under way";
  `test/unit/auth/vue/auth-client-loader.test.ts` — "tells a failure listener of every failed load, with its error, until
  one succeeds", "tells a failure listener whether a use asked for the load, not only the tab coming back";
  `test/module/registration.test.ts` — "reloads on a removed client chunk, from a plugin that runs before the client
  plugin", "leaves the chunk-reload plugin out"; `test/e2e/lazy-auth-client.test.ts` — "reloads the page once when a
  deploy removed the client chunk, and not again", "waits for the next navigation to reload when only the tab coming
  back asked for the client"
- **On sync** · keep while D-18 loads the client on first use; drop it with D-18
- **Why** · D-18 puts the client in a chunk of its own, loaded after the page. A deploy that replaced the app's
  chunks under an open page leaves that chunk a 404, and every retry asks for the same URL. Nuxt reloads the page
  when a route's chunk fails on a navigation (`emitRouteChunkError: 'automatic'`, its default); the client's load
  is no navigation, so nothing reloaded. The plugin keeps the errors Nuxt reports through `app:chunkError` (a failed
  import as the build's preload helper saw it, not a module that threw as it ran) and, when a load fails with one,
  fetches the app manifest's `builds/latest.json`: only a build id other than `app.buildId` reloads, so a dropped
  request on the same build, or a manifest that cannot be read, is left to the loader's next try instead of reloading
  into a network error. The reload goes through `reloadNuxtApp`, whose `nuxt:reload` guard in `sessionStorage`
  holds it at one per path for ten seconds, without `persistState`: the reloaded page takes its session from the
  server, not from the stale page. That reload is for a load a use asked for, which waits on the client. A load
  only the tab coming back into view or the browser back online asked for (D-18's deferred load and its retries)
  does not reload the page under the visitor, who may have left a half-filled form on it: the plugin calls Nuxt's
  `app:manifest:update` hook once, as Nuxt's own check does when it finds a newer build, and Nuxt's route-chunk
  plugin reloads on the next navigation (its `persistState` is restored only with `experimental.restoreState`).
  Until then, a use reloads at once. The plugin is added for `'automatic'` with `experimental.appManifest` on, and
  ahead of the client plugin, whose `?ott=` load runs during startup: `'automatic-immediate'` reloads on any chunk
  error already, `'manual'` and `false` leave chunk errors to the app, and without the manifest there is no build
  id to tell a deploy by.

##### D-23 — `<ConvexAuthProvider>` remounts its subtree for a new client

- **Port** · `ConvexAuthProvider` in [`convex-auth/vue/index.ts`](./src/runtime/convex-auth/vue/index.ts)
- **Pinned by** · `test/plain-vue/convex-auth.test.ts` — "a new client builds a new AuthClient"
- **On sync** · keep while the provider provides once
- **Why** · upstream builds a new `AuthClient` when its `client` prop changes (`useMemo([client])`)
  and its context hands the new one down. A Vue component provides once, in `setup`, so the
  component keys an inner one by the client: a new client remounts the subtree, which disposes
  the old `AuthClient` and builds a new one. The subtree's state is lost with it, where React keeps
  it. `provideConvexAuth` itself is called once, like every `provide*` function.

##### D-24 — the composables copy a query's args

- **Kind** · args that can change in place
- **Upstream** · `convex@1.52.0` `react/use_queries.ts`, `react/use_paginated_query.ts`; `convex-helpers@0.1.140` `react.ts`,
  `react/cache/hooks.ts` — keep the args object the render passed
- **Port** · `plainArgs` in [`vue/query-values.ts`](./src/runtime/vue/query-values.ts), called from
  [`vue/composables/use-queries.ts`](./src/runtime/vue/composables/use-queries.ts),
  [`vue/composables/use-paginated-query.ts`](./src/runtime/vue/composables/use-paginated-query.ts),
  [`convex-helpers/vue/paginated.ts`](./src/runtime/convex-helpers/vue/paginated.ts) and
  [`convex-helpers/vue/cache/hooks.ts`](./src/runtime/convex-helpers/vue/cache/hooks.ts)
- **Pinned by** · `test/unit/use-queries.test.ts` — "subscribes again when nested args change in place"
- **On sync** · keep
- **Why** · a React render passes a new object each time. A Vue `ref`, `reactive` or `props` object
  changes in place, and the subscription, the pagination state and the Convex client compare the args
  they kept with the new ones: with one shared object nothing looks changed, and the page keeps the
  old query's rows. The copy also reads every field, so a nested change re-runs the subscription.

#### Consequences of an unimportable upstream internal

D-05, D-06 and D-07 follow from `PaginatedQueryClient` being unreachable ([X-05](#x-05--paginatedqueryclient)).
The port re-implements page management from `react/use_paginated_query.ts` instead, so anything
upstream routes through that client has to land somewhere else here.

##### D-05 — `watchPaginatedQuery` throws instead of returning a watch

- **Upstream** · `convex@1.52.0` `react/client.ts` — `ConvexReactClient.watchPaginatedQuery`
- **Port** · [`vue/client.ts`](./src/runtime/vue/client.ts) — `ConvexVueClient.watchPaginatedQuery`
- **Pinned by** · `test/unit/client.test.ts` — "watchPaginatedQuery"
- **On sync** · keep the throw; port page-management changes into `use-paginated-query.ts`
- **Why** · upstream's method only hands work to `PaginatedQueryClient`. It is retained for
  structural parity and throws loudly rather than silently mis-subscribing. Like upstream's, it
  is `@internal`: present at runtime, absent from the published types (`stripInternal`).

##### D-06 — the sync client's transition callback is wired directly

- **Upstream** · `convex@1.52.0` `react/client.ts` — the `BaseConvexClient` construction in `get sync()`
- **Port** · [`vue/client.ts`](./src/runtime/vue/client.ts) — `cachedSync`
- **Pinned by** · `test/unit/client.test.ts`
- **On sync** · keep; re-check if upstream stops routing transitions through `PaginatedQueryClient`
- **Why** · upstream passes a no-op handler and routes every transition through the internal
  client. Without it, the callback goes straight to `transition()`.

##### D-07 — split pages inherit the split page's `paginationOpts`

- **Upstream** · `convex@1.52.0` `browser/sync/paginated_query_client.ts` — `splitPaginatedQueryPage` resets `numItems` to `initialNumItems`
- **Port** · [`vue/composables/use-paginated-query.ts`](./src/runtime/vue/composables/use-paginated-query.ts) — `splitQuery`
- **Pinned by** · `test/nuxt/use-paginated-query.test.ts` — "page split", "splits a non-first
  page from that page's own cursor, not the start of the list"
- **On sync** · keep
- **Why** · `splitQuery` spreads `prevState.queries[key].args.paginationOpts`, so a split page
  inherits both its start cursor and its `numItems` — React-v1 behaviour. Inheriting the cursor
  is what makes the port immune to the upstream bug fixed in 1.43.0
  ([§3.4](#34-upstream-fixes-the-translation-already-rules-out)).

##### D-20 — Convex Auth's OAuth and passkey clients are copies

- **Upstream** · `@convex-dev/auth@2.1.0` `methods/oauth/client.ts`, `browser/retry.ts`,
  `lib/oauthParams.ts`; `methods/username-passkey/{client,ceremonies,flows,base64url}.ts`,
  `methods/username-passkey/management/flows.ts`
- **Port** · [`convex-auth/upstream/`](./src/runtime/convex-auth/upstream) — `oauth`,
  `browserCeremonies`, `resolveCeremonies`, `runSignInOrSignUpFlow`, `runAddPasskeyFlow`,
  `runRemovePasskeyFlow`
- **Pinned by** · `test/unit/convex-auth/upstream-copies.test.ts`;
  `test/types/convex-auth-passkey-shims.test-d.ts` for the types read off the package
- **Reported** · [convex/convex-auth#933](https://github.com/convex/convex-auth/pull/933)
- **On sync** · copy the changed files again. When upstream exports the clients, delete the folder
  and import them, and raise the `@convex-dev/auth` peer floor to the first release that has the
  entries, everywhere the range is stated ([§4](#4-keeping-parity)): an older version in the
  range could not resolve the imports. `convex-auth/vue/methods/oauth.ts` re-exports `oauth` and
  its types from the copy, as upstream's `methods/oauth/react.ts` does from the original. The three `convex as unknown as`
  casts in `convex-auth/vue/methods/username-passkey/{hooks,management}.ts` go with the folder: the
  copied flows name `ConvexReactClient`, and the exported ones take any client with a `mutation`
  method. The PR publishes three entries: `@convex-dev/auth/methods/oauth/client`,
  `@convex-dev/auth/methods/username-passkey/client` (the browser ceremonies) and
  `@convex-dev/auth/methods/username-passkey/client-custom` (the flows, `resolveCeremonies`,
  `SignInFlowContext`, `ManagementFlowContext` and `CHALLENGE_TTL_MS`, without
  `@simplewebauthn/browser`). Only `username-passkey/index.ts` imports `client`. `custom.ts`,
  `hooks.ts`, `management.ts` and `impl.ts` import `client-custom`, so the `custom` entry still
  does not load `@simplewebauthn/browser`, and the constant in `impl.ts` goes.
  `@convex-dev/auth/browser` exports `AuthSignInApi`; read `AmbientSignInClient` off
  `ReturnType<typeof oauth>`. The autofill loop stays in upstream's React hook, so `impl.ts`
  keeps its own
- **Why** · the files are free of React, but the package's `exports` map offers them only
  through entries that import `react`. Each copy is the package's own source. Every copy loses the
  `.ts` extension of its relative imports, because the build emits them as written. The OAuth
  client carries two more edits: `FunctionReference` is imported as a type, because
  `verbatimModuleSyntax` rejects a type imported as a value, and the navigation to the identity
  provider carries a `fallow-ignore` comment, because its target comes from the app's own
  `startSignIn` mutation. The files beside them are not copies. They hold the types the copies
  import from unexported files, read off the public `AuthClientConfig`, `TokenBundle`,
  `SignInComplete` and `SignInError`, and for the passkey files off the functions that
  `setupUsernamePasskey` in the React-free `methods/username-passkey/server` entry returns. The
  passkey client is the one file that imports `@simplewebauthn/browser`. `@convex-dev/auth`
  depends on that package, and the module names it as an optional peer so that a package manager
  with isolated installs links it to the module too. The `custom` entry does not import it.

##### D-22 — `useStream` follows the Svelte entry, not the React one

- **Upstream** · `@convex-dev/persistent-text-streaming@0.3.5` `react/index.ts` and `svelte/index.svelte.ts`
- **Port** · [`persistent-text-streaming/vue/index.ts`](./src/runtime/persistent-text-streaming/vue/index.ts)
- **Pinned by** · `test/plain-vue/persistent-text-streaming.test.ts` — "changing the token does not restart the request", "resuming a stream before its first chunk persists does not POST again", "returning to a stream reads the database instead of sending the request again", "a failing query throws when the stream is read"
- **On sync** · diff both entries; port the Svelte one's behaviour
- **Why** · the package ships the hook twice. The React one lists the auth token and the headers
  among its effect's dependencies, so a new token mid-stream aborts the request and never restarts
  it: the text stops at the first chunks (sent as convex/persistent-text-streaming#82). The Svelte
  one reads the options when a stream starts and requests each stream once. The port keeps the
  React hook's arguments and the Svelte hook's behaviour. One exception: a failing
  `getPersistentBody` query throws when the result is read, as the React hook throws during
  render (D-02). The Svelte entry's query client turns the error into `undefined` data, so it
  shows the streamed text and hides the error.

#### Type and signature refinements

Declaration-level only. Code written against upstream's signature keeps compiling; what changes
is that the declaration now matches what actually happens.

##### D-10 — `TypeError` where upstream throws `Error`

- **Kind** · error subclass
- **Upstream** · `convex@1.52.0` `nextjs/index.ts` — deployment-URL validation
- **Port** · [`nuxt/index.ts`](./src/runtime/nuxt/index.ts)
- **Pinned by** · `test/unit/nuxt-server.test.ts` — "throws when no URL is available"
- **On sync** · keep the subclass; the **message text is the contract** and stays verbatim
- **Why** · `TypeError` is the accurate type and satisfies `unicorn/prefer-type-error`;
  `instanceof Error` still holds, so upstream-written `catch` blocks are unaffected.

#### Diagnostics

What an error says, never what it is: the class, `data` and identity stay upstream's.

##### D-17 — server fetch errors name the function they ran

- **Kind** · a message prefix, in the form the browser client already writes
- **Upstream** · `convex@1.52.0` `nextjs/index.ts` — `fetchQuery`, `fetchMutation`, `fetchAction` return
  `ConvexHttpClient`'s promise as it is
- **Port** · [`nuxt/function-name.ts`](./src/runtime/nuxt/function-name.ts) — `withFunctionName`, called by the three
  helpers in [`nuxt/index.ts`](./src/runtime/nuxt/index.ts); `withoutFunctionName`, called by F-01's retry in
  [`better-auth/nuxt/server.ts`](./src/runtime/better-auth/nuxt/server.ts)
- **Pinned by** · `test/unit/nuxt-server.test.ts` — "fetchQuery names the function in the error it rethrows,
  as the browser client does" (and its mutation and action rows), "leaves an error that already names
  its function alone", "rewrites the stack's header, not the first match of the message", "rethrows an error whose
  message cannot be written untouched", "names the function on an error whose stack cannot be written, and
  rethrows that error", "reads the unnamed message for the auth check when the stack setter throws", "rethrows a value
  that is not an Error untouched"; `test/unit/auth/nuxt/server.test.ts` — "checks for an auth error on the
  message without the function name"
- **On sync** · keep; port changes to the calls, and drop the entry if `ConvexHttpClient` starts naming
  the function itself
- **Why** · the browser client prefixes every failure with `[CONVEX Q(module:fn)]`
  (`browser/logging.ts` — `createHybridErrorStacktrace`), so a report says which call failed. The HTTP
  client names nothing, and a failed server render or route read only `Server Error`. The prefix goes
  on the error that was thrown, not a wrapper: a `ConvexError` keeps its class and `data`. F-01's
  `jwtCache.isAuthError(error)` gets that same object, showing the message the server sent while it runs
  (the prefix comes off and goes back on after), so the function's path never decides the retry: `/auth/i`
  against `[CONVEX A(auth:sendWelcome)] …` would re-run any failed action under `auth/`. An error whose
  message cannot be written (a `DOMException`, whose `message` is a getter) is rethrown as it was.

### 3.3 Port-only additions (`A-*`)

#### Vue/Nuxt ergonomics

Surface a Vue app expects and `convex/react` has no reason to ship.

##### A-01 — `useConvex*` aliases

- **Port** · [`vue/index.ts`](./src/runtime/vue/index.ts), below the "Vue-only additions" fence
- **Pinned by** · `test/nuxt/public-surface.test.ts` — the `useConvex*` names in the `./client` literal; `test/module/registration.test.ts` — the exact auto-import set on a loaded Nuxt
- **Why** · every composable is auto-imported into the app's global scope, where `useQuery` and
  `useAction` can collide with other modules. Each ported composable gets a `useConvexQuery` /
  `useConvexMutation` / `useConvexAction` / `useConvexQueries` / `useConvexPaginatedQuery`
  alias; the upstream name stays primary.

##### A-02 — file-storage composables

- **Port** · [`vue/composables/use-upload.ts`](./src/runtime/vue/composables/use-upload.ts),
  `use-upload-queue.ts`, `use-storage-url.ts` — `useUpload`, `uploadFile`, `useUploadQueue`,
  `useStorageUrl` (+ `useConvex*` aliases)
- **Pinned by** · `test/unit/use-upload.test.ts`, `test/nuxt/use-storage.test.ts` — the `useUploadQueue hooks` cases
  pin `prepare`, `after`, refused against failed, and `retry`; "hands a storage id after refused to
  onItemError, and a retry forgets it", "retry after onItemSuccess threw runs only onItemSuccess, never
  after twice", "settles an item as failed when isRefusal throws", "keeps a retry started from
  onItemError abortable", "never runs an after that finished during a cancel again on retry", "calls
  onComplete once, after every onItemSuccess has returned", "cancel holds the queued items until a retry
  starts them", "keeps the queue held after cancel when an item is removed", "completes a queue reused
  after clear, while a run clear cut off never settles", "calls onComplete([]) once when clear leaves the
  queue empty", "starts nothing more once onItemSuccess cancels during a retry" and "starts no more than
  concurrency allows when onItemSuccess queues files during a retry" pin the edges; the
  `useUploadQueue item data` cases ("hands the data enqueue gave each item to prepare, after and
  onItemSuccess", "gives one call's data to every file it queues, and keeps it through a retry", "leaves
  data undefined when enqueue is given none") and `test/types/use-upload-queue.test-d.ts` pin `item.data`; "useUpload uploads both
  files, and cancel aborts both" and "removing the last unsettled item completes the queue" pin uploads
  that overlap
- **Why** · Convex file storage has a documented three-step flow but no client helpers in
  `convex/react`. These wrap it with progress, cancellation and queueing.
  `useUploadQueue`'s `prepare` and `after` hooks put an app's own steps on either side of the
  transfer (shrink a photo before it leaves; attach and check it once stored), and the item stays
  `uploading` until both settle. A failed item says whether it was `refused`, the app turning the
  file away (`isRefusal`, by default a `ConvexError`), or failed, so a UI can show the reason for
  one and offer a retry for the other. `retry` resumes from the step that stopped and never
  runs a finished `after` twice; a file `after` refused stays on `item.storageId` for the app to
  delete (the queue never deletes files) until a retry sends the file again.
  `enqueue(files, data)` puts the app's own data on each item it queues (`item.data`, typed by the
  queue's `TData`), so the hooks know what a file is for (a document, a kind, a position) without
  a map kept beside the queue; `data` is required once `TData` excludes `undefined`. An app
  otherwise hand-rolls the whole queue to get any of this.

##### A-04 — `useAsyncQuery`

- **Port** · [`nuxt/composables/use-async-query.ts`](./src/runtime/nuxt/composables/use-async-query.ts)
  — `useAsyncQuery` / `useConvexAsyncQuery`, returning `{ data, error, status, refresh }`;
  exported from [`nuxt/app.ts`](./src/runtime/nuxt/app.ts) as the `nuxt-convex-module/app` subpath
- **Pinned by** · `test/nuxt/use-async-query.test.ts` (among them "drops the fetched value of the args
  before", "does not bring it back for the same args, read in between or not", "keeps it with live: false, until
  refresh"), `test/nuxt/public-surface.test.ts`,
  `test/e2e/hydration-recovery.test.ts`, `test/e2e/extract-handlers.test.ts`
- **Why** · the Nuxt-idiomatic data layer: `useAsyncData`-style SSR fetch → payload hydration →
  live subscription upgrade. Lives under `runtime/nuxt/` (it imports `#app`) but deliberately
  **not** in the ported `nuxt/index.ts`, which maps file-for-file to `nextjs/index.ts` — hence
  its own `./app` subpath: neither `./client` (plain Vue) nor `./server` (Nitro) can host it.
  The fetched value answers the args it was fetched for: once they change, the live subscription
  answers alone and the status reads `pending`, or `idle` for `'skip'`. Once they have changed, or the
  live query has had a value, the fetched value never comes back: the same args may by then belong to
  another visitor. With `live: false` nothing else would answer, so it stays until `refresh`.

##### A-05 — one import path for every type an annotation needs

- **Port** · [`vue/index.ts`](./src/runtime/vue/index.ts)
- **Why** · typing Convex code means reaching into four upstream entry points, because
  `convex/react`'s index carries only some of what you need:

  | From | Types |
  |---|---|
  | `convex/browser` | `ConnectionState`, `OptimisticUpdate`, `QueryJournal` |
  | `convex/server` | `FunctionReference`, `FunctionReference_future`, `FunctionArgs`, `FunctionReturnType`, `OptionalRestArgs`, `ArgsAndOptions` |
  | `convex/values` | `Value` |

  A React user imports each from where it lives, which is unremarkable — they are already
  writing imports. A Nuxt user is not: the module's whole surface is auto-imported, so a type
  that is *not* re-exported here is the one thing in a file that forces a hand-written import.
  All of the above are re-exported so that never happens.

  Three more are re-exported because they exist only in the port and have no upstream
  counterpart to import: `PaginatedWatch` (what `watchPaginatedQuery` returns), `ConvexLogger`
  (the type behind `ConvexVueClientOptions.logger`) and `VueMutationOptions` (N-02).

##### A-06 — `useBetterAuth` service extensions

- **Port** · [`better-auth/vue/use-better-auth.ts`](./src/runtime/better-auth/vue/use-better-auth.ts)
- **Pinned by** · `test/unit/auth/vue/use-better-auth.test.ts`
- **Why** · beyond upstream's `{ isLoading, isAuthenticated, fetchAccessToken }`, the service
  exposes the raw `client`, the `session` ref, a `user` computed and an `authVersion` computed
  (`undefined` until the session settles, so the settling re-registers nothing; `isLoading` flips
  instead if the page's token turns out to be another user's), plus the `BetterAuthUser` / `UseBetterAuthReturn` / `BetterAuthSession` types. Auth *flows* (sign-in/out, OTP,
  passkeys, …) are deliberately **not** wrapped — like upstream, they are called on the app's
  own `authClient` (exposed as `client`), typed by whatever plugins that client installs.

#### Wiring and plumbing

The Nuxt analogs of what a React app assembles by hand, plus the types that assembly needs.

##### A-07 — Nuxt plugins in place of provider components

- **Port** · [`vue/plugin.ts`](./src/runtime/vue/plugin.ts),
  [`better-auth/vue/plugin.client.ts`](./src/runtime/better-auth/vue/plugin.client.ts),
  [`better-auth/vue/plugin.server.ts`](./src/runtime/better-auth/vue/plugin.server.ts)
- **Pinned by** · `test/unit/base-client-plugin.test.ts`, `test/unit/auth/vue/plugin-client.test.ts`, `test/nuxt/auth/vue/plugin-server-cache.test.ts`, `test/unit-server/prerender-auth-prefetch.test.ts`
- **Why** · the file-level counterpart of N-03 / N-04. `vue/plugin.ts` registers only when no
  auth integration owns the client. The client plugin deliberately does **not** tear down on
  `beforeunload` — that event is cancelable and fires before the user answers an
  unsaved-changes dialog, so closing there would drop in-flight mutations; upstream never
  closes on unload either. The server plugin skips the token prefetch under
  `import.meta.prerender`: a prerendered page has no visitor. Next has no analog — its
  `getToken()` reads `next/headers`, which opts the route out of static rendering entirely.

##### A-08 — `createScopedConvexAuthState`

- **Port** · [`vue/auth/index.ts`](./src/runtime/vue/auth/index.ts)
- **Pinned by** · `test/unit/auth/vue/plugin-client.test.ts`
- **Why** · the `EffectScope`-wrapped variant of `createConvexAuthState`, so the Better Auth
  client plugin can dispose the auth watchers. React unmounts a component tree; Vue needs an
  explicit scope when the state is installed at app level.

##### A-09 — module wiring

- **Port** · [`src/module.ts`](./src/module.ts), [`src/registry.ts`](./src/registry.ts),
  [`src/options.ts`](./src/options.ts), [`src/aliases.ts`](./src/aliases.ts),
  [`src/templates.ts`](./src/templates.ts), [`src/codegen-watch.ts`](./src/codegen-watch.ts),
  [`src/functions-dir.ts`](./src/functions-dir.ts), [`src/dev-script.ts`](./src/dev-script.ts),
  [`nuxt/config.ts`](./src/runtime/nuxt/config.ts)
- **Pinned by** · `test/module/registration.test.ts` (everything the module registers, on a real Nuxt instance), `test/unit/module-options.test.ts`, `test/unit/aliases.test.ts`, `test/unit/functions-dir.test.ts`, `test/unit/diagnostics.test.ts`, `test/unit/convex-type-fallback.test.ts`, `test/unit/codegen-watch.test.ts`, `test/unit/dev-script.test.ts`
- **Why** · options, auto-imports, integration auto-detection, the `#convex/*` aliases and the
  generated-types fallback. Next apps wire Convex by hand. An integration auto-enables when its
  package is both declared in the app's own `package.json` and resolvable — resolution alone
  walks every ancestor `node_modules`, so a sibling app's package would switch it on in a
  monorepo; an explicit `true` needs only resolution.
- **Also** · the module resolves the deployment URL itself (`resolveDeploymentUrls`):
  `convex.url`, then `NUXT_PUBLIC_CONVEX_URL`, then the unprefixed `CONVEX_URL`. Upstream has
  no such step — a Next app reads `process.env.NEXT_PUBLIC_CONVEX_URL` at the call site, and the
  Convex CLI writes that name because its framework detection has a Next case. It has no Nuxt
  case, so for Nuxt the CLI writes `CONVEX_URL`; reading both is what lets a Convex user reach a
  working app without a `convex.url` line. The same gap is why `src/dev-script.ts` exists: the
  first `nuxt dev` / `nuxt prepare` rewrites a plain `nuxt dev` script to
  `convex dev --start "nuxt dev"`, so the CLI starts Nuxt itself — Convex's own demos ship that
  script; a Nuxt app has no template to get it from (`convex.devScript: false` opts out). And in
  development the module reads `.env.local` beneath the environment (`deploymentEnv`): Vite and
  Next load that file themselves, Nuxt does not, and on the first `--start` run the CLI has
  written it but has not loaded it into the environment it hands Nuxt. When the server starts, Nuxt puts
  `NUXT_PUBLIC_CONVEX_URL` over the resolved value, so the startup line and the warnings name that one, and
  the runtime strips a trailing slash from it as the module does at build time.
- **Opt-out** · `convex.exclude` leaves out every registration whose name, as the app would see it,
  a string or pattern names: app and Nitro auto-imports, components, the `convex-auth` middleware
  (`registeredAs`, `isExcluded` in `src/registry.ts`). A module building on this one registers its
  own names for the same things; without it, it had to filter this module's entries out of Nuxt's
  hooks after the fact. Pinned by `test/module/registration.test.ts` — "with exclude"

##### A-10 — types upstream keeps private

- **Port** · `IConvexVueClient` ([`vue/auth/index.ts`](./src/runtime/vue/auth/index.ts)),
  `UseAuth` ([`clerk/vue/index.ts`](./src/runtime/clerk/vue/index.ts)), `useConvexOrThrow`
  ([`vue/client.ts`](./src/runtime/vue/client.ts)), `usePreloadedPayload` / `useReactiveQuery`
  ([`vue/hydration.ts`](./src/runtime/vue/hydration.ts))
- **Why** · `IConvexVueClient` mirrors upstream's private `IConvexReactClient` but is exported,
  so wrappers and test doubles implementing only `setAuth`/`clearAuth` are accepted and the
  Auth0 adapter imports it instead of re-describing it. Clerk's `UseAuth` appears in the public
  `ConvexProviderWithClerkOptions`. The rest are `@internal` helpers shared across the files
  the port splits (N-12).

#### Security guards

Surfaces the port itself creates, and therefore has to close. None has an upstream counterpart,
so none can be "restored" by syncing.

##### A-11 — Convex-aware CSP and `nuxt-security` route rules

- **Port** · [`nuxt/csp.ts`](./src/runtime/nuxt/csp.ts), [`nuxt/security.ts`](./src/runtime/nuxt/security.ts)
- **Pinned by** · `test/unit/csp.test.ts` (among them "gives a route with its own default-src that list plus the Convex origins"), `test/unit/security-plugin.test.ts`, `test/module/registration.test.ts`, `test/e2e/security-off.test.ts`
- **Why** · Convex needs its deployment origin in `connect-src` and its storage origin in the
  resource directives, or a default `nuxt-security` CSP silently breaks the app. `csp.ts` holds
  import-free pure helpers; `security.ts` is the Nitro plugin merging them into `nuxt-security`'s
  route rules. Registered only when the app has `nuxt-security` installed. `module.ts` also gives
  `nuxt-security` defaults for `nuxt dev`, which keep a local server working. In dev a `connect-src`
  nothing restricts stays unset, for the HMR and devtools sockets. Writing `connect-src` and `media-src`
  on `/**` ends the browser's fallback to `default-src` on every route, so a route with its own
  `default-src` gets the two written from that list, and under `'none'` they stay closed.

##### A-12 — `convex-auth` route middleware and its redirect guard

- **Port** · [`better-auth/nuxt/middleware.ts`](./src/runtime/better-auth/nuxt/middleware.ts)
  (the `convex-auth` route middleware),
  [`better-auth/nuxt/server-guard.ts`](./src/runtime/better-auth/nuxt/server-guard.ts)
  (`serverGuard`, its own file so the middleware's lazy client chunk doesn't carry the server
  session check), [`better-auth/vue/redirect.ts`](./src/runtime/better-auth/vue/redirect.ts)
  (`resolveAuthRedirect`); [`convex-auth/nuxt/middleware.ts`](./src/runtime/convex-auth/nuxt/middleware.ts),
  the same middleware for Convex Auth's cookie sessions, and
  [`convex-auth/nuxt/guest-middleware.ts`](./src/runtime/convex-auth/nuxt/guest-middleware.ts),
  `convex-auth-guest`, its opposite
- **Pinned by** · `test/unit/auth-redirect.test.ts`, `test/unit/auth/nuxt/middleware.test.ts`,
  `test/unit/convex-auth/nuxt-middleware.test.ts`, `test/unit-server/convex-auth-middleware.test.ts`,
  `test/e2e/convex-auth-session.test.ts`
- **On sync** · keep both, and keep the docs pointing login pages at `resolveAuthRedirect`
  rather than `route.query.redirect`
- **Why** · upstream ships no route middleware, so the convention is the port's — and so is the
  open-redirect surface its `?redirect=` query creates. `resolveAuthRedirect` closes it:
  same-origin paths pass; absolute, scheme-relative (`//host`), backslash (`/\host`),
  non-HTTP-scheme and repeated-parameter values fall back to the default. `serverGuard` fails
  closed: with no request event it redirects rather than rendering the page. One name serves
  both integrations, registered by whichever owns the client: Better Auth, or Convex Auth with
  cookie sessions, which also registers `resolveAuthRedirect`. Convex Auth's server half reads
  the check its proxy left on the request (A-19), because the app's `server/convex-auth` file
  cannot be imported into the page bundle. Its browser half decides by `useAuth`, the session's own state, because `useConvexAuth`
  reports signed out between a sign-in and the connection accepting the token. It leaves the
  page the server rendered to the server's answer: the session is not loaded until that page has hydrated (N-17), so
  waiting for it there would never end. The same holds for the navigation that gives a prerendered page
  its query back, which comes before the session starts to load. Any later one waits, so an OAuth sign-in
  that returns to a guests-only page goes on to its `?redirect=`. This is where upstream's proxy handler went (X-07):
  `convex-auth-guest` sends a signed-in visitor to the page's `?redirect=`, through
  `resolveAuthRedirect`, or to `/`.

##### A-13 — `crossDomainCallbackRoute` restricts `?ott=` exchange to one route

- **Port** · [`better-auth/vue/cross-domain.ts`](./src/runtime/better-auth/vue/cross-domain.ts) —
  `consumeCrossDomainOneTimeToken`'s optional `callbackRoute`, wired from the module option
  `convex.betterAuth.crossDomainCallbackRoute`;
  [`better-auth/vue/one-time-token.ts`](./src/runtime/better-auth/vue/one-time-token.ts), run before the
  router by [`better-auth/nuxt/one-time-token.client.ts`](./src/runtime/better-auth/nuxt/one-time-token.client.ts)
- **Pinned by** · `test/nuxt/auth/vue/cross-domain.test.ts` — "consumes the token on the
  configured callback route…", "scrubs but does not exchange the token outside the configured
  callback route", "warns instead of throwing when updating the session fails", "exchanges a token taken
  out of the URL and the payload before the router ran", "warns when the exchange completes with no
  callback route configured"; `test/e2e/lazy-auth-client.test.ts` — "keeps a one-time token out of the URL the
  router writes back";
  `test/unit/auth/vue/plugin-client.test.ts` pins that it is off by default
- **On sync** · keep. Off by default, so upstream behaviour is the default
- **Why** · the token is exchanged on **any** URL, with no state or origin binding, so sign-in
  completes on whatever page receives it. The protocol deliberately is not bound to the initiating
  browser — magic-link flows finish in another browsing context, hence `skipStateCookieCheck`
  in the server plugin — so a client-side nonce would break legitimate flows. Restricting the
exchange to one route is the additive mitigation. Without it, an exchange warns, in production too.
  The token leaves the address before Nuxt's router starts: the router's first navigation writes the
  URL it read back into the history. The module can't know this early which plugins the client has, so the
  token leaves the URL in every app with Better Auth: a page can't read an `ott` query parameter of its own. Three smaller guards sit alongside: an early
  return when the aliased client has no cross-domain plugin (upstream assumes it is installed);
  a catch so an exchange failure warns instead of breaking app startup; and `updateSession()`
  is **awaited**, where upstream fires and forgets. The catch is the reason: a promise nobody
  awaits escapes it and turns up as an unhandled rejection during startup, which is the exact
  failure the catch exists to prevent.

##### A-14 — the auth proxy route and its security rules

- **Port** · [`better-auth/nuxt/proxy.ts`](./src/runtime/better-auth/nuxt/proxy.ts) and
  `AUTH_PROXY_SECURITY_RULES` in [`src/module.ts`](./src/module.ts); the site-URL protocol guard
  in [`better-auth/nuxt/server.ts`](./src/runtime/better-auth/nuxt/server.ts)
- **Pinned by** · `test/e2e/better-auth-proxy.test.ts`, `test/unit/auth/nuxt/proxy.test.ts`
- **On sync** · `xssValidator: false` is **load-bearing** — do not "tidy" it away
- **Why** · the proxy delegates to `convexBetterAuthNuxt(event).handler()`, which strips hop-by-hop
  headers and rewrites forwarded-host headers exactly as `convexBetterAuthNextJs` does; only
  the Nitro route registration is port-only. The route rules are what need justifying:
  `xssValidator: false` is a **correctness** fix, not hardening — `nuxt-security`'s validator
  HTML-escapes the JSON body and 400s when that changes anything, so a password containing `<`
  or `>` would never reach Better Auth. `allowedMethodsRestricter` pins the route to
  GET/HEAD/POST/OPTIONS, and the handler asserts the same list itself, so the route stays
  closed without nuxt-security. Both rules apply regardless of `convex.security`, since they
  concern the module's own route rather than the app's CSP. The handler resolves the site URL
  through `convexBetterAuthNuxt` (private runtime key, then public, then env) rather than reading one
  key — a build without the URL, configured at start-up through
  `NUXT_PUBLIC_CONVEX_SITE_URL`, reaches only the public key. The protocol it forwards is `x-forwarded-proto` when that
  says `http` or `https`: behind a proxy that ends TLS, Nitro's own URL reads `http`, where Next's request
  URL already has the visitor's scheme. It also refuses a request whose
  URL-normalised path differs from the routed one: Nitro routes the raw path, so
  `/api/auth/../../x` matches the route and would be forwarded as `/x` — any HTTP action on the
  site origin, through the app's origin. Next normalises before routing; upstream's handler never
  sees such a path. The site URL must parse as `http:`/`https:`
  before any request is made, because it is the only thing pinning the proxy's destination host.

##### A-19 — the module mounts Convex Auth's cookie sessions

- **Port** · `registerConvexAuth` in [`src/module.ts`](./src/module.ts);
  [`convex-auth/nuxt/handler.ts`](./src/runtime/convex-auth/nuxt/handler.ts),
  [`convex-auth/nuxt/proxy.ts`](./src/runtime/convex-auth/nuxt/proxy.ts) and
  [`convex-auth/nuxt/plugin.ts`](./src/runtime/convex-auth/nuxt/plugin.ts)
- **Pinned by** · `test/module/registration.test.ts` — "with Convex Auth", "restarts when a
  convex-auth file is created or removed";
  `test/unit/convex-auth/nuxt-server.test.ts`, `test/unit/convex-auth/nuxt-plugin.test.ts`,
  `test/unit-server/convex-auth-plugin.test.ts`
- **On sync** · keep. If upstream adds a route or changes the proxy's matcher, follow it here
- **Why** · upstream has an app write five files: the setup, a route file for each of
  `signin`, `refresh` and `signout`, and `proxy.ts`. Here the app writes one,
  `server/convex-auth`, whose default export is `setupConvexAuthNuxt(…)`. The module reads it
  through the `#convex/auth-server` alias, as it reads the Better Auth client through
  `#convex/auth-client`, and that file is also what switches cookie sessions on. The routes sit at
  `/api/_convex/auth/:action` under `app.baseURL`, POST only, never cached or prerendered. A
  fourth action, `session`, is the module's own: it names the app's `isAuthenticated` query for a
  page the server did not render (N-17). The proxy runs as server
  middleware on every request but those routes, which is upstream's own matcher: they read the
  refresh cookie themselves, and a refresh first would leave them a rotated token. The plugin
  stands in for the provider (A-07). Upstream's `storage` and `ambientSignIns` props come from
  the app's optional `app/convex-auth` file, through the `#convex/auth-app` alias. The route
  paths are fixed, as they are in practice upstream, whose server provider cannot pass them on.
  `nuxt dev` restarts when either file is created or deleted, because the decision is made at
  setup. It loads the session at once on a page the server did not render,
  which has nothing to hydrate. A render that puts a token in the payload answers
  `Cache-Control: private, no-store`, where Next makes a route that reads cookies dynamic. Cookie
  sessions are left off when Better Auth is on, because its plugins replace the client plugin
  this one reads.

##### A-22 — a response stored for every visitor carries no session

- **Port** · `isStoredForEveryone` in [`better-auth/nuxt/shared-render.ts`](./src/runtime/better-auth/nuxt/shared-render.ts),
  read by both integrations' server code; [`nuxt/private-response.ts`](./src/runtime/nuxt/private-response.ts) —
  `markPrivateResponse` and the Nitro plugin, registered by `registerPrivateResponses` in [`src/module.ts`](./src/module.ts)
- **Pinned by** · `test/unit/private-response.test.ts`; `test/unit/auth/nuxt/server.test.ts` — "has no token on
  a response stored for every visitor"; `test/unit/convex-auth/nuxt-server.test.ts` — "neither reads nor refreshes
  the session on a response stored for every visitor"; `test/e2e/convex-auth-session.test.ts`
- **On sync** · keep. Next makes a route that reads cookies dynamic, so upstream needs neither half
- **Why** · a Nuxt route rule (`swr`, `isr`, `cache`, `prerender`) can store a page whatever it read, and Nitro's
  cached handler keeps `event.context`, so one visitor's token or refreshed cookies could reach the next. Such a
  response is produced signed out, and the browser loads its own session after hydration. A cache that varies on
  `Cookie` holds one entry per visitor and is left alone, unless an `isr` or `prerender` rule has the host store the
  page by path too. Any other response that carries a token or sets a session
  cookie is marked and sent `private, no-store`, after the page and the route rules have set their own caching
  headers. A handler that sends its response itself, such as a proxy or a redirect, is covered through `writeHead`.
  Every caching header is written, not only the ones already set: Nuxt renders an error page in a request of its
  own, which no caching rule matches, and Netlify adds its own header for an `isr` rule to a response without one.

##### A-23 — a query is read once per server render

- **Port** · [`nuxt/read-once.ts`](./src/runtime/nuxt/read-once.ts), used through `useAsyncQueryContext` by A-04 and A-16
- **Pinned by** · `test/unit-server/ssr-read-once.test.ts` (among them "is fetched again for other args, another
  token and another render", "is fetched again by refresh, and after a read that failed"); `test/e2e/basic.test.ts` — "reads a
  query two components use from the deployment once per render"
- **On sync** · keep. `convex/react` dedupes on its one WebSocket, which a server render does not open
- **Why** · `useAsyncData` runs a second handler for the same key again, cancelling the first or repeating it once
  that has settled, so a page and a component reading one query cost two calls to the deployment on every render. The first
  fetch of each call shares the render's read of the same query, args and token, as `React.cache` shares one in
  Next. The reads are held by the Nuxt app, which on the server lives for one request, so none reaches another visitor.
  A failed read is asked for again, and so is everything a `refresh` on the server fetches. Data a render writes and then reads
  through a second composable needs that `refresh`.

##### A-24 — no token request for a request that carries no session

- **Port** · `mayCarrySession` in [`better-auth/vue/token-store.ts`](./src/runtime/better-auth/vue/token-store.ts), read by
  [`better-auth/vue/plugin.server.ts`](./src/runtime/better-auth/vue/plugin.server.ts)
- **Pinned by** · `test/unit/auth/vue/plugin-server.test.ts` — "is rendered signed out without asking the
  deployment"; `test/e2e/ssr-auth.test.ts` — "asks the deployment for a token only when the request could carry a session"
- **On sync** · keep. Upstream's root layout calls `getToken()` on every render
- **Why** · a first visit or a crawler sends no cookie, and the deployment could only answer that nobody is signed in: a
  round trip on the pages where speed matters most. The rule reads what is absent, never what a cookie means, because an app can rename
  Better Auth's cookies: any cookie, an `Authorization` header (the bearer plugin) or an API key header still asks.
  An app that reads its session from another header of its own calls `convexBetterAuthNuxt(event).getToken()` itself, which always asks.

#### Tooling

##### A-15 — Nuxt DevTools panel

- **Port** · `src/runtime/devtools/**`, `src/devtools/**`, `devtools-client-app/`
- **Pinned by** · `test/unit/devtools-bridge.test.ts`, `test/unit/devtools-dock-client.test.ts`, `test/unit/devtools-setup.test.ts`, `test/unit/devtools-function-source.test.ts`
- **On sync** · the bridge reads client internals — see [§4](#4-keeping-parity)
- **Why** · dev-only query/mutation inspection. `runtime/devtools/bridge.ts` deliberately observes
  `ConvexVueClient` from the *outside* so `vue/client.ts` stays byte-diffable.

##### A-16 — `useAsyncPaginatedQuery`

- **Port** · [`nuxt/composables/use-async-paginated-query.ts`](./src/runtime/nuxt/composables/use-async-paginated-query.ts)
  — `useAsyncPaginatedQuery` / `useConvexAsyncPaginatedQuery`, returning `usePaginatedQuery`'s
  `{ results, status, isLoading, loadMore }` plus `{ error, refresh }`; exported from `nuxt/app.ts`
- **Pinned by** · `test/nuxt/use-async-paginated-query.test.ts` (among them "keeps it through a browser refresh, and loadMore waits for the live page", "does not bring it back when the live query fails later"), `test/nuxt/public-surface.test.ts`,
  `test/e2e/extract-handlers.test.ts`
- **Why** · A-04 for lists: the first page is fetched with `fetchQuery` during SSR
  (`paginationOpts: { numItems, cursor: null }`) and hydrated from the payload; on the client
  `usePaginatedQuery` takes over and its first page replaces the server one. Client-side
  navigation fetches nothing over HTTP — a one-shot page could not be deduplicated against the
  subscription, whose args carry the pagination id. The query error lands in `error` rather than
  being thrown, as in A-04. The server page stays through a `refresh` in the browser and is retired for
  good once the live query has a page or the args have changed; `loadMore` does nothing until there is a live page.

##### A-17 — `<ConvexImage>`

- **Port** · [`vue/components/convex-image.ts`](./src/runtime/vue/components/convex-image.ts)
  — `ConvexImage`, auto-registered; props `getUrl`, `storageId`; slots default (loading) and
  `missing` (the file is gone)
- **Pinned by** · `test/nuxt/convex-image.test.ts`
- **Why** · the one thing every app does with A-02's `useStorageUrl` — `<img v-if="url" :src="url">`
  with a placeholder while the URL resolves and another when the query returns `null`. Attributes
  fall through to the `<img>`; `getUrl` is read once, like `useStorageUrl`'s argument.

##### A-20 — `isRateLimitError` from the rate limiter's entry

- **Port** · [`rate-limiter/vue/index.ts`](./src/runtime/rate-limiter/vue/index.ts) re-exports `isRateLimitError` and the `RateLimitConfig` and `RateLimitError` types from `@convex-dev/rate-limiter`, and `isRateLimitError` is auto-imported
- **Pinned by** · `test/plain-vue/rate-limiter.test.ts` — "re-exports the package's isRateLimitError"; `test/nuxt/public-surface.test.ts`; `test/types/rate-limiter.test-d.ts`, which passes the references `hookAPI()` generates
- **Why** · upstream's `react` entry has only the hook, and a component that calls a rate-limited
  mutation also imports `isRateLimitError` from the package's root. One import, or an auto-import,
  serves both here. Measured: importing the root costs about 0.1 kB gzipped over the hook's own
  `shared.js`, because the bundler drops the server-side `RateLimiter`, so the port imports it
  rather than copying `shared.ts`. The query's argument and result types keep the validator's
  config type, as upstream's do: the root's `RateLimitConfig` makes `shards` and `applyUpdates`
  exclude each other, and a generated `getRateLimit` reference would not type-check against it.

##### A-21 — `convex.convexHelpers.sessionClient`

- **Port** · `registerClientClassAlias` in [`src/module.ts`](./src/module.ts); [`vue/client-class.ts`](./src/runtime/vue/client-class.ts), [`convex-helpers/vue/session-client.ts`](./src/runtime/convex-helpers/vue/session-client.ts)
- **Pinned by** · `test/module/registration.test.ts` — "constructs the app's client from #convex/client-class, a ConvexVueClient by default", "constructs the app's client as a ConvexVueSessionClient"
- **Why** · an upstream app constructs `ConvexReactSessionClient` itself and passes it to
  `<ConvexProvider>`. Here the module's plugins construct the client, so an app had no way to
  make it a session client, and `provideSession`'s session-client branches could not be reached.
  The option points `#convex/client-class` at `ConvexVueSessionClient`; without it the alias
  names `ConvexVueClient`, as before.

##### A-18 — `nuxt-convex-module/testing`

- **Port** · [`nuxt/testing.ts`](./src/runtime/nuxt/testing.ts) — `resetBetterAuthState`, defined in
  [`better-auth/vue/use-better-auth.ts`](./src/runtime/better-auth/vue/use-better-auth.ts) beside the
  state it resets
- **Pinned by** · `test/unit/auth/vue/use-better-auth.test.ts` — "forgets the cached token and the
  session subscription on resetBetterAuthState", "keeps the old reset name, which test helpers reach
  by path, as the same function"; `test/nuxt/public-surface.test.ts`
- **Why** · the browser's token cache and its session subscription live at module scope for the
  app's lifetime (D-13), where upstream keeps them in a provider a test unmounts. An app's tests
  need to forget them between cases, and used to reach `use-better-auth.js` by path for the
  `@internal` `__resetUseBetterAuthForTests`. That name stays, deprecated, as the same function,
  so a helper written against the path keeps working.

### 3.4 Upstream fixes the translation already rules out

Landed in mapped files, needed no code change, and are pinned by a test so a refactor cannot
reintroduce the bug. **Do not re-litigate.**

| Upstream | Commit | Why no port | Pinned by |
|---|---|---|---|
| `convex` 1.43.0 — `PaginatedQueryClient.splitPaginatedQueryPage` restarted the first half of a split page from `cursor: null`, duplicating items when a non-first page split | `7ceee3e` | The port's `splitQuery` inherits the split page's own cursor (D-07) | `test/nuxt/use-paginated-query.test.ts` — "splits a non-first page from that page's own cursor, not the start of the list" |
| `convex` 1.44.0 — `ConvexProviderWithAuth`'s context value wrapped in `useMemo` | `b96ea1b` | The port builds the state object once per `createConvexAuthState` call and carries reactivity in `ComputedRef`s, so its identity is already stable; the named locals mirror upstream's memo inputs for diffability | `test/unit/vue/convex-auth-state.test.ts` — "keeps the state object and its computed refs referentially stable across auth transitions" |
| `convex` 1.42.2 — `ConvexProviderWithClerk` ignored org-change deps `[orgId, orgRole, sessionId]` | — | The port's `authVersion` key (N-13) already keyed on those three values | `test/nuxt/auth/vue/clerk.test.ts` |

### 3.5 Upstream bugs fixed in the port (`F-*`)

Upstream's code is wrong here, so the port does the correct thing instead of copying the bug.
These are fixes, not differences in behaviour. Each entry says what the bug is, how the port
fixes it, and where it was reported. When upstream ships its fix, sync it and delete the entry
and its marker.

#### F-01 — the JWT cache retries on auth errors; upstream retries on non-auth errors

- **Kind** · inverted condition
- **Upstream** · `@convex-dev/better-auth@0.13.1` `nextjs/index.ts` — `callWithToken`
- **Port** · [`better-auth/nuxt/server.ts`](./src/runtime/better-auth/nuxt/server.ts)
- **Pinned by** · `test/unit/auth/nuxt/server.test.ts` — "refreshes the token once when jwt cache
  marks the first error as auth-related", "rethrows non-auth errors without refreshing even
  when the jwt cache is enabled"
- **Reported** · [convex/better-auth#440](https://github.com/convex/better-auth/pull/440)
- **On sync** · do **not** sync the condition back
- **Why** · with `jwtCache` enabled, a call uses the JWT cached in a cookie. When Convex rejects
  that token with an auth error, the call should refresh the token once and retry. Upstream's
  condition is inverted: it rethrows the auth error, and it refreshes and re-runs the call on
  every other error, where a new token cannot help. The port retries exactly when
  `jwtCache.isAuthError(error)` is true.

#### F-02 — `window.open` gains `noopener`

- **Kind** · security gap
- **Upstream** · `@convex-dev/polar@0.10.0` `react/index.tsx` — `window.open(url, '_blank')`
- **Port** · [`polar/vue/components.ts`](./src/runtime/polar/vue/components.ts) — `CheckoutLink`
- **Pinned by** · `test/nuxt/billing-components.test.ts`
- **Reported** · [convex/polar#93](https://github.com/convex/polar/pull/93)
- **On sync** · keep the third argument
- **Why** · unlike `<a target="_blank">`, `window.open` keeps `window.opener` live, so the
  checkout tab could navigate the app's tab. The forced `null` return is unused, so the fix
  costs nothing. Not an open redirect: `url` is the app's own Convex action response.

#### F-03 — `usePaginatedQuery` throws the missing-client error

- **Kind** · missing guard
- **Upstream** · `convex@1.52.0` `react/use_paginated_query.ts` — `useConvex().logger`
- **Port** · [`vue/composables/use-paginated-query.ts`](./src/runtime/vue/composables/use-paginated-query.ts) — `useConvexOrThrow('usePaginatedQuery')`
- **Pinned by** · `test/nuxt/composables.test.ts` — "usePaginatedQuery"
- **Reported** · [convex/convex-js#214](https://github.com/convex/convex-js/pull/214)
- **On sync** · keep
- **Why** · without a provider, upstream reads `.logger` from `undefined`, so the user gets
  `TypeError: Cannot read properties of undefined (reading 'logger')`. Every other hook throws
  `Could not find Convex client!` with its own name; this one did not.

#### F-04 — `usePreloadedAuthQuery` declares the `undefined` it returns

- **Kind** · wrong return type
- **Upstream** · `@convex-dev/better-auth@0.13.1` `nextjs/client.tsx` — declares `| null`
- **Port** · [`better-auth/vue/hydration.ts`](./src/runtime/better-auth/vue/hydration.ts)
- **Pinned by** · `test/nuxt/preload-hydration.test.ts` — "keeps auth-preloaded data while auth
  loads, then clears for unauthenticated users"
- **Reported** · [convex/better-auth#441](https://github.com/convex/better-auth/pull/441)
- **On sync** · keep `| null | undefined` until upstream declares `| undefined`, then take
  upstream's type
- **Why** · for a visitor who is not signed in, the query is skipped and the hook returns
  `undefined`, never `null`. A `result === null` check never matches, and TypeScript does not
  warn. Declaring both keeps code written against upstream compiling and matches what arrives.

#### F-05 — a failed token refresh keeps the token it would have replaced

- **Kind** · a transient failure read as a signed-out session
- **Upstream** · `@convex-dev/better-auth@0.13.1` `react/index.tsx` — `fetchAccessToken`
- **Port** · [`better-auth/vue/use-better-auth.ts`](./src/runtime/better-auth/vue/use-better-auth.ts)
- **Pinned by** · `test/unit/auth/vue/use-better-auth.test.ts` — "keeps the token when a refresh fails
  with the session still standing", "drops the token when the server says the session is gone",
  "never answers a failed refresh with another session's token", "never answers a failed refresh
  with a page token that belongs to another user"
- **Reported** · [convex/better-auth#478](https://github.com/convex/better-auth/pull/478)
- **On sync** · keep; if upstream handles failed fetches, compare before dropping the entry
- **Why** · upstream turns every failed fetch into `null`, and on `null` the sync client signs a live
  connection out and never retries, so one failed request leaves the page without Convex auth until a
  reload. Only a 401 says the session is gone. Any other failure returns the current session's token:
  the client sees no new token and keeps running, and a fresh one is fetched when the server rejects
  it at expiry.

#### F-06 — the unload beacon disconnects through the given function

- **Kind** · a session left online
- **Upstream** · `@convex-dev/presence@0.4.1` `react/index.ts` — the `beforeunload` beacon posts `path: "presence:disconnect"`
- **Port** · [`presence/vue/index.ts`](./src/runtime/presence/vue/index.ts)
- **Pinned by** · `test/plain-vue/presence.test.ts` — "the unload beacon calls the disconnect function it was given"
- **Reported** · [convex/presence#67](https://github.com/convex/presence/pull/67)
- **On sync** · drop the entry once upstream names the path from the reference
- **Why** · the composable takes a `disconnect` reference and uses it everywhere except in the
  beacon. An app whose presence functions live anywhere but `convex/presence.ts` gets "Could not find
  public function" from the beacon, and the user stays online until the session times out. The port
  takes the path from the reference with `getFunctionName`.

#### F-07 — a failed heartbeat no longer stops presence

- **Kind** · a session left offline
- **Upstream** · `@convex-dev/presence@0.4.1` `react/useSingleFlight.ts` — `try { await firstReq } finally {}`
- **Port** · [`presence/vue/use-single-flight.ts`](./src/runtime/presence/vue/use-single-flight.ts), and the heartbeat calls in [`presence/vue/index.ts`](./src/runtime/presence/vue/index.ts)
- **Pinned by** · `test/plain-vue/presence.test.ts` — "heartbeats again after one fails"
- **Reported** · not yet
- **On sync** · drop the entry once upstream catches the rejection
- **Why** · the comment says a failed request is skipped, but `finally` lets the rejection end the
  loop before `inFlight` is cleared. After one failed heartbeat (offline, a deployment error) every
  later heartbeat waits forever, and the user shows offline until the tab reloads. The port catches
  it there. The heartbeat calls log the error with `console.error`, as upstream's visibility handler
  does, instead of leaving an unhandled rejection.

#### F-08 — the rate limit's retry timer runs again after firing early

- **Kind** · a status stuck at not-ok
- **Upstream** · `@convex-dev/rate-limiter@0.5.0` `react/index.ts` — the retry effect depends on `status.ok` and `status.retryAt` only
- **Port** · [`rate-limiter/vue/index.ts`](./src/runtime/rate-limiter/vue/index.ts)
- **Pinned by** · `test/plain-vue/rate-limiter.test.ts` — "keeps waiting when the retry timer fires a moment early", "waits in steps when the retry is further away than a timer can hold"
- **Reported** · not yet
- **On sync** · drop the entry once upstream re-arms the timer after each refresh
- **Why** · a fixed window's `retryAt` is the window's end, the same number whenever it is
  computed. A timer that fires a moment before it recomputes a not-ok status with that same
  `retryAt`, so the effect keyed on the two never runs again and the button stays disabled until
  something else re-renders. The port re-runs the watcher after every refresh. A browser timer also
  holds at most 2^31 - 1 ms, about 25 days, and fires at once when asked for more, so upstream
  re-renders in a loop while a longer wait lasts. The port waits in steps of that length.

#### F-09 — a refreshed session ID reaches the session client

- **Kind** · calls under a stale session
- **Upstream** · `convex-helpers@0.1.140` `react/sessions.ts` — `refreshSessionId` sets the stored ID only
- **Port** · [`convex-helpers/vue/sessions.ts`](./src/runtime/convex-helpers/vue/sessions.ts)
- **Pinned by** · `test/plain-vue/convex-helpers-sessions.test.ts` — "a refresh reaches the session client too", "a store that already holds an ID passes it to the session client", "a store switched to later gets an ID of its own, and passes it to the session client"
- **Reported** · not yet
- **On sync** · drop the entry once upstream keeps the client's ID in step with the provider's
- **Why** · `SessionProvider` tells a `ConvexReactSessionClient` about an ID only when it
  generates one for an empty store, and the client's own docs say to change the ID through the
  provider. After `refreshSessionId` the components use the new ID while the client's
  `sessionQuery`, `sessionMutation` and `sessionAction` keep the old one. The same happens when
  the store already holds an ID other than the client's, such as after a switch to another
  `storageKey`. The port passes every ID the provider settles on to the client. The client's own ID
  starts only the first store: written to an empty store switched to later, it would put two storage
  keys on one session.

#### F-10 — random IDs without `crypto.randomUUID`

- **Kind** · a crash on an insecure origin
- **Upstream** · `convex-helpers@0.1.140` `react/sessions.ts` — the default ID generator and `ConvexReactSessionClient`; `@convex-dev/presence@0.4.1` `react/index.ts` — the instance ID
- **Port** · `randomId` in [`vue/random-id.ts`](./src/runtime/vue/random-id.ts)
- **Pinned by** · `test/plain-vue/convex-helpers-sessions.test.ts` — "makes a UUID without crypto.randomUUID"; `test/plain-vue/presence.test.ts` — "starts on a page without crypto.randomUUID"
- **Reported** · not yet
- **On sync** · drop the entry once both upstreams have a fallback
- **Why** · browsers expose `crypto.randomUUID` only in a secure context, so on an `http://`
  address other than localhost, such as a phone on the dev server over the LAN, the session provider
  and `usePresence` throw on mount. The port builds the same UUID v4 from `crypto.getRandomValues`,
  which every context has. The convex-helpers query cache already falls back, to `Math.random`, which
  a session ID should not use.

#### F-11 — the server's `isAuthenticated` asks the deployment before it trusts a cached token

- **Kind** · an answer from a cookie alone
- **Upstream** · `@convex-dev/better-auth@0.13.1` `nextjs/index.ts` — `isAuthenticated`
- **Port** · [`better-auth/nuxt/server.ts`](./src/runtime/better-auth/nuxt/server.ts)
- **Pinned by** · `test/unit/auth/nuxt/server.test.ts` — "isAuthenticated asks the deployment before it trusts a cached token", "keeps a cached token apart from the ones the deployment issued"
- **Reported** · not yet
- **On sync** · keep until upstream checks the cached token
- **Why** · with `jwtCache` on, the token comes from a cookie, and upstream answers from its presence.
  A route guard needs the session's real state, so the port asks the deployment for a token before
  it answers yes. Queries and mutations keep the cached token, since the deployment checks it on each
  call. Without `jwtCache` nothing changes.

#### F-12 — one visitor's refresh does not wait for another's

- **Kind** · requests queued behind each other
- **Upstream** · `@convex-dev/auth@2.1.0` `ssr/nextjs/index.tsx` and `ssr/handlers.ts` — one `ConvexHttpClient` per server
- **Port** · [`convex-auth/nuxt/server.ts`](./src/runtime/convex-auth/nuxt/server.ts) — `newSession`, `use`
- **Pinned by** · `test/unit/convex-auth/nuxt-server.test.ts` — "does not make one visitor's refresh wait for another's"
- **Reported** · not yet
- **On sync** · drop the entry once upstream passes `skipQueue` or builds a client per request
- **Why** · a `ConvexHttpClient` runs its mutations one at a time. Shared by every request of the
  server, one slow refresh holds up all the others. The port passes `skipQueue` for its own refresh
  and builds the upstream handlers per request.

#### F-13 — a refresh the deployment did not answer does not fail the page

- **Kind** · a transient failure answered with an error page
- **Upstream** · `@convex-dev/auth@2.1.0` `ssr/nextjs/index.tsx` — `convexAuthNextjsProxy` awaits `getToken()`
- **Port** · [`convex-auth/nuxt/server.ts`](./src/runtime/convex-auth/nuxt/server.ts) — `sessionToken`
- **Pinned by** · `test/unit/convex-auth/nuxt-server.test.ts` — "renders with the token it has when the refresh fails"
- **Reported** · not yet
- **On sync** · keep until upstream catches the failure
- **Why** · the proxy runs on every request, so while the deployment is unreachable a visitor with a
  token near expiry gets an error on public pages too. The port logs the failure, leaves the cookies
  for the next refresh, and renders with the token while it is still valid.

#### F-14 — a paginated query reset after `InvalidCursor` is a new pagination

- **Kind** · a reset that never ends
- **Upstream** · `convex-helpers@0.1.140` `react.ts` and `react/cache/hooks.ts` — `usePaginatedQuery` resets with the same pagination id
- **Port** · [`convex-helpers/vue/paginated.ts`](./src/runtime/convex-helpers/vue/paginated.ts) — `resetPaginationId`
- **Pinned by** · `test/plain-vue/convex-helpers.test.ts` — "a first page with an invalid cursor is asked for as a new pagination, once"
- **Reported** · not yet
- **On sync** · drop the entry once upstream's reset changes the id
- **Why** · when the first page itself fails with `InvalidCursor`, the reset asks for the same page
  with the same arguments, gets the same error, and resets again. `convex/react` gives each reset a
  new id. The port does the same here.

#### F-15 — `insertAtPosition` groups pages by their Convex values

- **Kind** · a crash on some arguments
- **Upstream** · `convex@1.52.0` `react/use_paginated_query.ts` — `insertAtPosition` keys the lists with `JSON.stringify`
- **Port** · [`vue/composables/use-paginated-query.ts`](./src/runtime/vue/composables/use-paginated-query.ts)
- **Pinned by** · `test/nuxt/use-paginated-query.test.ts` — "insertAtPosition finds a list whose args hold a bigint"
- **Reported** · not yet
- **On sync** · drop the entry once upstream encodes the arguments
- **Why** · `JSON.stringify` throws on a `bigint`, which fails the optimistic update, and writes every
  `ArrayBuffer` as `{}`, which mixes the pages of two lists. The port runs the arguments through
  `convexToJson` first.

#### F-16 — a server render does not use Node's `sessionStorage`

- **Kind** · one session ID for all server renders
- **Upstream** · `convex-helpers@0.1.140` `react/sessions.ts` — checks `typeof sessionStorage`
- **Port** · [`convex-helpers/vue/sessions.ts`](./src/runtime/convex-helpers/vue/sessions.ts) — `browserSessionStorage`
- **Pinned by** · `test/unit-server/convex-helpers.test.ts` — "gives each server render a session ID of its own where Node has a sessionStorage"
- **Reported** · not yet
- **On sync** · drop the entry once upstream checks for a browser
- **Why** · recent Node versions define `sessionStorage` for the whole process, so without
  `ssrFriendly` every server render reads the ID the first one stored. The port uses it only in a
  browser.

#### F-17 — `<AuthBoundary>` runs `onUnauth` when the session request fails

- **Kind** · a visitor left on a blank page
- **Upstream** · `@convex-dev/better-auth@0.13.1` `react/index.tsx` — `AuthBoundary` awaits `authClient.getSession()` before `onUnauth`
- **Port** · [`better-auth/vue/auth-boundary.ts`](./src/runtime/better-auth/vue/auth-boundary.ts)
- **Pinned by** · `test/nuxt/auth/vue/auth-boundary.test.ts` — "calls onUnauth when the session request fails"
- **Reported** · not yet
- **On sync** · drop the entry once upstream catches the rejection
- **Why** · the request only lets the server clear an invalid cookie. When it rejects, upstream never
  calls `onUnauth`, so the redirect to the sign-in page does not happen.

#### F-18 — a session request that failed keeps the server's token

- **Kind** · a transient failure read as a signed-out session
- **Upstream** · `@convex-dev/better-auth@0.13.1` `react/index.tsx` — the effect that drops the initial token once the session settles
- **Port** · [`better-auth/vue/use-better-auth.ts`](./src/runtime/better-auth/vue/use-better-auth.ts)
- **Pinned by** · `test/unit/auth/vue/use-better-auth.test.ts` — "keeps the server's token when the session request fails, until one answers"
- **Reported** · not yet
- **On sync** · keep; if upstream handles failed session requests, compare before dropping the entry
- **Why** · Better Auth's session store settles without data on any failure, a 503 as well as a 401.
  Upstream then drops the token the server prefetched, and one failed request signs the page out. As in
  F-05, only an answer without an error or a 401 says there is no session. A 401 for the token itself then
  ends the wait, and the session settles signed out.

#### F-19 — signing in over a session moves the connection to the new one

- **Kind** · a connection left on the old identity
- **Upstream** · `@convex-dev/auth@2.1.0` `react/client.tsx` — `useAuth` returns the same `fetchAccessToken` for every session
- **Port** · [`convex-auth/vue/client.ts`](./src/runtime/convex-auth/vue/client.ts) — `authVersion`, from [`vue/token-claims.ts`](./src/runtime/vue/token-claims.ts)
- **Pinned by** · `test/plain-vue/convex-auth.test.ts` — "authVersion changes with the session, not with a refresh of it"
- **Reported** · not yet
- **On sync** · drop the entry once upstream re-authenticates on a new session
- **Why** · the Convex client asks for a token when `isAuthenticated` or the fetcher changes. A sign-in
  while signed in changes neither, so queries keep running as the first user until the next token
  refresh. The port passes the session the access token names (`sub`) as `authVersion` (N-13).

#### F-20 — a revoked session's sign-out does not end the session after it

- **Kind** · a race between two sessions
- **Upstream** · `@convex-dev/auth@2.1.0` `react/client.tsx` — `SessionWatcher`; `methods/email-password/react.tsx` — `useCompletePasswordRecovery`
- **Port** · [`convex-auth/vue/client.ts`](./src/runtime/convex-auth/vue/client.ts) — `useSessionWatcher`, `isEndedSession`; [`convex-auth/vue/index.ts`](./src/runtime/convex-auth/vue/index.ts) and [`convex-auth/nuxt/plugin.ts`](./src/runtime/convex-auth/nuxt/plugin.ts) — `refreshSession`; [`convex-auth/vue/methods/email-password.ts`](./src/runtime/convex-auth/vue/methods/email-password.ts)
- **Pinned by** · `test/plain-vue/convex-auth.test.ts` — "keeps a new session stored just before the old one is reported gone", "keeps a new session another tab stored", "signs out a session the server turned away but still refreshes", "keeps one another tab stores meanwhile"; `test/unit/convex-auth/nuxt-plugin.test.ts` — "ends a session the server turned away before another tab can sign in"; `test/plain-vue/convex-auth-email-password.test.ts` — "a signed-in visitor reads as loading until the new session is stored"
- **Reported** · not yet
- **On sync** · drop the entry once upstream ties the sign-out to the session it watched
- **Why** · recovery revokes the visitor's other sessions and creates a new one. The watcher signs out
  whatever session the client holds when the old one is reported gone, which may already be the new
  one. The port signs out only the session it watched, and recovery runs as a pending sign-in, which
  the watcher does not watch. Another open tab can hear of the revocation before the new session
  reaches it, and `signOut` clears the storage after its request returns, whatever is there by then. So
  the watcher refreshes instead: a refresh takes turns with the other tabs, clears a revoked session and
  picks up a new one. The app's `isAuthenticated` can also turn away a session that still refreshes. The
  refresh signs that one out itself, in the same turn, so no other tab signs in between the two. The
  watcher calls `signOut` only when it cannot refresh, as when offline.

#### F-21 — a refresh does not overwrite a newer session

- **Kind** · a race between a refresh and a sign-in
- **Upstream** · `@convex-dev/auth@2.1.0` `react/index.tsx`, `ssr/nextjs/client.tsx` and `browser/sessionManager.ts` — the refresh result is stored without a check
- **Port** · [`convex-auth/vue/index.ts`](./src/runtime/convex-auth/vue/index.ts) — `refreshSession`; [`convex-auth/nuxt/plugin.ts`](./src/runtime/convex-auth/nuxt/plugin.ts) — `inTurn`
- **Pinned by** · `test/plain-vue/convex-auth.test.ts` — "a refresh that returns after another sign-in keeps the newer session"; `test/unit/convex-auth/nuxt-plugin.test.ts` — "refreshes, signs in and signs out one at a time"
- **Reported** · not yet
- **On sync** · drop the entry once upstream compares before it stores
- **Why** · a refresh reads the refresh token, asks the deployment, and stores the answer. A sign-in
  stored meanwhile, here or in another tab, is then overwritten by the old session. The port reads the
  stored token again after the answer and keeps the newer session. Cookie sessions keep the refresh
  token out of the browser's reach, so there is nothing to compare. There the requests that answer with
  cookies, a refresh, a sign-in and a sign-out, run one at a time across tabs, under a Web Lock. A page
  load that refreshes on the server is outside that lock: the browser sends it before any script runs.

---

## 4. Keeping parity

The procedure — locating the upstream repository, diffing the mapped paths between two tags,
classifying each hunk, applying [§2.2](#22-translation-rules) — is the
[`upstream-parity` skill](./website/skills/upstream-parity/SKILL.md). It covers three jobs:
syncing a release, adding a ported symbol or a Vue-only extension, and recording a divergence.
What follows is the part that has to be *right* rather than merely followed.

### What an upstream release means here

Upstream's version numbers are not this module's ([STABILITY.md](./STABILITY.md) states the
promise; this is the mapping):

| Upstream ships | This module ships |
| --- | --- |
| a patch or minor with no public-API change | a patch or minor, with the baseline bumped below |
| a public addition | a minor |
| a breaking change — even inside an upstream minor, as the upstream `@convex-dev/*` components, still 0.x, and the `_experimental` shapes allow | a **major** |
| a new major that raises a peer floor | a **major** |

One such change is already known: upstream `convex/nextjs` warns today that passing
`url: undefined` to the server helpers "will throw an error in the future". When upstream makes
it throw, this module ships that in a major.

### On every baseline bump

**Move the version everywhere it is stated**, or the docs ship a confidently wrong number.
`test/unit/upstream-baselines.test.ts` fails if any of the three drift apart; it parses this
file's table by row prefix, so keep [§1](#1-what-is-ported)'s row shape verbatim.

| # | Where | Form |
|---|---|---|
| 1 | [§1](#1-what-is-ported), first table | `**1.52.0**` in a table cell |
| 2 | [`website/app/utils/upstream-baselines.ts`](./website/app/utils/upstream-baselines.ts) | the site's machine-readable copy (hero chip, introduction, component pages) |
| 3 | [`website/content/3.components/1.index.md`](./website/content/3.components/1.index.md) | last cell of each component row |

**Diff beyond the file map.** Code the port *re-implements* rather than mirrors has no mapped
counterpart, yet a fix there can still imply a fix here. For `convex` that is
`src/browser/sync` — home of `PaginatedQueryClient` (X-05). Diffing only the mapped paths would
have missed 1.43.0's `7ceee3e` ([§3.4](#34-upstream-fixes-the-translation-already-rules-out)).

**Re-check the internals the port reaches.** Each is declared as a local interface extension
rather than a cast at the use site, so a rename surfaces as a type error — but only if the
upstream change is noticed:

- `setAdminAuth` / `localQueryLogs` on `BaseConvexClient` (`vue/client.ts`); `setFetchOptions`
  / `setAdminAuth` on `ConvexHttpClient` (`nuxt/index.ts`); `paginationOptions`, which the
  published `RequestForQueries` strips and the module-local `RequestForQueriesCompat` declares,
  as upstream's own does (`vue/queries-observer.ts`, `composables/use-queries.ts`).
- `GetValueArgs` and `GetValueReturns` in `rate-limiter/vue/index.ts`: the shapes of the
  `getRateLimit` query from the rate limiter's `shared.ts`, which the package does not export.
  They are rebuilt around the config type of the exported `calculateRateLimit`, so a new field
  in either has to be added by hand.
- `storage` on Convex Auth's `AuthClient` (`convex-auth/vue/methods/{email-password,email-magic-link}.ts`),
  where the email flows keep their browser secrets, as upstream's hooks do. It is `@internal`:
  present at runtime, absent from the published types.
- `CHALLENGE_TTL_MS` in `convex-auth/vue/methods/username-passkey/impl.ts`: the server's ten
  minutes for a passkey challenge, from `components/passkey/constants.ts`, which the package does
  not export (convex/convex-auth#933 exports it from `username-passkey/client-custom`). The
  autofill loop refreshes its challenge two minutes before that.
- The copied passkey flows type their client as `ConvexReactClient` and call only `mutation` on
  it. The composables hand them the Vue client through a cast
  (`convex-auth/vue/methods/username-passkey/{hooks,management}.ts`), so a flow that starts
  calling another method is a runtime error the types do not show.
- The DevTools bridge (A-15) reads the TS-private `listeners` map and `cachedSync`,
  instance-patches `transition` / `close`, and reaches `localQueryResultByToken` and
  `optimisticQueryResults.queryLogs` on `BaseConvexClient`. Re-check against
  `browser/sync/client.ts`. The canary in `test/unit/devtools-bridge.test.ts` fails loudly on a
  rename; the worst case is a broken dev panel, never a broken app — every access is
  optional-chained.
- Types derived locally because upstream imports them from a non-exported path
  (`PaginatedQueryResult`, `SubscribeToPaginatedQueryOptions`, `EmptyObject`,
  `LoadMoreOfPaginatedQuery`, `validateDeploymentUrl`). If upstream ever exports them properly,
  switch to the import (N-13).

**Move a peer range everywhere it is stated.** A range lives in `package.json`'s
`peerDependencies`, the [`STABILITY.md`](./STABILITY.md) table and the installation page's
range table; `test/docs/docs-contract.test.ts` holds the last two to the first. A range also has to
accept the version another peer depends on, or npm refuses to install the two together:
`@convex-dev/auth` 2.1 brings `@convex-dev/rate-limiter` 0.3. `test/unit/package-contract.test.ts` checks
that. A `convex` floor
also moves in `website/package.json`, `templates/starter` and `examples/playground`. A range
held by an add-on's own peer has a Dependabot ignore too: `@convex-dev/better-auth@0.13.1` peers
`better-auth >=1.7.25 <1.8.0`, and `.github/dependabot.yml` holds Dependabot below 1.8. Both
move only when the add-on's own peer range does.

### The gate

A sync runs the full gate in [`AGENTS.md`](./AGENTS.md#verification).

### History

| Date | Package | From → To | Commit | What was ported |
|---|---|---|---|---|
| 2026-12-22 | `convex` | 1.51.1 → 1.52.0 | #225 | Nothing: no commits in the mapped paths. Two commits in `src/browser/sync` (`11c5b33`, `1f28fea`) build the sync client's session ID from `crypto.getRandomValues`, and warn once where only `Math.random` exists. The port constructs `BaseConvexClient` rather than re-implementing it, so apps get this from their own `convex`. The published `react`, `nextjs`, `react-clerk` and `react-auth0` files are byte-identical; exports, peers and `engines` unchanged. The `ws` dependency moves to 8.23.1. The rest is the CLI, `signJwt` from `convex/server` and `v.function()` component variables |
| 2026-12-22 | `@convex-dev/polar` | 0.9.3 → 0.10.0 | #225 | Nothing: no commits in `src/react`, the published files are byte-identical, and the two actions the components call keep their arguments and results. The peer range moves to `>=0.10.0 <0.11.0`. The release is breaking on the deployment: it needs `@polar-sh/sdk` 1.x, webhook payloads use snake_case fields, and the webhook endpoint's API version is `2026-10`. 0.9.4 lets the component read its token and server from component environment variables |
| 2026-12-22 | `@convex-dev/rate-limiter` | 0.4.3 → 0.5.0 | #225 | Nothing: no commits in `src/react`. In `shared.ts` (`9c0534e`) `calculateRateLimit` reads a stored value that isn't finite as a full limit; the port imports that function. The peer range moves to `>=0.5.0 <0.6.0`. The release is breaking on the deployment: a `count` that isn't a finite number of at least 0 throws |
| 2026-12-22 | `@convex-dev/r2` | 0.11.0 → 0.11.1 | #225 | Nothing: no commits in `src/vue` or `client/upload.ts`, and the published `vue` and `browser` files are byte-identical; exports unchanged. The component can read the bucket's settings from component environment variables, and logs a deprecation warning when it falls back to the ones the client passes. Its `convex` peer, `^1.43.0`, stays below the module's floor |
| 2026-12-22 | `convex-helpers` | 0.1.138 → 0.1.140 | #225 | Nothing: no commits in `react.ts` or `react/`, and the published React files are byte-identical; exports and peers unchanged. The releases fix `server/stream` index keys and the `v.commitTs()` validator |
| 2026-12-07 | `convex` | 1.51.0 → 1.51.1 | #217 | Nothing: one commit, `6590826`, renames the `SearchIndexTooLarge` server disconnect reason to `TextIndexTooLarge` in `src/browser/sync/web_socket_manager.ts`, which the port imports rather than re-implements, so apps get it from their own `convex`. Outside the CLI, the published package differs only in that file and the version string: `react`, `nextjs` and the `browser` types are byte-identical; exports, peers and `engines` unchanged |
| 2026-12-06 | `@convex-dev/r2` | 0.10.4 → 0.11.0 | #211 | `uploadWithProgress` is exported now, from the new `@convex-dev/r2/browser` entry (`3df1c2d`, convex/r2#101), so D-21 is gone: `useUploadFile` imports it from there, and the copy and its test are deleted. The mapped `vue` entry and `client/upload.ts` are byte-identical to 0.10.4. The release's other change, built-in pagination for `listMetadata` with opaque cursors, runs on the deployment. The peer range moves to `>=0.11.0 <0.12.0`, the first version with the entry |
| 2026-12-06 | `@convex-dev/better-auth` | 0.13.0 → 0.13.1 | #211 | Nothing: no commits in the mapped paths, and the published `react`, `nextjs`, `utils` and client plugin files are byte-identical; exports unchanged. The release supports Better Auth 1.7.22's verification consume, unblocks the OAuth Provider and MCP plugins and reads `?` in origin patterns as a wildcard, all on the deployment, and raises its `better-auth` peer to `>=1.7.25 <1.8.0`, so the module's moves to `~1.7.25` |
| 2026-12-06 | `convex-helpers` | 0.1.136 → 0.1.138 | #211 | Nothing: no commits in `react.ts` or `react/`, and the published React files are byte-identical; exports unchanged. 0.1.137 supports Convex 1.49's function validators and raises its `convex` peer to `^1.49.0`, so the module's `convex` floor moves to `^1.49.0`; 0.1.138 fixes the CLI's API spec output |
| 2026-12-06 | `@convex-dev/polar` | 0.9.2 → 0.9.3 | #211 | Nothing: no commits in `src/react`, and the published files are byte-identical; exports and peers unchanged. The release changes the test helper and the release tooling |
| 2026-12-06 | `@convex-dev/presence` | 0.4.0 → 0.4.1 | #211 | Nothing: no commits in `src/react` or `src/facepile`, and the published files are byte-identical; exports and peers unchanged. The release changes the test helper and the release tooling |
| 2026-11-20 | `@convex-dev/auth` | 2.0.0 → 2.1.0 | #195 | Two sign-in methods. Email magic link (`09a9242`): `useSendEmailMagicLink` and `useSignInWithEmailMagicLink`, at `convex-auth/methods/email-magic-link`. Discord (`8a9871f`): `useSignInWithDiscord`, at `convex-auth/methods/discord`. The copy of `methods/username-passkey/flows.ts` loses two comments (`a1693fd`). Not ported: the comments that commit removes from `methods/username-passkey/react.tsx` and `management/react.tsx`, which the port never carried; `normalizeExpectedOrigin` in `components/passkey/validation.ts` (`293dc8e`) and the Google profile's `hd` (`86e72cc`), which run on the deployment. The peer range stays `^2.0.0`; the two new methods need 2.1.0 |
| 2026-11-20 | `convex` | 1.50.0 → 1.51.0 | #195 | Nothing: no commits in the mapped paths, `src/browser/sync`, `src/browser/http_client.ts` or `src/common`, and the published `src`, `dist/esm`, `dist/cjs` and `.d.ts` for `browser`, `react`, `nextjs`, `react-clerk`, `react-auth0` and `common` are byte-identical; exports, peers and `engines` unchanged. The release lets a Node action run with 2048 MiB of memory and changes the CLI |
| 2026-11-20 | `convex-helpers` | 0.1.135 → 0.1.136 | #195 | Nothing: no commits in `react.ts` or `react/`, and the published files differ only in `server/crud` and `server/stream`, whose type declarations the release fixes; exports and peers unchanged |
| 2026-11-15 | `convex-helpers` | → 0.1.135 | #178 | Initial pin: sessions, the query cache and the status query, with both paginated copies in one (N-18) |
| 2026-11-15 | `@convex-dev/persistent-text-streaming` | → 0.3.5 | #177 | Initial pin: `useStream`, from the Svelte entry (D-22) |
| 2026-11-15 | `@convex-dev/r2` | → 0.10.4 | #176 | Initial pin: `useUploadFile`, with the upload helper copied (D-21) |
| 2026-11-15 | `@convex-dev/presence` | → 0.4.0 | #175 | Initial pin: `usePresence` and `<FacePile>`, with F-06 |
| 2026-11-15 | `@convex-dev/rate-limiter` | → 0.4.3 | #174 | Initial pin: `useRateLimit` |
| 2026-11-14 | `@convex-dev/auth` | → 2.0.0 | #168 | Initial pin: the `react` client (N-16), the username and password composables, and the copied OAuth client (D-20) |
| 2026-11-13 | `convex` | 1.49.0 → 1.50.0 | #166 | Nothing: no commits in the mapped paths, `src/browser/sync`, `src/browser/http_client.ts` or `src/common`, and the published `src`, `dist/esm`, `dist/cjs` and `.d.ts` for `browser`, `react`, `nextjs`, `react-clerk`, `react-auth0` and `common` are byte-identical; exports, peers and `engines` unchanged. The release adds CLI account switching, makes `ctx.auth.signJwt` require an `aud` claim, and makes a scheduled mutation that cancels itself throw |
| 2026-11-07 | `@convex-dev/better-auth` | 0.12.6 → 0.13.0 | #142 | Better Auth 1.7, and with it both peer floors. Ported: the proxy drops any `x-forwarded-host` / `-proto` the request arrived with (0.12.7's `3e8af5d`); from `5f418ce`, a prefetched token names its session (trusted once that session settles, never for another one), an in-flight refresh answers before the cached token, a finished request leaves a newer one in flight, and a signed-out session's refetch can't bring the prefetched token back (D-03, D-16). `AuthClientWithCrossDomain` is now exported. Upstream's structural `AuthClient` isn't ported: the `#convex/auth-client` alias already types the app's own client. Client plugins are reused as-is, so their changes arrive with the dependency. The Convex-side changes are for the app, through the add-on's upgrade guide |
| 2026-11-03 | `convex` | 1.48.0 → 1.49.0 | #132 | Nothing: no commits in the mapped paths, `src/browser/sync`, `src/browser/http_client.ts` or `src/common` since `npm/1.47.0`, and the published `dist/esm` and `.d.ts` for `browser`, `react`, `nextjs`, `react-clerk` and `react-auth0` are byte-identical; exports and peers unchanged. The release adds `v.function()`, the `convex plugins` CLI command and an `engines.node` floor of 22, below this module's own |
| 2026-10-29 | `@convex-dev/better-auth` | 0.12.5 → 0.12.6 | #117 | Security release (`37ed22f`, GHSA-pgx2-m66h-x29f). Ported: the proxy no longer stamps `x-forwarded-host` / `x-forwarded-proto`, only the `x-better-auth-forwarded-*` pair, which the Convex side now restores only for hosts listed exactly in `trustedOrigins`. The release's other fix, one-time tokens only for trusted-origin redirects (GHSA-j8qq-g9pm-v3c2), is server-side; the client plugins are unchanged |
| 2026-10-23 | `convex` | 1.47.0 → 1.48.0 | #95 | Nothing: the mapped paths, `src/browser/sync`, `src/browser/http_client.ts` and `src/common` are unchanged, as are the package exports; the release touches the CLI and the server `ctx` APIs. Diffed from the npm tarballs' `src/`, as upstream had not pushed tag `npm/1.48.0` |
| 2026-10-19 | `convex` | 1.46.0 → 1.47.0 | #87 | Nothing: no commits in the mapped paths, `src/browser/sync`, `src/browser/http_client.ts` or `src/common`; the published client `dist` is byte-identical |
| 2026-10-01 | `convex` | 1.45.0 → 1.46.0 | #61 | `99b33c1`, types only: every hook, client method and Nitro helper also accepts a `FunctionReference_future`, re-exported (A-05), and `useAsyncQuery` widens with `useQuery`. The `convex` peer floor moves to `^1.46.0`, the first version that ships the type |
| 2026-09-01 | `convex` | 1.42.3 → 1.45.0 | `9b3d58d` | Nothing — both upstream fixes ruled out ([§3.4](#34-upstream-fixes-the-translation-already-rules-out)). Two pinning tests added; `better-auth` peer range mirrored |
| 2026-07-28 | `convex` | → 1.42.3 | `b5891af` | Clerk adapter change (org-change deps → `authVersion`) |
| 2026-07-28 | `@convex-dev/better-auth` | → 0.12.5 | `b5891af` | Initial pin |
| 2026-07-28 | `@convex-dev/polar` | → 0.9.2 | `b5891af` | Initial pin |
