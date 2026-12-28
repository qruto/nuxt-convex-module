---
navigation: false
description: "Server-side Better Auth + Convex integration for Nuxt — generated TypeScript API reference for nuxt-convex-module/better-auth/server."
seo:
  title: "API reference: better-auth/server"
---

# better-auth/server

Server-side Better Auth + Convex integration for Nuxt.

Provides [convexBetterAuthNuxt](#convexbetterauthnuxt) for Nuxt server handlers: it takes the event
every Nuxt server route, API handler and server middleware receives, and
returns a request-scoped, authenticated Convex client.

## Interfaces

### ConvexBetterAuthService

Defined in: [src/runtime/better-auth/nuxt/server.ts:219](https://github.com/qruto/nuxt-convex-module/blob/main/src/runtime/better-auth/nuxt/server.ts#L219)

Per-request Better Auth + Convex helper returned by [convexBetterAuthNuxt](#convexbetterauthnuxt).

#### Properties

| Property | Type | Description | Defined in |
| ------ | ------ | ------ | ------ |
| <a id="gettoken"></a> `getToken` | () => `Promise`\<`string` \| `undefined`\> | Convex JWT for the current user, or `undefined` when not authenticated. | [src/runtime/better-auth/nuxt/server.ts:221](https://github.com/qruto/nuxt-convex-module/blob/main/src/runtime/better-auth/nuxt/server.ts#L221) |
| <a id="handler"></a> `handler` | () => `Promise`\<`Response`\> | Proxy a Better Auth route to the configured Convex site URL. | [src/runtime/better-auth/nuxt/server.ts:223](https://github.com/qruto/nuxt-convex-module/blob/main/src/runtime/better-auth/nuxt/server.ts#L223) |
| <a id="isauthenticated"></a> `isAuthenticated` | () => `Promise`\<`boolean`\> | `true` when the current request has a valid Convex auth token. | [src/runtime/better-auth/nuxt/server.ts:225](https://github.com/qruto/nuxt-convex-module/blob/main/src/runtime/better-auth/nuxt/server.ts#L225) |
| <a id="preloadauthquery"></a> `preloadAuthQuery` | \<`Query`\>(`query`, ...`args`) => `Promise`\<[`Preloaded`](/api-reference/reference/client#preloaded)\<`Query`\>\> | Preload a Convex query with the current user's auth token. | [src/runtime/better-auth/nuxt/server.ts:227](https://github.com/qruto/nuxt-convex-module/blob/main/src/runtime/better-auth/nuxt/server.ts#L227) |
| <a id="fetchauthquery"></a> `fetchAuthQuery` | \<`Query`\>(`query`, ...`args`) => `Promise`\<[`FunctionReturnType`](/api-reference/reference/client#functionreturntype)\<`Query`\>\> | Execute a Convex query with the current user's auth token. | [src/runtime/better-auth/nuxt/server.ts:232](https://github.com/qruto/nuxt-convex-module/blob/main/src/runtime/better-auth/nuxt/server.ts#L232) |
| <a id="fetchauthmutation"></a> `fetchAuthMutation` | \<`Mutation`\>(`mutation`, ...`args`) => `Promise`\<[`FunctionReturnType`](/api-reference/reference/client#functionreturntype)\<`Mutation`\>\> | Execute a Convex mutation with the current user's auth token. | [src/runtime/better-auth/nuxt/server.ts:237](https://github.com/qruto/nuxt-convex-module/blob/main/src/runtime/better-auth/nuxt/server.ts#L237) |
| <a id="fetchauthaction"></a> `fetchAuthAction` | \<`Action`\>(`action`, ...`args`) => `Promise`\<[`FunctionReturnType`](/api-reference/reference/client#functionreturntype)\<`Action`\>\> | Execute a Convex action with the current user's auth token. | [src/runtime/better-auth/nuxt/server.ts:242](https://github.com/qruto/nuxt-convex-module/blob/main/src/runtime/better-auth/nuxt/server.ts#L242) |

## Type Aliases

### ConvexBetterAuthEvent

```ts
type ConvexBetterAuthEvent = 
  | Pick<RequestEvent, "req" | "context">
  | {
  headers: Headers;
  context: Record<string, unknown>;
};
```

Defined in: [src/runtime/better-auth/nuxt/server.ts:155](https://github.com/qruto/nuxt-convex-module/blob/main/src/runtime/better-auth/nuxt/server.ts#L155)

The server event [convexBetterAuthNuxt](#convexbetterauthnuxt) reads: the one `defineEventHandler` from
`nuxt/server` passes, whose `req` is a web `Request`, or the h3 event a
Nuxt 4 route defined with the auto-imported `defineEventHandler`, and
`useRequestEvent()` during SSR, still pass, which carries `headers`.

***

### ConvexBetterAuthOptions

```ts
type ConvexBetterAuthOptions = GetTokenOptions & {
  convexUrl?: string;
  convexSiteUrl?: string;
};
```

Defined in: [src/runtime/better-auth/nuxt/server.ts:199](https://github.com/qruto/nuxt-convex-module/blob/main/src/runtime/better-auth/nuxt/server.ts#L199)

Options for [convexBetterAuthNuxt](#convexbetterauthnuxt).

Extends GetTokenOptions from `@convex-dev/better-auth/utils` with
an optional override for the Convex site URL.

#### Type Declaration

| Name | Type | Description | Defined in |
| ------ | ------ | ------ | ------ |
| `convexUrl?` | `string` | Accepted for drop-in compatibility with upstream `convexBetterAuthNextJs` option objects and ignored — upstream requires but never reads it either; the deployment URL comes from runtime config. | [src/runtime/better-auth/nuxt/server.ts:205](https://github.com/qruto/nuxt-convex-module/blob/main/src/runtime/better-auth/nuxt/server.ts#L205) |
| `convexSiteUrl?` | `string` | Override the Convex site URL. Defaults to `runtimeConfig.public.convex.siteUrl`, then the `NUXT_PUBLIC_CONVEX_SITE_URL` process variable. | [src/runtime/better-auth/nuxt/server.ts:211](https://github.com/qruto/nuxt-convex-module/blob/main/src/runtime/better-auth/nuxt/server.ts#L211) |

## Functions

### convexBetterAuthNuxt()

```ts
function convexBetterAuthNuxt(event, opts?): ConvexBetterAuthService;
```

Defined in: [src/runtime/better-auth/nuxt/server.ts:288](https://github.com/qruto/nuxt-convex-module/blob/main/src/runtime/better-auth/nuxt/server.ts#L288)

Create a per-request Better Auth + Convex helper for Nuxt server code.

The port of `@convex-dev/better-auth/nextjs`'s `convexBetterAuthNextJs`, with
the framework suffix `NextJs` swapped for `Nuxt`. Upstream reads the request
from `next/headers`; Nitro has no ambient per-request context, so the
`event` is passed explicitly.

Call once at the top of a server route / event handler and destructure the
helpers you need. The auth token is fetched at most once per request — the
cache lives on `event.context`, so every `convexBetterAuthNuxt(event)` instance for
the same request (server plugin, middleware, your route) shares one Better
Auth round-trip. Mirrors upstream's `React.cache`-wrapped `getToken`.

#### Parameters

| Parameter | Type | Description |
| ------ | ------ | ------ |
| `event` | [`ConvexBetterAuthEvent`](#convexbetterauthevent) | The event from a Nuxt server route or middleware, or `useRequestEvent()` during SSR. See [ConvexBetterAuthEvent](#convexbetterauthevent). |
| `opts?` | [`ConvexBetterAuthOptions`](#convexbetterauthoptions) | Optional [ConvexBetterAuthOptions](#convexbetterauthoptions). |

#### Returns

[`ConvexBetterAuthService`](#convexbetterauthservice)

#### Examples

```ts
// server/api/profile.get.ts
export default defineEventHandler(async (event) => {
  const { fetchAuthQuery, isAuthenticated } = convexBetterAuthNuxt(event)
  if (!await isAuthenticated()) {
    throw createError({ statusCode: 401 })
  }
  return fetchAuthQuery(api.users.current)
})
```

```ts
// pages/profile.vue — preloading data for SSR
const { data } = await useAsyncData(async () => {
  const event = useRequestEvent()!
  return convexBetterAuthNuxt(event).preloadAuthQuery(api.users.current)
})
```
