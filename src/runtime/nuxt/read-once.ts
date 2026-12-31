// PARITY: A-23
// One server read per query and render, for the SSR-fetching composables.

const renders = new WeakMap<object, Map<string, Promise<unknown>>>()

/**
 * What the server already read for `key` during this render, or `read()`.
 * `render` is the Nuxt app, which on the server lives for one request, so
 * nothing outlives the request or reaches another visitor's. A read that
 * failed is forgotten, and the next caller asks again.
 *
 * @internal
 */
export function readOnce<T>(render: object, key: string, read: () => Promise<T>): Promise<T> {
  let reads = renders.get(render)
  if (!reads) renders.set(render, reads = new Map())
  const known = reads.get(key) as Promise<T> | undefined
  if (known) return known
  const started = read()
  reads.set(key, started)
  started.catch(() => reads.delete(key))
  return started
}
