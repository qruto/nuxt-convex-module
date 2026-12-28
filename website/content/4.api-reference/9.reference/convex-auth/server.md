---
navigation: false
description: "Server bindings for Convex Auth on Nuxt: a port of @convex-dev/auth/ssr/nextjs — generated TypeScript API reference for nuxt-convex-module/convex-auth/server."
seo:
  title: "API reference: convex-auth/server"
---

# convex-auth/server

Server bindings for Convex Auth on Nuxt: a port of
`@convex-dev/auth/ssr/nextjs`.

This is the thin, genuinely Nuxt-specific layer. The auth *handlers*
(per-method sign-in, plus refresh/sign-out) are framework-agnostic
`(Request) => Response` functions from `@convex-dev/auth/ssr`. What remains
Nuxt-specific is the proxy (the up-front refresh) and reading the access
token in server code.

## Interfaces

### ConvexAuthNuxtConfig

Defined in: [src/runtime/convex-auth/nuxt/server.ts:42](https://github.com/qruto/nuxt-convex-module/blob/main/src/runtime/convex-auth/nuxt/server.ts#L42)

Configuration for [setupConvexAuthNuxt](#setupconvexauthnuxt): upstream's
`ConvexAuthNextjsConfig` and `ConvexAuthServerConfig` in one, because the
module mounts the auth routes from the same file.

#### Properties

| Property | Type | Description | Defined in |
| ------ | ------ | ------ | ------ |
| <a id="convexurl"></a> `convexUrl?` | `string` | The Convex deployment URL used server-side. Defaults to `runtimeConfig.public.convex.url`. | [src/runtime/convex-auth/nuxt/server.ts:47](https://github.com/qruto/nuxt-convex-module/blob/main/src/runtime/convex-auth/nuxt/server.ts#L47) |
| <a id="refreshsession"></a> `refreshSession` | `RefreshSessionFn` | The app's `refreshSession` mutation reference. The refresh route and the proxy's optimistic refresh use it. | [src/runtime/convex-auth/nuxt/server.ts:52](https://github.com/qruto/nuxt-convex-module/blob/main/src/runtime/convex-auth/nuxt/server.ts#L52) |
| <a id="signout"></a> `signOut` | `SignOutFn` | The app's `signOut` mutation reference. | [src/runtime/convex-auth/nuxt/server.ts:54](https://github.com/qruto/nuxt-convex-module/blob/main/src/runtime/convex-auth/nuxt/server.ts#L54) |
| <a id="isauthenticated"></a> `isAuthenticated` | `IsAuthenticatedFn` | The app's `isAuthenticated` query reference, used twice over: the server verifies the access token against the backend with it (which checks its signature and that the session is live) rather than trusting the cookie by decoding it, and the client subscribes to it, so a session revoked server-side signs the browser out reactively instead of at the next failed refresh. | [src/runtime/convex-auth/nuxt/server.ts:63](https://github.com/qruto/nuxt-convex-module/blob/main/src/runtime/convex-auth/nuxt/server.ts#L63) |
| <a id="signin"></a> `signIn` | `ExposedSignInFn`[] | The sign-in functions of the methods to expose through the auth proxy. This should include all the Convex backend functions in your app that can issue auth sessions (e.g. account creation, log in with existing account…). Anything not listed is refused, so this allowlist is the proxy's entire API surface. Listing a function here is all the wiring an auth method needs. | [src/runtime/convex-auth/nuxt/server.ts:72](https://github.com/qruto/nuxt-convex-module/blob/main/src/runtime/convex-auth/nuxt/server.ts#L72) |
| <a id="cookieoptions"></a> `cookieOptions?` | `Partial`\<`AuthCookieOptions`\> | Overrides the default auth cookie attributes. `secure` may be omitted; it is on outside `nuxt dev`. | [src/runtime/convex-auth/nuxt/server.ts:77](https://github.com/qruto/nuxt-convex-module/blob/main/src/runtime/convex-auth/nuxt/server.ts#L77) |
| <a id="allowedorigins"></a> `allowedOrigins?` | `string`[] | Origins beyond the request's own `Host` trusted by every handler's CSRF origin check, for deployments where the two differ (e.g. a proxy that rewrites `Host`). | [src/runtime/convex-auth/nuxt/server.ts:83](https://github.com/qruto/nuxt-convex-module/blob/main/src/runtime/convex-auth/nuxt/server.ts#L83) |

***

### ConvexAuthNuxtContext

Defined in: [src/runtime/convex-auth/nuxt/server.ts:87](https://github.com/qruto/nuxt-convex-module/blob/main/src/runtime/convex-auth/nuxt/server.ts#L87)

What the proxy leaves on `event.context` for the rest of the request.

#### Properties

| Property | Type | Description | Defined in |
| ------ | ------ | ------ | ------ |
| <a id="token"></a> `token` | `string` \| `null` | The (possibly just-refreshed) access token, or null. | [src/runtime/convex-auth/nuxt/server.ts:89](https://github.com/qruto/nuxt-convex-module/blob/main/src/runtime/convex-auth/nuxt/server.ts#L89) |
| <a id="isauthenticatedfunctionname"></a> `isAuthenticatedFunctionName` | `string` | The name of the app's `isAuthenticated` query, for the client to subscribe to. | [src/runtime/convex-auth/nuxt/server.ts:91](https://github.com/qruto/nuxt-convex-module/blob/main/src/runtime/convex-auth/nuxt/server.ts#L91) |
| <a id="isauthenticated-1"></a> `isAuthenticated` | () => `Promise`\<`boolean`\> | ConvexAuthNuxt.isAuthenticatedNuxt for this request, asked of the deployment once. | [src/runtime/convex-auth/nuxt/server.ts:93](https://github.com/qruto/nuxt-convex-module/blob/main/src/runtime/convex-auth/nuxt/server.ts#L93) |

## Type Aliases

### ConvexAuthNuxt

```ts
type ConvexAuthNuxt = ReturnType<typeof setupConvexAuthNuxt>;
```

Defined in: [src/runtime/convex-auth/nuxt/server.ts:288](https://github.com/qruto/nuxt-convex-module/blob/main/src/runtime/convex-auth/nuxt/server.ts#L288)

What [setupConvexAuthNuxt](#setupconvexauthnuxt) returns.

## Functions

### setupConvexAuthNuxt()

```ts
function setupConvexAuthNuxt(config): {
  refreshHandler: RequestHandler;
  signOutHandler: RequestHandler;
  convexProxyHandler: RequestHandler;
  isAuthenticatedFunctionName: string;
  convexAuthNuxtProxy: (event) => Promise<void>;
  convexAuthNuxtAccessToken: (event) => Promise<string | null>;
  isAuthenticatedNuxt: (event) => Promise<boolean>;
};
```

Defined in: [src/runtime/convex-auth/nuxt/server.ts:154](https://github.com/qruto/nuxt-convex-module/blob/main/src/runtime/convex-auth/nuxt/server.ts#L154)

Build the Nuxt server helpers from one config. Export the result as the
default export of `server/convex-auth.ts`: the module mounts the auth
routes from it and refreshes the session before each render.

```ts
// server/convex-auth.ts
import { api } from '#convex/api'

export default setupConvexAuthNuxt({
  refreshSession: api.auth.refreshSession,
  signOut: api.auth.signOut,
  isAuthenticated: api.auth.isAuthenticated,
  signIn: [
    api.auth.signInWithUsernamePassword,
    api.auth.signUpWithUsernamePassword,
  ],
})
```

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `config` | [`ConvexAuthNuxtConfig`](#convexauthnuxtconfig) |

#### Returns

| Name | Type | Description | Defined in |
| ------ | ------ | ------ | ------ |
| `refreshHandler` | `RequestHandler` | - | [src/runtime/convex-auth/nuxt/server.ts:273](https://github.com/qruto/nuxt-convex-module/blob/main/src/runtime/convex-auth/nuxt/server.ts#L273) |
| `signOutHandler` | `RequestHandler` | - | [src/runtime/convex-auth/nuxt/server.ts:274](https://github.com/qruto/nuxt-convex-module/blob/main/src/runtime/convex-auth/nuxt/server.ts#L274) |
| `convexProxyHandler` | `RequestHandler` | - | [src/runtime/convex-auth/nuxt/server.ts:275](https://github.com/qruto/nuxt-convex-module/blob/main/src/runtime/convex-auth/nuxt/server.ts#L275) |
| `isAuthenticatedFunctionName` | `string` | The name of the app's `isAuthenticated` query. The client subscribes to it on a page the server did not render, where no payload carries it. | [src/runtime/convex-auth/nuxt/server.ts:280](https://github.com/qruto/nuxt-convex-module/blob/main/src/runtime/convex-auth/nuxt/server.ts#L280) |
| `convexAuthNuxtProxy()` | (`event`) => `Promise`\<`void`\> | Refreshes the session up front, so the render and the server routes after it see a fresh token. The module runs it as server middleware on every request but the auth routes, which own their cookies. The app's own `server/middleware` files run before the module's, so one that reads the session awaits this first. A second call on the same request does nothing. | [src/runtime/convex-auth/nuxt/server.ts:281](https://github.com/qruto/nuxt-convex-module/blob/main/src/runtime/convex-auth/nuxt/server.ts#L281) |
| `convexAuthNuxtAccessToken()` | (`event`) => `Promise`\<`string` \| `null`\> | The current access token in server code, or null. Never triggers a refresh (the proxy does that); returns null for an expired token. The token is returned after only a local expiry check, not a signature check — that is safe because its only use is to authenticate a request to the Convex backend (e.g. `fetchQuery`), which verifies the signature itself. To decide *authentication state* server-side, use isAuthenticatedNuxt instead, which verifies against the backend. | [src/runtime/convex-auth/nuxt/server.ts:282](https://github.com/qruto/nuxt-convex-module/blob/main/src/runtime/convex-auth/nuxt/server.ts#L282) |
| `isAuthenticatedNuxt()` | (`event`) => `Promise`\<`boolean`\> | Whether the current request carries a valid, signed-in session. Verifies the cookie's access token against the backend (which checks its signature), so a forged cookie can't fake authentication. | [src/runtime/convex-auth/nuxt/server.ts:283](https://github.com/qruto/nuxt-convex-module/blob/main/src/runtime/convex-auth/nuxt/server.ts#L283) |
