// PARITY: D-20. Not a copy. Upstream does not export its file of this name, so
// the types the copied files import from it are read off the public
// `AuthClientConfig`.
import type { AuthClientConfig } from '@convex-dev/auth/browser'

type AmbientSignIns = NonNullable<AuthClientConfig['ambientSignIns']>

type UpstreamAmbientSignInClient = AmbientSignIns['signIns'][number]

// An interface, where an alias would do: a declaration that infers this type
// (the `ambientSignIns` prop of `<ConvexAuthProvider>`) names it from here.
// Through an alias it would reach upstream's own file, which the package does
// not export (TS2883).
export interface AmbientSignInClient extends UpstreamAmbientSignInClient {}
export type AuthSignInApi = AmbientSignIns['signInApi']
export type AmbientSignInContext = Parameters<AmbientSignInClient['setup']>[0]
