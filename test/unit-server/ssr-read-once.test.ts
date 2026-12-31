// PARITY: A-23
// Runs in the `unit-server` project, where `import.meta.server` is truthy as
// in Nuxt's server bundle. `useAsyncData` is a stand-in that runs the handler
// the way a server render does; the real one is covered by test/e2e/basic.test.ts.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import type { FunctionReference } from 'convex/server'
import { readOnce } from '../../src/runtime/nuxt/read-once'

const fetchQuery = vi.fn(async (..._args: unknown[]): Promise<unknown> => 'value')
vi.mock('../../src/runtime/nuxt/index', () => ({ fetchQuery }))
vi.mock('../../src/runtime/vue/client', async original => ({ ...await original<object>(), useConvex: () => undefined }))

let nuxtApp = {}
vi.mock('#app', () => ({
  useNuxtApp: () => nuxtApp,
  useRuntimeConfig: () => ({ public: { convex: { url: 'https://example.convex.cloud' } } }),
  useState: () => ref(null),
  useAsyncData: (_key: string, handler: () => Promise<unknown>) => {
    const data = ref<unknown>(null)
    const error = ref<unknown>(null)
    const execute = () => handler().then((value) => {
      data.value = value
    }, (thrown) => {
      error.value = thrown
    })
    const settled = execute()
    const result = { data, error, status: ref('success'), refresh: execute }
    return Object.assign(settled.then(() => result), result)
  },
}))

const { useAsyncQuery } = await import('../../src/runtime/nuxt/composables/use-async-query')
const { useAsyncPaginatedQuery } = await import('../../src/runtime/nuxt/composables/use-async-paginated-query')

const list = 'messages:list' as unknown as FunctionReference<'query'>

describe('a query read more than once in one server render', () => {
  beforeEach(() => {
    nuxtApp = {}
    fetchQuery.mockReset()
    fetchQuery.mockResolvedValue('value')
  })

  it('is fetched once, whether the reads overlap or follow each other', async () => {
    const together = [useAsyncQuery(list, { a: 1 }), useAsyncQuery(list, { a: 1 }, { key: 'mine' })]
    await Promise.all(together)
    const later = await useAsyncQuery(list, { a: 1 })
    expect(fetchQuery).toHaveBeenCalledTimes(1)
    expect([...together, later].map(read => read.data.value)).toEqual(['value', 'value', 'value'])
  })

  it('is fetched again for other args, another token and another render', async () => {
    await useAsyncQuery(list, { a: 1 })
    await useAsyncQuery(list, { a: 2 })
    await useAsyncQuery(list, { a: 1 }, { token: 'jwt-ada' })
    await useAsyncQuery(list, { a: 1 }, { token: 'jwt-bob' })
    nuxtApp = {}
    await useAsyncQuery(list, { a: 1 })
    expect(fetchQuery).toHaveBeenCalledTimes(5)
  })

  it('is fetched again by refresh, and after a read that failed', async () => {
    fetchQuery.mockRejectedValueOnce(new Error('down'))
    const failed = await useAsyncQuery(list, {})
    expect(failed.error.value?.message).toBe('down')
    const read = await useAsyncQuery(list, {})
    expect(read.data.value).toBe('value')
    fetchQuery.mockResolvedValue('newer')
    await read.refresh()
    expect(read.data.value).toBe('newer')
    expect(fetchQuery).toHaveBeenCalledTimes(3)
  })

  it('shares a paginated query\'s first page, by its size', async () => {
    fetchQuery.mockResolvedValue({ page: [], isDone: true, continueCursor: '' })
    await useAsyncPaginatedQuery(list as never, {} as never, { initialNumItems: 5 })
    await useAsyncPaginatedQuery(list as never, {} as never, { initialNumItems: 5 })
    await useAsyncPaginatedQuery(list as never, {} as never, { initialNumItems: 10 })
    expect(fetchQuery).toHaveBeenCalledTimes(2)
  })
})

describe('readOnce', () => {
  it('hands callers of a failed read its error, and reports it nowhere else', async () => {
    const render = {}
    const read = vi.fn(async () => {
      throw new Error('down')
    })
    const calls = [readOnce(render, 'key', read), readOnce(render, 'key', read)]
    await expect(calls[0]).rejects.toThrow('down')
    await expect(calls[1]).rejects.toThrow('down')
    expect(read).toHaveBeenCalledTimes(1)
  })
})
