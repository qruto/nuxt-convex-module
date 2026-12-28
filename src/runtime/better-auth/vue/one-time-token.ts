// PARITY: A-13
/** A `?ott=` taken out of the URL before the router read it, and the page it arrived on. */
let taken: { token: string, url: URL } | undefined

/** `url` without its one-time token, and the token. */
function withoutToken(href: string): { token: string, url: URL } | undefined {
  const url = new URL(href)
  const token = url.searchParams.get('ott')
  if (!token) return undefined
  url.searchParams.delete('ott')
  return { token, url }
}

/**
 * Take a one-time token out of the address bar and out of `path`, the URL the
 * server rendered, before the app's router reads either: its first navigation
 * writes the URL it read back into the history. Returns the cleaned path.
 *
 * @internal
 */
export function takeOneTimeToken(path: string | undefined): string | undefined {
  const found = withoutToken(window.location.href)
  if (found) {
    taken = found
    window.history.replaceState(window.history.state, '', found.url)
  }
  const cleaned = path === undefined ? undefined : withoutToken(window.location.origin + path)
  return cleaned ? cleaned.url.pathname + cleaned.url.search + cleaned.url.hash : path
}

/** Whether a one-time token waits to be exchanged. @internal */
export function hasOneTimeToken(): boolean {
  return taken !== undefined || new URL(window.location.href).searchParams.has('ott')
}

/** The waiting token, once: the one taken earlier, or the address bar's. @internal */
export function consumeOneTimeToken(): { token: string, url: URL } | undefined {
  if (!taken) takeOneTimeToken(undefined)
  const found = taken
  taken = undefined
  return found
}
