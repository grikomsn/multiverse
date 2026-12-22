/**
 * Live visitors in the browser (`components/live.astro`). It connects to the Worker (`/live`),
 * shows the other visitors, and sends this reader's pointer to them.
 *
 * - A pointer is an arrow with the country of its visitor, at the same place on the page as
 *   the visitor has it (`toPage()`). It also wakes the dots behind the page, as the reader's
 *   own pointer does.
 * - `/` opens a field at the reader's pointer, when another visitor is on the same page. The
 *   others see the line while the reader types it. Enter keeps it for a few seconds, and
 *   Escape takes it away. Nothing is stored.
 * - The count in the corner names every other visitor of the site, with the page each one is
 *   on. It shows only while there is another visitor.
 *
 * The reader's pointer goes out only while a visitor is there to see it: alone, a page sends
 * nothing but a heartbeat. A hidden tab closes its connection.
 */
import { reducedMotion } from "@multiverse/ui/dither"
import { ditherTrail } from "@multiverse/ui/dither-trail"
import { popText } from "@multiverse/ui/pop"
import { playSound } from "@multiverse/ui/sound"

import {
  cleanPath,
  cleanText,
  type ClientMessage,
  colorOf,
  type Frame,
  LIVE_PATH,
  type Peer,
  REPLACED,
  type ServerMessage,
  type Spot,
  toPage,
} from "../lib/live"

/** The least time between two places of the pointer that go out: 20 in a second. */
const MOVE_MS = 50
/** The same for the line that the reader types. */
const SAY_MS = 90
/** A pointer that rests this long gets faint. A finger has no pointer: its tap goes at once. */
const IDLE_MS = { pointer: 25_000, touch: 2_500 }
/** A line stays this long after Enter, and a field without a key closes after this long. */
const SAID_MS = 4_000
const QUIET_MS = 9_000
/** A line that ends fades out for this long (`live-out` in live.css). */
const FADE_MS = 200
/** A line that gets no news is gone after this long: its visitor may be gone. */
const STALE_MS = 20_000
/** A visitor who goes to another page is away for a moment. Wait before the count changes. */
const GONE_MS = 2_500
/** A hidden tab closes its connection after this long. */
const HIDDEN_MS = 20_000
const BEAT_MS = 30_000
/** Waits before the next try to connect. After the last one it stops until the tab shows again. */
const RETRY_MS = [1_000, 2_000, 5_000, 15_000, 30_000]

/** Another visitor, and what this page shows of them. */
/**
 * The pointer of another visitor: the head of an arrow that points up and to the left, with
 * the color of the page inside and the color of the visitor as its line (the owner's choice
 * from six drawings, 2026-12-22). Its tip is at the corner of the pointer's box, two pixels
 * into the drawing, so the line has room.
 */
const ARROW =
  `<svg class="live-arrow" width="19" height="19" viewBox="-2 -2 19 19" aria-hidden="true">` +
  `<path class="ink" d="M.6.6 5.7 14.3 8 8 14.3 5.7Z" fill="var(--color-bg)" stroke="currentColor" ` +
  `stroke-width="1.6" stroke-linejoin="round"/></svg>`
/**
 * The arrow sways as it moves: its tail stays behind a little. Degrees for each pixel of a
 * step, the most it turns, and how long after the last step it comes back.
 */
const SWAY = { turn: 0.45, most: 11, rest: 90 }

interface Guest {
  peer: Peer
  /** The last place of their pointer, as they sent it. */
  spot?: Spot
  cursor?: HTMLElement
  text: string
  idle?: number
  stale?: number
  told?: number
  gone?: number
  fade?: number
  /** Where the pointer is on this page, and the timer that ends its sway. */
  at?: { x: number; y: number }
  sway?: number
}

let started = false

export function startLive(root: HTMLElement) {
  if (started) return
  started = true

  const part = <T extends HTMLElement>(name: string) =>
    root.querySelector<T>(`[data-live-${name}]`)!
  const layer = part("layer")
  const say = part<HTMLFormElement>("say")
  const field = say.querySelector("input")!
  const here = part<HTMLDetailsElement>("here")
  const status = part("status")
  const main = document.querySelector<HTMLElement>("#main") ?? document.body

  // An address with characters that the Worker does not take: no live visitors there.
  const found = cleanPath(location.pathname)
  if (!found) return
  const path: string = found
  const coarse = matchMedia("(pointer: coarse)").matches
  const summary = here.querySelector("summary")!
  const guests = new Map<string, Guest>()
  let me = ""
  let socket: WebSocket | undefined
  let tries = 0
  let retry = 0
  let heard = 0

  const off = () => document.documentElement.hasAttribute("data-live-off")

  // --- The page: where its column is, and how large it is ---------------------------------

  const measure = (): Frame => {
    const box = main.getBoundingClientRect()
    return {
      middle: box.left + scrollX + box.width / 2,
      wide: Math.round(box.width),
      high: document.body.offsetHeight,
    }
  }
  let frame = measure()

  // --- The connection ---------------------------------------------------------------------

  /** The key of this tab. The Worker makes the visitor's id from it. */
  const key = (fresh = false) => {
    let value: string | null = null
    try {
      if (!fresh) value = sessionStorage.getItem("live")
      if (!value) sessionStorage.setItem("live", (value = crypto.randomUUID()))
    } catch {
      // Without storage the reader is a new visitor on each page.
    }
    return value ?? crypto.randomUUID()
  }

  const send = (message: ClientMessage) => {
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message))
  }

  function connect(fresh = false) {
    if (socket || off() || document.visibilityState === "hidden") return
    clearTimeout(retry)
    const url = new URL(LIVE_PATH, location.href)
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:"
    url.search = new URLSearchParams({
      key: key(fresh),
      path,
      wide: String(frame.wide),
      high: String(frame.high),
      touch: coarse ? "1" : "0",
    }).toString()
    const mine = new WebSocket(url)
    socket = mine
    mine.addEventListener("open", () => (heard = Date.now()))
    mine.addEventListener("message", (event) => {
      heard = Date.now()
      if (event.data === "pong" || typeof event.data !== "string") return
      try {
        receive(JSON.parse(event.data) as ServerMessage)
      } catch {
        // A message that this version does not know.
      }
    })
    mine.addEventListener("close", (event) => {
      if (socket !== mine) return
      socket = undefined
      clear()
      // Another tab has the same key, because it is a copy of this one. Take a new key.
      if (event.code === REPLACED) return connect(true)
      const wait = RETRY_MS[tries++]
      if (wait && !off()) retry = window.setTimeout(connect, wait)
    })
  }

  function disconnect() {
    clearTimeout(retry)
    const mine = socket
    socket = undefined
    mine?.close(1000)
    clear()
  }

  setInterval(() => {
    if (socket?.readyState !== WebSocket.OPEN) return
    // No answer to two heartbeats: the connection is dead, and `close` did not say so.
    if (Date.now() - heard > BEAT_MS * 2.5) return socket.close()
    socket.send("ping")
  }, BEAT_MS)

  // --- The other visitors -----------------------------------------------------------------

  const near = () => [...guests.values()].filter((guest) => guest.peer.path === path && !guest.gone)

  const places = new Intl.DisplayNames(["en"], { type: "region" })
  const placeOf = (peer: Peer) => {
    try {
      return (peer.place && places.of(peer.place)) || "Somewhere"
    } catch {
      return "Somewhere"
    }
  }

  function receive(message: ServerMessage) {
    switch (message.type) {
      case "hello":
        tries = 0
        me = message.id
        clear()
        for (const peer of message.peers) meet(peer)
        break
      case "here":
        if (message.peer.id !== me) meet(message.peer)
        break
      case "gone":
        leave(message.id)
        break
      case "move":
        show(message.id, message)
        break
      case "press":
        press(message.id, message)
        break
      case "say":
        speak(message.id, message.text)
        break
      case "away":
        hide(message.id)
        break
    }
  }

  function meet(peer: Peer) {
    const guest = guests.get(peer.id) ?? { peer, text: "" }
    const moved = guest.peer.path !== peer.path
    guest.peer = peer
    clearTimeout(guest.gone)
    guest.gone = undefined
    guests.set(peer.id, guest)
    if (moved) hide(peer.id, true)
    else if (guest.spot) show(peer.id, guest.spot)
    render()
    // A visitor who is new on this page gets the reader's pointer and line at once.
    if (peer.path === path) {
      tellMove(true)
      if (said) send({ type: "say", text: said })
    }
  }

  function leave(id: string) {
    const guest = guests.get(id)
    if (!guest) return
    hide(id, true)
    clearTimeout(guest.gone)
    guest.gone = window.setTimeout(() => {
      guests.delete(id)
      render()
    }, GONE_MS)
  }

  /** Forget everyone: the connection is gone. */
  function clear() {
    for (const [id, guest] of guests) {
      hide(id, true)
      clearTimeout(guest.gone)
    }
    guests.clear()
    render()
  }

  /**
   * Whether a tag at this place is at the left of its pointer: when the right has no room for
   * it, and the left has more. The tag is never wider than half of the page (live.css).
   */
  const flips = (x: number) => x > layer.clientWidth - 260 && x > layer.clientWidth / 2

  /**
   * Turn the arrow a little around its tip, away from where it goes: to the right or up, its
   * tail swings to the left. It comes back when the pointer rests (`rotate` in live.css).
   */
  function sway(
    guest: Guest,
    cursor: HTMLElement,
    from: { x: number; y: number } | undefined,
    to: { x: number; y: number },
  ) {
    const arrow = cursor.querySelector<SVGElement>(".live-arrow")
    if (!arrow || reducedMotion()) return
    clearTimeout(guest.sway)
    const turn = from ? (to.x - from.x - (to.y - from.y)) * SWAY.turn : 0
    arrow.style.rotate = `${Math.max(-SWAY.most, Math.min(SWAY.most, turn)).toFixed(1)}deg`
    guest.sway = window.setTimeout(() => (arrow.style.rotate = ""), SWAY.rest)
  }

  /** Put a visitor's pointer at their spot. */
  function show(id: string, spot: Spot) {
    const guest = guests.get(id)
    if (!guest || guest.peer.path !== path) return
    guest.spot = spot
    const at = toPage(spot, guest.peer, frame)
    // Whole pixels, so the line of the arrow stays sharp.
    const x = Math.round(Math.max(0, Math.min(layer.clientWidth - 2, at.x)))
    const y = Math.round(Math.max(0, Math.min(layer.clientHeight - 2, at.y)))

    let cursor = guest.cursor
    if (!cursor) {
      cursor = document.createElement("div")
      cursor.className = "live-cursor is-new"
      // A screen reader hears a line from the status of the page, not from the pointer.
      cursor.ariaHidden = "true"
      cursor.style.setProperty("--live-color", `var(--live-${colorOf(id)})`)
      cursor.innerHTML = `${ARROW}<span class="live-tag"><span class="live-place"></span><span class="live-text"></span></span>`
      cursor.querySelector(".live-place")!.textContent = placeOf(guest.peer)
      cursor.querySelector(".live-text")!.textContent = guest.text
      cursor.classList.toggle("is-saying", guest.text !== "")
      layer.append(cursor)
      guest.cursor = cursor
    }
    // A pointer that comes back starts at its new place: it does not fly there.
    const back = cursor.classList.contains("is-away") || cursor.classList.contains("is-new")
    if (back) {
      cursor.classList.add("is-new")
      cursor.classList.remove("is-away")
    }
    cursor.style.translate = `${x}px ${y}px`
    cursor.classList.toggle("is-flipped", flips(x))
    cursor.classList.remove("is-idle")
    if (back) {
      void cursor.offsetWidth
      cursor.classList.remove("is-new")
    }
    sway(guest, cursor, back ? undefined : guest.at, { x, y })
    guest.at = { x, y }
    ditherTrail()?.move(`live:${id}`, x, y)

    clearTimeout(guest.idle)
    guest.idle = window.setTimeout(
      () => (guest.peer.touch ? hide(id) : cursor.classList.add("is-idle")),
      guest.peer.touch ? IDLE_MS.touch : IDLE_MS.pointer,
    )
    return { x, y }
  }

  /** A visitor clicked: a wave in the dots, from their pointer. */
  function press(id: string, spot: Spot) {
    const at = show(id, spot)
    const cursor = guests.get(id)?.cursor
    if (!at || !cursor) return
    ditherTrail()?.wave(at.x, at.y)
    cursor.classList.add("is-pressed")
    setTimeout(() => cursor.classList.remove("is-pressed"), 160)
  }

  /** Take a visitor's pointer away: it left the window, or the visitor left the page. */
  function hide(id: string, forget = false) {
    const guest = guests.get(id)
    if (!guest) return
    ditherTrail()?.leave(`live:${id}`)
    clearTimeout(guest.idle)
    const cursor = guest.cursor
    if (!cursor) return
    cursor.classList.add("is-away")
    if (!forget) return
    guest.cursor = guest.spot = guest.at = undefined
    clearTimeout(guest.sway)
    guest.text = ""
    clearTimeout(guest.stale)
    clearTimeout(guest.told)
    clearTimeout(guest.fade)
    setTimeout(() => cursor.remove(), 400)
  }

  function speak(id: string, value: string) {
    const guest = guests.get(id)
    if (!guest || guest.peer.path !== path) return
    const text = cleanText(value)
    // The first letters of a line. The sound needs a press on this page first (`sound.ts`).
    if (text && !guest.text) playSound("notify", { emphasis: "subtle" })
    guest.text = text
    const cursor = guest.cursor
    const line = cursor?.querySelector(".live-text")
    clearTimeout(guest.fade)
    if (cursor && line && text) {
      // The tag comes up once for each line (`live-pop` in live.css).
      line.textContent = text
      cursor.classList.remove("is-idle", "is-unsaying")
      cursor.classList.add("is-saying")
    } else if (cursor && line) {
      // The line fades out with its words. Then the tag shows only the place again.
      cursor.classList.toggle("is-unsaying", cursor.classList.contains("is-saying"))
      guest.fade = window.setTimeout(
        () => {
          line.textContent = ""
          cursor.classList.remove("is-saying", "is-unsaying")
        },
        cursor.classList.contains("is-unsaying") && !reducedMotion() ? FADE_MS : 0,
      )
    }

    clearTimeout(guest.stale)
    clearTimeout(guest.told)
    if (!text) return
    guest.stale = window.setTimeout(() => speak(id, ""), STALE_MS)
    // A screen reader hears a line when its visitor stops typing, not each letter.
    guest.told = window.setTimeout(() => {
      status.textContent = `A visitor from ${placeOf(guest.peer)} says: ${text.trim()}`
    }, 1_500)
  }

  // --- The count in the corner ------------------------------------------------------------

  /** The titles of the pages, from the list of the command bar. Loaded when the panel opens. */
  let titles: Map<string, string> | undefined
  here.addEventListener("toggle", () => {
    if (!here.open || titles) return
    titles = new Map()
    fetch("/commands.json")
      .then((response) => response.json() as Promise<{ items: { path: string; title: string }[] }>)
      .then(({ items }) => {
        for (const item of items) if (!item.path.includes("#")) titles!.set(item.path, item.title)
        render()
      })
      .catch(() => (titles = undefined))
  })
  /** Close the panel. It goes out first (`live-panel-out` in live.css). */
  function shut() {
    if (!here.open || here.classList.contains("is-closing")) return
    if (reducedMotion()) {
      here.open = false
      return
    }
    here.classList.add("is-closing")
    setTimeout(() => {
      here.open = false
      here.classList.remove("is-closing")
    }, 150)
  }
  // The browser would close the panel at once: close it here, so it can go out.
  summary.addEventListener("click", (event) => {
    if (!here.open) return
    event.preventDefault()
    shut()
  })
  here.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !here.open) return
    event.preventDefault()
    shut()
    summary.focus()
    playSound("close", { emphasis: "subtle" })
  })
  // A press outside the panel closes it.
  document.addEventListener("pointerdown", (event) => {
    if (!here.contains(event.target as Node)) shut()
  })
  part("hide").addEventListener("click", () => {
    document.dispatchEvent(new CustomEvent("live:set", { detail: false }))
  })

  const dotOf = (id: string) => {
    const element = document.createElement("span")
    element.className = "live-dot"
    element.style.setProperty("--live-color", `var(--live-${colorOf(id)})`)
    return element
  }
  /** The dots in the count, by visitor: a new one comes in, and one that goes shrinks away. */
  const dots = new Map<string, HTMLElement>()
  /** What the list shows now, so it changes only when a visitor or a page does. */
  let listed = ""
  let leaving = 0

  function render() {
    const all = [...guests.values()]
    clearTimeout(leaving)
    if (!all.length) {
      // The count goes out, and then it is hidden.
      if (here.hidden) return
      here.classList.add("is-leaving")
      leaving = window.setTimeout(
        () => {
          here.hidden = true
          here.open = false
          here.classList.remove("is-leaving", "is-closing")
          for (const element of dots.values()) element.remove()
          dots.clear()
          part("count").textContent = listed = ""
        },
        reducedMotion() ? 0 : 200,
      )
      return
    }
    here.classList.remove("is-leaving")
    here.hidden = false

    const first = new Set(all.slice(0, 5).map((guest) => guest.peer.id))
    for (const [id, element] of dots) {
      if (first.has(id)) continue
      dots.delete(id)
      element.classList.add("is-leaving")
      setTimeout(() => element.remove(), 220)
    }
    for (const id of first) {
      if (dots.has(id)) continue
      const element = dotOf(id)
      // The dots that the count opens with do not all come in one by one.
      if (dots.size || part("count").textContent) element.classList.add("is-new")
      part("dots").append(element)
      dots.set(id, element)
    }
    const count = part("count")
    const text = all.length === 1 ? "1 other visitor" : `${all.length} other visitors`
    if (!count.textContent) count.textContent = text
    else if (count.textContent !== text) popText(count, text)
    part("hint").hidden = coarse || near().length === 0

    // Visitors on this page first.
    all.sort((a, b) => Number(b.peer.path === path) - Number(a.peer.path === path))
    const next = `${me} ${titles?.size ?? 0} ${all.map((guest) => `${guest.peer.id}${guest.peer.path}`).join(" ")}`
    if (next === listed) return
    listed = next
    const row = (id: string, name: string, page: HTMLElement) => {
      const element = document.createElement("li")
      const place = document.createElement("span")
      place.textContent = name
      element.append(dotOf(id), place, page)
      return element
    }
    const thisPage = document.createElement("span")
    thisPage.textContent = "This page"
    part("list").replaceChildren(
      row(me, "You", thisPage),
      ...all.map((guest) => {
        // The name of a page comes from this site's own list. A path that the list does not
        // have gets no name and no link: another visitor's browser sent it.
        const title = titles?.get(guest.peer.path)
        const page = document.createElement(guest.peer.path !== path && title ? "a" : "span")
        if (page instanceof HTMLAnchorElement) {
          page.href = guest.peer.path
          page.className = "l-link"
        }
        page.textContent = guest.peer.path === path ? "This page" : (title ?? "Another page")
        return row(guest.peer.id, placeOf(guest.peer), page)
      }),
    )
  }

  // --- The reader's pointer ---------------------------------------------------------------

  /** Where the pointer is in the window. Nothing while it is outside. */
  let pointer: { x: number; y: number } | undefined
  let movedAt = 0
  let moveLater = 0

  const spotOf = (at: { x: number; y: number }): Spot => ({
    x: Math.round(at.x + scrollX - frame.middle),
    y: Math.round(at.y + scrollY),
  })

  /** Send the place of the pointer, when somebody is there to see it. */
  function tellMove(now = false) {
    if (!pointer || near().length === 0) return
    const wait = now ? 0 : MOVE_MS - (performance.now() - movedAt)
    if (wait > 0) {
      moveLater ||= window.setTimeout(() => {
        moveLater = 0
        tellMove()
      }, wait)
      return
    }
    movedAt = performance.now()
    send({ type: "move", ...spotOf(pointer) })
  }

  addEventListener(
    "pointermove",
    (event) => {
      if (event.pointerType === "touch") return
      pointer = { x: event.clientX, y: event.clientY }
      tellMove()
      if (!say.hidden) placeSay()
    },
    { passive: true },
  )
  // The page moves under a pointer that rests: its place on the page changes.
  addEventListener(
    "scroll",
    () => {
      tellMove()
      if (!say.hidden) placeSay()
    },
    { passive: true },
  )
  document.documentElement.addEventListener("pointerleave", () => {
    if (saying()) return
    pointer = undefined
    send({ type: "away" })
  })
  // A click of a mouse, or a tap that is done: the others see a wave there.
  let touch = false
  addEventListener(
    "pointerdown",
    (event) => {
      touch = event.pointerType === "touch"
      if (touch || event.button !== 0 || near().length === 0) return
      send({ type: "press", ...spotOf({ x: event.clientX, y: event.clientY }) })
    },
    { passive: true },
  )
  addEventListener("click", (event) => {
    if (!touch || event.detail === 0 || near().length === 0) return
    send({ type: "press", ...spotOf({ x: event.clientX, y: event.clientY }) })
  })

  // --- The reader's line ------------------------------------------------------------------

  /** What the others see of the reader's line now. */
  let said = ""
  let sayLater = 0
  let sayEnd = 0

  function tellSay(text: string, now = false) {
    said = cleanText(text)
    clearTimeout(sayLater)
    if (now) return send({ type: "say", text: said })
    sayLater = window.setTimeout(() => send({ type: "say", text: said }), SAY_MS)
  }

  /** The field is at the pointer, as the tag of another visitor is at theirs. */
  function placeSay() {
    if (!pointer) return
    const x = pointer.x + scrollX
    say.style.left = `${x}px`
    say.style.top = `${pointer.y + scrollY}px`
    say.classList.toggle("is-flipped", flips(x))
  }

  function openSay() {
    clearTimeout(sayEnd)
    // The keyboard opened it and the pointer never moved: the middle of the window.
    pointer ??= { x: innerWidth / 2, y: innerHeight / 2 }
    say.style.setProperty("--live-color", `var(--live-${colorOf(me)})`)
    say.classList.remove("is-sent", "is-leaving")
    say.hidden = false
    field.readOnly = false
    field.value = ""
    field.size = 14
    placeSay()
    field.focus({ preventScroll: true })
    tellMove(true)
    tellSay("", true)
    sayEnd = window.setTimeout(() => closeSay(), QUIET_MS)
  }

  /** Whether the reader's field or line shows, and is not on its way out. */
  const saying = () => !say.hidden && !say.classList.contains("is-leaving")

  /**
   * Close the field. A line that was sent stays for a moment, for the reader and the others.
   * Then it fades out, as a line that the reader takes away does.
   */
  function closeSay(sent = false) {
    if (!saying()) return
    clearTimeout(sayEnd)
    if (sent && field.value.trim()) {
      say.classList.add("is-sent")
      field.readOnly = true
      field.blur()
      tellSay(field.value, true)
      sayEnd = window.setTimeout(() => closeSay(), SAID_MS)
      return
    }
    say.classList.add("is-leaving")
    if (document.activeElement === field) field.blur()
    tellSay("", true)
    sayEnd = window.setTimeout(
      () => {
        say.hidden = true
        say.classList.remove("is-leaving")
      },
      reducedMotion() ? 0 : FADE_MS,
    )
  }

  field.addEventListener("input", () => {
    field.size = Math.max(14, field.value.length + 1)
    tellSay(field.value)
    clearTimeout(sayEnd)
    sayEnd = window.setTimeout(() => closeSay(), QUIET_MS)
  })
  field.addEventListener("keydown", (event) => {
    if (event.isComposing) return
    if (event.key === "Escape") {
      event.preventDefault()
      event.stopPropagation()
      closeSay()
      playSound("close", { emphasis: "subtle" })
    }
  })
  say.addEventListener("submit", (event) => {
    event.preventDefault()
    closeSay(true)
    playSound("tap")
  })
  field.addEventListener("blur", () => {
    if (!field.readOnly) closeSay(true)
  })

  const typing = (target: EventTarget | null) =>
    target instanceof HTMLElement &&
    (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))

  // `/` is the key of the line. It does nothing while nobody is on this page to read one.
  addEventListener("keydown", (event) => {
    if (event.key !== "/" || event.defaultPrevented || event.isComposing) return
    if (event.metaKey || event.ctrlKey || event.altKey || typing(event.target)) return
    if (coarse || near().length === 0 || document.querySelector("dialog[open]")) return
    event.preventDefault()
    openSay()
    playSound("open", { emphasis: "subtle" })
  })

  // --- When things change -----------------------------------------------------------------

  // The size of the page: tell the others, and put their pointers at the new places.
  let sized = 0
  const resized = () => {
    clearTimeout(sized)
    sized = window.setTimeout(() => {
      const next = measure()
      const same =
        next.wide === frame.wide && next.high === frame.high && next.middle === frame.middle
      if (same) return
      if (next.wide !== frame.wide || next.high !== frame.high) {
        send({ type: "here", wide: next.wide, high: next.high })
      }
      frame = next
      const still = reducedMotion()
      for (const [id, guest] of guests) {
        if (!guest.spot || !guest.cursor || guest.cursor.classList.contains("is-away")) continue
        if (!still) guest.cursor.classList.add("is-new")
        show(id, guest.spot)
      }
    }, 300)
  }
  new ResizeObserver(resized).observe(document.body)
  addEventListener("resize", resized)

  let hidden = 0
  document.addEventListener("visibilitychange", () => {
    clearTimeout(hidden)
    if (document.visibilityState === "hidden") hidden = window.setTimeout(disconnect, HIDDEN_MS)
    else {
      tries = 0
      connect()
    }
  })
  addEventListener("pagehide", disconnect)
  addEventListener("pageshow", (event) => event.persisted && connect())
  // The reader hid the visitors or showed them again, in this tab or in another one.
  const choose = () => {
    if (off()) {
      closeSay()
      disconnect()
    } else {
      tries = 0
      connect()
    }
  }
  document.addEventListener("live:set", choose)
  addEventListener("storage", (event) => event.key === "live" && choose())

  connect()
}
