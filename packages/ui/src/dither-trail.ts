/**
 * Dither dots behind the page that answer the pointer. Decorative, and very quiet.
 *
 * - A trail: the pointer wakes the dots it passes. For a mouse or a pen.
 * - A wave: a click or a tap sends one over most of the page. Its shape, speed and gaps are
 *   random each time, so it is never a circle, and no two are the same.
 *
 * - Life: both leave a few living dots, which follow the rules of the Game of Life (`life.ts`)
 *   for some seconds and die out.
 *
 * Every dot has its own random wait and its own random time, so nothing starts or ends in a
 * line: the trail comes up behind the pointer in bits, and a few bits stay for long. A dot
 * shows while it is stronger than its gate: its place in the Bayer matrix, as everywhere in
 * `dither.ts`, with some noise, so the pattern is loose.
 *
 * The dots belong to the page, not to the window: they stay with the text when the page scrolls.
 * The canvas is a little taller than the window and moves along the page in steps (`shift`), so
 * a long page costs the same as a short one.
 *
 * Other code can add pointers and waves (`ditherTrail()`): nibras.co draws the pointers of its
 * other visitors (`apps/web/src/scripts/live.ts`).
 *
 * It draws only while a dot is awake: nothing runs when the pointer rests. With reduced motion
 * it does nothing.
 */
import { inkOf, onThemeChange, reducedMotion, threshold } from "./dither"
import { cluster, type Colony, GLIDER, nextGeneration, type Shape, SPROUT } from "./life"

/** The size of a dot, in CSS pixels. */
const PX = 3
/** How far the pointer wakes dots, in dots: when it is slow, and when it is fast. */
const REACH = [7, 24] as const
/** The strongest a dot gets, from 0 to 1. About a third of the dots show at most. */
const PEAK = 0.36
/** A dot of the trail waits up to `wait` seconds, then shows for `short` to `long` seconds. */
const TRAIL = { wait: 0.55, short: 0.25, long: 2.6 }
/**
 * A wave, each value between two limits: how far it goes (a part of the longer side of the
 * window), its time in seconds, how much it slows down, how strongly its edge bends, and how
 * many places it drops something living.
 */
const WAVE = {
  reach: [0.5, 0.85],
  time: [1.5, 2.6],
  slows: [1.3, 2.4],
  bend: [0.3, 0.6],
  drops: [7, 14],
  peak: 0.46,
  late: 0.7,
} as const
/** How much of a gate is noise, from 0 (the plain Bayer matrix) to 1. */
const NOISE = 0.45
/** Life: the seconds between two generations, and how far the trail goes to drop a cluster. */
const LIFE = { step: 0.1, every: [70, 170] } as const
/** A pointer that moves further than this in one step, in dots, starts a new trail there. */
const JUMP = 160
/** The pointer of this window. Other pointers have other names. */
const SELF = "self"

/** A pointer, in dots of the page: where it is, and where its trail is, a little behind. */
interface Pointer {
  target: { x: number; y: number }
  head: { x: number; y: number }
  /** How far the trail still goes before it drops a cluster. */
  left: number
}

/** What other code can do with the dots. Places are CSS pixels of the page. */
export interface DitherTrail {
  /** Moves the pointer with this name, and makes it if it is new. */
  move: (name: string, x: number, y: number) => void
  /** Removes the pointer with this name. Its dots end by themselves. */
  leave: (name: string) => void
  /** Sends a wave from a place. */
  wave: (x: number, y: number) => void
}

let trail: DitherTrail | undefined
/** The dots of this page, when the page has them. */
export const ditherTrail = () => trail

interface Box {
  left: number
  top: number
  right: number
  bottom: number
}

const EMPTY: Box = { left: Infinity, top: Infinity, right: -1, bottom: -1 }

const around = (a: Box, b: Box): Box => ({
  left: Math.min(a.left, b.left),
  top: Math.min(a.top, b.top),
  right: Math.max(a.right, b.right),
  bottom: Math.max(a.bottom, b.bottom),
})

export function startDitherTrail(canvas: HTMLCanvasElement): DitherTrail {
  const context = canvas.getContext("2d")!
  let columns = 0
  /** The rows of the canvas, and of the window. */
  let rows = 0
  let view = 0
  /** The row of the page at the top of the canvas. */
  let origin = 0
  /** For each dot: how strong it is, when it shows (in seconds), and for how long. */
  let strength = new Float32Array(0)
  let shows = new Float64Array(0)
  let lasts = new Float32Array(0)
  /** For each dot: what it must pass to show. */
  let gates = new Float32Array(0)
  let image: ImageData
  let dots: Uint32Array
  let ink = 0
  let frame = 0
  let last = 0
  const pointers = new Map<string, Pointer>()
  /** The part of the grid that has dots awake, so a frame does not read the others. */
  let box = EMPTY
  let colony: Colony = new Map()
  /** What a wave will drop, and when. */
  let drops: { shape: Shape; x: number; y: number; at: number }[] = []
  let born = 0

  /** The canvas is on the page at its `origin`. */
  const place = () => (canvas.style.top = `${origin * PX}px`)

  const resize = () => {
    columns = Math.ceil(document.documentElement.clientWidth / PX)
    view = Math.ceil(innerHeight / PX)
    // A third of a window above and below: the page can scroll that far before the canvas moves.
    const spare = Math.ceil(view / 3)
    rows = view + spare * 2
    origin = Math.floor(scrollY / PX) - spare
    canvas.width = columns
    canvas.height = rows
    canvas.style.width = `${columns * PX}px`
    canvas.style.height = `${rows * PX}px`
    place()
    const count = columns * rows
    strength = new Float32Array(count)
    shows = new Float64Array(count)
    lasts = new Float32Array(count)
    gates = Float32Array.from({ length: count }, (_, at) => {
      const matrix = threshold(at % columns, Math.floor(at / columns)) / 255
      return matrix * (1 - NOISE) + Math.random() * NOISE
    })
    image = context.createImageData(columns, rows)
    dots = new Uint32Array(image.data.buffer)
    box = EMPTY
    colony = new Map()
    drops = []
  }

  /** Move the canvas down the page by some rows. Dots that are awake stay where they are on the page. */
  const shift = (by: number) => {
    origin += by
    place()
    // Nothing is awake, so every dot is clear.
    if (!frame) return
    const cells = by * columns
    if (Math.abs(by) >= rows) {
      strength.fill(0)
      dots.fill(0)
      colony = new Map()
      drops = []
      box = EMPTY
    } else {
      // The gates move too, so a dot keeps its gate. The rows that come in take old gates.
      for (const part of [strength, shows, lasts, gates, dots]) {
        if (cells > 0) part.copyWithin(0, cells)
        else part.copyWithin(-cells, 0, part.length + cells)
      }
      for (const part of [strength, dots]) {
        if (cells > 0) part.fill(0, part.length - cells)
        else part.fill(0, 0, -cells)
      }
      const moved: Colony = new Map()
      for (const [at, energy] of colony) {
        if (at - cells >= 0 && at - cells < strength.length) moved.set(at - cells, energy)
      }
      colony = moved
      for (const drop of drops) drop.y -= by
      const top = Math.max(0, box.top - by)
      const bottom = Math.min(rows - 1, box.bottom - by)
      box = top > bottom ? EMPTY : { ...box, top, bottom }
    }
    context.putImageData(image, 0, 0)
  }

  /** The page scrolled: keep the canvas around the window. */
  const follow = () => {
    if (!columns) return
    // The pointer is at a new place on the page, with no line from the old one.
    pointers.delete(SELF)
    const top = Math.floor(scrollY / PX)
    const least = (rows - view) >> 3
    if (top - origin >= least && origin + rows - top - view >= least) return
    shift(top - ((rows - view) >> 1) - origin)
  }

  const readInk = () => {
    const [red, green, blue, alpha] = inkOf(canvas)
    ink = ((alpha << 24) | (blue << 16) | (green << 8) | red) >>> 0
  }

  /** The part of the grid that a circle can touch. */
  const square = (x: number, y: number, reach: number): Box => ({
    left: Math.max(0, Math.floor(x - reach)),
    top: Math.max(0, Math.floor(y - reach)),
    right: Math.min(columns - 1, Math.ceil(x + reach)),
    bottom: Math.min(rows - 1, Math.ceil(y + reach)),
  })

  /** Wake the dots around a place on the canvas. */
  const wake = (x: number, y: number, reach: number, now: number) => {
    const part = square(x, y, reach)
    if (part.left > part.right || part.top > part.bottom) return
    for (let row = part.top; row <= part.bottom; row++) {
      for (let column = part.left; column <= part.right; column++) {
        const far = ((column - x) ** 2 + (row - y) ** 2) / reach ** 2
        if (far >= 1) continue
        const at = row * columns + column
        const value = PEAK * (1 - far) ** 2
        if (strength[at] === 0) {
          shows[at] = now + Math.random() * TRAIL.wait
          // Most dots are short, and a few stay: the loose bits at the end of the trail.
          lasts[at] = TRAIL.short + (TRAIL.long - TRAIL.short) * Math.random() ** 3
        }
        if (value > strength[at]!) strength[at] = value
      }
    }
    box = around(box, part)
  }

  const between = (low: number, high: number) => low + (high - low) * Math.random()

  /** Put living dots on the grid. Each shape is turned at random. */
  const settle = (shape: Shape, x: number, y: number) => {
    const flipX = Math.random() < 0.5 ? 1 : -1
    const flipY = Math.random() < 0.5 ? 1 : -1
    const energy = between(0.6, 1)
    for (const [dx, dy] of shape) {
      const column = Math.round(x) + dx * flipX
      const row = Math.round(y) + dy * flipY
      if (column < 0 || row < 0 || column >= columns || row >= rows) continue
      colony.set(row * columns + column, energy)
    }
  }

  /** The next generation when it is time, and the part of the grid that the colony is in. */
  const live = (now: number) => {
    if (drops.length) {
      for (const drop of drops) if (drop.at <= now) settle(drop.shape, drop.x, drop.y)
      drops = drops.filter((drop) => drop.at > now)
    }
    if (!colony.size) return
    if (now - born >= LIFE.step) {
      colony = nextGeneration(colony, columns, rows)
      born = now
    }
    for (const at of colony.keys()) {
      const x = at % columns
      const y = (at - x) / columns
      box = around(box, { left: x, top: y, right: x, bottom: y })
    }
  }

  /** Draw the part of the grid in use, and shrink it to the dots that are still awake. */
  const draw = (now: number) => {
    live(now)
    const { left, top, right, bottom } = box
    if (right < left || bottom < top) return
    const next = { ...EMPTY }
    for (let y = top; y <= bottom; y++) {
      for (let x = left; x <= right; x++) {
        const at = y * columns + x
        let value = 0
        let awake = false
        if (strength[at]! > 0) {
          const part = (now - shows[at]!) / lasts[at]!
          if (part >= 1) strength[at] = 0
          else awake = true
          if (part >= 0 && part < 1) value = strength[at]! * (1 - part * part)
        }
        if (awake) {
          if (x < next.left) next.left = x
          if (x > next.right) next.right = x
          if (y < next.top) next.top = y
          next.bottom = y
        }
        dots[at] = value > gates[at]! ? ink : 0
      }
    }
    // The colony stays in the next frame's part, so a cell that dies there is cleared.
    for (const at of colony.keys()) {
      dots[at] = ink
      const x = at % columns
      const y = (at - x) / columns
      next.left = Math.min(next.left, x)
      next.right = Math.max(next.right, x)
      next.top = Math.min(next.top, y)
      next.bottom = Math.max(next.bottom, y)
    }
    context.putImageData(image, 0, 0, left, top, right - left + 1, bottom - top + 1)
    box = next
  }

  const tick = (time: number) => {
    const now = time / 1000
    const seconds = Math.max(0, Math.min(0.05, now - last))
    last = now
    let moving = false
    const ease = 1 - Math.exp(-seconds * 14)
    for (const pointer of pointers.values()) {
      const { target, head } = pointer
      const gap = Math.hypot(target.x - head.x, target.y - head.y)
      if (gap <= 0.3) continue
      if (gap > JUMP) {
        pointer.head = { ...target }
        continue
      }
      moving = true
      const dx = (target.x - head.x) * ease
      const dy = (target.y - head.y) * ease
      const distance = Math.hypot(dx, dy)
      if (distance === 0) continue
      const speed = Math.min(1, distance / Math.max(seconds, 0.001) / 400)
      const reach = REACH[0] + (REACH[1] - REACH[0]) * speed
      const steps = Math.ceil(distance / (reach / 3))
      for (let step = 1; step <= steps; step++) {
        const x = head.x + (dx * step) / steps
        const y = head.y + (dy * step) / steps
        wake(x, y - origin, reach, now)
      }
      pointer.head = { x: head.x + dx, y: head.y + dy }
      pointer.left -= distance
      if (pointer.left < 0) {
        pointer.left = between(...LIFE.every)
        const { x, y } = pointer.head
        settle(cluster(), x + between(-8, 8), y - origin + between(-8, 8))
      }
    }
    draw(now)
    frame =
      moving || drops.length || colony.size || box.right >= 0 ? requestAnimationFrame(tick) : 0
  }

  const run = () => {
    // The first use: a page where nobody moves or clicks has an empty canvas.
    if (!columns) resize()
    if (frame) return
    readInk()
    // One frame back: the clock of a frame can start before the event that asks for it.
    last = performance.now() / 1000 - 1 / 60
    frame = requestAnimationFrame(tick)
  }

  /**
   * A smooth random field over the page, from about -1 to 1: a few long waves in random
   * directions. It bends the edge of a wave and leaves gaps in it.
   */
  const field = (size: number) => {
    const parts = Array.from({ length: 4 }, (_, at) => {
      const angle = between(0, Math.PI * 2)
      const turns = (between(0.6, 1.5) * (at + 1) * Math.PI) / size
      return [
        Math.cos(angle) * turns,
        Math.sin(angle) * turns,
        between(0, Math.PI * 2),
        1 / (at + 1),
      ]
    })
    return (x: number, y: number) => {
      let sum = 0
      for (const [fx, fy, shift, weight] of parts)
        sum += Math.sin(x * fx! + y * fy! + shift!) * weight!
      return sum / 1.5
    }
  }

  /**
   * A click at a place on the page: choose when each dot of the wave shows. The frames after it
   * only draw.
   */
  const send = (pageX: number, pageY: number) => {
    if (reducedMotion()) return
    run()
    const start = performance.now() / 1000
    const x = pageX / PX
    const y = pageY / PX - origin
    // A wave is as large as the window, not as the canvas.
    const long = Math.max(columns, view)
    const reach = between(...WAVE.reach) * long
    const time = between(...WAVE.time)
    const slows = between(...WAVE.slows)
    const bend = between(...WAVE.bend)
    const edge = field(long * 0.6)
    const gaps = field(long * 0.45)
    /** The way to a dot as the wave sees it, as a part of its reach. */
    const way = (column: number, row: number) =>
      (Math.hypot(column - x, row - y) * (1 + bend * edge(column, row))) / reach
    /** The seconds until the wave is there: it starts fast and slows down. */
    const arrives = (part: number) => time * (1 - (1 - part) ** (1 / slows))

    // The wave can reach this far where its edge bends out. It stops a little outside the
    // window: the rest of the canvas is spare room for the scroll, and nobody sees it now.
    const area = square(x, y, reach / Math.max(0.2, 1 - bend * 1.4))
    const top = Math.floor(scrollY / PX) - origin
    const spare = (rows - view) >> 2
    area.top = Math.max(area.top, top - spare)
    area.bottom = Math.min(area.bottom, top + view + spare)
    if (area.left > area.right || area.top > area.bottom) return
    for (let row = area.top; row <= area.bottom; row++) {
      for (let column = area.left; column <= area.right; column++) {
        // Half of the dots take part, and a high gate never opens: most of the page costs nothing.
        const at = row * columns + column
        if (gates[at]! > WAVE.peak || strength[at]! > 0 || Math.random() < 0.5) continue
        const part = way(column, row)
        if (part >= 1) continue
        const value = WAVE.peak * (1 - part * 0.75) * (0.7 + 0.6 * gaps(column, row))
        if (value <= gates[at]!) continue
        strength[at] = value
        // Most dots are nearly on time, and a few are very late.
        shows[at] = start + arrives(part) + Math.random() ** 3 * WAVE.late
        lasts[at] = 0.18 + Math.random() ** 4 * 1.6
      }
    }
    box = around(box, area)

    settle(SPROUT, x, y)
    const count = Math.round(between(...WAVE.drops))
    for (let drop = 0; drop < count; drop++) {
      const far = between(0.08, 0.8) * reach
      const angle = between(0, Math.PI * 2)
      const dropX = x + Math.cos(angle) * far
      const dropY = y + Math.sin(angle) * far
      const part = way(dropX, dropY)
      if (part >= 1) continue
      drops.push({
        shape: Math.random() < 0.5 ? GLIDER : cluster(),
        x: dropX,
        y: dropY,
        at: start + arrives(part) + between(0, 0.5),
      })
    }
  }

  /** A pointer is at a place on the page, in CSS pixels. */
  const move = (name: string, x: number, y: number) => {
    if (reducedMotion()) return
    const target = { x: x / PX, y: y / PX }
    const pointer = pointers.get(name)
    if (pointer) pointer.target = target
    else pointers.set(name, { target, head: { ...target }, left: 100 })
    run()
  }

  // A phone changes the height of its window while the page scrolls, when its address bar
  // goes. The canvas has room for that, so only a real change of size starts it again.
  addEventListener("resize", () => {
    if (!columns) return
    const wide = Math.ceil(document.documentElement.clientWidth / PX)
    const high = Math.ceil(innerHeight / PX)
    if (wide !== columns || high > view * 1.3 || high < view * 0.6) resize()
  })
  addEventListener("scroll", follow, { passive: true })
  onThemeChange(readInk)
  addEventListener(
    "pointermove",
    (event) => {
      if (event.pointerType !== "touch") move(SELF, event.pageX, event.pageY)
    },
    { passive: true },
  )
  // A mouse answers when the button goes down. A finger may start to scroll, so it answers when
  // the tap is done. The keyboard also sends a `click`, with no finger: it sends no wave.
  let touch = false
  addEventListener(
    "pointerdown",
    (event) => {
      touch = event.pointerType === "touch"
      if (!touch && event.button === 0) send(event.pageX, event.pageY)
    },
    { passive: true },
  )
  addEventListener("click", (event) => {
    if (touch && event.detail > 0) send(event.pageX, event.pageY)
  })
  // The trail starts again where the pointer comes back, with no line across the page.
  document.documentElement.addEventListener("pointerleave", () => pointers.delete(SELF))

  trail = {
    move: (name, x, y) => name !== SELF && move(name, x, y),
    leave: (name) => name !== SELF && pointers.delete(name),
    wave: send,
  }
  return trail
}
