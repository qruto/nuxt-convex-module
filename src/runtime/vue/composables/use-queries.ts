import type { Value } from 'convex/values'
import { onScopeDispose, shallowRef, toValue, watchEffect, type MaybeRefOrGetter, type ShallowRef } from 'vue'
import { useConvexOrThrow } from '../client'
import { plainArgs } from '../query-values'
import { QueriesObserver, type CreateWatch, type SubscribeToPaginatedQueryOptions } from '../queries-observer'
import type { QueryJournal } from 'convex/browser'
import type { FunctionReference, FunctionReference_future } from 'convex/server'

/**
 * Load a variable number of reactive Convex queries.
 *
 * `useQueries` is similar to {@link useQuery} but it allows
 * loading multiple queries which can be useful for loading a dynamic number
 * of queries without violating the rules of composables.
 *
 * This composable accepts an object whose keys are identifiers for each query and the
 * values are objects of
 * `{ query: FunctionReference | FunctionReference_future, args: Record<string, Value> }`.
 * The `query` is a reference to the Convex query function to load, and the
 * `args` are the arguments to that function.
 *
 * The composable returns an object that maps each identifier to the result of the query,
 * `undefined` if the query is still loading, or an instance of `Error` if the query
 * threw an exception.
 *
 * For example if you loaded a query like:
 * ```typescript
 * const results = useQueries({
 *   messagesInGeneral: {
 *     query: "listMessages",
 *     args: { channel: "#general" }
 *   }
 * });
 * ```
 * then the result would look like:
 * ```typescript
 * {
 *   messagesInGeneral: [{
 *     channel: "#general",
 *     body: "hello"
 *     _id: ...,
 *     _creationTime: ...
 *   }]
 * }
 * ```
 *
 * This composable returns a reactive result that updates
 * whenever any of the query results change.
 *
 * Throws an error if no Convex client has been provided (see {@link useConvex}).
 *
 * @param queries - An object mapping identifiers to objects of
 * `{query: string, args: Record<string, Value> }` describing which query
 * functions to fetch. Reactive (ref/computed/getter) or plain.
 * @returns A shallow ref of an object with the same keys as the input. The
 * values are the result of the query function, `undefined` if it's still
 * loading, or an `Error` if it threw an exception.
 *
 * @public
 */
export function useQueries(
  queries: MaybeRefOrGetter<RequestForQueriesCompat>,
): ShallowRef<Record<string, any | undefined | Error>> {
  // Error message includes `useQuery` because this composable is called by
  // `useQuery` more often than it's called directly.
  const convex = useConvexOrThrow('useQuery')
  // Upstream memoizes `createWatch` on the client identity; a composable runs
  // once with one client, so a plain closure suffices.
  const createWatch = (
    query: FunctionReference<'query'> | FunctionReference_future<'query'>,
    args: Record<string, Value>,
    {
      journal,
      paginationOptions,
    }: {
      journal?: QueryJournal
      paginationOptions?: SubscribeToPaginatedQueryOptions
    },
  ) => {
    if (paginationOptions) {
      return convex.watchPaginatedQuery(query, args, paginationOptions)
    }
    else {
      return convex.watchQuery(query, args, journal ? { journal } : {})
    }
  }
  return useQueriesHelper(queries, createWatch)
}

/**
 * Internal version of `useQueries` that is exported for testing.
 */
export function useQueriesHelper(
  queries: MaybeRefOrGetter<RequestForQueriesCompat>,
  createWatch: CreateWatch,
): ShallowRef<Record<string, any | undefined | Error>> {
  const observer = new QueriesObserver(createWatch)
  const results = shallowRef<Record<string, any | undefined | Error>>({})

  // Upstream reconciles per render (`useState` observer, `useSubscription`
  // resubscribe when the `queries` identity changes). A composable runs once,
  // so a single watchEffect re-runs the same reconciliation whenever the
  // reactive `queries` input changes.
  watchEffect((onCleanup) => {
    // PARITY: D-24
    const currentQueries = Object.fromEntries(
      Object.entries(toValue(queries)).map(([key, request]) => [key, { ...request, args: plainArgs(request.args) }]),
    )

    // PARITY: D-01
    // Upstream subscribes inside a passive effect (useEffect), which React
    // never runs during SSR — only the render-time `getLocalResults` read
    // happens on the server. Vue's watchEffect *does* run during SSR setup, so
    // mirror the upstream invariant here: read local results (always
    // `undefined` — no sync client exists) and never subscribe, which would
    // lazily instantiate the WebSocket client on the server.
    if (import.meta.server) {
      results.value = observer.getLocalResults(currentQueries)
      return
    }

    observer.setQueries(currentQueries)

    // Read the initial value synchronously.
    results.value = observer.getLocalResults(currentQueries)

    const unsubscribe = observer.subscribe(() => {
      results.value = observer.getLocalResults(currentQueries)
    })

    onCleanup(unsubscribe)
  })

  // Unsubscribe from all queries on unmount.
  onScopeDispose(() => observer.destroy())

  return results
}

// Upstream declares `RequestForQueries` here; the port re-exports the
// canonical type from `convex/react` instead of duplicating its shape.
export type { RequestForQueries } from 'convex/react'

// The `queries` parameter of `useQueries`: `RequestForQueries` with `query`
// also accepting a `FunctionReference_future`. The exported type stays a plain
// reference so that code reading a `query` out of one gets a
// `FunctionReference` it can forward anywhere. Module-local so that a
// consumer's declaration file inlines it rather than importing it from a path
// outside the package's public entry points.
type RequestForQueriesCompat = Record<
  string,
  {
    query: FunctionReference<'query'> | FunctionReference_future<'query'>
    args: Record<string, Value>
    paginationOptions?: SubscribeToPaginatedQueryOptions
  }
>

/** @public */
export const useConvexQueries = useQueries
