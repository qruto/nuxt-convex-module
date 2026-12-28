/**
 * Drop every trailing `/`. Scanned character by character rather than with
 * `/\/+$/`: that pattern is unanchored at the start, so the engine retries from
 * every position and the cost is quadratic in the length of the slash run —
 * 6.5s on a 60,000-slash input against 0.04ms here (CodeQL js/polynomial-redos).
 *
 * @internal
 */
export function stripTrailingSlashes(value: string): string {
  let end = value.length
  while (end > 0 && value[end - 1] === '/') end--
  return value.slice(0, end)
}
