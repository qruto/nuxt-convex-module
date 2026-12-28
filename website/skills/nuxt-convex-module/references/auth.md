# Auth: Convex Auth, Better Auth, Clerk, Auth0

Each integration switches on when its package is in the app's `package.json`. There is no `modules` entry to add, and the next dev run picks it up. Use one provider at a time: Better Auth together with Convex Auth, Clerk or Auth0 gets a startup warning.

Every provider has two halves:

- **The Nuxt side**, which this module wires.
- **The Convex side**: functions and env vars on the deployment. That half is framework-independent, so Convex's guides for React apply unchanged. Convex's `convex-setup-auth` skill (`npx skills add convex/agent-skills`) covers it too.

Auth state is the same for every provider: `useConvexAuth()` → `isLoading`, `isAuthenticated`, and the `<Authenticated>`, `<Unauthenticated>`, `<AuthLoading>` and `<AuthRefreshing>` components. During SSR it reads as loading.

## Convex Auth

```bash
npm i @convex-dev/auth@^2.0.0
```

Users and sessions live in the Convex deployment. Sign-in by username and password, by email and password, with a magic link, with Google, Apple, GitHub or Discord, and with a passkey is ported. Pick one of two session modes.

**Cookie sessions, for an app that renders on the server.** Create `server/convex-auth.ts`; `nuxt dev` restarts by itself. That file is the whole setup: the module mounts `POST /api/_convex/auth/{signin,refresh,signout}`, refreshes the session before each render, and starts the client, so there is no provider to call and the composables work in every component.

```ts
// server/convex-auth.ts
import { api } from '#convex/api'

export default setupConvexAuthNuxt({
  refreshSession: api.auth.refreshSession,
  signOut: api.auth.signOut,
  isAuthenticated: api.auth.isAuthenticated,
  signIn: [api.auth.signInWithUsernamePassword, api.auth.signUpWithUsernamePassword],
})
```

`signIn` lists every function that can start a session; the sign-in route refuses the rest. `useAsyncQuery` renders signed-in data on the server with no extra code. In a server route, `import auth from '../convex-auth'`, then `await auth.isAuthenticatedNuxt(event)` and `await auth.convexAuthNuxtAccessToken(event)` for `fetchQuery(…, { token })`. In the app's own `server/middleware/` file, call `await auth.convexAuthNuxtProxy(event)` before either, because that file runs before the module refreshes the session. A route under an `swr`, `isr`, `cache` or `prerender` rule is stored for every visitor, so the server renders it signed out. During SSR the auth state reads as loading. To protect a page: `definePageMeta({ middleware: 'convex-auth' })`, which sends signed-out visitors to `/login?redirect=…` (`convex.convexAuth.loginPath` changes the path); on the login page navigate to `resolveAuthRedirect(route.query.redirect)`, and use `definePageMeta({ middleware: 'convex-auth-guest' })` to send signed-in visitors on. An optional `app/convex-auth.ts` default-exports `{ storage, ambientSignIns }` (type `ConvexAuthNuxtClientOptions`) for the browser side; it is imported on the server too.

**Browser storage, for a client-rendered app.** Do not create the server file. Call the provider once in `app.vue`, and the other composables in components below it. A component cannot read what it provides itself.

```vue
<script setup lang="ts">
import { api } from '~~/convex/_generated/api'

provideConvexAuth({
  api: {
    refreshSession: api.auth.refreshSession,
    signOut: api.auth.signOut,
    isAuthenticated: api.auth.isAuthenticated,
  },
})
</script>
```

- `useSignInWithUsernamePassword(api.auth)` → `{ signIn, pending }`, and `useSignUpWithUsernamePassword(api.auth)` → `{ signUp, pending }`. Both resolve to `{ status: 'complete' }` or `{ status: 'error', userError }` and never throw.
- Email and password: `useSignInWithEmailPassword`, `useSignUpWithEmailPassword` (sends the validation email, does not sign in), `useStartPasswordRecovery`, `useStartChangeEmail`, each returning its function and `pending`. On the page an emailed link opens: `useCompleteSignUpWithEmailPassword(api.auth, { emailCode })`, `useCompletePasswordRecovery(api.auth, { emailCode })` or `useCompleteChangeEmail(api.auth, { emailCode })`, each a ref of `{ status }`; `emailCode` is the link's `code` query parameter. A link works only in the browser that asked for it. Keep those pages out of the `convex-auth` middleware: the visitor has no session yet. With cookie sessions, add `signInWithEmailPassword`, `completeSignUpWithEmailPassword` and `completePasswordRecovery` to `signIn`.
- Magic link (`@convex-dev/auth` 2.1 or newer): `useSendEmailMagicLink(api.auth)` → `{ sendMagicLink, pending }`; `sendMagicLink({ email })` sends the link and resolves to `{ success: true }` or `{ success: false, userError }`, the same whether the address has an account or not. On the page the link opens: `useSignInWithEmailMagicLink(api.auth, { emailCode })`, a ref of `{ status }` that signs the visitor in and creates the account for a new address; keep that page out of the `convex-auth` middleware too. With cookie sessions, add `signInWithEmailMagicLink` to `signIn`.
- OAuth: `useSignInWithGoogle(api.auth)`, `useSignInWithApple(api.auth)`, `useSignInWithGithub(api.auth)` or `useSignInWithDiscord(api.auth)` (Discord: `@convex-dev/auth` 2.1 or newer) → `{ signIn }`; `signIn()` leaves for the provider and returns to the same page (`signIn({ redirectTo })` for another). `useOauth()` → `{ flowError }`, a ref with `error` `ACCESS_DENIED`, `EXPIRED`, `INVALID_FLOW` or `OTHER_ERROR` after a failed return, else `null`. Return to a page that is not behind the `convex-auth` middleware. With cookie sessions, add each `completeSignInWith…` function to `signIn`.
- Passkeys: `useSignInWithUsernamePasskey(api.auth)` → `{ signIn, pending, autofill }`. `signIn({ username })` signs in with a passkey, or creates the account when the username is free; a completed result carries `flow: 'signIn' | 'signUp'`. Give the username input `autocomplete="username webauthn"` and the browser also offers the visitor's passkeys in its suggestions. `autofill` holds the refs `available`, `status` and `lastError`. On a settings page, `useAddPasskey(api.auth)` → `{ addPasskey, pending }` and `useRemovePasskey(api.auth)` → `{ removePasskey, pending }`, each resolving to `{ success: true }` or `{ success: false, userError }`. With cookie sessions, add `finishSignInWithUsernamePasskey` and `finishSignUpWithUsernamePasskey` to `signIn`.
- `useAuthActions()` → `{ signOut, setSession }`. `useAuthToken()` → a ref of the access token, or `null`.

**Convex side** (`@convex-dev/auth` 2, which needs `convex` 1.48 or newer). Follow https://docs.convex.dev/auth/convex-auth: the component in `convex/convex.config.ts` and a `convex/auth.ts` that exports `refreshSession`, `signOut`, `isAuthenticated`, `signInWithUsernamePassword` and `signUpWithUsernamePassword`. Version 2 is a rewrite: instructions that mention `@auth/core` or `npx @convex-dev/auth` describe version 1 and do not apply.

## Better Auth

```bash
npm i @convex-dev/better-auth@~0.13.0 better-auth@~1.7.25
```

**What the module adds on its own:**

- a same-origin proxy at `/api/auth/**` to the Better Auth endpoints on the deployment's `.site` origin;
- a Better Auth client with `convexClient()`, available through `useBetterAuth()` → `{ user, session, isLoading, isAuthenticated, client }`. Sign-in and sign-out live on `client`, for example `client.signIn.email({ email, password })`. The client loads on first use, off the entry chunk: call it through `client` or `await loadAuthClient()`, and don't import `authClient` statically in a layout, which puts Better Auth back on every page. Read `$store`, `$fetch` or a plugin atom only on `await loadAuthClient()`: before the load `client` forwards calls, not values;
- the `convex-auth` route middleware: `definePageMeta({ middleware: 'convex-auth' })` sends signed-out visitors to `/login?redirect=…`;
- `resolveAuthRedirect(route.query.redirect)`, which returns a safe same-origin destination for after sign-in;
- `convexBetterAuthNuxt(event)` in server routes, for authenticated `fetchAuthQuery` / `fetchAuthMutation` / `fetchAuthAction` calls.

**Nuxt config.** Nothing is required. `NUXT_PUBLIC_CONVEX_SITE_URL` must reach a production build; in development the `CONVEX_SITE_URL` in `.env.local` is enough. Options live under `convex.betterAuth` (`authClient`, `loginPath`, `crossDomainCallbackRoute`).

**Convex side** (`@convex-dev/better-auth` 0.13). The files, as in the component's guide at https://labs.convex.dev/better-auth:

1. `convex/convex.config.ts`:

   ```ts
   import betterAuth from '@convex-dev/better-auth/convex.config'
   import { defineApp } from 'convex/server'

   const app = defineApp()
   app.use(betterAuth)
   export default app
   ```

2. `convex/auth.config.ts`:

   ```ts
   import type { AuthConfig } from 'convex/server'
   import { getAuthConfigProvider } from '@convex-dev/better-auth/auth-config'

   export default { providers: [getAuthConfigProvider()] } satisfies AuthConfig
   ```

3. `convex/auth.ts`: `export const authComponent = createClient<DataModel>(components.betterAuth)` (from `@convex-dev/better-auth`), and a `createAuth(ctx)` that returns `betterAuth({ baseURL: process.env.SITE_URL, database: authComponent.adapter(ctx), emailAndPassword: { enabled: true }, plugins: [convex({ authConfig })] })`. `convex` comes from `@convex-dev/better-auth/plugins`, `betterAuth` from `better-auth`. Export a user query too: `export const { getAuthUser } = authComponent.clientApi()`.
4. `convex/http.ts`: `authComponent.registerRoutes(http, createAuth)` on an `httpRouter()`.
5. Env vars on the deployment. A new `BETTER_AUTH_SECRET` invalidates every existing session, so the block below sets it only when the deployment has none. It checks with `npx convex env list --names-only`, which prints names and no values, and stops if that check fails. Never run `npx convex env get BETTER_AUTH_SECRET`: it prints the secret.

   ```bash
   app_url=http://localhost:3000   # replace with the URL `nuxt dev` prints for this app
   if names="$(npx convex env list --names-only)"; then
     printf '%s\n' "$names" | grep -Fxq BETTER_AUTH_SECRET
     case $? in
       0) ;;   # already set: keep it
       1) secret="$(openssl rand -base64 32)" && npx convex env set BETTER_AUTH_SECRET "$secret" ;;
       *) false ;;   # grep itself failed: change nothing
     esac && npx convex env set SITE_URL "$app_url" \
       || echo "Setting the env vars failed; check the output above before going on." >&2
   else
     echo "Could not list the deployment's env vars; nothing was set." >&2
   fi
   ```

   Set `app_url` to the app's real dev URL first: Better Auth uses `SITE_URL` as its base URL. Production needs both too, with `--prod` and its own secret, which the user sets up or approves (see the approval rule in SKILL.md).

**Pages.** For the protected-page pattern (a login page that uses `resolveAuthRedirect`, plus the middleware), see https://nuxt-convex-module.dev/raw/recipes/protected-page.md. For the full reference, see https://nuxt-convex-module.dev/raw/components/better-auth.md.

## Clerk

```bash
npm i @clerk/vue
```

1. Register Clerk's Vue plugin as Clerk documents. With `@clerk/nuxt` instead, auto-detection stays off: set `convex: { clerk: true }` in `nuxt.config.ts`.
2. Call `provideConvexWithClerk()` in `app.vue`, above anything that reads Convex data. The component form is `<ConvexProviderWithClerk>`.
3. Convex side: the Clerk JWT template and the Clerk entry in `convex/auth.config.ts`, as in https://docs.convex.dev/auth/clerk.
4. Under `nuxt-security`, add Clerk's origins to `connect-src`.

Full reference: https://nuxt-convex-module.dev/raw/components/clerk.md.

## Auth0

```bash
npm i @auth0/auth0-vue
```

1. Register Auth0's Vue plugin as Auth0 documents.
2. Call `provideConvexWithAuth0()` in `app.vue`. The component form is `<ConvexProviderWithAuth0>`.
3. Convex side: the Auth0 entry in `convex/auth.config.ts`, as in https://docs.convex.dev/auth/auth0.
4. Under `nuxt-security`, add the Auth0 tenant to `connect-src`.

Full reference: https://nuxt-convex-module.dev/raw/components/auth0.md.

After any Convex-side change, run `npx convex dev --once` (or keep the `dev` script running) so the deployment and `convex/_generated/` pick it up.

## WorkOS AuthKit

There is no adapter: WorkOS has no Vue SDK. Create `@workos-inc/authkit-js`'s client in a client-only plugin, then call `provideConvexWithAuth({ client: useConvex()!, useAuth: () => ({ isLoading, isAuthenticated, fetchAccessToken }) })` in `app.vue`, with `fetchAccessToken` returning `authkit.getAccessToken()` or `null` on error. The full code: https://nuxt-convex-module.dev/raw/recipes/workos-authkit.md
