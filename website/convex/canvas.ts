import type { MutationCtx } from './_generated/server'
import { internalMutation, mutation, query } from './_generated/server'
import { ConvexError, v } from 'convex/values'
import { admit, cooldown, spend } from './gate'

// THE CANVAS — the hero panel's instrument (2026-09-12, replacing the chat).
// A 21 × 11 grid every visitor paints on (odd both ways, so it has a
// centre cell). Every stroke is ONE ROW, appended
// and never patched: a cell with an ink, or a clear. The frame is never
// stored — `at` folds the rows up to a timestamp, which is what lets the
// panel scrub through the table's history with nothing but a query argument
// (`{ at: null }` reads now and stays subscribed).
//
// Shared-deployment guardrails: the table is public and unauthenticated. No
// free text lands in it (a cell index and one of three inks), writes ride a
// per-visitor bucket and a global per-minute budget, a clear rides a short
// cooldown and a small per-visitor allowance of its own, and every read
// is bounded because every write keeps the table under a cap — the oldest rows
// that no longer touch the frame are the first to go.
export const COLUMNS = 21
export const ROWS = 11
export const CELLS = COLUMNS * ROWS
export type Ink = 'signal' | 'graphite' | 'none'

// Must stay above CELLS + 1, the most rows a frame can need: one stroke per
// cell and the clear under them. The rest is history for the scrubber.
const MAX_STROKES = 600
const WINDOW_MS = 60_000
const GLOBAL_PER_WINDOW = 400
const CLEAR_COOLDOWN_MS = 8_000

export const ink = v.union(v.literal('signal'), v.literal('graphite'), v.literal('none'))

function blank(): Ink[] {
  return Array.from({ length: CELLS }, () => 'none')
}

/** The frame as the table stood at `at` — every stroke up to that instant, folded. */
export const at = query({
  args: { at: v.union(v.number(), v.null()) },
  handler: async (ctx, { at }): Promise<Ink[]> => {
    // Ascending `_creationTime` is the default order; bounded by the cap.
    const rows = await ctx.db.query('strokes').take(MAX_STROKES + 50)
    const frame = blank()
    for (const row of rows) {
      if (at !== null && row._creationTime > at) break
      if (row.kind === 'clear') frame.fill('none')
      else frame[row.cell] = row.ink
    }
    return frame
  },
})

/** The strip under the canvas: one tick per commit, in order. */
export const log = query({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query('strokes').take(MAX_STROKES + 50)
    return rows.map(row => ({ at: row._creationTime, clear: row.kind === 'clear' }))
  },
})

// The global budget — the same gate the switchboard and the console ride.
function spendStroke(ctx: MutationCtx) {
  return spend(ctx, 'canvas.writes', GLOBAL_PER_WINDOW, WINDOW_MS,
    'The canvas is cooling down — a lot of strokes this minute. Try again in a moment.')
}

// Keep the table under the cap. A row before the latest clear, or under a
// later stroke on the same cell, does not touch the current frame. The oldest
// of those are dropped, so a full table never refuses a stroke.
async function makeRoom(ctx: MutationCtx) {
  const rows = await ctx.db.query('strokes').take(MAX_STROKES + 50)
  const excess = rows.length - MAX_STROKES + 1
  if (excess <= 0) return
  const covered = new Set<number>()
  let cleared = false
  const spare = rows.toReversed().filter((row) => {
    if (cleared || (row.kind === 'paint' && covered.has(row.cell))) return true
    if (row.kind === 'clear') cleared = true
    else covered.add(row.cell)
    return false
  })
  for (const row of spare.reverse().slice(0, excess)) await ctx.db.delete(row._id)
}

export const paint = mutation({
  args: { cell: v.number(), ink },
  handler: async (ctx, { cell, ink }) => {
    if (!Number.isInteger(cell) || cell < 0 || cell >= CELLS) {
      throw new ConvexError('No such cell.')
    }
    await admit(ctx, 'canvas')
    await spendStroke(ctx)
    await makeRoom(ctx)
    await ctx.db.insert('strokes', { kind: 'paint', cell, ink })
  },
})

export const clear = mutation({
  args: {},
  handler: async (ctx) => {
    await admit(ctx, 'wipes')
    // One sweep every few seconds, tracked in `meta` like the chat's reset.
    await cooldown(ctx, 'canvas.clear', CLEAR_COOLDOWN_MS, 'The canvas was swept a moment ago — give it a few seconds.')
    await spendStroke(ctx)
    await makeRoom(ctx)
    await ctx.db.insert('strokes', { kind: 'clear' })
  },
})

// THE OPENING FRAME — what the canvas shows before anyone has touched it.
// A 21 × 11 picture, one character per cell: `#` signal, `+` graphite,
// `.` empty. "hi" in signal on the left; on the right a waving hand drawn
// in outline, graphite so it reads white on the dark plate, thumb on the
// left (the mirror of 👋).
const OPENING = [
  '.....................',
  '.....................',
  '...#.........+.+.....',
  '...#.......+.+.+.+...',
  '...###.#...+.+.+.+...',
  '...#.#.#..+......+...',
  '...#.#.#..+......+...',
  '...#.#.#...+....+....',
  '...#.#.#....++++.....',
  '.....................',
  '.....................',
]

/** Reset the table to the opening frame: `npx convex run canvas:seed`. */
export const seed = internalMutation({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query('strokes').take(MAX_STROKES + 50)
    for (const row of rows) await ctx.db.delete(row._id)
    for (const [y, line] of OPENING.entries()) {
      for (const [x, char] of [...line].entries()) {
        if (char === '.') continue
        const cell = y * COLUMNS + x
        await ctx.db.insert('strokes', { kind: 'paint', cell, ink: char === '#' ? 'signal' : 'graphite' })
      }
    }
  },
})
