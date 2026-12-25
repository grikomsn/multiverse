/**
 * The stamps of the reply card (`components/reply-card.astro`). One is on the card. The others
 * stand behind it and look over its upper edge. The reader presses one, or takes it with the
 * pointer and drops it on the card. Then the two change places through the air.
 *
 * CSS knows where a stamp is at rest (`data-slot`). A flight is one animation from where the stamp
 * was to that place, so a flight that stops leaves the stamp in the right place.
 */
import { reducedMotion } from "@multiverse/ui/dither"
import { showMood } from "@multiverse/ui/gri-moods"
import { playSound } from "@multiverse/ui/sound"

import { AIR, SNAP } from "./ease"

interface Point {
  x: number
  y: number
}
interface Options {
  form: HTMLFormElement
  card: HTMLElement
  stamps: HTMLElement[]
  /** The reader took this one. */
  pick(id: string): void
  /** The reader looks at one, or at none. */
  look(id?: string): void
}

const centre = (element: Element): Point => {
  const box = element.getBoundingClientRect()
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 }
}
const turnOf = (element: Element) => parseFloat(getComputedStyle(element).rotate) || 0
const faceOf = (stamp: Element) => stamp.querySelector<SVGSVGElement>("svg.gri")!
const laugh = (stamp: Element) => showMood(faceOf(stamp), faceOf(stamp).dataset.mood!)

export function createStamps({ form, card, stamps, pick, look }: Options) {
  const holder = form.querySelector<HTMLElement>("[data-stamps]")!
  const onCard = () => stamps.find((stamp) => stamp.dataset.slot === "0")!
  const still = () => reducedMotion() || !("settled" in form.dataset)

  /** The way from the stamps up to the edge of the card: on a phone the line is between them. */
  function measure() {
    const set = () => {
      // A card that turns has no true size.
      if (card.getAnimations().length) return
      const top = holder.getBoundingClientRect().top - card.getBoundingClientRect().top
      form.style.setProperty("--top", `${Math.round(top)}px`)
      form.dataset.measured = ""
    }
    set()
    new ResizeObserver(set).observe(card)
  }

  /** The middle of a stamp that is all above the card. */
  const above = (stamp: HTMLElement) =>
    card.getBoundingClientRect().top - stamp.offsetHeight / 2 - 8

  const flying = new Map<HTMLElement, Animation>()
  function fly(stamp: HTMLElement, frames: Keyframe[], options: KeyframeAnimationOptions) {
    const flight = stamp.animate(frames, options)
    flying.set(stamp, flight)
    void flight.finished
      .then(() => {
        if (flying.get(stamp) !== flight) return
        flying.delete(stamp)
        // Its own turn comes back as a transition: the stamp settles.
        delete stamp.dataset.flying
      })
      .catch(() => {})
    return flight
  }
  /** Stops what moves a stamp, so that its place can be read. */
  function hold(stamp: HTMLElement) {
    flying.get(stamp)?.cancel()
    flying.delete(stamp)
    stamp.dataset.flying = ""
  }

  /** A stamp goes back behind the card: up over the edge, then down. */
  function goBehind(stamp: HTMLElement, from: Point, turn: number, lifted = false) {
    const to = centre(stamp)
    const out = Math.min(above(stamp), from.y) - to.y
    const [x, y] = [from.x - to.x, from.y - to.y]
    const over = { transform: `translate(0px, ${out}px) rotate(3deg) scale(1.02)` }
    return fly(
      stamp,
      [
        {
          transform: `translate(${x}px, ${y}px) rotate(${turn}deg) scale(${lifted ? 1.08 : 1})`,
          zIndex: 3,
        },
        {
          transform: `translate(${x - 10}px, ${y - 18}px) rotate(-7deg) scale(1.08)`,
          zIndex: 3,
          offset: 0.24,
        },
        { ...over, zIndex: 3, offset: 0.7 },
        { ...over, zIndex: -2, offset: 0.71 },
        { transform: "none", zIndex: -2 },
      ],
      { duration: 580, easing: AIR },
    )
  }

  /** A stamp comes out from behind the card, and is pressed on its place. */
  function goOnCard(stamp: HTMLElement, from: Point, turn: number, dropped: boolean) {
    const to = centre(stamp)
    const [x, y] = [from.x - to.x, from.y - to.y]
    const flight = dropped
      ? fly(
          stamp,
          [
            { transform: `translate(${x}px, ${y}px) rotate(${turn}deg) scale(1.08)`, zIndex: 6 },
            { transform: "scale(0.95)", zIndex: 6, offset: 0.72 },
            { transform: "none", zIndex: 6 },
          ],
          { duration: 300, easing: SNAP },
        )
      : (() => {
          const up = Math.min(y, above(stamp) - to.y)
          const out = `translate(${x}px, ${up}px) rotate(${turn / 2}deg)`
          return fly(
            stamp,
            [
              { transform: `translate(${x}px, ${y}px) rotate(${turn}deg)`, zIndex: -2 },
              { transform: out, zIndex: -2, offset: 0.2 },
              { transform: out, zIndex: 4, offset: 0.21 },
              {
                transform: `translate(${x * 0.4}px, ${Math.min(up, 0) - 26}px) rotate(8deg) scale(1.14)`,
                zIndex: 4,
                offset: 0.58,
              },
              { transform: "rotate(0deg) scale(0.95)", zIndex: 4, offset: 0.88 },
              { transform: "none", zIndex: 4 },
            ],
            { duration: 640, delay: 60, fill: "backwards", easing: AIR },
          )
        })()
    // Gri is glad when he lands.
    void flight.finished.then(() => laugh(stamp)).catch(() => {})
  }

  /** What the reader let go of, for the flight that follows. */
  let dropped: { from: Point; turn: number } | undefined

  /** Puts the stamp `id` on the card. The one that was there takes its place behind the card. */
  function put(id: string) {
    const next = stamps.find((stamp) => stamp.dataset.stamp === id)!
    const last = onCard()
    const drop = dropped
    dropped = undefined
    if (next === last) return
    calm()
    delete next.dataset.up
    if (still()) {
      ;[next.dataset.slot, last.dataset.slot] = ["0", next.dataset.slot!]
      return
    }
    const was = {
      next: drop?.from ?? centre(next),
      last: centre(last),
      nextTurn: drop?.turn ?? turnOf(next),
      lastTurn: turnOf(last),
    }
    hold(next)
    hold(last)
    ;[next.dataset.slot, last.dataset.slot] = ["0", next.dataset.slot!]
    goBehind(last, was.last, was.lastTurn)
    goOnCard(next, was.next, was.nextTurn, !!drop)
  }

  /* ---- A look: the stamp under the pointer comes up, and the card shows its line ---- */

  let looks = 0
  /**
   * After a change, a stamp comes to rest under the pointer. That is not a look: the pointer must
   * move first.
   */
  let quiet = false
  function calm() {
    quiet = true
    let way = 0
    const moved = (event: PointerEvent) => {
      way += Math.abs(event.movementX) + Math.abs(event.movementY)
      if (way < 14) return
      quiet = false
      removeEventListener("pointermove", moved)
    }
    addEventListener("pointermove", moved)
  }
  function up(stamp: HTMLElement) {
    if (quiet || stamp.dataset.slot === "0" || "up" in stamp.dataset) return
    stamp.dataset.up = ""
    laugh(stamp)
    clearTimeout(looks)
    // A pointer that only passes does not change the card.
    looks = window.setTimeout(() => look(stamp.dataset.stamp), 90)
  }
  function down(stamp: HTMLElement) {
    if (!("up" in stamp.dataset)) return
    delete stamp.dataset.up
    clearTimeout(looks)
    looks = window.setTimeout(() => look(), 60)
  }

  /* ---- By hand: the reader takes a stamp from behind the card, and drops it ---- */

  let swallow = 0
  for (const stamp of stamps) {
    // Only a pointer that moves looks: a page that scrolls under a still pointer does not.
    stamp.addEventListener("pointermove", (event) => {
      if (event.pointerType !== "mouse" || "dragging" in form.dataset) return
      if (event.movementX || event.movementY) up(stamp)
    })
    stamp.addEventListener("pointerleave", () => {
      if (!("drag" in stamp.dataset)) down(stamp)
    })
    // A press on the label of a stamp in the hand is not a choice.
    stamp.addEventListener(
      "click",
      (event) => {
        if (performance.now() - swallow < 60) event.preventDefault()
      },
      { capture: true },
    )
    stamp.addEventListener("pointerdown", (event) => {
      if (event.pointerType === "touch" || event.button !== 0 || stamp.dataset.slot === "0") return
      if (!("settled" in form.dataset)) return
      const start = { x: event.clientX, y: event.clientY }
      let at = start
      let speed = 0
      let turn = 0
      let frame = 0
      let drag = false
      const draw = () => {
        // It hangs back from the way it goes, like paper.
        turn += (Math.max(-16, Math.min(16, speed * 0.9)) - turn) * 0.22
        speed *= 0.82
        stamp.style.transform = `translate(${at.x - start.x}px, ${at.y - start.y}px) rotate(${turn}deg) scale(1.08)`
        frame = requestAnimationFrame(draw)
      }
      const onMove = (move: PointerEvent) => {
        if (!drag) {
          if (Math.hypot(move.clientX - start.x, move.clientY - start.y) < 6) return
          drag = true
          stamp.setPointerCapture(event.pointerId)
          hold(stamp)
          delete stamp.dataset.flying
          stamp.dataset.up = ""
          stamp.dataset.drag = ""
          form.dataset.dragging = ""
          playSound("tap", { emphasis: "subtle" })
          frame = requestAnimationFrame(draw)
        }
        speed += move.clientX - at.x
        at = { x: move.clientX, y: move.clientY }
      }
      const end = (released: PointerEvent) => {
        stamp.removeEventListener("pointermove", onMove)
        stamp.removeEventListener("pointerup", end)
        stamp.removeEventListener("pointercancel", end)
        if (!drag) return
        cancelAnimationFrame(frame)
        swallow = performance.now()
        const from = centre(stamp)
        const place = holder.closest(".rc-right")!.getBoundingClientRect()
        const inside =
          released.type === "pointerup" &&
          released.clientX > place.left - 24 &&
          released.clientX < place.right + 40 &&
          released.clientY > place.top - 40 &&
          released.clientY < place.bottom + 24
        delete stamp.dataset.drag
        delete form.dataset.dragging
        stamp.style.transform = ""
        if (inside) {
          playSound("select")
          dropped = { from, turn }
          pick(stamp.dataset.stamp!)
          return
        }
        stamp.dataset.flying = ""
        delete stamp.dataset.up
        look()
        if (reducedMotion()) return delete stamp.dataset.flying
        goBehind(stamp, from, turn, true)
      }
      stamp.addEventListener("pointermove", onMove)
      stamp.addEventListener("pointerup", end)
      stamp.addEventListener("pointercancel", end)
    })
    // A drag of the picture itself would take the pointer away.
    stamp.addEventListener("dragstart", (event) => event.preventDefault())
  }

  /* ---- The opening ---- */

  /** Three large stamps first. Then the card comes up in front, and two of them stay behind it. */
  async function arrive(pause: (ms: number) => Promise<unknown>) {
    measure()
    const box = card.getBoundingClientRect()
    const wide = Math.min(box.width / 3.4, 250)
    const middle = box.left + box.width / 2
    const high = Math.min(box.top + 190, innerHeight * 0.45)
    for (const stamp of stamps) stamp.dataset.flying = ""
    const all = ["build", "review", "help"].map((id, index) => {
      const stamp = stamps.find((item) => item.dataset.stamp === id)!
      const from = centre(stamp)
      const scale = (wide * 0.82) / (stamp.offsetWidth || 108)
      const x = middle + (index - 1) * wide - from.x
      return {
        stamp,
        big: `translate(${x}px, ${high - from.y}px) scale(${scale}) rotate(${[-4, 2, 5][index]}deg)`,
        before: `translate(${x}px, ${high - 90 - from.y}px) scale(${scale * 1.25}) rotate(${[-16, 14, 20][index]}deg)`,
      }
    })
    form.dataset.bare = ""
    form.dataset.here = ""
    const holds = all.map(({ stamp, before, big }, index) =>
      stamp.animate(
        [
          { transform: before, opacity: 0, zIndex: 3 },
          { transform: before, opacity: 1, zIndex: 3, offset: 0.01 },
          { transform: big, opacity: 1, zIndex: 3 },
        ],
        { duration: 440, delay: index * 130, easing: SNAP, fill: "both" },
      ),
    )
    await pause(500)
    all.forEach(({ stamp }, index) => window.setTimeout(() => laugh(stamp), index * 140))
    await pause(760)
    // The paper comes up from below, in front of the two that wait.
    delete form.dataset.bare
    const rise = [{ transform: `translateY(${innerHeight}px)` }, { transform: "none" }]
    const timing = { duration: 780, easing: SNAP }
    const paper = form.querySelector<HTMLElement>("[data-front]")!
    const parts = [
      form.querySelector<HTMLElement>("[data-sheet]")!,
      ...paper.querySelectorAll<HTMLElement>(".rc-left, .rc-lines, .rc-end, .rc-place"),
    ]
    for (const part of parts) part.animate(rise, timing)
    form
      .querySelector("[data-say]")!
      .animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, delay: 760, fill: "backwards" })
    const landed = all.map(({ stamp, big }, index) => {
      holds[index]!.cancel()
      const waits = stamp.dataset.slot !== "0"
      return fly(
        stamp,
        [
          { transform: big, zIndex: waits ? -2 : 3 },
          { transform: "none", zIndex: waits ? -2 : 3 },
        ],
        {
          duration: 720,
          delay: 60 + index * 60,
          easing: AIR,
          fill: "backwards",
        },
      ).finished
    })
    await Promise.all([pause(timing.duration), ...landed]).catch(() => {})
  }

  /** The two behind the card come up for a moment: here they are. */
  function wave() {
    for (const stamp of stamps) {
      if (stamp.dataset.slot === "0") continue
      stamp.dataset.up = ""
      laugh(stamp)
      window.setTimeout(() => delete stamp.dataset.up, 900)
    }
  }

  return { arrive, measure, put, wave }
}
