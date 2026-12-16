/**
 * Conway's Game of Life on a grid with many empty cells, for the dots behind the page
 * (`dither-trail.ts`). A cell lives on with two or three neighbours, and starts with three.
 *
 * One rule is extra: every cell has some energy, which gets less with each generation. A new
 * cell has the mean energy of its parents. A tired cell can die at any time, so a colony
 * always ends, also one that would blink forever.
 */

/** Cells by their place in the grid (`row * columns + column`), with their energy. */
export type Colony = Map<number, number>

/** What a cell loses in one generation: a colony lives for 45 generations at most. */
const TIRE = 1 / 45
/** Below this energy a cell can die, with this chance in each generation. */
const TIRED = 0.3
const FAIL = 0.22
/** A limit for the work in one generation. */
const MOST = 700

export function nextGeneration(
  colony: Colony,
  columns: number,
  rows: number,
  random: () => number = Math.random,
): Colony {
  /** For each place next to a living cell: how many there are, and their energy together. */
  const near = new Map<number, [count: number, energy: number]>()
  for (const [at, energy] of colony) {
    const x = at % columns
    const y = (at - x) / columns
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue
        const column = x + dx
        const row = y + dy
        if (column < 0 || row < 0 || column >= columns || row >= rows) continue
        const place = row * columns + column
        const seen = near.get(place)
        if (seen) {
          seen[0]++
          seen[1] += energy
        } else near.set(place, [1, energy])
      }
    }
  }
  const next: Colony = new Map()
  for (const [at, [count, together]] of near) {
    const own = colony.get(at)
    if (count !== 3 && !(count === 2 && own !== undefined)) continue
    const energy = (own ?? together / count) - TIRE
    if (energy <= 0 || (energy < TIRED && random() < FAIL)) continue
    next.set(at, energy)
    if (next.size >= MOST) break
  }
  return next
}

export type Shape = readonly (readonly [x: number, y: number])[]

/** Five cells that walk to the lower right. Turn it with the signs of `x` and `y`. */
export const GLIDER: Shape = [
  [0, -1],
  [1, 0],
  [-1, 1],
  [0, 1],
  [1, 1],
]

/** Five cells that grow into a colony for a long time: the R-pentomino. */
export const SPROUT: Shape = [
  [0, -1],
  [1, -1],
  [-1, 0],
  [0, 0],
  [0, 1],
]

/** A few random cells close together. Most of these clusters blink a few times and end. */
export const cluster = (random: () => number = Math.random): Shape =>
  Array.from({ length: 25 }, (_, at) => [(at % 5) - 2, Math.floor(at / 5) - 2] as const).filter(
    () => random() < 0.42,
  )
