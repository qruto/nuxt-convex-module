// PARITY: A-04, A-16
import { fileURLToPath } from 'node:url'
import { afterAll, describe, expect, it } from 'vitest'
import { createPage, setup, url } from '@nuxt/test-utils/e2e'
import { startConvexStub } from './helpers/convex-stub'

// `experimental.extractAsyncDataHandlers` moves an inline `useAsyncData`
// handler of a production client build into a chunk of its own, and leaves
// behind every variable that is a parameter of the function around it: the
// chunk then reads `args`, and nothing declares it. Only a real build with the
// flag on, fetching in a real browser, runs the handlers that way.

const stub = await startConvexStub({ queryValue: 'hello-from-convex' })
afterAll(() => stub.close())

await setup({
  rootDir: fileURLToPath(new URL('../fixtures/extract-handlers', import.meta.url)),
  server: true,
  browser: true,
  nuxtConfig: {
    convex: {
      url: stub.url,
    },
  },
})

describe('with extractAsyncDataHandlers on', () => {
  it('fetches both composables\' queries in the browser, and again on refresh', async () => {
    const page = await createPage()
    const text = (name: string) => page.locator(`[data-test="${name}"]`).textContent()
    await page.goto(url('/'), { waitUntil: 'hydration' })

    await page.locator('[data-test="refresh"]').click()
    await expect.poll(() => text('refreshes')).toContain('1')

    expect(await text('summary-error')).toContain('no-error')
    expect(await text('list-error')).toContain('no-error')
    expect(await text('summary')).toContain('hello-from-convex')
  })
})
