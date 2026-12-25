/**
 * The reply card of /consulting (`components/reply-card.astro`) and its table of offers
 * (`components/offer-table.astro`). The line on the card is the field for what the reader needs,
 * and the table and the stamps show one choice.
 *
 * The order of things: three stamps come, the card comes up in front of them (`stamps.ts`), the
 * pen writes a hint once, and then everything waits for the reader. After a card is posted it gets
 * a postmark, and turns over to the answer.
 */
import { onThemeChange, reducedMotion } from "@multiverse/ui/dither"
import { look, showMood } from "@multiverse/ui/gri-moods"
import { playSound } from "@multiverse/ui/sound"
import type { TextMorph } from "torph"

import { ASKS, isEmail, type Problems, readBrief } from "../lib/brief"
import { startDrawing } from "./draw-art"
import { AWAY, SNAP } from "./ease"
import { createPen, type Tip } from "./pen"
import { createPencil } from "./pencil"
import { createStamps } from "./stamps"

const find = <T extends Element = HTMLElement>(selector: string) =>
  document.querySelector<T>(selector)!
const form = find<HTMLFormElement>("[data-brief]")
const card = find("[data-card]")
const front = find("[data-front]")
const back = find("[data-back]")
const lines = find("[data-write]")
const need = find("[data-need]")
const hint = find("[data-hint]")
const failed = find("[data-failed]")
const button = find<HTMLButtonElement>("[data-submit]")
const offers = [...document.querySelectorAll<HTMLElement>("[data-offer]")]
const stamps = [...form.querySelectorAll<HTMLElement>("[data-stamp]")]
const field = (name: string) => form.elements.namedItem(name) as HTMLInputElement
const most = Number(need.dataset.most)
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms))
/** Moves an element once, unless the reader wants less motion. */
const move = (element: Element, frames: Keyframe[], options: KeyframeAnimationOptions) =>
  reducedMotion()
    ? Promise.resolve()
    : element.animate(frames, { easing: SNAP, ...options }).finished.catch(() => {})

/* ---- Printed words that change: the letters that stay move to their new place (torph) ---- */

let Morph: typeof TextMorph | undefined
const morphs = new WeakMap<Element, { text: string; morph?: TextMorph }>()
function say(element: HTMLElement, text: string) {
  const now = morphs.get(element) ?? { text: element.textContent!.trim() }
  morphs.set(element, now)
  if (now.text === text) return
  if (Morph && !now.morph) {
    now.morph = new Morph({ element, duration: 420 })
    now.morph.update(now.text)
  }
  now.text = text
  if (now.morph) now.morph.update(text)
  else element.textContent = text
}

/* ---- The pencil ---- */

/** Half the width of the pencil: smaller on a phone. */
const pencil = createPencil(find<SVGSVGElement>("[data-pencil]"), () =>
  Math.min(6.8, 3.4 + innerWidth / 380),
)
/** A place in the window, as a place on the form. */
function onForm(x: number, y: number) {
  const box = form.getBoundingClientRect()
  return { x: x - box.left, y: y - box.top }
}
function caretAtEnd() {
  const selection = getSelection()
  if (document.activeElement !== need || !selection?.isCollapsed) return false
  const after = document.createRange()
  after.selectNodeContents(need)
  if (selection.focusNode && need.contains(selection.focusNode))
    after.setStart(selection.focusNode, selection.focusOffset)
  return after.toString().length === 0
}
/** Nobody writes: the pencil lies on the card, or waits over the place of the next letter. */
function restPencil() {
  if (!back.hidden) {
    const { right, bottom } = back.getBoundingClientRect()
    const away = Math.min(300, back.clientWidth * 0.36)
    pencil.to(
      { ...onForm(right - away, bottom - 46), z: 0, turn: -0.2, lean: 0, roll: 0.52 },
      "rest",
    )
    return
  }
  if (caretAtEnd()) {
    const end = document.createRange()
    end.selectNodeContents(need)
    const letter = need.textContent ? [...end.getClientRects()].at(-1) : undefined
    const box = letter ?? need.getBoundingClientRect()
    const size = parseFloat(getComputedStyle(need).fontSize)
    const x = (letter ? box.right : box.left) + size * 0.12
    return pencil.to({ ...onForm(x, box.top + size * 0.8), z: 16, turn: 0.62, lean: 0.95 }, "go")
  }
  const { left, top } = find("[data-rest]").getBoundingClientRect()
  pencil.to({ ...onForm(left, top), z: 0, turn: -0.27, lean: 0, roll: 0.52 }, "rest")
}

let resting = 0
/** The pencil goes where a pen writes (`createPen`). */
function follow(tip?: Tip) {
  clearTimeout(resting)
  if (tip) pencil.to({ ...onForm(tip.x, tip.y), z: 0, turn: 0.66, lean: 0.72, roll: 0.2 }, "write")
  else resting = window.setTimeout(restPencil, 420)
}
const pen = createPen(lines, follow)
onThemeChange(() => pencil.draw())

/* ---- The line ---- */

/** A longer text gets a smaller hand, so the card keeps its size. */
const sizeOf = (length: number) =>
  length > 180 ? 4 : length > 78 ? 3 : length > 34 ? 2 : length > 12 ? 1 : 0
function fit(element: HTMLElement) {
  element.dataset.long = String(sizeOf(element.textContent!.length))
}

// The words that a page without a script shows. The hint takes their place.
need.textContent = ""
hint.textContent = "something."
// Firefox before 136 does not know "plaintext-only". The paste and the Enter key are handled below.
need.contentEditable = "plaintext-only"
if (need.contentEditable !== "plaintext-only") need.contentEditable = "true"
need.role = "textbox"
need.ariaLabel = "What you need"
need.setAttribute("aria-describedby", "rc-need-error")
need.spellcheck = false
need.enterKeyHint = "next"

/** Keeps the form in step with the line. */
function read() {
  const words = need.textContent!.replace(/\s+/g, " ").trim()
  // A browser leaves a line break in an empty field, which would hide the hint.
  if (!words) need.replaceChildren()
  field("need").value = words
  fit(need)
  clear("need")
  progress()
}
/** Writes one of the examples in the line, by hand. */
function write(words: string) {
  pen.stop()
  need.textContent = words
  read()
  void pen.write(need.firstChild as Text, 0, words.length, { pace: 2.4 })
}
/** Puts the cursor after the last word. */
function toEnd() {
  need.focus({ preventScroll: true })
  getSelection()?.selectAllChildren(need)
  getSelection()?.collapseToEnd()
}
need.addEventListener("input", (event) => {
  const { inputType, isComposing } = event as InputEvent
  if (!isComposing) playSound("type", { emphasis: "subtle" })
  read()
  const node = getSelection()?.anchorNode
  if (isComposing || !(node instanceof Text)) return
  const end = getSelection()!.anchorOffset
  if (inputType === "insertText") {
    const typed = (event as InputEvent).data?.length ?? 1
    void pen.write(node, Math.max(0, end - typed), end, { typed: true })
  } else if (inputType === "insertFromPaste" && node.length <= 120)
    void pen.write(node, 0, end, { pace: 4 })
  else {
    clearTimeout(resting)
    resting = window.setTimeout(restPencil, 420)
  }
})
need.addEventListener("beforeinput", (event) => {
  const { inputType, data, dataTransfer } = event
  if (!inputType.startsWith("insert")) return
  // One line: Enter goes on to the email.
  if (inputType === "insertParagraph" || inputType === "insertLineBreak") {
    event.preventDefault()
    return field("email").focus()
  }
  const more = data ?? dataTransfer?.getData("text/plain") ?? ""
  const taken = getSelection()?.toString().length ?? 0
  if (need.textContent!.length - taken + more.length > most) event.preventDefault()
})
need.addEventListener("focus", () => {
  // The stamps behind the card come up a little, to see.
  form.dataset.writing = ""
  requestAnimationFrame(restPencil)
})
need.addEventListener("blur", () => {
  delete form.dataset.writing
  restPencil()
})
// The pencil lies on the card: the reader can pick it up.
const pick = find("[data-pick]")
const lying = () => back.hidden && !("writing" in form.dataset)
pick.addEventListener("pointerenter", () => {
  if (!lying()) return
  const { left, top } = find("[data-rest]").getBoundingClientRect()
  pencil.to({ ...onForm(left + 4, top - 6), z: 12, turn: -0.2, lean: 0.14, roll: 1.5 }, "go")
})
pick.addEventListener("pointerleave", () => lying() && restPencil())
pick.addEventListener("click", () => {
  playSound("tap", { emphasis: "subtle" })
  toEnd()
})
// The whole line is the field, also the space around its words.
lines.addEventListener("pointerdown", (event) => {
  if (event.target === need) return
  event.preventDefault()
  toEnd()
})
// The first sound of a page takes a moment to make. Here it comes before the first letter.
lines.addEventListener("click", () => playSound("tap", { emphasis: "subtle" }))
for (const example of form.querySelectorAll<HTMLElement>("[data-example]"))
  example.addEventListener("click", () => {
    write(example.dataset.example!)
    // On a phone the cursor would open the keyboard over the page.
    if (matchMedia("(pointer: fine)").matches) toEnd()
  })

/** One example for each offer, new with every visit. The pencil writes it as a hint. */
const hints = new Map<string, string>(
  ASKS.map(({ id, such, hints: more }) => {
    const all = [...such, ...more]
    return [id, all[Math.floor(Math.random() * all.length)]!]
  }),
)
/** The pen writes an example of what the line is for. */
async function suggest(text: string) {
  if (need.textContent) {
    // Ready for the next empty line.
    hint.textContent = text
    delete hint.dataset.print
    return fit(hint)
  }
  pen.stop()
  await move(hint, [{ opacity: 1 }, { opacity: 0, translate: "0 -0.25rem", filter: "blur(4px)" }], {
    duration: 150,
    easing: "ease-out",
  })
  delete hint.dataset.print
  hint.textContent = text
  fit(hint)
  if (!need.textContent) await pen.write(hint.firstChild as Text, 0, text.length, { pace: 1.7 })
}

/* ---- How far the reader is ---- */

let picked = false
function progress() {
  const done = {
    need: need.textContent !== "",
    ask: picked,
    email: isEmail(field("email").value.trim()),
  }
  for (const [name, ready] of Object.entries(done)) {
    const item = find(`[data-step="${name}"]`)
    if (item.hasAttribute("data-done") === ready) continue
    item.toggleAttribute("data-done", ready)
    item.querySelector("[data-step-done]")!.textContent = ready ? "(done)" : ""
  }
  field("email").parentElement!.toggleAttribute("data-valid", done.email)
  const ready = done.need && done.ask && done.email
  // The card can go: Gri on its stamp is glad.
  if (ready && !form.hasAttribute("data-ready")) {
    const face = faceOf(stamps.find((stamp) => stamp.dataset.slot === "0")!)
    showMood(face, face.dataset.mood!)
  }
  form.toggleAttribute("data-ready", ready)
  button.toggleAttribute("data-on", ready)
  dock(done)
}
for (const go of document.querySelectorAll<HTMLElement>("[data-go]"))
  go.addEventListener("click", () => {
    if (go.dataset.go === "need") toEnd()
    else if (go.dataset.go === "email") field("email").focus()
    else {
      form.querySelector<HTMLInputElement>("[name=ask]:checked")!.focus()
      stampSet.wave()
    }
  })

/* ---- The small card: it stays in the window while the card is out of view ---- */

const small = document.querySelector<HTMLAnchorElement>("[data-dock]")
/** Shows on the small card what is on the card, and what is left to do. */
function dock(done: Record<"need" | "ask" | "email", boolean>) {
  if (!small) return
  const ask = ASKS.find((item) => item.id === form.dataset.ask)!
  small.dataset.ask = ask.id
  small.querySelector("[data-dock-line]")!.textContent = ask.line
  small.querySelector("[data-dock-need]")!.textContent = field("need").value
  const left = Object.values(done).filter((ready) => !ready).length
  small.querySelector("[data-dock-up]")!.toggleAttribute("data-on", !left)
  small.querySelector("[data-dock-left]")!.textContent = !back.hidden
    ? "Posted. See my answer"
    : left
      ? `${left === 1 ? "One step" : "Two steps"} left on your card`
      : "Ready to post"
}
if (small) {
  // Only a card that went up out of the window has a small one.
  new IntersectionObserver(([entry]) =>
    small.toggleAttribute(
      "data-on",
      !entry!.isIntersecting && entry!.boundingClientRect.bottom < innerHeight / 2,
    ),
  ).observe(card)
  small.addEventListener("click", async (event) => {
    event.preventDefault()
    playSound("open")
    form.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth" })
    if (!reducedMotion())
      await Promise.race([
        new Promise((done) => addEventListener("scrollend", done, { once: true })),
        pause(900),
      ])
    // On to what is left to do.
    if (!back.hidden) answer.focus({ preventScroll: true })
    else if (!field("need").value) toEnd()
    else if (!isEmail(field("email").value.trim())) field("email").focus({ preventScroll: true })
    else button.focus({ preventScroll: true })
  })
}

/* ---- The stamps and the sticker, on the card and in the table ---- */

const faceOf = (stamp: Element) => stamp.querySelector<SVGSVGElement>("svg.gri")!
// The faces follow the pointer over the whole page, also from behind the card. A card that is
// out of the window does not: nobody sees its faces, and the page below has enough to draw.
let inView = true
new IntersectionObserver(([entry]) => (inView = entry!.isIntersecting)).observe(card)
for (const stamp of stamps) look(faceOf(stamp), form.parentElement!, 520, { quiet: () => !inView })

const says = find("[data-say]")
let said = ""
/** The words next to the stamps behind the card: what they are for, or what one of them is. */
function caption(id?: string) {
  const ask = ASKS.find((item) => item.id === (id ?? form.dataset.ask))!
  const title = ask.title.replace(/^[AO]/, (letter) => letter.toLowerCase())
  const [strong, rest] = id
    ? [`${ask.title}.`, ` ${ask.note}`]
    : ["", `Not ${title}? Pick another stamp.`]
  if (said === strong + rest) return
  const first = !said
  said = strong + rest
  const write = () => {
    const name = document.createElement("b")
    name.textContent = strong
    says.replaceChildren(name, rest)
    delete says.dataset.out
  }
  if (first || reducedMotion()) return write()
  says.dataset.out = ""
  window.setTimeout(() => said === strong + rest && write(), 110)
}
/** The reader looks at a stamp behind the card: the card shows its line, until they look away. */
function preview(id?: string) {
  const other = id !== undefined && id !== form.dataset.ask
  form.toggleAttribute("data-look", other)
  const ask = ASKS.find((item) => item.id === (other ? id : form.dataset.ask))!
  say(find("[data-line]"), ask.line)
  caption(other ? id : undefined)
}
const stampSet = createStamps({
  form,
  card,
  stamps,
  pick: (id) => choose(id, false),
  look: preview,
})

/** Shows the choice. The stamp flies to its place, and the words follow it. */
function show(first = false) {
  const id = form.querySelector<HTMLInputElement>("[name=ask]:checked")!.value
  const ask = ASKS.find((item) => item.id === id)!
  const changed = form.dataset.ask !== id
  form.dataset.ask = id
  stampSet.put(id)
  preview()
  for (const such of form.querySelectorAll<HTMLElement>("[data-such]")) {
    such.hidden = such.dataset.such !== id
    if (!such.hidden && changed)
      void move(such, [{ opacity: 0, translate: "0 0.25rem" }, { opacity: 1 }], { duration: 260 })
  }
  say(find("[data-more-text]"), ask.more.title)
  for (const offer of offers) {
    const on = offer.dataset.offer === id
    offer.toggleAttribute("data-on", on)
    offer.querySelector("[data-choose]")!.ariaPressed = String(on)
    offer.querySelector<HTMLInputElement>("[data-add]")!.checked = on && field("more").checked
  }
  if (changed && !first) void suggest(hints.get(id)!)
}
function choose(id: string, more: boolean) {
  form.querySelector<HTMLInputElement>(`[name=ask][value=${id}]`)!.checked = true
  field("more").checked = more
  picked = true
  show()
  progress()
}
form.addEventListener("change", (event) => {
  const { name } = event.target as HTMLInputElement
  if (name === "ask") {
    // The next step follows the choice, so the tick for the last one goes.
    field("more").checked = false
    picked = true
    playSound("select")
  } else if (name === "more") {
    playSound("toggle", { pitch: field("more").checked ? 0 : -4 })
  }
  show()
  progress()
})
for (const offer of offers) {
  const id = offer.dataset.offer!
  const add = offer.querySelector<HTMLInputElement>("[data-add]")!
  add.addEventListener("change", () => choose(id, add.checked))
  offer.querySelector("[data-choose]")!.addEventListener("click", async () => {
    form.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth" })
    // The reader sees the stamp fly, so it waits for the card.
    if (!reducedMotion())
      await Promise.race([
        new Promise((done) => addEventListener("scrollend", done, { once: true })),
        pause(900),
      ])
    choose(id, add.checked)
    if (!back.hidden) return
    if (!field("need").value) toEnd()
    else field("email").focus({ preventScroll: true })
  })
}

/* ---- Post ---- */

const box = (name: string) => (name === "need" ? need : field(name))
function clear(name: string) {
  const problem = form.querySelector(`[data-problem="${name}"]`)
  if (!problem?.textContent) return
  problem.textContent = ""
  box(name).ariaInvalid = null
}
/** Shows what is wrong next to each field, and goes to the first one. */
function tell(problems: Problems) {
  let first: HTMLElement | undefined
  for (const place of form.querySelectorAll<HTMLElement>("[data-problem]")) {
    const name = place.dataset.problem as keyof Problems
    const problem = problems[name]
    place.textContent = problem ?? ""
    box(name).ariaInvalid = problem ? "true" : null
    if (!problem) continue
    first ??= box(name)
    void move(place, [{ opacity: 0, translate: "0 -0.25rem" }, { opacity: 1 }], { duration: 200 })
    void move(
      name === "need" ? lines : field(name).parentElement!,
      [0, -5, 4, -2, 0].map((x) => ({ transform: `translateX(${x}px)` })),
      { duration: 280, easing: "ease-out" },
    )
  }
  if (first === need) toEnd()
  else first?.focus()
}
field("email").addEventListener("input", () => {
  clear("email")
  progress()
})

find("[data-date]").textContent = new Date()
  .toLocaleDateString("en", { day: "numeric", month: "short" })
  .toUpperCase()

/** Turns the card over. In the middle of the turn, `change` puts the other side up. */
async function turn(change: () => void, way: 1 | -1) {
  const at = (angle: number, scale: number) => ({
    transform: `perspective(110rem) rotateY(${angle}deg) scale(${scale})`,
  })
  await move(card, [at(0, 1), at(-90 * way, 0.94)], {
    duration: 260,
    easing: AWAY,
  })
  change()
  await move(card, [at(90 * way, 0.94), at(0, 1)], { duration: 480 })
}

/**
 * The owner signs in `shape`. The lines are the trace of the real signature. `tip` gets the place
 * of the pen, and the hand stops when `going` says no.
 */
async function sign(
  shape: SVGSVGElement,
  name: string,
  tip?: (at?: Tip) => void,
  going = () => true,
) {
  const { default: trace } = await import("../data/signature.json")
  shape.setAttribute("viewBox", trace.viewBox)
  shape.innerHTML = `<mask id="${name}" maskUnits="userSpaceOnUse">${trace.strokes
    .map(({ d }) => `<path d="${d}" pathLength="1" stroke-dasharray="1 2"/>`)
    .join("")}</mask><path d="${trace.fill}" fill="currentColor" mask="url(#${name})"/>`
  if (reducedMotion()) return
  const paths = [...shape.querySelectorAll<SVGPathElement>("mask path")]
  for (const path of paths) path.style.strokeDashoffset = "1.02"
  await new Promise<void>((done) => {
    const began = performance.now()
    const draw = (time: number) => {
      // The hand slows down at the end of a name.
      const part = Math.min(1, (time - began) / 1500)
      let ways = trace.total * (1 - (1 - part) ** 1.6)
      for (const [index, path] of paths.entries()) {
        const { len } = trace.strokes[index]!
        const share = Math.max(0, Math.min(1, ways / len))
        if (share > 0) path.style.strokeDashoffset = String(1 - share)
        if (share > 0 && share < 1) {
          const at = path.getPointAtLength(path.getTotalLength() * share)
          const { x, y } = at.matrixTransform(shape.getScreenCTM()!)
          tip?.({ x, y })
        }
        ways -= len
        if (ways <= 0) break
      }
      if (part < 1 && going()) requestAnimationFrame(draw)
      else done()
    }
    requestAnimationFrame(draw)
  })
  tip?.()
}
// The owner signs the page too, when the reader comes to its end.
const lastSign = document.querySelector<SVGSVGElement>("[data-end-sign]")
if (lastSign)
  new IntersectionObserver(
    ([entry], seen) => {
      if (!entry!.isIntersecting) return
      seen.disconnect()
      void sign(lastSign, "cs-sign")
    },
    { rootMargin: "0px 0px -12% 0px" },
  ).observe(lastSign)

const answer = find("[data-answer]")
const answerPen = createPen(find(".rc-thanks"), follow)
/** A postmark on the stamp, then the other side with the answer. */
async function posted(email: string) {
  form.dataset.posted = ""
  playSound("success")
  void move(
    find(".rc-mark"),
    [
      { opacity: 0, transform: "scale(1.7)" },
      { opacity: 0.86, transform: "scale(1)" },
    ],
    { duration: 170, easing: AWAY },
  )
  // The card gives way under the postmark.
  void move(
    card,
    [
      { transform: "none" },
      { transform: "translateY(4px) rotate(0.35deg)", offset: 0.3 },
      { transform: "none" },
    ],
    { duration: 300, delay: 150, easing: "ease-out" },
  )
  clearTimeout(resting)
  await pause(reducedMotion() ? 0 : 700)
  // The hand lifts the pencil, so the card can turn under it.
  const middle = front.getBoundingClientRect()
  pencil.to(
    {
      ...onForm(middle.left + middle.width * 0.62, middle.top + middle.height * 0.4),
      z: 170,
      turn: 0.5,
      lean: 1.05,
    },
    "go",
  )
  await pause(reducedMotion() ? 0 : 260)
  await turn(() => {
    front.inert = true
    front.style.visibility = "hidden"
    back.hidden = false
    // The words have their place before the pen writes them, so nothing moves.
    answer.textContent = `I read it myself, and answer at ${email}.`
    answer.style.opacity = "0"
  }, 1)
  progress()
  answer.style.opacity = ""
  answer.focus({ preventScroll: true })
  const face = back.querySelector<SVGSVGElement>("svg.gri")!
  showMood(face, "wink")
  await answerPen.write(answer.firstChild as Text, 0, answer.textContent.length, { pace: 2.2 })
  await sign(find<SVGSVGElement>("[data-sign]"), "rc-sign", follow, () => !back.hidden)
  showMood(face, "laugh")
}
find("[data-again]").addEventListener("click", async () => {
  playSound("open")
  await turn(() => {
    answerPen.stop()
    back.hidden = true
    front.inert = false
    front.style.visibility = ""
    delete form.dataset.posted
    delete form.dataset.posting
    answer.textContent = ""
    find("[data-sign]").replaceChildren()
    need.textContent = ""
    field("more").checked = false
    read()
    show()
  }, -1)
  toEnd()
})

const FAILED: Record<number, string> = {
  429: "That is a lot of cards. Wait a minute, then post it again.",
}

form.addEventListener("submit", async (event) => {
  event.preventDefault()
  if (button.ariaDisabled === "true") return
  const data = new FormData(form)
  const { brief, problems } = readBrief(Object.fromEntries(data))
  tell(problems)
  failed.textContent = ""
  if (!brief) return playSound("error")

  button.ariaDisabled = "true"
  form.dataset.posting = ""
  say(button, "Posting…")
  const [reply] = await Promise.all([
    fetch(form.action, {
      method: "POST",
      // As a plain form: its size is known before it goes, and the Worker checks it.
      body: new URLSearchParams([...data].map(([name, value]) => [name, String(value)])),
      signal: AbortSignal.timeout(15_000),
    }).catch(() => null),
    // Long enough to read the word on the button.
    pause(reducedMotion() ? 0 : 450),
  ])
  button.ariaDisabled = null
  say(button, "Post it")
  if (reply?.ok) return posted(brief.email)

  delete form.dataset.posting
  playSound("error")
  if (reply?.status === 422) return tell((await reply.json()).problems)
  const { email } = failed.dataset
  failed.textContent =
    FAILED[reply?.status ?? 0] ??
    `The card did not go out. Post it again${email ? `, or email me at ${email}` : ""}. Your text is still here.`
})

/* ---- Start ---- */

read()
show(true)
startDrawing([...offers, ...document.querySelectorAll<HTMLElement>("[data-draws]")])

/** The card is there. The pencil comes down, writes a hint, and lies down. */
async function start() {
  const example = hints.get(form.dataset.ask!)!
  if ("opening" in form.dataset) await stampSet.arrive(pause)
  else stampSet.measure()
  form.dataset.here = ""
  form.dataset.settled = ""
  await Promise.all([
    document.fonts.load('1em "Reply Card Hand"', "abc").catch(() => {}),
    // Not for long: a browser that is slow with it shows the flat pencil until then.
    Promise.race([pencil.ready, pause(1500)]),
  ])
  picked = true
  progress()
  // The pencil falls in from above, and lies down.
  const rest = find("[data-rest]").getBoundingClientRect()
  pencil.set({ ...onForm(rest.left + 60, rest.top - 30), z: 190, turn: 1.5, lean: 1.1, roll: 3 })
  form.dataset.pencilIn = ""
  restPencil()
  void import("torph").then((torph) => (Morph = torph.TextMorph)).catch(() => {})
  // Back and forward show the page as it was, so the hint is there at once.
  if ("still" in document.documentElement.dataset) {
    delete hint.dataset.print
    hint.textContent = example
    fit(hint)
  } else {
    await pause(reducedMotion() ? 0 : 320)
    await suggest(example)
  }
  new ResizeObserver(() => {
    if (document.activeElement !== need) restPencil()
  }).observe(front)
}
void start()
