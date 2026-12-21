/**
 * ruido, with the look of the site as sound: "wood" is marimba and wood blocks in a small,
 * damped room. Half volume, so a cue stays behind what the reader listens to. Only `sound.ts`
 * loads this file.
 */
import {
  play,
  setTheme,
  setVolume,
  stopAll,
  unlock,
  type CueName,
  type PlayOptions,
} from "@anaarsonist/ruido"
import { wood } from "@anaarsonist/ruido/themes/wood"

setTheme(wood)
setVolume(0.5)

/** ruido lets the audio sleep when nothing played for this long. */
const SLEEP_MS = 1500
/**
 * The clock of the audio jumps ahead just after it wakes, past the start of a cue: without this
 * head start (in seconds) a tap has a third of its level.
 */
const WAKE = 0.05

let ready: Promise<boolean> | undefined
let last = -Infinity

/** Plays a cue. The first one on a page waits until ruido has made its room and its noise. */
export async function playCue(cue: CueName, options?: PlayOptions) {
  ready ??= unlock()
  if (!(await ready)) {
    // The browser still blocks sound. The next press asks again.
    ready = undefined
    return
  }
  const now = performance.now()
  const asleep = now - last > SLEEP_MS
  last = now
  play(cue, asleep ? { ...options, delay: WAKE } : options)
}

export { stopAll }
