/**
 * The sounds of the site: short cues that answer a press, made in the browser by ruido
 * (https://ruido.ana.sh). No audio files. Browser code.
 *
 * `startSound()` gives every link and button of a page a cue. `data-cue` on an element names
 * another one, and `data-cue="none"` leaves the element to the code that knows how the press
 * ends: that code calls `playSound()`. Sound is on until a reader turns it off
 * (`sound-toggle.astro`). `data-muted` on <html> says that it is off.
 *
 * ruido and the theme are in `sound-engine.ts`. It loads at the first sign of a reader, so a
 * page does not pay for it at load.
 */
import type { BuiltinCue, PlayOptions } from "@anaarsonist/ruido"

import type * as Engine from "./sound-engine"

/** `loading` is a held sound, and nothing on these sites holds one. */
export type SoundCue = Exclude<BuiltinCue, "loading">

/** A cue that starts later than this after its press sounds like a mistake. */
const LATE_MS = 250

const root = document.documentElement
let engine: Promise<typeof Engine> | undefined
const load = () => (engine ??= import("./sound-engine"))

export const soundOn = () => root.dataset.muted === undefined

/** Plays `cue`, if the sound is on and the reader has pressed something on the page. */
export function playSound(cue: SoundCue, options?: PlayOptions) {
  // A browser blocks sound before the first press, so do not ask for it.
  if (!soundOn() || navigator.userActivation?.hasBeenActive === false) return
  const asked = performance.now()
  load()
    .then(({ playCue }) => {
      if (soundOn() && performance.now() - asked < LATE_MS) return playCue(cue, options)
    })
    // No engine, no sound: the page works the same. The next cue tries again.
    .catch(() => (engine = undefined))
}

/** Turns the sound on or off, and keeps the choice. */
export function setSound(on: boolean) {
  root.toggleAttribute("data-muted", !on)
  try {
    if (on) localStorage.removeItem("sound")
    else localStorage.setItem("sound", "off")
  } catch {
    // Without storage the choice lasts as long as the page.
  }
  syncButtons()
  if (on) playSound("toggle")
  else void engine?.then(({ stopAll }) => stopAll())
}

function syncButtons() {
  for (const button of document.querySelectorAll<HTMLElement>("[data-sound-toggle]")) {
    button.title = `Sound: ${soundOn() ? "on" : "off"}`
    button.ariaLabel = button.title
    button.hidden = false
  }
}

const PRESSABLE = "[data-cue], a[href], button, summary"

/** The element that a press is on, with its cue. */
function pressed(event: Event) {
  const element =
    event.target instanceof Element ? event.target.closest<HTMLElement>(PRESSABLE) : null
  if (!element) return
  const named = element.dataset.cue as SoundCue | "none" | undefined
  if (named) return { element, cue: named === "none" ? undefined : named }
  if (element.tagName === "SUMMARY") {
    // The press comes before the change, so an open part is about to close.
    const cue: SoundCue = element.closest("details")?.open ? "close" : "open"
    return { element, cue }
  }
  const cue: SoundCue = element.ariaPressed === null ? "tap" : "select"
  return { element, cue }
}

/** Gives the page its sounds. Call it once. */
export function startSound() {
  syncButtons()
  for (const button of document.querySelectorAll<HTMLElement>("[data-sound-toggle]")) {
    button.addEventListener("click", () => setSound(!soundOn()))
  }

  for (const hint of ["pointermove", "touchstart", "keydown"]) {
    addEventListener(hint, () => soundOn() && void load().catch(() => (engine = undefined)), {
      once: true,
      passive: true,
    })
  }

  // All listeners are in the capture phase: a press can remove its own element from the page.
  const press = ({ element, cue }: NonNullable<ReturnType<typeof pressed>>) =>
    cue && playSound(cue, { emphasis: element.matches("a") ? "subtle" : "normal" })

  // A mouse plays a link as the button goes down. The page can be gone soon after the click.
  let down: Element | undefined
  document.addEventListener(
    "pointerdown",
    (event) => {
      down = undefined
      if (event.pointerType !== "mouse" || event.button !== 0) return
      const found = pressed(event)
      if (!found?.element.matches("a")) return
      down = found.element
      press(found)
    },
    { capture: true, passive: true },
  )
  document.addEventListener(
    "click",
    (event) => {
      const found = pressed(event)
      const played = found?.element === down && event.detail > 0
      down = undefined
      if (found && !played) press(found)
    },
    { capture: true, passive: true },
  )

  document.addEventListener(
    "input",
    (event) => {
      const field = event.target
      if (field instanceof HTMLInputElement && field.type === "range") {
        // Up one octave from the start of the slider to its end.
        const [min, max] = [Number(field.min || 0), Number(field.max || 100)]
        const pitch = (12 * (field.valueAsNumber - min)) / (max - min || 1)
        playSound("select", { emphasis: "subtle", pitch })
      } else if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
        const removes = event instanceof InputEvent && event.inputType.startsWith("delete")
        playSound("type", { emphasis: "subtle", pitch: removes ? -3 : 0 })
      }
    },
    { capture: true, passive: true },
  )
}
