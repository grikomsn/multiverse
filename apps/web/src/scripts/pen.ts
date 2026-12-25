/**
 * Writes text of the page by hand: a pen goes through the middle of each letter, and its ink fills
 * the letter. For the handwriting of /consulting (`data/hand`, from `scripts/make-hand.py`).
 *
 * The text is always in the page. While a letter is wet, a highlight (`::highlight(wet)`) hides
 * it, and a canvas over it draws the ink so far. So a letter that is done is the letter of the
 * font: the reader can select it, and nothing jumps. A browser without the Custom Highlight API,
 * and a reader who wants less motion, get the text at once.
 *
 * The idea, a brush inside the shape of a letter with a rhythm of its own, is from penflow
 * (https://penflow.cretu.dev, MIT). Penflow draws whole lines on a canvas with React, and follows
 * the outline of a letter.
 */
import { reducedMotion } from "@multiverse/ui/dither"

import LINES from "../data/hand/hand.json"

/** For each letter: the width of the brush, then the strokes, in thousandths of an em. */
const letters = LINES as unknown as Record<string, [number, ...number[][]]>

interface Wet {
  range: Range
  /** The element with the size and the color of the letter. */
  element: HTMLElement
  char: string
  start: number
  time: number
  done: () => void
}

export interface Tip {
  /** The place of the pen in the window. */
  x: number
  y: number
}

/** The letters that no pen has finished, on the whole page. */
const hidden = typeof Highlight === "function" && "highlights" in CSS ? new Highlight() : undefined
if (hidden) CSS.highlights.set("wet", hidden)
/** The same text has the same rhythm each time. */
const wobble = (seed: number) => Math.abs((Math.sin(seed * 12.9898) * 43758.5453) % 1)

const lengths = new Map<string, number>()
/** How far the pen goes in one letter. */
function lengthOf(char: string) {
  let length = lengths.get(char)
  if (length === undefined) {
    const [, ...strokes] = letters[char]!
    length = 0
    for (const line of strokes)
      for (let i = 2; i < line.length; i += 2)
        length += Math.hypot(line[i]! - line[i - 2]!, line[i + 1]! - line[i - 1]!)
    lengths.set(char, length)
  }
  return length
}

/** Writes in `area`, and tells `follow` where the pen is. Without a place, the pen is up. */
export function createPen(area: HTMLElement, follow: (tip?: Tip) => void = () => {}) {
  const canvas = document.createElement("canvas")
  canvas.className = "pen-ink"
  canvas.ariaHidden = "true"
  area.append(canvas)
  const ctx = canvas.getContext("2d")!
  const buffer = document.createElement("canvas")
  const ink = buffer.getContext("2d")!

  let wet: Wet[] = []
  let frame = 0

  function finish(letter: Wet) {
    hidden?.delete(letter.range)
    letter.done()
  }

  function draw(now: number) {
    const scale = devicePixelRatio || 1
    const box = canvas.getBoundingClientRect()
    const [width, height] = [Math.round(box.width * scale), Math.round(box.height * scale)]
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
    } else ctx.clearRect(0, 0, width, height)

    let tip: Tip | undefined
    const styles = new Map<HTMLElement, CSSStyleDeclaration>()
    wet = wet.filter((letter) => {
      const part = Math.min(1, (now - letter.start) / letter.time)
      const rect = letter.range.getClientRects()[0]
      if (part >= 1 || !rect || !letter.range.toString()) {
        finish(letter)
        return false
      }
      if (part <= 0) return true
      let style = styles.get(letter.element)
      if (!style) styles.set(letter.element, (style = getComputedStyle(letter.element)))
      const size = parseFloat(style.fontSize)
      const side = Math.ceil(size * 2 * scale)
      if (buffer.width !== side) buffer.width = buffer.height = side
      const unit = (size * scale) / 1000
      // The letter stands in the middle of the buffer, with room for what reaches out of its box.
      const [left, base] = [side * 0.25, side * 0.6]

      ink.globalCompositeOperation = "source-over"
      ink.clearRect(0, 0, side, side)
      const [brush, ...strokes] = letters[letter.char]!
      ink.lineWidth = brush * unit
      ink.lineCap = ink.lineJoin = "round"
      // A hand starts a letter slowly and ends it slowly.
      let ways = lengthOf(letter.char) * (part * part * (3 - 2 * part) * 0.5 + part * 0.5)
      let [x, y] = [0, 0]
      ink.beginPath()
      for (const line of strokes) {
        if (ways <= 0) break
        ;[x, y] = [line[0]!, line[1]!]
        ink.moveTo(left + x * unit, base + y * unit)
        for (let i = 2; i < line.length && ways > 0; i += 2) {
          const step = Math.hypot(line[i]! - x, line[i + 1]! - y) || 1
          const share = Math.min(1, ways / step)
          x += (line[i]! - x) * share
          y += (line[i + 1]! - y) * share
          ways -= step
          ink.lineTo(left + x * unit, base + y * unit)
        }
      }
      ink.stroke()
      // Only the ink inside the letter stays.
      ink.globalCompositeOperation = "source-in"
      ink.font = `${size * scale}px ${style.fontFamily}`
      ink.fillStyle = style.color
      const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = ink.measureText("x")
      ink.fillText(letter.char, left, base)
      const top = rect.top + (rect.height * up) / (up + down)
      ctx.drawImage(
        buffer,
        Math.round((rect.left - box.left) * scale - left),
        Math.round((top - box.top) * scale - base),
      )
      tip = { x: rect.left + (x * size) / 1000, y: top + (y * size) / 1000 }
      return true
    })
    if (tip) follow(tip)
    if (wet.length) frame = requestAnimationFrame(draw)
    else {
      frame = 0
      ctx.clearRect(0, 0, width, height)
      follow()
    }
  }

  return {
    /**
     * Writes the letters of `node` between two places. `pace` is 1 for a hand that takes its time.
     * With `typed`, a letter starts at once, next to the ones that are still wet. The promise ends
     * with the last letter.
     */
    async write(node: Text, from: number, to: number, { pace = 1, typed = false } = {}) {
      const element = node.parentElement!
      if (!hidden || reducedMotion()) return
      const now = performance.now()
      let clock = typed ? Math.max(now, (wet.at(-1)?.start ?? 0) + 35) : now
      const all: Promise<void>[] = []
      for (let at = from; at < to; at++) {
        const char = node.data[at]!
        if (!letters[char]) {
          clock += typed ? 0 : 60 / pace
          continue
        }
        const time = typed
          ? Math.min(170, 70 + lengthOf(char) / 18)
          : (45 + lengthOf(char) / 11) * (0.85 + wobble(at + char.charCodeAt(0)) * 0.3)
        const range = new Range()
        range.setStart(node, at)
        range.setEnd(node, at + 1)
        hidden.add(range)
        const start = clock
        all.push(
          new Promise((done) =>
            wet.push({ range, element, char, start, time: typed ? time : time / pace, done }),
          ),
        )
        clock += typed ? 35 : (time + 16) / pace
      }
      if (wet.length && !frame) frame = requestAnimationFrame(draw)
      await Promise.all(all)
    },
    /** Ends what is not done: the text shows at once. */
    stop() {
      for (const letter of wet) finish(letter)
      wet = []
    },
  }
}

export type Pen = ReturnType<typeof createPen>
