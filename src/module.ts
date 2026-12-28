import { defineNuxtModule, addPlugin, addImports, addServerHandler, addServerImports, addRouteMiddleware, addComponent, addTypeTemplate, addNitroPlugin, createResolver, hasNuxtModule, useLogger, extendRouteRules, type Resolver } from '@nuxt/kit'
import { existsSync } from 'node:fs'
import { isAbsolute, join, relative, resolve } from 'node:path'
import { detectAgent } from 'std-env'
import type { ModuleDependencies, Nuxt } from '@nuxt/schema'
import { hasGeneratedApi, resolveFunctionsDir } from './functions-dir'
import { clientDependencies, createDependencyLocator, deploymentEnv, deploymentWarnings, emptyUrlWarnings, formatStartupSummary, runningUrl, integrationWarnings, isDeclaredDependency, isPackageInstalled, resolveDeploymentUrls, resolveIntegrationState, validateModuleOptions, type IntegrationFlags } from './options'
import { getConvexAliases } from './aliases'
import { keepAuthClientOffPrefetch, registerAuthClientOnEvaluation } from './auth-client-registration'
import { watchConvexCodegen } from './codegen-watch'
import { setupDevScript } from './dev-script'
import { APP_COMPONENTS, APP_IMPORTS, SERVER_IMPORTS, isExcluded, registeredAs, type AutoImports, type ExcludedNames, type Integration, type Registration, type RegistrationPolicy } from './registry'
import { convexTypeFallbackContents } from './templates'
import { CONVEX_AUTH_ROUTE } from './runtime/convex-auth/nuxt/route'

/** Scoped, silenceable build-time logger (consola) for this module. */
const logger = useLogger('nuxt-convex-module')

/**
 * Configuration for the opt-in Better Auth integration.
 *
 * @public
 */
export interface BetterAuthModuleOptions {
  /**
   * Path (relative to the Nuxt `rootDir`, or absolute) to a module that exports
   * your configured Better Auth client as `authClient` — and, ideally, its type
   * as `AuthClient`. Mirrors `convex/react`'s "you own the `authClient`" model:
   * include whatever client plugins you need, e.g. `emailOTPClient()`,
   * `passkeyClient()`, or `crossDomainClient()` from
   * `@convex-dev/better-auth/client/plugins` for cross-domain auth. Defaults to
   * a minimal bundled client carrying only `convexClient()` — the one plugin
   * the integration itself requires.
   *
   * @example './app/convex-auth-client'
   */
  authClient?: string
  /**
   * Route the same-origin proxy to Better Auth is mounted at. Defaults to
   * `/api/auth`, Better Auth's own default `basePath`; moving it needs an
   * `authClient` created with the same `basePath`.
   */
  authRoute?: string
  /**
   * Restrict cross-domain one-time-token (`?ott=`) sign-in completion to one
   * app route, e.g. `'/auth/callback'`. Only meaningful when your auth client
   * installs `crossDomainClient()`. By default a token completes sign-in on
   * whatever page receives it, since the protocol cannot bind it to the
   * browser that started the flow. With this set, tokens are exchanged only
   * on the given route and scrubbed everywhere else; point every sign-in
   * `callbackURL` at it. Off by default, mirroring upstream
   * `ConvexBetterAuthProvider`.
   */
  crossDomainCallbackRoute?: string
  /**
   * Route the `convex-auth` middleware sends unauthenticated visitors to (and never
   * redirects away from, to avoid a self-redirect loop). The original
   * destination is appended as a `?redirect=` query so the login page can
   * return the visitor after sign-in. Defaults to `/login`.
   */
  loginPath?: string
}

/**
 * Options for the Convex Auth integration, under `convex.convexAuth`.
 *
 * @public
 */
export interface ConvexAuthModuleOptions {
  /**
   * Where the `convex-auth` route middleware sends unauthenticated visitors.
   * @default '/login'
   */
  loginPath?: string
}

/**
 * Options for the `convex-helpers` integration, under `convex.convexHelpers`.
 *
 * @public
 */
export interface ConvexHelpersModuleOptions {
  /**
   * Construct the app's Convex client as a `ConvexVueSessionClient`, the
   * counterpart of passing `ConvexReactSessionClient` to `<ConvexProvider>`:
   * its `sessionQuery`, `sessionMutation` and `sessionAction` add the session
   * ID outside components, and `provideSession` keeps the two IDs in step.
   * @default false
   */
  sessionClient?: boolean
}

/**
 * Options for the `convex` key in `nuxt.config`. Every key is optional: the
 * URLs default to the environment, and each integration auto-enables from
 * your `package.json`.
 *
 * @public
 */
export interface ModuleOptions {
  /**
   * Convex deployment URL. Defaults to `NUXT_PUBLIC_CONVEX_URL`, then to the
   * unprefixed `CONVEX_URL` that `npx convex dev` writes.
   */
  url?: string
  /**
   * Convex `.site` URL. Defaults to `NUXT_PUBLIC_CONVEX_SITE_URL`, then to the
   * unprefixed `CONVEX_SITE_URL` that `npx convex dev` writes.
   */
  siteUrl?: string
  /**
   * Convex Auth client (`provideConvexAuth`, `useAuthActions`, the sign-in
   * composables). Auto-enabled when `@convex-dev/auth` is a dependency of your
   * app; set `false` to force it off, `true` to require it, or a
   * {@link ConvexAuthModuleOptions} object to configure it.
   */
  convexAuth?: boolean | ConvexAuthModuleOptions
  /**
   * Better Auth integration. Auto-enabled when `@convex-dev/better-auth` is a
   * dependency of your app; set `false` to force it off, `true` to require it
   * (a package a layer or workspace root provides counts then), or a
   * {@link BetterAuthModuleOptions} object to point at a custom auth client.
   */
  betterAuth?: boolean | BetterAuthModuleOptions
  /**
   * Polar billing components. Auto-enabled when `@convex-dev/polar` is a
   * dependency of your app; set `false` to force it off (or `true` to require it).
   */
  polar?: boolean
  /**
   * Clerk auth adapter (`provideConvexWithClerk` / `<ConvexProviderWithClerk>`).
   * Auto-enabled when `@clerk/vue` is a dependency of your app; set `false` to force it off.
   */
  clerk?: boolean
  /**
   * Auth0 auth adapter (`provideConvexWithAuth0` / `<ConvexProviderWithAuth0>`).
   * Auto-enabled when `@auth0/auth0-vue` is a dependency of your app; set `false` to force it off.
   */
  auth0?: boolean
  /**
   * Rate limiter composable (`useRateLimit`), a port of
   * `@convex-dev/rate-limiter/react`. Auto-enabled when
   * `@convex-dev/rate-limiter` is a dependency of your app; set `false` to force it off.
   */
  rateLimiter?: boolean
  /**
   * Presence composable and component (`usePresence`, `<FacePile>`), ports of
   * `@convex-dev/presence/react` and `/facepile`. Auto-enabled when
   * `@convex-dev/presence` is a dependency of your app; set `false` to force it off.
   */
  presence?: boolean
  /**
   * R2 upload composable (`useUploadFile`), a port of `@convex-dev/r2/vue` on
   * the module's own client. Auto-enabled when `@convex-dev/r2` is a dependency
   * of your app; set `false` to force it off.
   */
  r2?: boolean
  /**
   * Text streaming composable (`useStream`), a port of
   * `@convex-dev/persistent-text-streaming`'s. Auto-enabled when
   * `@convex-dev/persistent-text-streaming` is a dependency of your app; set
   * `false` to force it off.
   */
  persistentTextStreaming?: boolean
  /**
   * Sessions and the query cache of `convex-helpers` (`provideSession`,
   * `useSessionQuery`, `provideConvexQueryCache`, …), ports of its React
   * entries. Auto-enabled when `convex-helpers` is a dependency of your app;
   * set `false` to force it off, or an object to configure it.
   */
  convexHelpers?: boolean | ConvexHelpersModuleOptions
  /**
   * Convex-aware security headers through [`nuxt-security`](https://nuxt-security.vercel.app).
   * Auto-enabled when `nuxt-security` is a dependency of your app (or listed in
   * `modules`) — the module registers it as a module dependency and extends its
   * Content Security Policy with your deployment's origins at runtime. Set
   * `false` to leave nuxt-security's CSP alone, or `true` to require the
   * package. Disabling nuxt-security itself (`security: false` in
   * `nuxt.config`) turns this off too.
   */
  security?: boolean
  /**
   * Which names are auto-imported. `true` registers every composable, component
   * and Nitro helper under its upstream name (`useQuery`, `<Authenticated>`,
   * `fetchQuery`) and, where one exists, its prefixed twin (`useConvexQuery`).
   * `'prefixed'` registers every one of them with `Convex` in its name, as the
   * Nuxt module author guide asks (`useConvexQuery`, `<ConvexAuthenticated>`,
   * `fetchConvexQuery`, `useConvexBetterAuth`, …), so a bare name never
   * collides with another module's; the upstream names stay importable from
   * the subpath exports. `false` auto-imports nothing.
   */
  autoImports?: AutoImports
  /**
   * Names to leave unregistered, matched against the name the app would see
   * (after `prefixed` renames it): app auto-imports, Nitro auto-imports,
   * components and the `convex-auth` route middleware. A string matches one
   * name exactly, a `RegExp` every name it matches. Everything stays
   * importable from the subpath exports. Meant for a module that builds on
   * this one and registers names of its own for the same things.
   *
   * @example
   * ```ts
   * convex: { exclude: [/^useConvex/, 'ConvexImage', 'convex-auth'] }
   * ```
   */
  exclude?: ExcludedNames
  /**
   * Convex panel in Nuxt DevTools (dev only): connection state, live query
   * subscriptions, auth state, and client logs. Enabled by default whenever
   * Nuxt DevTools is; set `false` to disable just the Convex tab.
   */
  devtools?: boolean
  /**
   * Run Convex beside Nuxt with one command. On the first `nuxt dev` (or
   * `nuxt prepare`) in an app whose `dev` script is still the plain
   * `nuxt dev`, the module rewrites it to `convex dev --start "nuxt dev"`:
   * the Convex CLI starts the dev deployment, writes its URL to `.env.local`
   * and starts Nuxt next to it, and the module reads that file in
   * development — no `.env` needed for local development. A `dev` script you
   * have already changed, or one that runs `convex dev` somewhere, is left
   * alone. Set `false` to never touch `package.json`.
   */
  devScript?: boolean
}

declare module '@nuxt/schema' {
  interface PublicRuntimeConfig {
    convex: {
      url: string
      siteUrl: string
      crossDomainCallbackRoute: string
      loginPath: string
      authRoute: string
      /** Whether the browser may hold the Better Auth client back (PARITY D-18): only where the registration transform runs, on Vite. */
      deferAuthClient: boolean
    }
  }
}

export default defineNuxtModule<ModuleOptions>({
  meta: {
    name: 'nuxt-convex-module',
    configKey: 'convex',
    // Surfaced by Nuxt DevTools and the nuxt/modules registry.
    docs: 'https://nuxt-convex-module.dev',
    // The server code is written against `nuxt/server`, which ships in 4.6.
    compatibility: {
      nuxt: '>=4.6.0',
    },
  },
  defaults: {
    autoImports: true,
    devtools: true,
    devScript: true,
  },
  // nuxt-security is optional. When the app has it installed (and hasn't
  // switched it off), declare it as a module dependency so Nuxt's core loader
  // registers it — deduping if it's already in `modules`, hoisting its types —
  // with no extra entry on the consumer's side. The Convex-aware CSP is applied
  // at runtime (see `registerSecurity`), so module order is irrelevant. Nothing
  // is declared otherwise: kit fails the build resolving an absent package.
  moduleDependencies: (nuxt): ModuleDependencies => (
    resolveSecurityState(nuxt, readSecurityOption(nuxt)).enabled
      ? { 'nuxt-security': nuxt.options.dev ? { defaults: DEV_SECURITY_DEFAULTS } : {} }
      : {}
  ),
  async setup(options, nuxt) {
    const resolver = createResolver(import.meta.url)

    // The built runtime imports `#convex/*` aliases (e.g. the Better Auth
    // runtime resolves the app's auth client via `#convex/auth-client`).
    // Aliases only apply to files the bundler transforms — an externalized
    // node_modules .js import would hit Node's resolver and fail — so the
    // runtime must always be transpiled.
    nuxt.options.build.transpile.push(resolver.resolve('./runtime'))

    // Transpiled, the runtime is an importer inside node_modules, and Nuxt
    // 4.6's production SSR build rewrites such an importer's `convex/browser`
    // into a file path. Nitro then inlines the Convex client and emits its
    // `../index.js` import relative to the wrong directory: the built server
    // fails every request with ERR_MODULE_NOT_FOUND. Nuxt leaves a deduped
    // package as a plain import, and one copy of `convex` per app is what
    // the client needs anyway.
    nuxt.options.vite.resolve ??= {}
    nuxt.options.vite.resolve.dedupe = [...(nuxt.options.vite.resolve.dedupe ?? []), 'convex']

    const { url, siteUrl, running, loginPathOption } = applyRuntimeConfig(nuxt, options)

    const betterAuthOptions = readBetterAuthOptions(options)
    const diagnostics = validateModuleOptions({
      url,
      siteUrl,
      authRoute: betterAuthOptions.authRoute || '/api/auth',
      loginPath: nuxt.options.runtimeConfig.public.convex.loginPath,
      loginPathOption,
      authClient: betterAuthOptions.authClient,
      rootDir: nuxt.options.rootDir,
    })
    for (const message of diagnostics.errors) logger.error(message)
    for (const message of diagnostics.warnings) logger.warn(message)
    nuxt.options.runtimeConfig.public.convex.loginPath = diagnostics.loginPath
    // Read by `convexBetterAuthNuxt` for the deployment's token endpoint, which sits
    // under the same route the proxy serves.
    nuxt.options.runtimeConfig.public.convex.authRoute = diagnostics.authRoute
    // PARITY: D-18
    // The client is held back only where a static import of it is seen
    // (`registerAuthClientOnEvaluation`, a Vite transform). On webpack or
    // rspack it loads at startup, as it did before.
    nuxt.options.runtimeConfig.public.convex.deferAuthClient = nuxt.options.builder === '@nuxt/vite-builder'

    // Order matters: alias resolution is first-match-wins and `#convex` is a
    // prefix of `#convex/auth-client`, so the auth-client alias must be
    // registered BEFORE the functions-dir catch-all or it resolves to
    // `<functionsDir>/auth-client` (which doesn't exist).
    registerAuthClientAlias(resolver, nuxt, options)
    registerAuthServerAlias(resolver, nuxt)
    registerClientClassAlias(resolver, nuxt, options)
    // PARITY: D-18
    keepAuthClientOffPrefetch(nuxt)
    registerAuthClientOnEvaluation(resolver, nuxt)
    registerConvexAliases(nuxt)

    registerConvexTypeFallback(nuxt)
    const policy: RegistrationPolicy = { autoImports: options.autoImports ?? true, exclude: options.exclude ?? [] }
    registerVueComposables(resolver, policy)
    registerAuthComponents(resolver, policy)
    const integrations = registerIntegrations(resolver, nuxt, options, policy, diagnostics.authRoute)
    watchConvexCodegen(nuxt)

    if (nuxt.options.dev && options.devtools !== false && isDevtoolsUiEnabled(nuxt)) {
      // Lazy import keeps the DevTools wiring out of production module evaluation.
      const { setupDevtools } = await import('./devtools/index')
      setupDevtools(resolver, nuxt, {
        url,
        siteUrl,
        rootDir: nuxt.options.rootDir,
        functionsDir: resolveFunctionsDir(nuxt.options.rootDir),
        integrations,
      })
      // Appended so it runs after whichever plugin provides the Convex client.
      addPlugin({ src: resolver.resolve('./runtime/devtools/plugin.client'), mode: 'client' }, { append: true })
    }

    if (nuxt.options.dev && !nuxt.options._prepare) {
      logger.info(formatStartupSummary(running, resolveFunctionsDir(nuxt.options.rootDir), integrations))
    }

    // Onboarding, not build: only a dev server or `nuxt prepare` (which
    // `nuxi module add` runs right after installing) may touch package.json.
    if (options.devScript !== false && (nuxt.options.dev || nuxt.options._prepare)) {
      const result = setupDevScript(nuxt.options.rootDir)
      if (result.changed) {
        logger.info(`Set \`scripts.dev\` to \`${result.to}\` — one command now runs Convex beside Nuxt, no .env needed locally. Set \`convex.devScript: false\` to keep your own script.`)
        hintAgent()
      }
    }
  },
})

let agentHinted = false

/**
 * After a setup notice, and only when an AI coding agent runs Nuxt (std-env
 * reads Claude Code's, Codex's, Cursor's, Gemini CLI's… environment, or
 * `AI_AGENT`): the commands that work without a terminal to answer prompts.
 * `npx convex dev` asks to log in and never exits; an agent needs the
 * one-shot local form. Once per process.
 */
function hintAgent(): void {
  if (agentHinted || !detectAgent().name) return
  agentHinted = true
  logger.info('An AI agent is running Nuxt. `CONVEX_AGENT_MODE=anonymous npx convex dev --once` sets up a local Convex deployment with no prompts and no account, writes .env.local and the codegen, then exits. For the setup steps and this module\'s API: `npx skills add https://nuxt-convex-module.dev --skill nuxt-convex-module -y`.')
}

/** Whether the Nuxt DevTools UI itself is enabled for this app. */
function isDevtoolsUiEnabled(nuxt: Nuxt): boolean {
  const devtools = nuxt.options.devtools as boolean | { enabled?: boolean } | undefined
  return typeof devtools === 'boolean' ? devtools : devtools?.enabled !== false
}

/**
 * The integrations that add only auto-imports and components, each with the
 * package whose presence turns it on: the Clerk and Auth0 adapters (ports of
 * `convex/react-clerk` and `convex/react-auth0`), Polar's billing components,
 * and the components' own React entries.
 */
const PLAIN_INTEGRATIONS = [
  ['clerk', '@clerk/vue'],
  ['auth0', '@auth0/auth0-vue'],
  ['polar', '@convex-dev/polar'],
  ['rateLimiter', '@convex-dev/rate-limiter'],
  ['presence', '@convex-dev/presence'],
  ['r2', '@convex-dev/r2'],
  ['persistentTextStreaming', '@convex-dev/persistent-text-streaming'],
  ['convexHelpers', 'convex-helpers'],
] as const

/**
 * Enable the opt-in integrations, auto-detected when their package is a
 * dependency of the app and resolvable (the explicit option wins when set). Mirrors how `@convex-dev/better-auth` and
 * `@convex-dev/polar` are separate upstream packages — here they light up
 * automatically so the consumer keeps a single `modules` entry.
 */
function registerIntegrations(resolver: Resolver, nuxt: Nuxt, options: ModuleOptions, policy: RegistrationPolicy, authRoute: string): IntegrationFlags {
  type Key = keyof IntegrationFlags & keyof ModuleOptions
  const report = (key: Key, pkg: string, state: ReturnType<typeof resolveIntegrationState>): boolean => {
    if (state.missingPackage) {
      logger.error(`\`convex.${key}\` is enabled but \`${pkg}\` is not installed. Run \`npm install ${pkg}\` or remove the option.`)
    }
    return state.enabled
  }
  const rootDir = nuxt.options.rootDir
  const resolve = (key: Key, pkg: string): boolean =>
    report(key, pkg, resolveIntegrationState(options[key], isPackageInstalled(pkg, rootDir), isDeclaredDependency(pkg, rootDir)))

  const betterAuth = resolve('betterAuth', '@convex-dev/better-auth')
  if (betterAuth) {
    // Better Auth's client/SSR plugins create *and* provide the Convex client
    // (alongside session hydration), so it owns client provisioning here.
    registerBetterAuth(resolver, authRoute, policy, nuxt.options.experimental)
  }
  else {
    // No auth integration manages the client — provide a base one so the data
    // composables and the Clerk / Auth0 adapters can resolve it via useConvex().
    registerBaseConvexClient(resolver)
  }

  const convexAuth = resolve('convexAuth', '@convex-dev/auth')
  if (convexAuth) {
    // Cookie sessions need the base client plugin, which Better Auth replaces.
    registerConvexAuth(resolver, policy, betterAuth ? undefined : findConvexAuthServer(nuxt), betterAuth)
  }

  // The rest only add auto-imports and components.
  const plain = Object.fromEntries(PLAIN_INTEGRATIONS.map(([key, pkg]) => {
    const enabled = resolve(key, pkg)
    if (enabled) {
      registerIntegrationImports(resolver, key, policy)
      registerComponents(resolver, key, policy)
    }
    return [key, enabled]
  })) as Record<(typeof PLAIN_INTEGRATIONS)[number][0], boolean>

  const security = report('security', 'nuxt-security', resolveSecurityState(nuxt, options.security))
  if (security) {
    registerSecurity(resolver)
  }

  const flags = { convexAuth, betterAuth, ...plain, security }
  // The runtime's own imports resolve from this module's folder, so the
  // warnings ask whether a package is there or at the root. Vite resolves the
  // include list from the root alone, so that list asks how to reach it.
  for (const message of integrationWarnings(flags, pkg => isPackageInstalled(pkg, rootDir))) logger.warn(message)
  if (nuxt.options.dev) {
    nuxt.options.vite.optimizeDeps ??= {}
    nuxt.options.vite.optimizeDeps.include = [
      ...(nuxt.options.vite.optimizeDeps.include ?? []),
      ...clientDependencies(flags, createDependencyLocator(rootDir)),
    ]
  }
  return flags
}

/**
 * What `nuxt dev` turns off in nuxt-security, under the app's own options.
 * Every reload and DevTools probe counts against the limiter, whose 429s read
 * as page failures, and on a plain-http dev port Safari obeys the other two
 * for localhost, so every asset goes to https:// and fails.
 */
const DEV_SECURITY_DEFAULTS = {
  rateLimiter: false,
  headers: {
    contentSecurityPolicy: { 'upgrade-insecure-requests': false },
    strictTransportSecurity: false,
  },
} as const

/** The raw `convex.security` option — read before module options are resolved. */
function readSecurityOption(nuxt: Nuxt): boolean | undefined {
  const opts = nuxt.options as unknown as { convex?: ModuleOptions }
  return opts.convex?.security
}

/**
 * Whether the nuxt-security integration is on: the `convex.security` tri-state
 * against the package being installed — resolvable from the app, or already
 * registered in `modules` (a layer may bring it) — and never when the app
 * disabled nuxt-security itself (`security: false`), since Nuxt then skips its
 * setup and there is no CSP to extend. Shared by `moduleDependencies` (which
 * declares the package) and `registerIntegrations` (which reports on it).
 */
function resolveSecurityState(nuxt: Nuxt, explicit: boolean | undefined): ReturnType<typeof resolveIntegrationState> {
  const opts = nuxt.options as unknown as Record<string, unknown>
  if (opts.security === false) return { enabled: false, missingPackage: false }
  const registered = hasNuxtModule('nuxt-security', nuxt)
  const installed = registered || isPackageInstalled('nuxt-security', nuxt.options.rootDir)
  // Listing it in `modules` is as much a declaration as naming it in package.json.
  const declared = registered || isDeclaredDependency('nuxt-security', nuxt.options.rootDir)
  return resolveIntegrationState(explicit, installed, declared)
}

/**
 * Tighten nuxt-security's Content Security Policy for Convex — `connect-src`
 * (production only), `img-src`, and `media-src` extended with the deployment
 * origins. Done at runtime by a Nitro plugin (`runtime/nuxt/security`) hooked
 * into `nuxt-security:routeRules`, which fires after nuxt-security has merged
 * its global config and every route rule: the origins land on top of whatever
 * the app configured regardless of module order, and the URL is read from
 * runtime config rather than fixed at build time.
 */
function registerSecurity(resolver: Resolver): void {
  // A Nitro plugin, since `nuxt/server` has no plugin API. It imports only
  // `nuxt/server`, so one file serves both Nitro majors.
  const plugin = resolver.resolve('./runtime/nuxt/security')
  addNitroPlugin({ nitro2: plugin, nitro3: plugin })
}

/**
 * `convex.betterAuth` when it is an object. `authRoute` moved under it in
 * 0.12: the old key fails loudly rather than leave the proxy where the app's
 * client no longer calls.
 */
function readBetterAuthOptions(options: ModuleOptions): BetterAuthModuleOptions {
  if ('authRoute' in options) logger.error('`convex.authRoute` moved to `convex.betterAuth.authRoute`.')
  return typeof options.betterAuth === 'object' ? options.betterAuth : {}
}

/**
 * Resolve the Convex deployment URL from module options or environment, and
 * publish `convex.url` / `convex.siteUrl` into Nuxt's runtime config.
 */
function applyRuntimeConfig(nuxt: Nuxt, options: ModuleOptions): { url: string, siteUrl: string, running: string, loginPathOption: string } {
  const env = deploymentEnv(nuxt.options.rootDir, process.env, nuxt.options.dev)
  const resolved = resolveDeploymentUrls(options, env)
  const url = nuxt.options._prepare ? '' : resolved.url

  if (nuxt.options.dev && url) {
    for (const message of deploymentWarnings(options, env)) logger.warn(message)
  }

  if (url) emptyUrlWarnings(process.env).forEach(message => logger.warn(message))

  if (!url && !nuxt.options._prepare) {
    logger.warn(
      'No Convex deployment URL configured. Set NUXT_PUBLIC_CONVEX_URL or `convex.url` in nuxt.config, '
      + 'or run `npx convex dev`: it writes CONVEX_URL to .env.local, which the module reads in development.',
    )
    hintAgent()
  }

  const siteUrl = resolved.siteUrl

  // Published even when empty so NUXT_PUBLIC_CONVEX_CROSS_DOMAIN_CALLBACK_ROUTE
  // can override it; path normalization happens at the consumption site
  // (`consumeCrossDomainOneTimeToken`), which plain-Vue callers reach directly.
  const crossDomainCallbackRoute
    = (typeof options.betterAuth === 'object' && options.betterAuth.crossDomainCallbackRoute) || ''

  // One middleware name, one login path: whichever integration owns it.
  const [loginPath, loginPathOption] = typeof options.betterAuth === 'object' && options.betterAuth.loginPath
    ? [options.betterAuth.loginPath, 'convex.betterAuth.loginPath']
    : [(typeof options.convexAuth === 'object' && options.convexAuth.loginPath) || '/login', 'convex.convexAuth.loginPath']

  // Publish the resolved convex url/siteUrl while preserving any sibling keys a
  // user already set, instead of overwriting the whole `convex` object.
  //
  // Kit's `updateRuntimeConfig()` performs the same merge, but then also pushes
  // the change into the live Nitro instance — which does not exist yet during
  // module setup. That `useNitro()` call reports `NUXT_B8003` to the console
  // before throwing, and kit swallows only the throw, so every build/dev run
  // printed the warning. `nuxt.options.runtimeConfig` is portal-linked to
  // `nitro.runtimeConfig` (see Nuxt's `createPortalProperties`), so writing here
  // reaches Nitro all the same.
  const runtimeConfig = nuxt.options.runtimeConfig
  runtimeConfig.public.convex = {
    ...runtimeConfig.public.convex,
    url,
    siteUrl,
    crossDomainCallbackRoute,
    loginPath,
  }

  return { url, siteUrl, running: url && runningUrl(options, env), loginPathOption }
}

/**
 * Register the Convex import aliases for both Vite (`options.alias`) and Nitro
 * (`nitro.alias`). Iterates {@link getConvexAliases} in declaration order to
 * preserve the specific-before-general ordering the alias resolvers depend on.
 */
function registerConvexAliases(nuxt: Nuxt): void {
  const aliases = getConvexAliases(nuxt.options.rootDir)

  nuxt.options.nitro ||= {}
  nuxt.options.nitro.alias ||= {}

  for (const [alias, target] of Object.entries(aliases)) {
    nuxt.options.alias[alias] = target
    nuxt.options.nitro.alias[alias] = target
  }
}

/**
 * Register the `#convex/auth-client` alias used by the Better Auth runtime
 * (`use-better-auth`, `auth-boundary`, `cross-domain`) to resolve the app's Better Auth
 * client. This is the Vue/Nuxt analog of `convex/react` taking the `authClient`
 * as a prop: point `convex.betterAuth.authClient` at your own client module to
 * choose your plugins (e.g. add `crossDomainClient()` for cross-domain auth),
 * otherwise it resolves to the bundled default client.
 *
 * Registered unconditionally (not gated on the integration being enabled) so the
 * library's own type-check always resolves the alias, and on both Vite
 * (`options.alias`) and Nitro (`nitro.alias`).
 */
function registerAuthClientAlias(resolver: Resolver, nuxt: Nuxt, options: ModuleOptions): void {
  const custom = typeof options.betterAuth === 'object' ? options.betterAuth.authClient : undefined
  const target = custom
    ? (isAbsolute(custom) ? custom : join(nuxt.options.rootDir, custom))
    : resolver.resolve('./runtime/better-auth/vue/client')

  nuxt.options.nitro ||= {}
  nuxt.options.nitro.alias ||= {}
  nuxt.options.alias['#convex/auth-client'] = target
  nuxt.options.nitro.alias['#convex/auth-client'] = target
}

/** The candidate paths of a `convex-auth` file in `dir`. */
const convexAuthFiles = (dir: string) =>
  ['.ts', '.mts', '.js', '.mjs'].map(extension => join(dir, 'convex-auth') + extension)

/** The app's `server/convex-auth` file, which switches Convex Auth's cookie sessions on. */
function findConvexAuthServer(nuxt: Nuxt): string | undefined {
  return convexAuthFiles(nuxt.options.serverDir).find(file => existsSync(file))
}

/** The app's optional `app/convex-auth` file: the client options of the cookie sessions. */
function findConvexAuthApp(nuxt: Nuxt): string | undefined {
  return convexAuthFiles(nuxt.options.srcDir).find(file => existsSync(file))
}

/**
 * Restart `nuxt dev` when either `convex-auth` file is created or deleted:
 * whether cookie sessions are on, and what the two aliases name, is decided
 * at setup. Edits to an existing file reload without a restart. Nuxt does the
 * same for `app.vue`.
 */
function restartOnConvexAuthFiles(nuxt: Nuxt): void {
  if (!nuxt.options.dev) return
  const files = new Set([...convexAuthFiles(nuxt.options.serverDir), ...convexAuthFiles(nuxt.options.srcDir)])
  nuxt.hook('builder:watch', async (event, relativePath) => {
    if (event !== 'add' && event !== 'unlink') return
    const file = resolve(nuxt.options.srcDir, relativePath)
    if (!files.has(file)) return
    logger.info(`\`${relative(nuxt.options.rootDir, file)}\` ${event === 'add' ? 'created' : 'removed'}, restarting`)
    await nuxt.callHook('restart')
  })
}

/**
 * Register the `#convex/auth-server` alias the Convex Auth server handlers
 * import the app's `setupConvexAuthNuxt()` result through. Registered
 * unconditionally, like `#convex/auth-client`, and before the functions-dir
 * catch-all for the same reason. Without the app's file it names a stand-in
 * no handler reads.
 */
function registerAuthServerAlias(resolver: Resolver, nuxt: Nuxt): void {
  const target = findConvexAuthServer(nuxt) ?? resolver.resolve('./runtime/convex-auth/nuxt/no-server')

  nuxt.options.nitro ||= {}
  nuxt.options.nitro.alias ||= {}
  nuxt.options.alias['#convex/auth-server'] = target
  nuxt.options.nitro.alias['#convex/auth-server'] = target
  // The client side of the same: the cookie-session plugin's options, or a
  // stand-in with none. App code only, so no Nitro alias.
  nuxt.options.alias['#convex/auth-app'] = findConvexAuthApp(nuxt) ?? resolver.resolve('./runtime/convex-auth/nuxt/no-app')
  restartOnConvexAuthFiles(nuxt)
}

/**
 * Register the `#convex/client-class` alias the plugins construct the app's
 * Convex client from: `ConvexVueClient`, or `convex-helpers`'
 * `ConvexVueSessionClient` with `convex.convexHelpers.sessionClient`.
 * Registered unconditionally, before the functions-dir catch-all.
 */
function registerClientClassAlias(resolver: Resolver, nuxt: Nuxt, options: ModuleOptions): void {
  const sessionClient = typeof options.convexHelpers === 'object' && options.convexHelpers.sessionClient === true
  nuxt.options.alias['#convex/client-class'] = sessionClient
    ? resolver.resolve('./runtime/convex-helpers/vue/session-client')
    : resolver.resolve('./runtime/vue/client-class')
}

/**
 * Register the fs-guarded fallback type template (app + nitro contexts, since
 * server routes import `#convex/api` too): `any`-typed placeholders until
 * `convex dev` emits the generated `api`. `dependsOn` re-renders it when a
 * `_generated/api` file changes (the directory is watched by
 * {@link watchConvexCodegen}) and on no other save. That re-render is also
 * when the one-shot onboarding notice confirms codegen.
 */
function registerConvexTypeFallback(nuxt: Nuxt): void {
  const functionsDir = resolveFunctionsDir(nuxt.options.rootDir)
  // One-shot onboarding notice: point at `npx convex dev` while codegen is
  // absent, and confirm (once) when the watcher re-renders with it present.
  let notifiedMissing = false
  addTypeTemplate({
    filename: 'types/nuxt-convex-module-api-fallback.d.ts',
    getContents: () => {
      const generated = hasGeneratedApi(nuxt.options.rootDir, functionsDir)
      if (!generated && nuxt.options.dev && !nuxt.options._prepare && !notifiedMissing) {
        notifiedMissing = true
        logger.info(`Convex codegen not found in \`${functionsDir}/_generated\` — run \`npx convex dev\`. \`#convex/api\` is typed \`any\` until it exists.`)
        hintAgent()
      }
      if (generated && notifiedMissing) {
        notifiedMissing = false
        logger.success('Convex codegen detected — `#convex/api` is typed from it.')
      }
      return convexTypeFallbackContents(generated, functionsDir)
    },
    dependsOn: change => change.path.replace(/\\/g, '/').includes('_generated/api'),
  }, { nuxt: true, nitro: true })
}

/**
 * Expose the core composables (`useQuery`, `useMutation`, `useAction`,
 * pagination, file storage, generic auth state, preloaded-query helpers, ...)
 * as Nuxt auto-imports, and the core Nitro helpers (`fetchQuery`, …) as server
 * auto-imports. Auth-provider composables (Better Auth) and billing (Polar) are
 * registered by their auto-enabled integrations below. The lists are data in
 * `src/registry.ts`, where the docs gate reads them too.
 */
function registerVueComposables(resolver: Resolver, policy: RegistrationPolicy): void {
  registerIntegrationImports(resolver, 'core', policy)
}

/**
 * Auto-register the low-level Convex auth helper components so users can drop
 * `<Authenticated>`, `<Unauthenticated>`, `<AuthLoading>`, and
 * `<AuthRefreshing>` straight into templates — mirroring the React
 * integration's exports.
 */
function registerAuthComponents(resolver: Resolver, policy: RegistrationPolicy): void {
  registerComponents(resolver, 'core', policy)
}

/**
 * `addImports` + `addServerImports` for everything an integration registers that the policy keeps.
 * `registered` names what another integration has already added, to leave out here.
 */
function registerIntegrationImports(resolver: Resolver, integration: Integration, policy: RegistrationPolicy, registered: Registration[] = []): void {
  const kept = (entries: Registration[]) => entries.filter(entry => !registered.some(other => other.name === entry.name)).flatMap((entry) => {
    const as = registeredAs(entry.name, policy, entries.map(e => e.name))
    return as ? [{ ...entry, as, from: resolver.resolve(`./${entry.from}`) }] : []
  })
  const app = kept(APP_IMPORTS[integration])
  const server = kept(SERVER_IMPORTS[integration])
  if (app.length > 0) addImports(app)
  if (server.length > 0) addServerImports(server)
}

/** `addComponent` for everything an integration registers that the policy keeps, under the name it keeps it as. */
function registerComponents(resolver: Resolver, integration: Integration, policy: RegistrationPolicy): void {
  const entries = APP_COMPONENTS[integration]
  for (const { name, from } of entries) {
    const as = registeredAs(name, policy, entries.map(e => e.name))
    if (as) addComponent({ name: as, filePath: resolver.resolve(`./${from}`), export: name })
  }
}

/**
 * nuxt-security rules for the Better Auth proxy route, merged over the app's
 * global security config (a route rule wins, and the app can override these in
 * turn through its own `routeRules`). Applied whether or not the nuxt-security
 * integration is on: without nuxt-security installed the key is inert, and
 * `convex.security: false` opts out of *our* CSP additions, not out of the
 * module's own route working correctly.
 *
 * - `xssValidator: false` — mandatory, not a preference. The validator
 *   HTML-escapes the JSON request body and rejects the request with `400` if
 *   anything changed, so a password or display name containing `<` or `>`
 *   never reaches Better Auth. Escaping is meaningless here regardless: these
 *   are opaque credentials forwarded to an auth server, never HTML this app
 *   renders.
 * - `allowedMethodsRestricter` — Better Auth serves GET and POST only (plus
 *   HEAD/OPTIONS for Nitro and CORS preflight); anything else is a probe.
 */
// Typed through kit's own signature rather than importing from nuxt-security:
// the augmentation that puts `security` on a route rule comes from the package
// when it is installed, and this module must still compile when it is not.
type SecurityRouteRules = NonNullable<Parameters<typeof extendRouteRules>[1]['security']>

// PARITY: A-14
const AUTH_PROXY_SECURITY_RULES: SecurityRouteRules = {
  xssValidator: false,
  allowedMethodsRestricter: { methods: ['GET', 'HEAD', 'POST', 'OPTIONS'] },
}

// PARITY: A-22
/** Keep responses that carry a visitor's token or session cookies out of shared caches. */
function registerPrivateResponses(resolver: Resolver): void {
  // It imports nothing from Nitro, so one file serves both majors.
  const plugin = resolver.resolve('./runtime/nuxt/private-response')
  addNitroPlugin({ nitro2: plugin, nitro3: plugin })
}

/**
 * Wire the Better Auth integration (a Vue/Nuxt port of `@convex-dev/better-auth`'s
 * `react` + `nextjs` integration): the client/SSR auth plugins, the
 * `${authRoute}/**` same-origin proxy, the opt-in `convex-auth` route middleware, the
 * `useBetterAuth` / `usePreloadedAuthQuery` composables, and the `convexBetterAuthNuxt(event)`
 * server helper.
 */
function registerBetterAuth(
  resolver: Resolver,
  authRoute: string,
  policy: RegistrationPolicy,
  experimental: Pick<Nuxt['options']['experimental'], 'appManifest' | 'emitRouteChunkError'>,
): void {
  addPlugin(resolver.resolve('./runtime/better-auth/vue/plugin.client'))
  addPlugin(resolver.resolve('./runtime/better-auth/nuxt/one-time-token.client'))
  addPlugin(resolver.resolve('./runtime/better-auth/vue/plugin.server'))
  // PARITY: D-19
  // A client chunk a deploy removed reloads the page, as Nuxt's `automatic`
  // chunk-error mode does for a route's chunk. `automatic-immediate` reloads
  // on any chunk error already; `manual` and `false` leave it to the app; and
  // without the app manifest there is no build id to tell a deploy by.
  // Added last, so it runs first: `addPlugin` prepends, and the client plugin
  // above may load the client at startup (a `?ott=` token).
  if (experimental.emitRouteChunkError === 'automatic' && experimental.appManifest) {
    addPlugin(resolver.resolve('./runtime/better-auth/nuxt/chunk-reload.client'))
  }
  // PARITY: D-18
  // A no-session payload that ends up cacheable after it rendered varies on
  // `Cookie`. It imports nothing from Nitro, so one file serves both majors.
  const noSessionVary = resolver.resolve('./runtime/better-auth/nuxt/no-session-vary')
  addNitroPlugin({ nitro2: noSessionVary, nitro3: noSessionVary })
  registerPrivateResponses(resolver)

  registerIntegrationImports(resolver, 'betterAuth', policy)
  registerComponents(resolver, 'betterAuth', policy)

  addServerHandler({
    route: `${authRoute}/**`,
    handler: { nuxt: resolver.resolve('./runtime/better-auth/nuxt/proxy') },
  })
  // The proxy forwards live session/token traffic — never cache it, and keep it
  // out of any prerender pass. The `security` rules harden the same route under
  // nuxt-security (and are inert without it); see {@link AUTH_PROXY_SECURITY_RULES}.
  extendRouteRules(`${authRoute}/**`, {
    cache: false,
    isr: false,
    prerender: false,
    security: AUTH_PROXY_SECURITY_RULES,
  })
  if (!isExcluded('convex-auth', policy.exclude)) {
    addRouteMiddleware({
      name: 'convex-auth',
      path: resolver.resolve('./runtime/better-auth/nuxt/middleware'),
      global: false,
    })
  }
}

/**
 * Provide a plain Convex client app-wide (server + client) when no auth
 * integration is managing it. Mirrors the client-provisioning half of Better
 * Auth's plugins so the data layer works on its own — see `runtime/vue/plugin`.
 */
function registerBaseConvexClient(resolver: Resolver): void {
  addPlugin(resolver.resolve('./runtime/vue/plugin'))
}

/**
 * Wire the Convex Auth client (a Vue/Nuxt port of `@convex-dev/auth/react`):
 * `provideConvexAuth`, the `<ConvexAuthProvider>` drop-in component and the
 * sign-in composables. The provider feeds the generic `provideConvexWithAuth`.
 */
function registerConvexAuth(resolver: Resolver, policy: RegistrationPolicy, server: string | undefined, betterAuth: boolean): void {
  // Both integrations register `resolveAuthRedirect`, from one file.
  registerIntegrationImports(resolver, 'convexAuth', policy, betterAuth ? APP_IMPORTS.betterAuth : [])
  registerComponents(resolver, 'convexAuth', policy)

  // Cookie sessions, a port of `@convex-dev/auth/ssr/nextjs`, switch on with
  // the app's `server/convex-auth` file: the three auth routes upstream has
  // an app mount by hand, its `proxy.ts` as server middleware, and a plugin in
  // place of its provider.
  if (server === undefined) return
  addServerHandler({
    route: `${CONVEX_AUTH_ROUTE}/:action`,
    method: 'post',
    handler: { nuxt: resolver.resolve('./runtime/convex-auth/nuxt/handler') },
  })
  addServerHandler({
    middleware: true,
    handler: { nuxt: resolver.resolve('./runtime/convex-auth/nuxt/proxy') },
  })
  registerPrivateResponses(resolver)
  // The routes carry live session traffic: never cache it, and keep it out of
  // any prerender pass. The `security` rules are the Better Auth proxy's, for
  // the same reasons; see {@link AUTH_PROXY_SECURITY_RULES}.
  extendRouteRules(`${CONVEX_AUTH_ROUTE}/**`, {
    cache: false,
    isr: false,
    prerender: false,
    security: { xssValidator: false },
  })
  // Appended: it reads the client the base plugin provides.
  addPlugin(resolver.resolve('./runtime/convex-auth/nuxt/plugin'), { append: true })
  if (!isExcluded('convex-auth', policy.exclude)) {
    addRouteMiddleware({
      name: 'convex-auth',
      path: resolver.resolve('./runtime/convex-auth/nuxt/middleware'),
      global: false,
    })
  }
  if (!isExcluded('convex-auth-guest', policy.exclude)) {
    addRouteMiddleware({
      name: 'convex-auth-guest',
      path: resolver.resolve('./runtime/convex-auth/nuxt/guest-middleware'),
      global: false,
    })
  }
}
