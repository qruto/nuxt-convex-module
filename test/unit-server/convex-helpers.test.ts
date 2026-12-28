// PARITY: D-01
// `import.meta.server` is truthy in this project. Upstream holds its cached
// subscriptions and creates the session ID in effects, which React never runs
// on the server.
import { makeFunctionReference } from 'convex/server'
import { describe, expect, it, vi } from 'vitest'
import { createSSRApp, defineComponent, h, provide } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { provideConvexQueryCache, useQuery } from '../../src/runtime/convex-helpers/vue/cache/index'
import { provideSession, useSessionId } from '../../src/runtime/convex-helpers/vue/sessions'
import { ConvexClientKey, type ConvexVueClient } from '../../src/runtime/vue/client'

describe('convex-helpers during a server render', () => {
  it('opens no cached subscription and creates no session ID', async () => {
    const onUpdate = vi.fn(() => () => {})
    const client = {
      watchQuery: vi.fn(() => ({ localQueryResult: () => undefined, onUpdate, journal: () => undefined })),
      logger: { warn: vi.fn() },
    } as unknown as ConvexVueClient
    const idGenerator = vi.fn(() => 'session-1')
    const query = makeFunctionReference<'query', { id: string }, string>('test:query')
    let sessionId: unknown = 'unset'

    const Child = defineComponent({
      setup() {
        const result = useQuery(query, { id: 'one' })
        sessionId = useSessionId()[0].value
        return () => h('p', String(result.value))
      },
    })
    const Providers = defineComponent({
      setup() {
        provideConvexQueryCache()
        provideSession({ ssrFriendly: true, idGenerator })
        return () => h(Child)
      },
    })
    const html = await renderToString(createSSRApp(defineComponent({
      setup() {
        provide(ConvexClientKey, client)
        return () => h(Providers)
      },
    })))

    expect(html).toBe('<p>undefined</p>')
    expect(onUpdate).not.toHaveBeenCalled()
    expect(sessionId).toBeUndefined()
    expect(idGenerator).not.toHaveBeenCalled()
  })

  // A server render would log every 3 s until the request's app is collected.
  it('starts no debug logging for the query cache', async () => {
    const setInterval = vi.spyOn(globalThis, 'setInterval')
    const client = { watchQuery: vi.fn(), logger: { warn: vi.fn() } } as unknown as ConvexVueClient
    const Cache = defineComponent({
      setup() {
        provideConvexQueryCache({ debug: true })
        const Child = defineComponent({
          setup() {
            useQuery(makeFunctionReference<'query', { id: string }, string>('test:query'), { id: 'one' })
            return () => null
          },
        })
        return () => h(Child)
      },
    })
    await renderToString(createSSRApp(defineComponent({
      setup() {
        provide(ConvexClientKey, client)
        return () => h(Cache)
      },
    })))
    expect(setInterval).not.toHaveBeenCalled()
    setInterval.mockRestore()
  })
})

// PARITY: F-16
it('gives each server render a session ID of its own where Node has a sessionStorage', async () => {
  const stored = new Map<string, string>()
  vi.stubGlobal('sessionStorage', {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => void stored.set(key, value),
  })
  const ids: unknown[] = []
  const Child = defineComponent({
    setup() {
      ids.push(useSessionId()[0].value)
      return () => null
    },
  })
  const Session = defineComponent({
    setup() {
      provideSession()
      return () => h(Child)
    },
  })
  const client = { watchQuery: vi.fn(), logger: { warn: vi.fn() } } as unknown as ConvexVueClient
  const render = () => renderToString(createSSRApp(defineComponent({
    setup() {
      provide(ConvexClientKey, client)
      return () => h(Session)
    },
  })))
  try {
    await render()
    await render()
  }
  finally {
    vi.unstubAllGlobals()
  }
  expect(ids[0]).toEqual(expect.any(String))
  expect(ids[1]).toEqual(expect.any(String))
  expect(ids[1]).not.toBe(ids[0])
  expect(stored.size).toBe(0)
})
