import { beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest'
import { nextTick, ref, shallowRef, type ComputedRef } from 'vue'
import {
  anyApi,
  getFunctionName,
  makeFunctionReference,
  type FunctionArgs,
  type FunctionReference,
  type FunctionReference_future,
  type FunctionReturnType,
  type OptionalRestArgs,
  type PaginationOptions,
  type PaginationResult,
} from 'convex/server'
import { ConvexError, compareValues, convexToJson, type Value } from 'convex/values'
import type { OptimisticLocalStore } from 'convex/browser'
import { ConvexVueClient } from '../../src/runtime/vue/client'
import {
  insertAtBottomIfLoaded,
  insertAtPosition,
  insertAtTop,
  optimisticallyUpdateValueInPaginatedQuery,
  resetPaginationId,
  usePaginatedQuery,
  usePaginatedQuery_experimental,
  type PaginatedQueryArgs,
  type PaginatedQueryItem,
  type PaginatedQueryReference,
  type UsePaginatedQueryObjectReturnType,
  type UsePaginatedQueryReturnType,
} from '../../src/runtime/vue/composables/use-paginated-query'
import { withInMemoryWebSocket } from '../helpers/in_memory_web_socket'
import { mountWithConvex } from '../helpers/vue_test_utils'
import { silentConnectLogger } from '../helpers/silent-logger'

// `address` is intentionally unreachable (matches convex-js's
// use_paginated_query.test.tsx). Clients are constructed with
// `silentConnectLogger` so the convex client's connection logs don't leak into
// test output — these tests only exercise composable logic, not networking.
const address = 'https://127.0.0.1:30001'
const mutationRef = makeFunctionReference<'mutation'>('myMutation:default')

type QueryArgs = Record<string, unknown>
type PaginatedQueryCallArgs = QueryArgs & {
  channel?: string
  paginationOpts?: {
    numItems?: number
    cursor?: string | null
    endCursor?: string | null
    id?: number
  }
}
type WatchQueryCalls = Array<[FunctionReference<'query'>, QueryArgs, ...unknown[]]>

function getWatchQueryArgs(
  calls: WatchQueryCalls,
  predicate: (args: QueryArgs) => boolean,
): FunctionArgs<PaginatedQueryReference> {
  const match = calls.find(([, args]) => predicate(args))
  if (!match) {
    throw new Error('Expected watchQuery to be called with matching args.')
  }
  return match[1] as FunctionArgs<PaginatedQueryReference>
}

function asPaginatedCallArgs(args: QueryArgs): PaginatedQueryCallArgs {
  return args as PaginatedQueryCallArgs
}

function applyOptimisticQueryResult(
  client: ConvexVueClient,
  query: PaginatedQueryReference,
  args: FunctionArgs<PaginatedQueryReference>,
  value: FunctionReturnType<PaginatedQueryReference>,
): void {
  void client.mutation(mutationRef, {}, {
    optimisticUpdate(localStore) {
      localStore.setQuery(query, args, value)
    },
  })
}

function pushFirstPageFailure(
  client: ConvexVueClient,
  query: FunctionReference<'query'>,
  error: Error,
): void {
  void client.mutation(mutationRef, {}, {
    optimisticUpdate(localStore) {
      localStore.setQuery(
        query,
        {
          paginationOpts: {
            numItems: 10,
            cursor: null,
            id: 1,
          },
        },
        error as unknown as PaginationResult<unknown>,
      )
    },
  })
}

function pushFirstPageError(
  client: ConvexVueClient,
  query: FunctionReference<'query'>,
  message: string,
): void {
  pushFirstPageFailure(client, query, new Error(message))
}

describe('usePaginatedQuery', () => {
  const queryRef = makeFunctionReference<'query'>('myQuery:default') as PaginatedQueryReference

  beforeEach(() => {
    resetPaginationId()
  })

  // -- positional-form validation ---------------------------------------------

  it.each([
    {
      options: undefined,
      expectedError: '`options.initialNumItems` must be a positive number. Received `undefined`.',
    },
    {
      options: {},
      expectedError: '`options.initialNumItems` must be a positive number. Received `undefined`.',
    },
    {
      options: { initialNumItems: -1 },
      expectedError: '`options.initialNumItems` must be a positive number. Received `-1`.',
    },
    {
      options: { initialNumItems: 'wrongType' },
      expectedError: '`options.initialNumItems` must be a positive number. Received `wrongType`.',
    },
  ])('throws an error when options is $options', async ({ options, expectedError }) => {
    const client = new ConvexVueClient(address, { logger: silentConnectLogger })
    await expect(
      mountWithConvex(
        client,
        () =>
          usePaginatedQuery(
            queryRef,
            {},
            options as { initialNumItems: number },
          ),
        { expectSetupThrow: true },
      ),
    ).rejects.toThrow(expectedError)
    await client.close()
  })

  // -- object-form error handling ---------------------------------------------

  it('object options default to non-throwing error state', async () => {
    await withInMemoryWebSocket(async ({ address }) => {
      const client = new ConvexVueClient(address, { logger: silentConnectLogger })

      const { result } = await mountWithConvex(client, () =>
        usePaginatedQuery_experimental({
          query: queryRef,
          args: {},
          initialNumItems: 10,
        }),
      { tick: true },
      )

      pushFirstPageError(client, queryRef, 'boom-default')
      await nextTick()

      expect(result.value.status).toBe('error')
      if (result.value.status !== 'error') {
        throw new Error('Expected error status')
      }
      expect(result.value.error.message).toBe('boom-default')
      expect(result.value.isLoading).toBe(false)
      expect(result.value.canLoadMore).toBe(false)
      expect(result.value.data).toEqual([])

      await client.close()
    })
  })

  it('object options throw when throwOnError is true', async () => {
    await withInMemoryWebSocket(async ({ address }) => {
      const client = new ConvexVueClient(address, { logger: silentConnectLogger })

      const { result } = await mountWithConvex(client, () =>
        usePaginatedQuery_experimental({
          query: queryRef,
          args: {},
          initialNumItems: 10,
          throwOnError: true,
        }),
      { tick: true },
      )

      pushFirstPageError(client, queryRef, 'boom-throw')
      await nextTick()

      expect(() => result.value).toThrow('boom-throw')

      await client.close()
    })
  })

  it('positional form continues throwing on errors', async () => {
    await withInMemoryWebSocket(async ({ address }) => {
      const client = new ConvexVueClient(address, { logger: silentConnectLogger })

      const { result } = await mountWithConvex(
        client,
        () => usePaginatedQuery(queryRef, {}, { initialNumItems: 10 }),
        { tick: true },
      )

      pushFirstPageError(client, queryRef, 'boom-positional')
      await nextTick()

      // Reading any of the returned refs surfaces the thrown error (which
      // propagates to `errorCaptured` when read during render).
      expect(() => result.results.value).toThrow('boom-positional')
      expect(() => result.status.value).toThrow('boom-positional')

      await client.close()
    })
  })

  // -- InvalidCursor recovery ---------------------------------------------------

  it('warns and resets to LoadingFirstPage when the error message contains InvalidCursor', async () => {
    await withInMemoryWebSocket(async ({ address }) => {
      const warn = vi.fn()
      const client = new ConvexVueClient(address, {
        logger: { ...silentConnectLogger, warn },
      })

      const { result } = await mountWithConvex(
        client,
        () => usePaginatedQuery(queryRef, {}, { initialNumItems: 10 }),
        { tick: true },
      )

      pushFirstPageFailure(
        client,
        queryRef,
        new Error('InvalidCursor: cursor does not match the query'),
      )
      await nextTick()

      // Instead of surfacing the error (positional forms would throw), the
      // composable silently restarts pagination from a fresh first page.
      expect(result.status.value).toBe('LoadingFirstPage')
      expect(result.results.value).toEqual([])
      expect(result.isLoading.value).toBe(true)
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining('usePaginatedQuery hit error, resetting pagination state'),
      )
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('InvalidCursor'))

      // Let the fresh first-page subscription created by the reset attach
      // before the client closes.
      await nextTick()
      await client.close()
    })
  })

  it('resets pagination when a ConvexError flags an InvalidCursor system error', async () => {
    await withInMemoryWebSocket(async ({ address }) => {
      const warn = vi.fn()
      const client = new ConvexVueClient(address, {
        logger: { ...silentConnectLogger, warn },
      })

      const { result } = await mountWithConvex(
        client,
        () => usePaginatedQuery(queryRef, {}, { initialNumItems: 10 }),
        { tick: true },
      )

      const error = new ConvexError({
        isConvexSystemError: true,
        paginationError: 'InvalidCursor',
      })
      // ConvexError derives its message from the data, which would trip the
      // `message.includes('InvalidCursor')` shortcut. Blank it out so this
      // test exercises the structural `data` check specifically.
      error.message = 'paginated query failed'
      pushFirstPageFailure(client, queryRef, error)
      await nextTick()

      expect(result.status.value).toBe('LoadingFirstPage')
      expect(result.results.value).toEqual([])
      expect(result.isLoading.value).toBe(true)
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining('usePaginatedQuery hit error, resetting pagination state'),
      )

      // Let the fresh first-page subscription created by the reset attach
      // before the client closes.
      await nextTick()
      await client.close()
    })
  })

  // -- skip behaviour ---------------------------------------------------------

  it('returns nothing when args are skip (positional)', async () => {
    const client = new ConvexVueClient(address, { logger: silentConnectLogger })

    const watchQuerySpy = vi.spyOn(client, 'watchQuery')
    // The docs' destructuring idiom is the contract — each field is a live ref.
    const { result: { results, status, isLoading } } = await mountWithConvex(
      client,
      () => usePaginatedQuery(queryRef, 'skip', { initialNumItems: 10 }),
    )

    expect(watchQuerySpy).not.toHaveBeenCalled()
    expect(isLoading.value).toBe(true)
    expect(results.value).toEqual([])
    expect(status.value).toBe('LoadingFirstPage')

    await client.close()
  })

  it('returns pending when object-form args are skip', async () => {
    const client = new ConvexVueClient(address, { logger: silentConnectLogger })

    const watchQuerySpy = vi.spyOn(client, 'watchQuery')
    const { result } = await mountWithConvex(client, () =>
      usePaginatedQuery_experimental({
        query: queryRef,
        args: 'skip',
        initialNumItems: 10,
      }),
    )

    expect(watchQuerySpy).not.toHaveBeenCalled()
    expect(result.value).toMatchObject({
      isLoading: true,
      data: undefined,
      status: 'pending',
      canLoadMore: false,
    })

    await client.close()
  })

  // -- initial-load states ----------------------------------------------------

  it('initially returns pending for object options', async () => {
    await withInMemoryWebSocket(async ({ address }) => {
      const client = new ConvexVueClient(address, { logger: silentConnectLogger })
      const watchQuerySpy = vi.spyOn(client, 'watchQuery')

      const { result } = await mountWithConvex(client, () =>
        usePaginatedQuery_experimental({
          query: queryRef,
          args: {},
          initialNumItems: 10,
        }),
      { tick: true },
      )

      // Experimental uses the manual (multi-page) impl via watchQuery (with
      // paginationOpts injected into args), same as stable positional.
      const firstPageArgs = getWatchQueryArgs(
        watchQuerySpy.mock.calls as WatchQueryCalls,
        args => asPaginatedCallArgs(args).paginationOpts?.cursor === null,
      )
      expect(firstPageArgs).toMatchObject({
        paginationOpts: { numItems: 10, cursor: null, id: expect.any(Number) },
      })
      expect(result.value).toMatchObject({
        isLoading: true,
        data: undefined,
        status: 'pending',
        canLoadMore: false,
      })

      await client.close()
    })
  })

  it('initially returns LoadingFirstPage', async () => {
    await withInMemoryWebSocket(async ({ address }) => {
      const client = new ConvexVueClient(address, { logger: silentConnectLogger })
      const watchQuerySpy = vi.spyOn(client, 'watchQuery')

      const { result } = await mountWithConvex(
        client,
        () => usePaginatedQuery(queryRef, {}, { initialNumItems: 10 }),
        { tick: true },
      )

      const firstPageArgs = getWatchQueryArgs(
        watchQuerySpy.mock.calls as WatchQueryCalls,
        args => asPaginatedCallArgs(args).paginationOpts?.cursor === null,
      )
      expect(firstPageArgs).toMatchObject({
        paginationOpts: { numItems: 10, cursor: null, id: expect.any(Number) },
      })
      expect(result.isLoading.value).toBe(true)
      expect(result.results.value).toEqual([])
      expect(result.status.value).toBe('LoadingFirstPage')

      await client.close()
    })
  })

  // -- arg/query changes ------------------------------------------------------

  it('updates to a new query when args change', async () => {
    await withInMemoryWebSocket(async ({ address }) => {
      const client = new ConvexVueClient(address, { logger: silentConnectLogger })
      const watchQuerySpy = vi.spyOn(client, 'watchQuery')
      const args = ref<{ channel: string } | 'skip'>({ channel: 'general' })

      const { result } = await mountWithConvex(
        client,
        () => usePaginatedQuery(queryRef, args, { initialNumItems: 1 }),
        { tick: true },
      )

      const firstArgs = getWatchQueryArgs(
        watchQuerySpy.mock.calls as WatchQueryCalls,
        queryArgs => queryArgs.channel === 'general',
      )
      applyOptimisticQueryResult(client, queryRef, firstArgs, {
        page: ['general-item'],
        isDone: true,
        continueCursor: 'cursor-general',
        splitCursor: null,
      } satisfies PaginationResult<unknown>)
      await nextTick()

      expect(result.results.value).toEqual(['general-item'])

      args.value = { channel: 'random' }
      await nextTick()

      expect(result.isLoading.value).toBe(true)
      expect(result.results.value).toEqual([])
      expect(result.status.value).toBe('LoadingFirstPage')

      const secondArgs = getWatchQueryArgs(
        watchQuerySpy.mock.calls as WatchQueryCalls,
        queryArgs => queryArgs.channel === 'random',
      )
      applyOptimisticQueryResult(client, queryRef, secondArgs, {
        page: ['random-item'],
        isDone: true,
        continueCursor: 'cursor-random',
        splitCursor: null,
      } satisfies PaginationResult<unknown>)
      await nextTick()

      expect(result.results.value).toEqual(['random-item'])

      await client.close()
    })
  })

  it('updates to a new query when the query name changes', async () => {
    await withInMemoryWebSocket(async ({ address }) => {
      const client = new ConvexVueClient(address, { logger: silentConnectLogger })
      const watchQuerySpy = vi.spyOn(client, 'watchQuery')
      // The stable positional form takes a static query reference; the
      // reactive-query path is the object form, which re-reads `query` via
      // `toValue` — swap the ref to change the query name (mirrors upstream's
      // "Updates to a new query if query name or args change").
      // `shallowRef` because the `anyApi` proxy must not be wrapped in deep
      // reactivity (its `get` trap returns a new proxy for every property,
      // which sends Vue's `toRaw` into infinite recursion).
      const query = shallowRef(anyApi.myQuery!.default as PaginatedQueryReference)

      const { result } = await mountWithConvex(
        client,
        () =>
          usePaginatedQuery_experimental(() => ({
            query: query.value,
            args: {},
            initialNumItems: 1,
          })),
        { tick: true },
      )

      const callsForQuery = (name: string) =>
        watchQuerySpy.mock.calls.filter(
          ([q]) => getFunctionName(q) === name,
        ) as WatchQueryCalls

      const firstArgs = getWatchQueryArgs(
        callsForQuery('myQuery'),
        args => asPaginatedCallArgs(args).paginationOpts?.cursor === null,
      )
      applyOptimisticQueryResult(client, query.value, firstArgs, {
        page: ['first-query-item'],
        isDone: true,
        continueCursor: 'cursor-first',
        splitCursor: null,
      } satisfies PaginationResult<unknown>)
      await nextTick()

      expect(result.value.data).toEqual(['first-query-item'])

      // Swap to a different query function reference (name change).
      query.value = anyApi.myQuery2!.default as PaginatedQueryReference
      await nextTick()

      // State resets to loading the first page of the new query.
      expect(result.value).toMatchObject({
        isLoading: true,
        data: undefined,
        status: 'pending',
        canLoadMore: false,
      })

      // A fresh first-page subscription was created for the new query name.
      const secondArgs = getWatchQueryArgs(
        callsForQuery('myQuery2'),
        args => asPaginatedCallArgs(args).paginationOpts?.cursor === null,
      )
      applyOptimisticQueryResult(client, query.value, secondArgs, {
        page: ['second-query-item'],
        isDone: true,
        continueCursor: 'cursor-second',
        splitCursor: null,
      } satisfies PaginationResult<unknown>)
      await nextTick()

      expect(result.value.data).toEqual(['second-query-item'])

      await client.close()
    })
  })

  it('does not re-subscribe when args serialize identically', async () => {
    await withInMemoryWebSocket(async ({ address }) => {
      const client = new ConvexVueClient(address, { logger: silentConnectLogger })
      const watchQuerySpy = vi.spyOn(client, 'watchQuery')
      const args = ref<Record<string, Value>>({ someArg: 123 })

      await mountWithConvex(
        client,
        () => usePaginatedQuery(queryRef, args, { initialNumItems: 10 }),
        { tick: true },
      )

      const before = watchQuerySpy.mock.calls.length

      // Replace object with a new object that serializes to the same thing.
      args.value = { someArg: 123 }
      await nextTick()

      expect(watchQuerySpy.mock.calls.length).toBe(before)

      await client.close()
    })
  })

  // -- pages / loadMore / splits ---------------------------------------------

  describe('pages', () => {
    it('loadMore', async () => {
      await withInMemoryWebSocket(async ({ address }) => {
        const client = new ConvexVueClient(address, { logger: silentConnectLogger })

        // Destructured refs + stable loadMore — the documented consumption.
        const { result: { results, status, loadMore } } = await mountWithConvex(
          client,
          () => usePaginatedQuery(queryRef, {}, { initialNumItems: 1 }),
          { tick: true },
        )

        expect(status.value).toBe('LoadingFirstPage')

        applyOptimisticQueryResult(
          client,
          queryRef,
          { paginationOpts: { numItems: 1, cursor: null, id: 1 } as PaginationOptions },
          {
            page: ['item1'],
            continueCursor: 'abc',
            isDone: false,
            splitCursor: null,
          } satisfies PaginationResult<unknown>,
        )
        await nextTick()

        expect(status.value).toBe('CanLoadMore')
        expect(results.value).toEqual(['item1'])

        applyOptimisticQueryResult(
          client,
          queryRef,
          { paginationOpts: { numItems: 2, cursor: 'abc', id: 1 } as PaginationOptions },
          {
            page: ['item2'],
            continueCursor: 'def',
            isDone: true,
            splitCursor: null,
          } satisfies PaginationResult<unknown>,
        )
        loadMore(2)
        await nextTick()

        expect(status.value).toBe('Exhausted')
        expect(results.value).toEqual(['item1', 'item2'])

        await client.close()
      })
    })

    it('reports LoadingMore while the next page is in flight', async () => {
      await withInMemoryWebSocket(async ({ address }) => {
        const client = new ConvexVueClient(address, { logger: silentConnectLogger })

        const { result: { results, status, isLoading, loadMore } } = await mountWithConvex(
          client,
          () => usePaginatedQuery(queryRef, {}, { initialNumItems: 1 }),
          { tick: true },
        )

        applyOptimisticQueryResult(
          client,
          queryRef,
          { paginationOpts: { numItems: 1, cursor: null, id: 1 } as PaginationOptions },
          {
            page: ['item1'],
            continueCursor: 'abc',
            isDone: false,
            splitCursor: null,
          } satisfies PaginationResult<unknown>,
        )
        await nextTick()

        expect(status.value).toBe('CanLoadMore')

        // Request the next page WITHOUT a seeded result: the composable sits
        // in the intermediate LoadingMore state, keeping the loaded items.
        loadMore(2)
        await nextTick()

        expect(status.value).toBe('LoadingMore')
        expect(isLoading.value).toBe(true)
        expect(results.value).toEqual(['item1'])

        // Once the page arrives, loading completes as usual.
        applyOptimisticQueryResult(
          client,
          queryRef,
          { paginationOpts: { numItems: 2, cursor: 'abc', id: 1 } as PaginationOptions },
          {
            page: ['item2'],
            continueCursor: 'def',
            isDone: true,
            splitCursor: null,
          } satisfies PaginationResult<unknown>,
        )
        await nextTick()

        expect(status.value).toBe('Exhausted')
        expect(results.value).toEqual(['item1', 'item2'])

        await client.close()
      })
    })

    it('halts accumulation at a page whose pageStatus is SplitRequired', async () => {
      await withInMemoryWebSocket(async ({ address }) => {
        const client = new ConvexVueClient(address, { logger: silentConnectLogger })

        const { result } = await mountWithConvex(
          client,
          () => usePaginatedQuery(queryRef, {}, { initialNumItems: 1 }),
          { tick: true },
        )

        applyOptimisticQueryResult(
          client,
          queryRef,
          { paginationOpts: { numItems: 1, cursor: null, id: 1 } as PaginationOptions },
          {
            page: ['item1', 'item2'],
            continueCursor: 'abc',
            isDone: false,
            splitCursor: null,
            pageStatus: 'SplitRequired',
          } satisfies PaginationResult<unknown>,
        )
        await nextTick()

        // A SplitRequired page is treated as not-yet-loaded: its contents are
        // NOT appended and the composable stays in the loading state.
        expect(result.status.value).toBe('LoadingFirstPage')
        expect(result.isLoading.value).toBe(true)
        expect(result.results.value).toEqual([])

        await client.close()
      })
    })

    it('single page updating', async () => {
      await withInMemoryWebSocket(async ({ address }) => {
        const client = new ConvexVueClient(address, { logger: silentConnectLogger })

        const { result } = await mountWithConvex(
          client,
          () => usePaginatedQuery(queryRef, {}, { initialNumItems: 1 }),
          { tick: true },
        )

        applyOptimisticQueryResult(
          client,
          queryRef,
          { paginationOpts: { numItems: 1, cursor: null, id: 1 } as PaginationOptions },
          {
            page: ['item1'],
            continueCursor: 'abc',
            isDone: true,
            splitCursor: null,
          } satisfies PaginationResult<unknown>,
        )
        await nextTick()

        expect(result.status.value).toBe('Exhausted')
        expect(result.results.value).toEqual(['item1'])

        applyOptimisticQueryResult(
          client,
          queryRef,
          { paginationOpts: { numItems: 1, cursor: null, id: 1 } as PaginationOptions },
          {
            page: ['item2', 'item3'],
            continueCursor: 'def',
            isDone: true,
            splitCursor: null,
          } satisfies PaginationResult<unknown>,
        )
        await nextTick()

        expect(result.status.value).toBe('Exhausted')
        expect(result.results.value).toEqual(['item2', 'item3'])

        await client.close()
      })
    })

    it('page split', async () => {
      await withInMemoryWebSocket(async ({ address }) => {
        const client = new ConvexVueClient(address, { logger: silentConnectLogger })

        const { result } = await mountWithConvex(
          client,
          () => usePaginatedQuery(queryRef, {}, { initialNumItems: 1 }),
          { tick: true },
        )

        applyOptimisticQueryResult(
          client,
          queryRef,
          { paginationOpts: { numItems: 1, cursor: null, id: 1 } as PaginationOptions },
          {
            page: ['item1', 'item2', 'item3', 'item4'],
            continueCursor: 'abc',
            splitCursor: 'mid',
            isDone: true,
          } satisfies PaginationResult<unknown>,
        )
        await nextTick()
        await nextTick()

        expect(result.status.value).toBe('Exhausted')
        expect(result.results.value).toEqual([
          'item1',
          'item2',
          'item3',
          'item4',
        ])

        applyOptimisticQueryResult(
          client,
          queryRef,
          { paginationOpts: { numItems: 1, cursor: null, endCursor: 'mid', id: 1 } as unknown as PaginationOptions },
          {
            page: ['item1S', 'item2S'],
            continueCursor: 'mid',
            isDone: false,
            splitCursor: null,
          } satisfies PaginationResult<unknown>,
        )
        applyOptimisticQueryResult(
          client,
          queryRef,
          { paginationOpts: { numItems: 1, cursor: 'mid', endCursor: 'abc', id: 1 } as unknown as PaginationOptions },
          {
            page: ['item3S', 'item4S'],
            continueCursor: 'abc',
            isDone: true,
            splitCursor: null,
          } satisfies PaginationResult<unknown>,
        )
        await nextTick()
        await nextTick()

        expect(result.status.value).toBe('Exhausted')
        expect(result.results.value).toEqual([
          'item1S',
          'item2S',
          'item3S',
          'item4S',
        ])

        await client.close()
      })
    })

    // Regression guard for the bug convex fixed upstream in 1.43.0
    // (`7ceee3e`, "Fix for bug in usePaginatedQuery_experimental"): when a page
    // other than the first was split, the first split page was restarted from
    // the beginning of the dataset (`cursor: null`) instead of the cursor the
    // split page itself started at, duplicating every item before it.
    //
    // That fix landed in `browser/sync/paginated_query_client.ts`, which this
    // port does not use (see PARITY.md) — `splitQuery` instead spreads the
    // split page's own `paginationOpts`, so it inherits that page's start
    // cursor. The existing 'page split' case above only splits page 0, whose
    // start cursor is `null`, so it passes either way. This one splits the
    // *second* page and pins the distinction.
    it('splits a non-first page from that page\'s own cursor, not the start of the list', async () => {
      await withInMemoryWebSocket(async ({ address }) => {
        const client = new ConvexVueClient(address, { logger: silentConnectLogger })
        const watchQuerySpy = vi.spyOn(client, 'watchQuery')

        const { result } = await mountWithConvex(
          client,
          () => usePaginatedQuery(queryRef, {}, { initialNumItems: 1 }),
          { tick: true },
        )

        // Page 0: starts at the beginning, hands out cursor 'abc'.
        applyOptimisticQueryResult(
          client,
          queryRef,
          { paginationOpts: { numItems: 1, cursor: null, id: 1 } as PaginationOptions },
          {
            page: ['item1'],
            continueCursor: 'abc',
            isDone: false,
            splitCursor: null,
          } satisfies PaginationResult<unknown>,
        )
        await nextTick()
        expect(result.status.value).toBe('CanLoadMore')

        // Page 1: starts at 'abc' and comes back oversized, so the client is
        // asked to split it at 'mid'.
        applyOptimisticQueryResult(
          client,
          queryRef,
          { paginationOpts: { numItems: 2, cursor: 'abc', id: 1 } as PaginationOptions },
          {
            page: ['item2', 'item3', 'item4', 'item5'],
            continueCursor: 'xyz',
            splitCursor: 'mid',
            isDone: true,
          } satisfies PaginationResult<unknown>,
        )
        result.loadMore(2)
        await nextTick()

        // Reading the result drives the render pass that notices the oversized
        // page and schedules the split; the tick after it lets the new page
        // subscriptions go out.
        expect(result.results.value).toEqual(['item1', 'item2', 'item3', 'item4', 'item5'])
        await nextTick()

        // The split's first half must resume from 'abc' — the cursor page 1
        // started at. `cursor: null` here is the upstream bug.
        const firstSplitArgs = asPaginatedCallArgs(getWatchQueryArgs(
          watchQuerySpy.mock.calls as unknown as WatchQueryCalls,
          args => asPaginatedCallArgs(args).paginationOpts?.endCursor === 'mid',
        ))
        expect(firstSplitArgs.paginationOpts?.cursor).toBe('abc')
        expect(firstSplitArgs.paginationOpts?.cursor).not.toBeNull()

        // ...and the second half runs from the split point to where the
        // original page ended.
        const secondSplitArgs = asPaginatedCallArgs(getWatchQueryArgs(
          watchQuerySpy.mock.calls as unknown as WatchQueryCalls,
          args => asPaginatedCallArgs(args).paginationOpts?.endCursor === 'xyz',
        ))
        expect(secondSplitArgs.paginationOpts?.cursor).toBe('mid')

        // Feeding both halves swaps them in with no item duplicated from
        // page 0 — the user-visible symptom of the upstream bug.
        applyOptimisticQueryResult(
          client,
          queryRef,
          { paginationOpts: { numItems: 2, cursor: 'abc', endCursor: 'mid', id: 1 } as unknown as PaginationOptions },
          {
            page: ['item2', 'item3'],
            continueCursor: 'mid',
            isDone: false,
            splitCursor: null,
          } satisfies PaginationResult<unknown>,
        )
        applyOptimisticQueryResult(
          client,
          queryRef,
          { paginationOpts: { numItems: 2, cursor: 'mid', endCursor: 'xyz', id: 1 } as unknown as PaginationOptions },
          {
            page: ['item4', 'item5'],
            continueCursor: 'xyz',
            isDone: true,
            splitCursor: null,
          } satisfies PaginationResult<unknown>,
        )
        await nextTick()
        await nextTick()

        expect(result.results.value).toEqual([
          'item1',
          'item2',
          'item3',
          'item4',
          'item5',
        ])
        expect(new Set(result.results.value).size).toBe(result.results.value.length)

        watchQuerySpy.mockRestore()
        await client.close()
      })
    })
  })
})

// ---------------------------------------------------------------------------
// Type-only checks for the Vue paginated query API.
// ---------------------------------------------------------------------------

describe('PaginatedQueryArgs', () => {
  it('excludes paginationOpts', () => {
    type MyQueryFunction = FunctionReference<
      'query',
      'public',
      { paginationOpts: PaginationOptions, property: string },
      PaginationResult<string>
    >
    type Args = PaginatedQueryArgs<MyQueryFunction>
    expectTypeOf<Args>().toEqualTypeOf<{ property: string }>()
  })
})

describe('PaginatedQueryItem', () => {
  it('infers the element type from a paginated return', () => {
    interface ReturnType { property: string }
    type MyQueryFunction = FunctionReference<
      'query',
      'public',
      { paginationOpts: PaginationOptions, property: string },
      PaginationResult<ReturnType>
    >
    expectTypeOf<PaginatedQueryItem<MyQueryFunction>>().toEqualTypeOf<ReturnType>()
  })
})

describe('UsePaginatedQueryObjectReturnType', () => {
  type MyQuery = FunctionReference<
    'query',
    'public',
    { paginationOpts: PaginationOptions },
    PaginationResult<string>
  >

  it('object-form return type includes an error variant', () => {
    type ObjResult = UsePaginatedQueryObjectReturnType<MyQuery>
    type ErrorVariant = Extract<ObjResult, { status: 'error' }>
    expectTypeOf<ErrorVariant>().toEqualTypeOf<{
      data: string[]
      status: 'error'
      canLoadMore: false
      isLoading: false
      error: Error
      loadMore: (numItems: number) => void
    }>()
  })

  it('positional-form return type is the object-of-refs shape (no error variant)', () => {
    type PosResult = UsePaginatedQueryReturnType<MyQuery>
    // No error variant — positional forms throw instead (upstream parity).
    type ErrorVariant = Extract<PosResult, { status: 'error' }>
    expectTypeOf<ErrorVariant>().toEqualTypeOf<never>()
    // The fields are refs + a stable function, so the documented destructuring
    // idiom stays reactive.
    expectTypeOf<PosResult['results']>().toEqualTypeOf<ComputedRef<string[]>>()
    expectTypeOf<PosResult['isLoading']>().toEqualTypeOf<ComputedRef<boolean>>()
    expectTypeOf<PosResult['loadMore']>().toEqualTypeOf<(numItems: number) => void>()
  })

  it('throwOnError removes the error variant from the object-form union', () => {
    type ObjResult = UsePaginatedQueryObjectReturnType<MyQuery, true>
    type ErrorVariant = Extract<ObjResult, { status: 'error' }>
    expectTypeOf<ErrorVariant>().toEqualTypeOf<never>()
  })

  it('object-form pending variant allows undefined data', () => {
    type ObjResult = UsePaginatedQueryObjectReturnType<MyQuery>
    type PendingData = Extract<ObjResult, { status: 'pending' }>['data']
    expectTypeOf<PendingData>().toEqualTypeOf<string[] | undefined>()
  })

  it('narrowing on status error gives access to the error field', () => {
    type ObjResult = UsePaginatedQueryObjectReturnType<MyQuery>
    type NarrowedError = Extract<ObjResult, { status: 'error' }>['error']
    expectTypeOf<NarrowedError>().toEqualTypeOf<Error>()
  })

  it('success variant has canLoadMore as boolean', () => {
    type ObjResult = UsePaginatedQueryObjectReturnType<MyQuery>
    type SuccessVariant = Extract<ObjResult, { status: 'success' }>
    expectTypeOf<SuccessVariant>().toEqualTypeOf<{
      data: string[]
      status: 'success'
      canLoadMore: boolean
      isLoading: false
      error: undefined
      loadMore: (numItems: number) => void
    }>()
  })
})

describe('usePaginatedQuery_experimental', () => {
  const queryRef = makeFunctionReference<'query'>('myQuery:default') as PaginatedQueryReference

  // Mirrors React's public `usePaginatedQuery_experimental`. In React the
  // experimental hook is powered by the native `PaginatedQueryClient` (via
  // watchPaginatedQuery + paginationOptions in useQueries). That client is not
  // part of Convex's public API, so the Vue port implements BOTH the stable and
  // experimental hooks with the manual multi-page implementation over
  // `watchQuery`; neither calls `watchPaginatedQuery`. Signatures still match
  // the React/Next integration exactly.
  it('is a distinct function from usePaginatedQuery', () => {
    expect(usePaginatedQuery_experimental).not.toBe(usePaginatedQuery)
    expect(typeof usePaginatedQuery_experimental).toBe('function')
  })

  it('matches usePaginatedQuery for the positional form and adds the object form', () => {
    // Type-only signature checks via noop casts (the composables call useConvex
    // at runtime, so they must not actually execute here).
    const usePaginated = (() => {}) as unknown as typeof usePaginatedQuery
    const useExperimental = (() => {}) as unknown as typeof usePaginatedQuery_experimental
    type Query = typeof queryRef

    // Positional form: both hooks return the object-of-refs positional result.
    expectTypeOf(useExperimental(queryRef, {}, { initialNumItems: 10 }))
      .toEqualTypeOf<UsePaginatedQueryReturnType<Query>>()
    expectTypeOf(usePaginated(queryRef, {}, { initialNumItems: 10 }))
      .toEqualTypeOf<UsePaginatedQueryReturnType<Query>>()

    // Object form: only the experimental hook accepts it, returning the
    // lowercase-status object result.
    expectTypeOf(useExperimental({ query: queryRef, args: {}, initialNumItems: 10 }))
      .toEqualTypeOf<ComputedRef<UsePaginatedQueryObjectReturnType<Query>>>()

    // The stable `usePaginatedQuery` is positional-only — passing the object
    // form is a type error there, matching React.
    // @ts-expect-error object form is not part of the positional-only signature
    usePaginated({ query: queryRef, args: {}, initialNumItems: 10 })
  })

  // Upstream's describe.each runs the options-validation and skip tests
  // against BOTH implementations (hook-based and client-based). Our
  // experimental composable shares `usePaginatedQueryInternal` with the stable
  // one, but it is a separate public entry point with its own overload
  // dispatch, so its positional form gets the same negative-path coverage.
  it.each([
    {
      options: undefined,
      expectedError: '`options.initialNumItems` must be a positive number. Received `undefined`.',
    },
    {
      options: {},
      expectedError: '`options.initialNumItems` must be a positive number. Received `undefined`.',
    },
    {
      options: { initialNumItems: -1 },
      expectedError: '`options.initialNumItems` must be a positive number. Received `-1`.',
    },
    {
      options: { initialNumItems: 'wrongType' },
      expectedError: '`options.initialNumItems` must be a positive number. Received `wrongType`.',
    },
  ])('positional form throws an error when options is $options', async ({ options, expectedError }) => {
    const client = new ConvexVueClient(address, { logger: silentConnectLogger })
    await expect(
      mountWithConvex(
        client,
        () =>
          usePaginatedQuery_experimental(
            queryRef,
            {},
            options as { initialNumItems: number },
          ),
        { expectSetupThrow: true },
      ),
    ).rejects.toThrow(expectedError)
    await client.close()
  })

  it('positional form returns nothing when args are skip', async () => {
    const client = new ConvexVueClient(address, { logger: silentConnectLogger })
    const watchPaginatedSpy = vi.spyOn(client, 'watchPaginatedQuery')
    const watchQuerySpy = vi.spyOn(client, 'watchQuery')

    const { result: { results, status, isLoading } } = await mountWithConvex(
      client,
      () => usePaginatedQuery_experimental(queryRef, 'skip', { initialNumItems: 10 }),
    )

    expect(watchPaginatedSpy).not.toHaveBeenCalled()
    expect(watchQuerySpy).not.toHaveBeenCalled()
    expect(isLoading.value).toBe(true)
    expect(results.value).toEqual([])
    expect(status.value).toBe('LoadingFirstPage')

    await client.close()
  })

  it('positional form paginates like the stable hook (destructured refs + loadMore)', async () => {
    await withInMemoryWebSocket(async ({ address }) => {
      resetPaginationId()
      const client = new ConvexVueClient(address, { logger: silentConnectLogger })

      const { result: { results, status, loadMore } } = await mountWithConvex(
        client,
        () => usePaginatedQuery_experimental(queryRef, {}, { initialNumItems: 1 }),
        { tick: true },
      )

      expect(status.value).toBe('LoadingFirstPage')

      applyOptimisticQueryResult(
        client,
        queryRef,
        { paginationOpts: { numItems: 1, cursor: null, id: 1 } as PaginationOptions },
        {
          page: ['item1'],
          continueCursor: 'abc',
          isDone: false,
          splitCursor: null,
        } satisfies PaginationResult<unknown>,
      )
      await nextTick()

      expect(status.value).toBe('CanLoadMore')
      expect(results.value).toEqual(['item1'])

      applyOptimisticQueryResult(
        client,
        queryRef,
        { paginationOpts: { numItems: 2, cursor: 'abc', id: 1 } as PaginationOptions },
        {
          page: ['item2'],
          continueCursor: 'def',
          isDone: true,
          splitCursor: null,
        } satisfies PaginationResult<unknown>,
      )
      loadMore(2)
      await nextTick()

      expect(status.value).toBe('Exhausted')
      expect(results.value).toEqual(['item1', 'item2'])

      await client.close()
    })
  })

  it('object form returns pending when skipped', async () => {
    const client = new ConvexVueClient(address, { logger: silentConnectLogger })
    const watchPaginatedSpy = vi.spyOn(client, 'watchPaginatedQuery')
    const watchQuerySpy = vi.spyOn(client, 'watchQuery')

    const { result } = await mountWithConvex(client, () =>
      usePaginatedQuery_experimental({
        query: queryRef,
        args: 'skip',
        initialNumItems: 10,
      }),
    )

    expect(watchPaginatedSpy).not.toHaveBeenCalled()
    expect(watchQuerySpy).not.toHaveBeenCalled()
    expect(result.value).toMatchObject({
      isLoading: true,
      data: undefined,
      status: 'pending',
      canLoadMore: false,
    })

    await client.close()
  })
})

// ---------------------------------------------------------------------------
// insertAtTop / insertAtPosition helpers — pure functions over
// OptimisticLocalStore. Uses a minimal in-memory fake.
// ---------------------------------------------------------------------------

class LocalQueryStoreFake implements OptimisticLocalStore {
  queries: Record<
    string,
    Record<string, { args: Record<string, Value>, value: undefined | Value }>
  > = {}

  setQuery(query: FunctionReference<'query'> | FunctionReference_future<'query'>, args: unknown, value: unknown): void {
    const queriesByName = this.queries[getFunctionName(query)] ?? {}
    this.queries[getFunctionName(query)] = queriesByName
    const rawArgs = (args ?? {}) as Record<string, Value>
    const serializedArgs = JSON.stringify(convexToJson(rawArgs as Value))
    queriesByName[serializedArgs] = { args: rawArgs, value: value as Value | undefined }
  }

  getAllQueries<Query extends FunctionReference<'query'> | FunctionReference_future<'query'>>(
    query: Query,
  ): Array<{
    args: FunctionArgs<Query>
    value: undefined | FunctionReturnType<Query>
  }> {
    return Object.values(this.queries[getFunctionName(query)] ?? {}).map(q => ({
      args: q.args as FunctionArgs<Query>,
      value: q.value as FunctionReturnType<Query> | undefined,
    }))
  }

  getQuery<Query extends FunctionReference<'query'> | FunctionReference_future<'query'>>(
    query: Query,
    ...args: OptionalRestArgs<Query>
  ): FunctionReturnType<Query> | undefined {
    const serializedArgs = JSON.stringify(convexToJson((args[0] ?? {}) as Value))
    return this.queries[getFunctionName(query)]?.[serializedArgs]
      ?.value as FunctionReturnType<Query> | undefined
  }

  // Unused methods required by the `OptimisticLocalStore` interface.
  getAllMutations(): never {
    throw new Error('not implemented')
  }
}

function setupPages<Query extends PaginatedQueryReference>(options: {
  localQueryStore: LocalQueryStoreFake
  paginatedQuery: Query
  args: PaginatedQueryArgs<Query>
  pages: Array<Array<PaginatedQueryItem<Query>>>
  isDone: boolean
}): void {
  let currentCursor: string | null = null
  for (let i = 0; i < options.pages.length; i++) {
    const page = options.pages[i]
    const nextCursor = `cursor${i}`
    options.localQueryStore.setQuery(
      options.paginatedQuery,
      {
        ...options.args,
        paginationOpts: {
          cursor: currentCursor,
          id: JSON.stringify(options.args),
          numItems: 10,
        },
      },
      {
        page,
        continueCursor: nextCursor,
        isDone: i === options.pages.length - 1 ? options.isDone : false,
      },
    )
    currentCursor = nextCursor
  }
}

function argsMatch<Query extends PaginatedQueryReference>(opts: {
  args: FunctionArgs<Query>
  argsToMatch?: Partial<PaginatedQueryArgs<Query>>
}): boolean {
  if (opts.argsToMatch === undefined) return true
  return Object.keys(opts.argsToMatch).every(
    (k) => {
      const target = (opts.argsToMatch as unknown as Record<string, Value>)[k]
      const actual = (opts.args as unknown as Record<string, Value>)[k]
      return compareValues(target, actual) === 0
    },
  )
}

function getPaginatedQueryResults<Query extends PaginatedQueryReference>(opts: {
  localQueryStore: LocalQueryStoreFake
  query: Query
  argsToMatch?: Partial<PaginatedQueryArgs<Query>>
}): PaginatedQueryItem<Query>[] {
  const all = opts.localQueryStore.getAllQueries(opts.query)
  const relevant = all.filter(q => argsMatch({ args: q.args, argsToMatch: opts.argsToMatch }))
  const loaded: Array<{
    args: FunctionArgs<Query>
    value: FunctionReturnType<Query>
  }> = []
  for (const q of relevant) {
    expect(q.value).toBeDefined()
    loaded.push({ args: q.args, value: q.value! })
  }
  const firstPage = loaded.find(
    q => (q.args as { paginationOpts: PaginationOptions }).paginationOpts.cursor === null,
  )
  if (!firstPage) return []
  const sorted: PaginatedQueryItem<Query>[] = [...firstPage.value.page]
  let currentCursor: string | null = firstPage.value.continueCursor
  while (currentCursor !== null) {
    const nextPage = loaded.find(
      r => (r.args as { paginationOpts: PaginationOptions }).paginationOpts.cursor === currentCursor,
    )
    if (nextPage === undefined) break
    sorted.push(...nextPage.value.page)
    if (nextPage.value.isDone) break
    currentCursor = nextPage.value.continueCursor
  }
  return sorted
}

describe('insertAtTop', () => {
  it('does not insert if the query is not loaded', () => {
    const localQueryStore = new LocalQueryStoreFake()
    const paginatedQuery = anyApi.messages!.list as PaginatedQueryReference

    insertAtTop({
      paginatedQuery,
      localQueryStore,
      item: { author: 'Sarah', content: 'Hello, world!' },
    })
    expect(localQueryStore.getAllQueries(paginatedQuery).length).toBe(0)
  })

  it('inserts at top', () => {
    const localQueryStore = new LocalQueryStoreFake()
    const paginatedQuery = anyApi.messages!.list as FunctionReference<
      'query',
      'public',
      { paginationOpts: PaginationOptions },
      PaginationResult<{ author: string, content: string }>
    >
    setupPages({
      localQueryStore,
      paginatedQuery,
      args: {},
      pages: [
        [
          { author: 'Alice', content: 'Hello, world!' },
          { author: 'Bob', content: 'Hello, world!' },
        ],
      ],
      isDone: false,
    })

    insertAtTop({
      paginatedQuery,
      localQueryStore,
      item: { author: 'Sarah', content: 'Hello, world!' },
    })
    expect(
      getPaginatedQueryResults({ localQueryStore, query: paginatedQuery }),
    ).toEqual([
      { author: 'Sarah', content: 'Hello, world!' },
      { author: 'Alice', content: 'Hello, world!' },
      { author: 'Bob', content: 'Hello, world!' },
    ])
  })

  it('inserts at top multiple pages', () => {
    const localQueryStore = new LocalQueryStoreFake()
    const paginatedQuery = anyApi.messages!.list as FunctionReference<
      'query',
      'public',
      { paginationOpts: PaginationOptions },
      PaginationResult<{ author: string, content: string }>
    >
    setupPages({
      localQueryStore,
      paginatedQuery,
      args: {},
      pages: [
        [
          { author: 'Alice', content: 'Hello, world!' },
          { author: 'Bob', content: 'Hello, world!' },
        ],
        [
          { author: 'Charlie', content: 'Hello, world!' },
          { author: 'Dave', content: 'Hello, world!' },
        ],
      ],
      isDone: false,
    })
    insertAtTop({
      paginatedQuery,
      localQueryStore,
      item: { author: 'Sarah', content: 'Hello, world!' },
    })
    expect(
      getPaginatedQueryResults({ localQueryStore, query: paginatedQuery }),
    ).toEqual([
      { author: 'Sarah', content: 'Hello, world!' },
      { author: 'Alice', content: 'Hello, world!' },
      { author: 'Bob', content: 'Hello, world!' },
      { author: 'Charlie', content: 'Hello, world!' },
      { author: 'Dave', content: 'Hello, world!' },
    ])
  })

  it('respects filters', () => {
    const localQueryStore = new LocalQueryStoreFake()
    const paginatedQuery = anyApi.messages!.list as FunctionReference<
      'query',
      'public',
      { paginationOpts: PaginationOptions, channel?: string },
      PaginationResult<{ author: string, content: string }>
    >
    setupPages({
      localQueryStore,
      paginatedQuery,
      args: { channel: 'general' },
      pages: [
        [
          { author: 'Alice', content: 'Hello, world!' },
          { author: 'Bob', content: 'Hello, world!' },
        ],
      ],
      isDone: false,
    })
    setupPages({
      localQueryStore,
      paginatedQuery,
      args: { channel: 'marketing' },
      pages: [
        [
          { author: 'Charlie', content: 'Hello, world!' },
          { author: 'Dave', content: 'Hello, world!' },
        ],
      ],
      isDone: false,
    })

    insertAtTop({
      paginatedQuery,
      localQueryStore,
      argsToMatch: { channel: 'general' },
      item: { author: 'Sarah', content: 'Hello, world!' },
    })

    expect(
      getPaginatedQueryResults({
        localQueryStore,
        query: paginatedQuery,
        argsToMatch: { channel: 'general' },
      }),
    ).toEqual([
      { author: 'Sarah', content: 'Hello, world!' },
      { author: 'Alice', content: 'Hello, world!' },
      { author: 'Bob', content: 'Hello, world!' },
    ])
  })
})

describe('insertAtBottomIfLoaded', () => {
  it('does nothing when the last page is not loaded', () => {
    const localQueryStore = new LocalQueryStoreFake()
    const paginatedQuery = anyApi.messages!.list as FunctionReference<
      'query',
      'public',
      { paginationOpts: PaginationOptions },
      PaginationResult<{ author: string, rank: number }>
    >
    setupPages({
      localQueryStore,
      paginatedQuery,
      args: {},
      pages: [[{ author: 'Alice', rank: 10 }]],
      isDone: false,
    })
    insertAtBottomIfLoaded({
      paginatedQuery,
      localQueryStore,
      item: { author: 'Sarah', rank: 99 },
    })
    expect(
      getPaginatedQueryResults({ localQueryStore, query: paginatedQuery }),
    ).toEqual([{ author: 'Alice', rank: 10 }])
  })

  it('inserts at the bottom when the last page is loaded', () => {
    const localQueryStore = new LocalQueryStoreFake()
    const paginatedQuery = anyApi.messages!.list as FunctionReference<
      'query',
      'public',
      { paginationOpts: PaginationOptions },
      PaginationResult<{ author: string, rank: number }>
    >
    setupPages({
      localQueryStore,
      paginatedQuery,
      args: {},
      pages: [[{ author: 'Alice', rank: 10 }]],
      isDone: true,
    })
    insertAtBottomIfLoaded({
      paginatedQuery,
      localQueryStore,
      item: { author: 'Sarah', rank: 99 },
    })
    expect(
      getPaginatedQueryResults({ localQueryStore, query: paginatedQuery }),
    ).toEqual([
      { author: 'Alice', rank: 10 },
      { author: 'Sarah', rank: 99 },
    ])
  })
})

describe('optimisticallyUpdateValueInPaginatedQuery', () => {
  type Item = { author: string, content: string }
  type ChannelQuery = FunctionReference<
    'query',
    'public',
    { paginationOpts: PaginationOptions, channel?: string },
    PaginationResult<Item>
  >
  const paginatedQuery = anyApi.messages!.list as ChannelQuery

  it('maps updateValue over every loaded page with matching args', () => {
    const localQueryStore = new LocalQueryStoreFake()
    setupPages({
      localQueryStore,
      paginatedQuery,
      args: { channel: 'general' },
      pages: [
        [
          { author: 'Alice', content: 'hi' },
          { author: 'Bob', content: 'hi' },
        ],
        [{ author: 'Charlie', content: 'hi' }],
      ],
      isDone: false,
    })

    optimisticallyUpdateValueInPaginatedQuery(
      localQueryStore,
      paginatedQuery,
      { channel: 'general' },
      item => ({ ...item, content: 'edited' }),
    )

    expect(
      getPaginatedQueryResults({
        localQueryStore,
        query: paginatedQuery,
        argsToMatch: { channel: 'general' },
      }),
    ).toEqual([
      { author: 'Alice', content: 'edited' },
      { author: 'Bob', content: 'edited' },
      { author: 'Charlie', content: 'edited' },
    ])
  })

  it('skips pages with different args and unloaded pages', () => {
    const localQueryStore = new LocalQueryStoreFake()
    setupPages({
      localQueryStore,
      paginatedQuery,
      args: { channel: 'general' },
      pages: [[{ author: 'Alice', content: 'hi' }]],
      isDone: false,
    })
    setupPages({
      localQueryStore,
      paginatedQuery,
      args: { channel: 'marketing' },
      pages: [[{ author: 'Dave', content: 'hi' }]],
      isDone: false,
    })
    // A page of the matching query that has not loaded yet (value undefined).
    const unloadedArgs = {
      channel: 'general',
      paginationOpts: { cursor: 'cursor0', id: 'unloaded', numItems: 10 },
    }
    localQueryStore.setQuery(paginatedQuery, unloadedArgs, undefined)

    optimisticallyUpdateValueInPaginatedQuery(
      localQueryStore,
      paginatedQuery,
      { channel: 'general' },
      item => ({ ...item, content: 'edited' }),
    )

    // Matching loaded page updated… (read from the store directly: the
    // helper walking the cursor chain would trip over the unloaded page)
    const loadedGeneral = localQueryStore
      .getAllQueries(paginatedQuery)
      .find(q =>
        (q.args as { channel?: string }).channel === 'general'
        && q.value !== undefined,
      )
    expect(loadedGeneral?.value?.page).toEqual([{ author: 'Alice', content: 'edited' }])
    // …page with different args untouched…
    expect(
      getPaginatedQueryResults({
        localQueryStore,
        query: paginatedQuery,
        argsToMatch: { channel: 'marketing' },
      }),
    ).toEqual([{ author: 'Dave', content: 'hi' }])
    // …and the unloaded page stays unloaded.
    expect(localQueryStore.getQuery(paginatedQuery, unloadedArgs)).toBeUndefined()
  })
})

describe('insertAtPosition', () => {
  const descPages = [
    [
      { author: 'Dave', rank: 40 },
      { author: 'Charlie', rank: 30 },
    ],
    [
      { author: 'Bob', rank: 20 },
      { author: 'Alice', rank: 10 },
    ],
  ]
  const ascPages = [
    [
      { author: 'Alice', rank: 10 },
      { author: 'Bob', rank: 20 },
    ],
    [
      { author: 'Charlie', rank: 30 },
      { author: 'Dave', rank: 40 },
    ],
  ]

  type Item = { author: string, rank: number }
  type RankedQuery = FunctionReference<
    'query',
    'public',
    { paginationOpts: PaginationOptions },
    PaginationResult<Item>
  >

  describe('descending', () => {
    const paginatedQuery = anyApi.messages!.list as RankedQuery

    it('inserts in middle', () => {
      const localQueryStore = new LocalQueryStoreFake()
      setupPages({
        localQueryStore,
        paginatedQuery,
        args: {},
        pages: descPages,
        isDone: false,
      })
      insertAtPosition({
        paginatedQuery,
        localQueryStore,
        item: { author: 'Sarah', rank: 15 },
        sortOrder: 'desc',
        sortKeyFromItem: item => item.rank,
      })
      expect(
        getPaginatedQueryResults({ localQueryStore, query: paginatedQuery }),
      ).toEqual([
        { author: 'Dave', rank: 40 },
        { author: 'Charlie', rank: 30 },
        { author: 'Bob', rank: 20 },
        { author: 'Sarah', rank: 15 },
        { author: 'Alice', rank: 10 },
      ])
    })

    it('inserts at top', () => {
      const localQueryStore = new LocalQueryStoreFake()
      setupPages({
        localQueryStore,
        paginatedQuery,
        args: {},
        pages: descPages,
        isDone: false,
      })
      insertAtPosition({
        paginatedQuery,
        localQueryStore,
        item: { author: 'Sarah', rank: 55 },
        sortOrder: 'desc',
        sortKeyFromItem: item => item.rank,
      })
      expect(
        getPaginatedQueryResults({ localQueryStore, query: paginatedQuery }),
      ).toEqual([
        { author: 'Sarah', rank: 55 },
        { author: 'Dave', rank: 40 },
        { author: 'Charlie', rank: 30 },
        { author: 'Bob', rank: 20 },
        { author: 'Alice', rank: 10 },
      ])
    })

    it('inserts at bottom if list is done', () => {
      const localQueryStore = new LocalQueryStoreFake()
      setupPages({
        localQueryStore,
        paginatedQuery,
        args: {},
        pages: descPages,
        isDone: true,
      })
      insertAtPosition({
        paginatedQuery,
        localQueryStore,
        item: { author: 'Sarah', rank: 5 },
        sortOrder: 'desc',
        sortKeyFromItem: item => item.rank,
      })
      expect(
        getPaginatedQueryResults({ localQueryStore, query: paginatedQuery }),
      ).toEqual([
        { author: 'Dave', rank: 40 },
        { author: 'Charlie', rank: 30 },
        { author: 'Bob', rank: 20 },
        { author: 'Alice', rank: 10 },
        { author: 'Sarah', rank: 5 },
      ])
    })

    it('does not insert at bottom if list is still loading', () => {
      const localQueryStore = new LocalQueryStoreFake()
      setupPages({
        localQueryStore,
        paginatedQuery,
        args: {},
        pages: descPages,
        isDone: false,
      })
      insertAtPosition({
        paginatedQuery,
        localQueryStore,
        item: { author: 'Sarah', rank: 5 },
        sortOrder: 'desc',
        sortKeyFromItem: item => item.rank,
      })
      expect(
        getPaginatedQueryResults({ localQueryStore, query: paginatedQuery }),
      ).toEqual([
        { author: 'Dave', rank: 40 },
        { author: 'Charlie', rank: 30 },
        { author: 'Bob', rank: 20 },
        { author: 'Alice', rank: 10 },
      ])
    })

    it('inserts on page boundary', () => {
      const localQueryStore = new LocalQueryStoreFake()
      setupPages({
        localQueryStore,
        paginatedQuery,
        args: {},
        pages: descPages,
        isDone: false,
      })
      insertAtPosition({
        paginatedQuery,
        localQueryStore,
        item: { author: 'Sarah', rank: 29 },
        sortOrder: 'desc',
        sortKeyFromItem: item => item.rank,
      })
      expect(
        getPaginatedQueryResults({ localQueryStore, query: paginatedQuery }),
      ).toEqual([
        { author: 'Dave', rank: 40 },
        { author: 'Charlie', rank: 30 },
        { author: 'Sarah', rank: 29 },
        { author: 'Bob', rank: 20 },
        { author: 'Alice', rank: 10 },
      ])
    })
  })

  describe('ascending', () => {
    const paginatedQuery = anyApi.messages!.list as RankedQuery

    it('inserts in middle', () => {
      const localQueryStore = new LocalQueryStoreFake()
      setupPages({
        localQueryStore,
        paginatedQuery,
        args: {},
        pages: ascPages,
        isDone: false,
      })
      insertAtPosition({
        paginatedQuery,
        localQueryStore,
        item: { author: 'Sarah', rank: 15 },
        sortOrder: 'asc',
        sortKeyFromItem: item => item.rank,
      })
      expect(
        getPaginatedQueryResults({ localQueryStore, query: paginatedQuery }),
      ).toEqual([
        { author: 'Alice', rank: 10 },
        { author: 'Sarah', rank: 15 },
        { author: 'Bob', rank: 20 },
        { author: 'Charlie', rank: 30 },
        { author: 'Dave', rank: 40 },
      ])
    })

    it('inserts at top', () => {
      const localQueryStore = new LocalQueryStoreFake()
      setupPages({
        localQueryStore,
        paginatedQuery,
        args: {},
        pages: ascPages,
        isDone: false,
      })
      insertAtPosition({
        paginatedQuery,
        localQueryStore,
        item: { author: 'Sarah', rank: 5 },
        sortOrder: 'asc',
        sortKeyFromItem: item => item.rank,
      })
      expect(
        getPaginatedQueryResults({ localQueryStore, query: paginatedQuery }),
      ).toEqual([
        { author: 'Sarah', rank: 5 },
        { author: 'Alice', rank: 10 },
        { author: 'Bob', rank: 20 },
        { author: 'Charlie', rank: 30 },
        { author: 'Dave', rank: 40 },
      ])
    })

    it('inserts at bottom if list is done', () => {
      const localQueryStore = new LocalQueryStoreFake()
      setupPages({
        localQueryStore,
        paginatedQuery,
        args: {},
        pages: ascPages,
        isDone: true,
      })
      insertAtPosition({
        paginatedQuery,
        localQueryStore,
        item: { author: 'Sarah', rank: 50 },
        sortOrder: 'asc',
        sortKeyFromItem: item => item.rank,
      })
      expect(
        getPaginatedQueryResults({ localQueryStore, query: paginatedQuery }),
      ).toEqual([
        { author: 'Alice', rank: 10 },
        { author: 'Bob', rank: 20 },
        { author: 'Charlie', rank: 30 },
        { author: 'Dave', rank: 40 },
        { author: 'Sarah', rank: 50 },
      ])
    })

    it('does not insert at bottom if list is still loading', () => {
      const localQueryStore = new LocalQueryStoreFake()
      setupPages({
        localQueryStore,
        paginatedQuery,
        args: {},
        pages: ascPages,
        isDone: false,
      })
      insertAtPosition({
        paginatedQuery,
        localQueryStore,
        item: { author: 'Sarah', rank: 50 },
        sortOrder: 'asc',
        sortKeyFromItem: item => item.rank,
      })
      expect(
        getPaginatedQueryResults({ localQueryStore, query: paginatedQuery }),
      ).toEqual([
        { author: 'Alice', rank: 10 },
        { author: 'Bob', rank: 20 },
        { author: 'Charlie', rank: 30 },
        { author: 'Dave', rank: 40 },
      ])
    })

    it('inserts on page boundary', () => {
      const localQueryStore = new LocalQueryStoreFake()
      setupPages({
        localQueryStore,
        paginatedQuery,
        args: {},
        pages: ascPages,
        isDone: false,
      })
      insertAtPosition({
        paginatedQuery,
        localQueryStore,
        item: { author: 'Sarah', rank: 21 },
        sortOrder: 'asc',
        sortKeyFromItem: item => item.rank,
      })
      expect(
        getPaginatedQueryResults({ localQueryStore, query: paginatedQuery }),
      ).toEqual([
        { author: 'Alice', rank: 10 },
        { author: 'Bob', rank: 20 },
        { author: 'Sarah', rank: 21 },
        { author: 'Charlie', rank: 30 },
        { author: 'Dave', rank: 40 },
      ])
    })
  })

  describe('argsToMatch', () => {
    type ChannelRankedQuery = FunctionReference<
      'query',
      'public',
      { paginationOpts: PaginationOptions, channel?: string, tags?: string[] },
      PaginationResult<Item>
    >
    const paginatedQuery = anyApi.messages!.list as ChannelRankedQuery

    it('only inserts into query groups whose primitive args match strictly', () => {
      const localQueryStore = new LocalQueryStoreFake()
      setupPages({
        localQueryStore,
        paginatedQuery,
        args: { channel: 'general' },
        pages: ascPages,
        isDone: false,
      })
      setupPages({
        localQueryStore,
        paginatedQuery,
        args: { channel: 'random' },
        pages: ascPages,
        isDone: false,
      })

      insertAtPosition({
        paginatedQuery,
        localQueryStore,
        argsToMatch: { channel: 'general' },
        item: { author: 'Sarah', rank: 15 },
        sortOrder: 'asc',
        sortKeyFromItem: item => item.rank,
      })

      expect(
        getPaginatedQueryResults({
          localQueryStore,
          query: paginatedQuery,
          argsToMatch: { channel: 'general' },
        }),
      ).toEqual([
        { author: 'Alice', rank: 10 },
        { author: 'Sarah', rank: 15 },
        { author: 'Bob', rank: 20 },
        { author: 'Charlie', rank: 30 },
        { author: 'Dave', rank: 40 },
      ])
      // The non-matching group is left untouched.
      expect(
        getPaginatedQueryResults({
          localQueryStore,
          query: paginatedQuery,
          argsToMatch: { channel: 'random' },
        }),
      ).toEqual(ascPages.flat())
    })

    it('never matches object/array argsToMatch values (strict === , upstream parity)', () => {
      const localQueryStore = new LocalQueryStoreFake()
      setupPages({
        localQueryStore,
        paginatedQuery,
        // Deep-equal but referentially distinct from the argsToMatch array
        // below — `insertAtPosition` deliberately compares with `===` (unlike
        // insertAtTop/insertAtBottomIfLoaded's structural compareValues).
        args: { tags: ['a'] },
        pages: ascPages,
        isDone: false,
      })

      insertAtPosition({
        paginatedQuery,
        localQueryStore,
        argsToMatch: { tags: ['a'] },
        item: { author: 'Sarah', rank: 15 },
        sortOrder: 'asc',
        sortKeyFromItem: item => item.rank,
      })

      // No group matched, so nothing was inserted.
      expect(
        getPaginatedQueryResults({ localQueryStore, query: paginatedQuery }),
      ).toEqual(ascPages.flat())
    })
  })
})

// PARITY: F-15
it('insertAtPosition finds a list whose args hold a bigint', () => {
  const paginatedQuery = anyApi.messages!.list as FunctionReference<'query', 'public', { room: bigint, paginationOpts: PaginationOptions }, PaginationResult<{ rank: number }>>
  const localQueryStore = new LocalQueryStoreFake()
  localQueryStore.setQuery(
    paginatedQuery,
    { room: 1n, paginationOpts: { cursor: null, id: 1, numItems: 10 } },
    { page: [{ rank: 30 }, { rank: 10 }], continueCursor: 'end', isDone: true },
  )
  insertAtPosition({ paginatedQuery, localQueryStore, item: { rank: 20 }, sortOrder: 'desc', sortKeyFromItem: item => item.rank })
  expect(getPaginatedQueryResults({ localQueryStore, query: paginatedQuery, argsToMatch: { room: 1n } }))
    .toEqual([{ rank: 30 }, { rank: 20 }, { rank: 10 }])
})
