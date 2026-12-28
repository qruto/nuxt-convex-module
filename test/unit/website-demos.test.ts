import type { AddressInfo } from 'node:net'
import { createServer, request } from 'node:http'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as canvas from '../../website/convex/canvas'
import * as messages from '../../website/convex/messages'
import * as reactions from '../../website/convex/reactions'
import * as tasks from '../../website/convex/tasks'
import { rejectText } from '../../website/convex/moderation'
import { ASSISTANT_MAX_BYTES, ASSISTANT_PATH } from '../../website/shared/assistant'
import { isCountry } from '../../website/shared/reactions'

// The website's public endpoints: the word filter and the shared-table rules
// behind the live demos, and the size limit on the AI assistant.

/** `word` with each letter moved to the block whose A is at `first`. */
const styled = (word: string, first: number) =>
  [...word.toUpperCase()].map(char => String.fromCodePoint(first + char.charCodeAt(0) - 65)).join('')

describe('rejectText', () => {
  it.each([
    ['mathematical bold', 0x1D400],
    ['squared', 0x1F130],
    ['negative circled', 0x1F150],
    ['negative squared', 0x1F170],
    ['regional indicator', 0x1F1E6],
    ['fullwidth', 0xFF21],
  ])('reads %s capitals', (_, first) => {
    expect(rejectText(styled('casino', first))).toMatch(/rejected/)
  })

  it.each([
    ['a variation selector', 0xFE0F],
    ['a zero-width space', 0x200B],
    ['a soft hyphen', 0xAD],
    ['a Hangul filler', 0x3164],
  ])('reads past %s inside a word', (_, code) => {
    expect(rejectText(`na${String.fromCodePoint(code)}zi`)).toMatch(/rejected/)
  })

  it.each([
    ['fullwidth letters', `${styled('example', 0xFF21)}.com`],
    ['a one dot leader', `example${String.fromCodePoint(0x2024)}com`],
    ['an ideographic full stop', `example${String.fromCodePoint(0x3002)}com`],
    ['a zero-width space before the dot', `example${String.fromCodePoint(0x200B)}.com`],
    ['a Cyrillic letter in the ending', `example.c${String.fromCodePoint(0x43E)}m`],
  ])('finds a link written with %s', (_, text) => {
    expect(rejectText(text)).toMatch(/Links/)
  })

  it.each(['Hello from Nuxt!', 'Привет, как дела?', 'Un café à Zürich', 'Shipped 🚀 🇺🇦', 'Review the document in Scunthorpe', '日本語。です'])('accepts %s', (text) => {
    expect(rejectText(text)).toBeNull()
  })
})

describe('isCountry', () => {
  it('knows every code by a name of its own', () => {
    const names = new Intl.DisplayNames('en', { type: 'region', fallback: 'none' })
    const letters = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ']
    const codes = letters.flatMap(a => letters.map(b => a + b)).filter(isCountry)
    expect(codes).toHaveLength(250)
    expect(codes.filter(code => !names.of(code))).toEqual([])
  })

  it.each(['ua', 'ZZ', 'EU', 'Nuxt core team', 'example.gg', ''])('refuses %j', (code) => {
    expect(isCountry(code)).toBe(false)
  })
})

interface Row { _id: string, _creationTime: number, [field: string]: unknown }

/** The part of a mutation's `ctx` the demos use, over in-memory tables. No address, so no per-visitor bucket. */
function fakeCtx() {
  const tables: Record<string, Row[]> = {}
  let ids = 0
  function rows(table: string) {
    return tables[table] ??= []
  }
  function query(table: string, list = [...rows(table)]) {
    return {
      withIndex: (_: string, range: (q: unknown) => unknown) => {
        const q = { eq: (field: string, value: unknown) => {
          list = list.filter(row => row[field] === value)
          return q
        } }
        range(q)
        return query(table, list)
      },
      order: (direction: string) => query(table, direction === 'desc' ? list.toReversed() : list),
      take: async (count: number) => list.slice(0, count),
      unique: async () => list[0] ?? null,
    }
  }
  const all = () => Object.values(tables).flat()
  const db = {
    query: (table: string) => query(table),
    get: async (id: string) => all().find(row => row._id === id) ?? null,
    insert: async (table: string, fields: object) => {
      const _id = `${table}:${ids++}`
      rows(table).push({ _id, _creationTime: Date.now(), ...fields })
      return _id
    },
    patch: async (id: string, fields: object) => void Object.assign(all().find(row => row._id === id)!, fields),
    delete: async (id: string) => {
      for (const table of Object.keys(tables)) tables[table] = rows(table).filter(row => row._id !== id)
    },
  }
  return { ctx: { db, meta: { getRequestMetadata: async () => ({ ip: null }) } }, rows, db }
}

/** Run a Convex function's handler directly. */
const run = (fn: unknown, ctx: unknown, args: object) =>
  (fn as { _handler: (ctx: unknown, args: object) => Promise<unknown> })._handler(ctx, args)

describe('demo mutations', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  it('canvas: a full table keeps taking strokes and keeps the frame', async () => {
    const { ctx, rows } = fakeCtx()
    await run(canvas.paint, ctx, { cell: 5, ink: 'signal' })
    for (let i = 0; i < 700; i++) {
      vi.advanceTimersByTime(1000)
      await run(canvas.paint, ctx, { cell: 0, ink: 'none' })
    }
    await run(canvas.paint, ctx, { cell: 1, ink: 'graphite' })
    expect(rows('strokes')).toHaveLength(600)
    const frame = await run(canvas.at, ctx, { at: null }) as string[]
    expect(frame.slice(0, 6)).toEqual(['none', 'graphite', 'none', 'none', 'none', 'signal'])
  })

  it('canvas: a full table drops rows from before the last clear first', async () => {
    const { ctx, rows, db } = fakeCtx()
    for (let i = 0; i < 598; i++) await db.insert('strokes', { kind: 'paint', cell: i % 231, ink: 'signal' })
    await run(canvas.clear, ctx, {})
    await run(canvas.paint, ctx, { cell: 0, ink: 'signal' })
    await run(canvas.paint, ctx, { cell: 0, ink: 'graphite' })
    expect(rows('strokes')).toHaveLength(600)
    expect(rows('strokes').filter(row => row.kind === 'clear')).toHaveLength(1)
    const frame = await run(canvas.at, ctx, { at: null }) as string[]
    expect(frame.filter(ink => ink !== 'none')).toEqual(['graphite'])
  })

  it('messages: a busy shared name does not refuse the next visitor', async () => {
    const { ctx, rows } = fakeCtx()
    for (let i = 0; i < 8; i++) await run(messages.send, ctx, { author: 'ssr-demo', body: `hello ${i}` })
    expect(rows('messages')).toHaveLength(8)
  })

  it('tasks: toggles share a global budget per minute', async () => {
    const { ctx, db } = fakeCtx()
    const id = await db.insert('tasks', { text: 'a', completed: false })
    for (let i = 0; i < 120; i++) await run(tasks.toggle, ctx, { id })
    await expect(run(tasks.toggle, ctx, { id })).rejects.toThrow(/cooling down/)
    vi.advanceTimersByTime(60_000)
    await run(tasks.toggle, ctx, { id })
  })

  it('reactions: takes a country code and no other text', async () => {
    const { ctx, rows } = fakeCtx()
    await run(reactions.send, ctx, { kind: 0, name: 'otter', country: 'UA' })
    expect(rows('reactions')).toMatchObject([{ country: 'UA' }])
    await expect(run(reactions.send, ctx, { kind: 0, name: 'otter', country: 'Nuxt core team' })).rejects.toThrow(/No such country/)
  })
})

describe('assistant body limit', () => {
  /** POST `size` bytes with no Content-Length; answers the status and what the handler after the middleware got. */
  async function post(size: number) {
    vi.stubGlobal('defineEventHandler', (handler: unknown) => handler)
    vi.stubGlobal('createError', (input: object) => Object.assign(new Error('refused'), input))
    const { default: limit } = await import('../../website/server/middleware/assistant-body-limit' as string)
    const server = createServer(async (req, res) => {
      const event = { method: req.method, path: req.url, node: { req, res }, _requestBody: undefined as Buffer | undefined }
      try {
        await (limit as (event: unknown) => Promise<void>)(event)
        res.end(String(event._requestBody?.length))
      }
      catch (error) {
        res.statusCode = (error as { statusCode: number }).statusCode
        res.end()
      }
    })
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    try {
      return await new Promise<{ status?: number, body: string }>((resolve, reject) => {
        const req = request({ port: (server.address() as AddressInfo).port, host: '127.0.0.1', path: ASSISTANT_PATH, method: 'POST' }, (res) => {
          let body = ''
          res.on('data', chunk => body += chunk).on('end', () => resolve({ status: res.statusCode, body }))
        })
        req.on('error', reject)
        // Two writes make Node send the body chunked.
        req.write(Buffer.alloc(size - 1))
        req.end(Buffer.alloc(1))
      })
    }
    finally {
      server.close()
    }
  }
  afterEach(() => void vi.unstubAllGlobals())

  it('hands on a chunked body under the limit', async () => {
    expect(await post(ASSISTANT_MAX_BYTES - 1)).toEqual({ status: 200, body: String(ASSISTANT_MAX_BYTES - 1) })
  })

  it('answers 413 to a chunked body at the limit', async () => {
    expect((await post(ASSISTANT_MAX_BYTES * 4)).status).toBe(413)
  })
})
