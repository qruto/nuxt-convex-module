/** A JWT's claims, or `undefined` for a token this can't read. @internal */
export function readTokenClaims(token: string): { sub?: string, sessionId?: unknown } | undefined {
  try {
    const payload = token.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/')
    return JSON.parse(atob(payload)) ?? undefined
  }
  catch {
    return undefined
  }
}
