/**
 * Live visitors: what the browser and the Worker say to each other on `/live`.
 *
 * A visitor sees the pointers of the other visitors on the same page, and can say a short line
 * next to their own pointer. The Worker keeps nothing: a line is gone when its visitor goes.
 *
 * No DOM and no Workers types here, so the browser (`scripts/live.ts`), the Durable Object
 * (`worker/live.ts`) and the tests all read this file as it is.
 */

/** The address of the WebSocket. */
export const LIVE_PATH = "/live"
/** The longest line a visitor can say, in characters. */
export const SAY_MAX = 60
/** How many colors the pointers have (`--live-1` to `--live-6` in `live.astro`). */
export const COLORS = 6
/** The server closes a connection with this code when its visitor opens another one. */
export const REPLACED = 4001

/** One visitor, as the others see them. */
export interface Peer {
  /** Stays the same while the visitor goes from page to page in one tab. */
  id: string
  /** An ISO 3166 country code, or "" when the network does not say. */
  place: string
  /** The page the visitor is on: `/work`. */
  path: string
  /** The width of the column and the height of the page, in CSS pixels: see `toPage()`. */
  wide: number
  high: number
  /** A visitor with a finger has no pointer. */
  touch: boolean
}

/** A place on a page: `x` from the middle of the column, `y` from the top of the page. */
export interface Spot {
  x: number
  y: number
}

/** From the browser. */
export type ClientMessage =
  /** The size of my page changed. */
  | { type: "here"; wide: number; high: number }
  | ({ type: "move" } & Spot)
  /** A click or a tap. */
  | ({ type: "press" } & Spot)
  /** What I say, as I type it. "" takes the line away. */
  | { type: "say"; text: string }
  /** My pointer left the window. */
  | { type: "away" }

/** From the Worker. */
export type ServerMessage =
  /** The first message: who I am, and who else is on the site. */
  | { type: "hello"; id: string; peers: Peer[] }
  /** A visitor came, went to another page, or changed the size of their page. */
  | { type: "here"; peer: Peer }
  | { type: "gone"; id: string }
  | ({ type: "move"; id: string } & Spot)
  | ({ type: "press"; id: string } & Spot)
  | { type: "say"; id: string; text: string }
  | { type: "away"; id: string }

const LIMIT = { x: 20_000, y: 500_000, wide: 10_000, high: 500_000 }

const whole = (value: unknown, low: number, high: number) =>
  typeof value === "number" && Number.isFinite(value)
    ? Math.max(low, Math.min(high, Math.round(value)))
    : undefined

/**
 * A page of the site as a visitor names it: `/work/graz`, with no slash at its end. Only the
 * characters of a plain address, so a made-up path cannot hold a sentence or go to another site.
 */
export function cleanPath(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length > 200) return
  if (!/^\/(?!\/)[a-zA-Z0-9\-._~/]*$/.test(value)) return
  return value.replace(/\/+$/, "") || "/"
}

/**
 * A line a visitor says: no control characters, no characters that turn the text around, and
 * `SAY_MAX` characters at most.
 */
export function cleanText(value: unknown): string {
  if (typeof value !== "string") return ""
  const plain = value
    .slice(0, SAY_MAX * 8)
    // Control and format characters. The joiner stays: some emoji are made with it.
    .replace(/(?!\u200d)[\p{Cc}\p{Cf}\u2028\u2029]/gu, "")
    .replace(/\s+/g, " ")
    .trimStart()
  return [...plain].slice(0, SAY_MAX).join("")
}

/** The size of a page, from numbers that a visitor sent. */
export function cleanSize(wide: unknown, high: unknown) {
  return {
    wide: whole(Number(wide), 1, LIMIT.wide) ?? 1,
    high: whole(Number(high), 1, LIMIT.high) ?? 1,
  }
}

/** A message from a browser, or nothing when it is not one. */
export function readClient(data: string): ClientMessage | undefined {
  if (data.length > 1024) return
  let value: unknown
  try {
    value = JSON.parse(data)
  } catch {
    return
  }
  if (typeof value !== "object" || value === null) return
  const message = value as Record<string, unknown>
  switch (message.type) {
    case "here": {
      if (typeof message.wide !== "number" || typeof message.high !== "number") return
      return { type: "here", ...cleanSize(message.wide, message.high) }
    }
    case "move":
    case "press": {
      const x = whole(message.x, -LIMIT.x, LIMIT.x)
      const y = whole(message.y, 0, LIMIT.y)
      if (x === undefined || y === undefined) return
      return { type: message.type, x, y }
    }
    case "say":
      return { type: "say", text: cleanText(message.text) }
    case "away":
      return { type: "away" }
  }
}

/** The number of a visitor's color, from 1 to `COLORS`. It follows from the id. */
export function colorOf(id: string) {
  let sum = 0
  for (const letter of id) sum = (sum * 31 + letter.charCodeAt(0)) >>> 0
  return (sum % COLORS) + 1
}

/** A page as `toPage()` needs it: where the middle of its column is, and its size. */
export interface Frame {
  middle: number
  wide: number
  high: number
}

/**
 * Where a visitor's spot is on my page, in CSS pixels of the page.
 *
 * Two pages with columns of the same width have the same lines of text, so the spot is at the
 * same pixel from the middle of the column and from the top. With another width the lines
 * break at other places: then `x` follows the width of the column, and `y` the height of the
 * page. That is near the same text, not on it.
 */
export function toPage(spot: Spot, from: Pick<Peer, "wide" | "high">, to: Frame) {
  if (from.wide === to.wide) return { x: to.middle + spot.x, y: spot.y }
  return {
    x: to.middle + (spot.x * to.wide) / from.wide,
    y: (spot.y * to.high) / from.high,
  }
}
