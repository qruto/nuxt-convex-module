// The publishable-package gate, defined once. `ci`'s pack job and `release`'s
// build job both run this against the tarball they just produced, so a release
// artifact can never skip a check a pull request was failed for.
//
// Resolves the tarball itself rather than letting the shell expand
// `nuxt-convex-module-*.tgz`: `*.tgz` is gitignored, so a stale local pack
// leaves a second file and the glob would silently hand two arguments to
// publint.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { step } from './lib/step.mjs'

const root = process.cwd()
const tarballs = readdirSync(root).filter(f => /^nuxt-convex-module-.*\.tgz$/.test(f))

if (tarballs.length === 0) {
  console.error('check:tarball: no nuxt-convex-module-*.tgz here — run `pnpm pack` first.')
  process.exit(1)
}
if (tarballs.length > 1) {
  console.error(`check:tarball: ${tarballs.length} tarballs present (${tarballs.join(', ')}).`)
  console.error('Delete the stale ones — the checks below must run against exactly one artifact.')
  process.exit(1)
}

const tarball = join(root, tarballs[0])
console.log(`check:tarball: ${tarballs[0]}\n`)

const run = (label, file, args) => step(label, file, args, { cwd: root })

// Manifest and exports shape.
run('Package shape (publint)', 'pnpm', ['exec', 'publint', 'run', tarball])

// Type resolution across every export subpath. internal-resolution-error is
// ignored because `#convex/auth-client` in the Better Auth runtime types is a
// Nuxt alias for the app's own auth client, resolved at app build time —
// unresolvable outside a Nuxt app by design.
run('Type resolution (arethetypeswrong)', 'pnpm', [
  'exec',
  'attw',
  tarball,
  '--profile',
  'esm-only',
  '--ignore-rules',
  'internal-resolution-error',
])

// That rule covers every specifier, so the same report is read again for the
// ones that are not a `#` alias. An import that does not resolve in a shipped
// declaration silently becomes `any` in the app. `node10` is skipped, as
// `esm-only` does.
//
// `.` is a known exception under `node16`: the two passkey declarations carry an
// `import(".")` that TypeScript wrote. It resolves under `bundler`, which Nuxt
// and Vite apps use.
const report = JSON.parse(execFileSync(
  'pnpm',
  ['exec', 'attw', tarball, '--profile', 'esm-only', '--ignore-rules', 'internal-resolution-error', '--format', 'json'],
  { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
))
const unresolved = report.analysis.problems.filter(({ kind, resolutionOption, moduleSpecifier }) =>
  kind === 'InternalResolutionError'
  && resolutionOption !== 'node10'
  && !moduleSpecifier.startsWith('#')
  && !(resolutionOption === 'node16' && moduleSpecifier === '.'))
if (unresolved.length > 0) {
  for (const { fileName, moduleSpecifier, resolutionOption } of unresolved) {
    console.error(`  ✗ ${fileName} imports "${moduleSpecifier}", which does not resolve (${resolutionOption})`)
  }
  process.exit(1)
}

// Contents. `pnpm pack` runs prepack, and `dev:prepare` before it symlinks
// dist/runtime at src/runtime — so a build that silently did not happen would
// ship TypeScript sources instead of declarations.
console.log('── Tarball contents ───────────────────────────')
const files = execFileSync('tar', ['-tzf', tarball], { encoding: 'utf8' })
  .split('\n')
  .filter(Boolean)

const problems = []

const sources = files.filter(f => f.endsWith('.ts') && !f.endsWith('.d.ts'))
if (sources.length > 0) {
  problems.push(`ships ${sources.length} TypeScript source file(s), e.g. ${sources[0]} — dist/runtime is probably still the dev:prepare symlink into src/`)
}

const maps = files.filter(f => f.endsWith('.map'))
if (maps.length > 0) {
  problems.push(`ships ${maps.length} sourcemap(s), e.g. ${maps[0]}`)
}

// Without the built DevTools client the module silently proxies every
// consumer's panel to localhost:3630. Matched without the hashed directory
// segment, which is not part of the contract.
const devtools = files.filter(f => f.includes('/dist/devtools-client/') && f.includes('/_nuxt/'))
if (devtools.length === 0) {
  problems.push('dist/devtools-client carries no built assets — the DevTools panel would proxy to localhost:3630 for every consumer')
}

if (problems.length > 0) {
  for (const p of problems) console.error(`  ✗ ${p}`)
  process.exit(1)
}

console.log(`  ✓ ${files.length} entries · no sources, no sourcemaps · devtools-client built (${devtools.length} assets)\n`)

// ── Optional peers must not leak across subpaths ───────────────────────────
//
// An optional peer is optional because most people do not install it. If a
// subpath that does not need one can still reach it, every consumer without that
// package gets ERR_MODULE_NOT_FOUND at runtime.
//
// Nothing else here would see that: publint reads the manifest, attw resolves
// types, and the smoke install has the whole tree present so every import
// resolves. Only the shipped code answers the question.
//
// It walks the code rather than probing a real install: no network, the same
// answer every time, and it sees a specifier behind a dynamic import that a
// probe would only reach by running that code path.
console.log('── Optional peer isolation ────────────────────')

const manifest = JSON.parse(
  execFileSync('tar', ['-xzOf', tarball, 'package/package.json'], { encoding: 'utf8' }),
)

const optionalPeers = new Set(
  Object.entries(manifest.peerDependenciesMeta ?? {})
    .filter(([, meta]) => meta?.optional)
    .map(([name]) => name),
)

// Which optional peers each subpath may reach. A subpath named after a provider
// may import that provider; nothing else may import anything. Listed one by one
// rather than pattern-matched, so a new subpath fails here until someone writes
// down what it is allowed to use.
const allowed = {
  '.': [],
  './client': [],
  './vue': [],
  './server': [],
  './app': [],
  // Resets the Better Auth integration's state, so it may reach what that entry reaches.
  './testing': ['better-auth', '@convex-dev/better-auth'],
  './better-auth/client': ['better-auth', '@convex-dev/better-auth'],
  './better-auth/vue': ['better-auth', '@convex-dev/better-auth'],
  './better-auth/server': ['better-auth', '@convex-dev/better-auth'],
  './polar/client': ['@convex-dev/polar', '@polar-sh/checkout'],
  './polar/vue': ['@convex-dev/polar', '@polar-sh/checkout'],
  './rate-limiter/client': ['@convex-dev/rate-limiter'],
  './presence/client': [],
  // The component imports the package's own stylesheet.
  './presence/facepile': ['@convex-dev/presence'],
  './r2/client': ['@convex-dev/r2'],
  './persistent-text-streaming/client': ['@convex-dev/persistent-text-streaming'],
  './convex-helpers/client': ['convex-helpers'],
  './convex-helpers/cache': ['convex-helpers'],
  './convex-helpers/sessions': ['convex-helpers'],
  './convex-auth/client': ['@convex-dev/auth'],
  './convex-auth/vue': ['@convex-dev/auth'],
  './convex-auth/methods/username-password': ['@convex-dev/auth'],
  './convex-auth/methods/username-passkey': ['@convex-dev/auth', '@simplewebauthn/browser'],
  './convex-auth/methods/username-passkey/custom': ['@convex-dev/auth'],
  './convex-auth/methods/email-password': ['@convex-dev/auth'],
  './convex-auth/methods/email-magic-link': ['@convex-dev/auth'],
  './convex-auth/methods/oauth': ['@convex-dev/auth'],
  './convex-auth/methods/google': ['@convex-dev/auth'],
  './convex-auth/methods/apple': ['@convex-dev/auth'],
  './convex-auth/methods/github': ['@convex-dev/auth'],
  './convex-auth/methods/discord': ['@convex-dev/auth'],
  './convex-auth/server': ['@convex-dev/auth'],
  './clerk/client': ['@clerk/vue'],
  './clerk/vue': ['@clerk/vue'],
  './auth0/client': ['@auth0/auth0-vue'],
  './auth0/vue': ['@auth0/auth0-vue'],
}

const extracted = mkdtempSync(join(tmpdir(), 'nuxt-convex-subpaths-'))
try {
  execFileSync('tar', ['-xzf', tarball, '-C', extracted], { stdio: 'inherit' })
  const pkgRoot = join(extracted, 'package')

  // `from '…'`, `import '…'`, `import('…')`, `export … from '…'`.
  const SPECIFIER = /(?:\bexport\s*\*\s*from|\bfrom|\bimport\s*\(|\bimport)\s*['"]([^'"]+)['"]/g

  // Block comments are stripped first. mkdist keeps JSDoc in the emitted `.js`,
  // and several barrels carry usage examples — `import … from
  // 'nuxt-convex-module/clerk/client'` among them. Without this, a doc comment
  // naming an optional peer is reported as a leak that no code performs.
  const CODE_ONLY = /\/\*[\s\S]*?\*\//g

  /**
   * The package a specifier names, or null when it names none: a relative path,
   * a Node builtin, or a `#` alias the consumer resolves.
   */
  const packageName = (specifier) => {
    if (specifier.startsWith('.') || specifier.startsWith('node:') || specifier.startsWith('#')) {
      return null
    }
    // Scoped names keep two segments, plain names keep one.
    const parts = specifier.split('/')
    return specifier.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0]
  }

  /**
   * Where a relative specifier might land. The emitted ESM carries explicit
   * extensions, but a hand-written import can take any of these shapes, and
   * trying all of them is cheaper than resolving properly.
   */
  const candidates = (file, specifier) => {
    const target = resolve(dirname(file), specifier)
    return [
      target,
      `${target}.js`,
      `${target}.mjs`,
      join(target, 'index.js'),
      join(target, 'index.mjs'),
    ]
  }

  /**
   * The file a self-referencing specifier points at — `nuxt-convex-module/vue`
   * to `./dist/runtime/vue/index.js` — or null when the specifier names some
   * other package.
   */
  const ownSubpath = (specifier) => {
    if (specifier !== manifest.name && !specifier.startsWith(`${manifest.name}/`)) return null
    const key = specifier === manifest.name ? '.' : `.${specifier.slice(manifest.name.length)}`
    const entry = (manifest.exports ?? {})[key]
    if (!entry) return null
    return typeof entry === 'string' ? entry : entry.import ?? null
  }

  /** A subpath whose entry is missing is publint's finding, not this one. */
  const readOrNull = (file) => {
    try {
      return readFileSync(file, 'utf8')
    }
    catch {
      return null
    }
  }

  /** Every bare package name reachable from `entry` through relative imports. */
  const reachable = (entry) => {
    const seen = new Set()
    const bare = new Set()
    const queue = [entry]

    while (queue.length > 0) {
      const file = queue.pop()
      if (seen.has(file)) continue
      seen.add(file)

      const code = readOrNull(file)
      if (code === null) continue

      for (const [, specifier] of code.replace(CODE_ONLY, '').matchAll(SPECIFIER)) {
        // A subpath of this package is not a peer, it is more of this package.
        // Resolve it through the manifest and keep walking. Otherwise a barrel
        // that re-exports through the published name would end the walk early
        // and report a pass it never earned.
        const own = ownSubpath(specifier)
        if (own) {
          queue.push(join(pkgRoot, own))
          continue
        }
        const name = packageName(specifier)
        if (name) bare.add(name)
        else if (specifier.startsWith('.')) queue.push(...candidates(file, specifier))
      }
    }
    return bare
  }

  const leaks = []
  for (const [subpath, entry] of Object.entries(manifest.exports ?? {})) {
    if (subpath === './package.json') continue

    const permitted = allowed[subpath]
    if (!permitted) {
      leaks.push(`${subpath} has no declared optional-peer contract — add it to \`allowed\` in scripts/check-tarball.mjs`)
      continue
    }

    const target = typeof entry === 'string' ? entry : entry.import
    if (!target) continue

    for (const name of reachable(join(pkgRoot, target))) {
      if (optionalPeers.has(name) && !permitted.includes(name)) {
        leaks.push(`${subpath} reaches optional peer "${name}" — a consumer without it gets ERR_MODULE_NOT_FOUND`)
      }
    }
  }

  if (leaks.length > 0) {
    for (const leak of leaks) console.error(`  ✗ ${leak}`)
    process.exit(1)
  }

  const subpaths = Object.keys(allowed).length
  console.log(`  ✓ ${subpaths} subpaths · ${optionalPeers.size} optional peers, none reachable outside its own\n`)

  // ── Size ──────────────────────────────────────────
  //
  // Every install downloads all of it, so it has a ceiling: a little above
  // what the DevTools 4 panel measured (554 KB, 102 files; 0.11.0 was 454 KB).
  // That move added the Vite DevTools RPC client (63 KB, loaded only when the
  // panel runs as a dock) and the v4 UI kit's icon loader with DOMPurify. What
  // grows quietly here is the DevTools panel (a router or duplicate HTML pages
  // coming back) and a declaration that spells out a dependency's types instead
  // of naming them. Raise the ceiling in the change that explains the growth.
  // 0.13.0 measured 575 KB. The upload queue's `prepare` / `after` / `retry`
  // (+4 KB, most of it the JSDoc mkdist keeps) and the `/testing` entry and
  // `function-name` (+6 KB, four files) took main to 584.7 KB in 110 files.
  // The lazy Better Auth client adds its loader, the no-session flag, the
  // registration transform and the Nitro hook that varies a late-cacheable
  // no-session response on `Cookie` (+20 KB, six files: `auth-client-loader`,
  // `shared-render`, `no-session-vary`, each `.js` and `.d.ts`): 604.4 KB in
  // 116 files, so the ceiling moves to 615 KB / 116 files. Reloading the page
  // when a deploy removed the client's chunk adds its client plugin (+2 KB,
  // two files): 606.7 KB in 118 files, so the ceiling moves to 118 files.
  // The Convex Auth client adds its provider, the username and password
  // composables and the copy of upstream's OAuth client with the types it
  // imports (+32 KB, 20 files, about half of it that copy's JSDoc): 646.9 KB in
  // 138 files, so the ceiling moves to 655 KB / 138 files. The copy goes when
  // upstream exports the client (PARITY.md D-20).
  // Its cookie sessions add the server setup, the plugin, the two handlers the
  // module mounts, their route prefix and the alias stand-in (+16 KB, 12
  // files): 662.8 KB in 150 files, so the ceiling moves to 670 KB / 150 files.
  // Its `convex-auth` route middleware adds two files (+4 KB): 666.9 KB in
  // 152 files, so the ceiling moves to 152 files.
  // Its email and password composables add one file and its types (+24 KB,
  // most of it the JSDoc and the result types): 690.8 KB in 154 files, so the
  // ceiling moves to 700 KB / 154 files.
  // Its OAuth composables add the shared entry, one per provider (upstream
  // ships Google, Apple and GitHub as sibling files) and the helper they read
  // the setup through (+12 KB, 10 files): 703.1 KB in 164 files, so the
  // ceiling moves to 715 KB / 164 files.
  // Its passkey composables add five files, the five upstream files they
  // run on (the browser ceremonies and the flows, copied as the OAuth client
  // is) and the five type files beside those (+62 KB, 30 files, two thirds of
  // it type declarations and their JSDoc): 765.7 KB in 194 files, so the
  // ceiling moves to 780 KB / 194 files.
  // The rate limiter's composable adds one file and its types (+6 KB): 772.1 KB
  // in 196 files, so the ceiling moves to 196 files.
  // Presence adds the composable, the single-flight helper it uses and
  // `<FacePile>` (+15 KB, 6 files): 787.5 KB in 202 files, so the ceiling moves to
  // 795 KB / 202 files.
  // R2's upload composable and the helper it copies add 4 files (+3.4 KB):
  // 791.0 KB in 206 files, so the ceiling moves to 206 files.
  // The text-streaming composable adds one file and its types (+6.9 KB):
  // 797.9 KB in 208 files, so the ceiling moves to 805 KB / 208 files.
  // convex-helpers adds its three entries: sessions, the query cache with its
  // provider, the status query and the shared paginated query (+55 KB, 12 files,
  // half of it the session types and JSDoc): 853.3 KB in 220 files, so the
  // ceiling moves to 860 KB / 220 files. Convex Auth's `app/convex-auth.ts`
  // options, the `convex-auth-guest` middleware and the router-aware URL
  // cleanup add four runtime files (+6 KB, 8 files): 859.2 KB in 228 files,
  // so the ceiling moves to 870 KB / 230 files. The `#convex/client-class`
  // alias's two targets add 4 files (+1.4 KB, with the cache and session
  // changes +4.9 KB): 864.1 KB in 232 files, so the ceiling moves to 875 KB /
  // 235 files. Convex Auth 2.1's magic-link and Discord composables add two
  // runtime files (+10.4 KB, 4 files): 874.6 KB in 236 files, so the ceiling
  // moves to 885 KB / 240 files. The private-response guard, the one-time-token
  // plugin and five small helpers shared by the composables add seven runtime
  // files (+19.4 KB with the fixes around them, 14 files): 885.2 KB in 248
  // files, so the ceiling moves to 895 KB / 250 files.
  console.log('── Size ───────────────────────────────────────')
  const MAX_BYTES = 895_000
  const MAX_FILES = 250
  let bytes = 0
  let count = 0
  for (const entry of readdirSync(pkgRoot, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue
    bytes += statSync(join(entry.parentPath, entry.name)).size
    count++
  }
  if (bytes > MAX_BYTES || count > MAX_FILES) {
    console.error(`  ✗ ${bytes} bytes in ${count} files — over the ${MAX_BYTES}-byte / ${MAX_FILES}-file ceiling`)
    process.exit(1)
  }
  console.log(`  ✓ ${(bytes / 1000).toFixed(1)} kB in ${count} files (ceiling ${MAX_BYTES / 1000} kB / ${MAX_FILES} files)\n`)

  // ── DevTools panel icons ──────────────────────────
  //
  // UnoCSS writes an icon's CSS rule only when it can load the icon set, and
  // gives no error when it can't: 0.10.0 shipped a panel with every icon
  // blank. The panel's own stylesheet has to carry them.
  console.log('── DevTools panel icons ───────────────────────')
  const assets = join(pkgRoot, 'dist', 'devtools-client', '_nuxt')
  const panelCss = readdirSync(assets).filter(f => f.endsWith('.css')).map(f => readFileSync(join(assets, f), 'utf8')).join('')
  if (!/\.carbon-plug\b/.test(panelCss)) {
    console.error('  ✗ the panel stylesheet has no icon rules — @iconify-json/carbon did not load when it was built')
    process.exit(1)
  }
  console.log('  ✓ icon rules present\n')
}
finally {
  rmSync(extracted, { recursive: true, force: true })
}

console.log('check:tarball: all good')
