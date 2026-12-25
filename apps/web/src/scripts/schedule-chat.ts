/**
 * The chat on /schedule (`components/schedule-chat.astro`): what Gri asks, in order, and what
 * happens with each answer. Each question and its answer are one `.ch-turn`, so going back
 * removes the turns after it and asks again.
 */
import { reducedMotion } from "@multiverse/ui/dither"
import { faces, showMood } from "@multiverse/ui/gri-moods"
import { playSound } from "@multiverse/ui/sound"

import {
  addDays,
  bookUrl,
  dateOf,
  dayKey,
  dayName,
  freeTimes,
  hasDayPeriod,
  longDateOf,
  rangeOf,
  timeOf,
  zoneName,
  type Day,
} from "../lib/calendar"

type Step = "topic" | "length" | "day" | "time" | "name" | "email"
interface Choice {
  text: string
  /** What happens when the reader presses it. Without it, the choice is the answer. */
  run?: () => void
  value?: string
}
interface Question {
  /** The question that this asks, when it is not the next one. */
  step?: Step
  mood?: string
  says: string[]
  choices?: Choice[]
  /** The field at the bottom, for an answer in the reader's own words. */
  field?: { hint: string; type?: string; auto?: AutoFill; text?: string }
  /** The width of each answer, so that they stand in columns. */
  column?: string
}

const TOPIC = "What do you want to talk about?"
const STEPS: Step[] = ["topic", "length", "day", "time", "name", "email"]
/** The days in one bubble, and the days that the chat loads at first and at most. */
const DAYS = 6
const FIRST = 31
const MOST = 92

const root = document.querySelector<HTMLElement>("[data-chat]")!
const thread = root.querySelector<HTMLElement>("[data-thread]")!
const write = root.querySelector<HTMLFormElement>("[data-write]")!
const input = write.querySelector("input")!
const send = write.querySelector("button")!
const [face] = faces(root)
const lengths = root.dataset.lengths!.split(",").map(Number)

const answers: Partial<Record<Step, string>> = {}
/** The days with a free time, from today to `loaded`. */
let days: Day[] = []
let loaded = new Date()
/** What Gri says before the next question about the time. */
let note = ""
let asked: Step | null = null
/** Goes up when the reader goes back, so an older question that still loads does not show. */
let round = 0

const mood = (name: string) => face && showMood(face, name)
const wait = (ms: number) =>
  new Promise((done) => setTimeout(done, reducedMotion() ? Math.min(ms, 60) : ms))
const lengthName = (minutes: number) =>
  minutes < 60 ? `${minutes} minutes` : minutes === 60 ? "1 hour" : `${minutes / 60} hours`
const element = <K extends keyof HTMLElementTagNameMap>(tag: K, name: string, text = "") => {
  const made = document.createElement(tag)
  made.className = name
  made.textContent = text
  return made
}
const toEnd = () =>
  thread.scrollTo({ top: thread.scrollHeight, behavior: reducedMotion() ? "auto" : "smooth" })
const add = <T extends HTMLElement>(turn: HTMLElement, bubble: T) => {
  turn.append(bubble)
  toEnd()
  return bubble
}
/**
 * After an answer, the end of the chat stands above the blur at the lower edge of the window
 * (`scroll-padding-bottom` is its height). In a short window the head gets small first
 * (`is-full` in `styles/schedule.css`): the face and the title move to their new places.
 */
function showEnd() {
  if (!root.classList.contains("is-full")) {
    const parts = [...root.querySelectorAll<HTMLElement>(".ch-face, .ch-head h1")]
    const from = parts.map((part) => part.getBoundingClientRect())
    root.classList.add("is-full")
    thread.scrollTop = thread.scrollHeight
    for (const [index, part] of parts.entries()) {
      const [was, now] = [from[index]!, part.getBoundingClientRect()]
      if (reducedMotion() || was.width === now.width) continue
      part.animate(
        [
          {
            transformOrigin: "0 0",
            translate: `${was.left - now.left}px ${was.top - now.top}px`,
            scale: was.width / now.width,
          },
          { transformOrigin: "0 0" },
        ],
        { duration: 360, easing: "cubic-bezier(0.25, 1, 0.5, 1)" },
      )
    }
  }
  const blur = parseFloat(getComputedStyle(document.documentElement).scrollPaddingBottom) || 0
  const under = root.getBoundingClientRect().bottom - (innerHeight - blur)
  if (under > 1) scrollBy({ top: under, behavior: reducedMotion() ? "instant" : "smooth" })
}
const minutes = () => Number(answers.length)
const timeNow = () => new Date(answers.time!)

async function question(step: Step): Promise<Question> {
  switch (step) {
    case "topic":
      return {
        says: [TOPIC],
        choices: ["A job or a project", "An idea", "Your work", "Just to say hi"].map((text) => ({
          text,
        })),
        field: { hint: "Or write your own" },
      }
    case "length":
      return {
        says: ["Good. How long do you need?"],
        choices: lengths.map((length) => ({ text: lengthName(length), value: String(length) })),
      }
    case "day": {
      days = []
      loaded = new Date()
      await loadTo(addDays(loaded, FIRST - 1))
      if (!days.length) throw new Error("No free days")
      return offer(["These days are free. Which one is best?"])
    }
    case "time": {
      const says = [note, `What time? The times are for ${zoneName}.`].filter(Boolean)
      note = ""
      return {
        says,
        choices: dayOf(answers.day!).times.map((at) => ({
          text: timeOf(at),
          value: at.toISOString(),
        })),
        column: hasDayPeriod ? "5.4rem" : "4.25rem",
        field: { hint: "Or write a time" },
      }
    }
    case "name":
      return {
        says: [`${dateOf(timeNow())} at ${timeOf(timeNow())} is free.`, "What is your name?"],
        field: { hint: "Your name", auto: "name" },
      }
    case "email":
      return {
        says: [`Nice to meet you, ${answers.name}. What is your email?`],
        field: { hint: "you@example.com", type: "email", auto: "email" },
      }
  }
}

const dayOf = (iso: string) => days.find(({ date }) => date.toISOString() === iso)!

/** Loads the free days up to `last`, each one once. */
async function loadTo(last: Date) {
  const from = days.length ? addDays(loaded, 1) : loaded
  const count =
    Math.round((addDays(last, 0).getTime() - addDays(from, 0).getTime()) / 86_400_000) + 1
  if (count < 1) return
  const more = await freeTimes(minutes(), from, count)
  days.push(...more.filter(({ times }) => times.length))
  loaded = last
}

/** The question about the day, with the free days from `first` on. */
function offer(says: string[], first = new Date(), face?: string): Question {
  const from = days.findIndex(({ date }) => dayKey(date) >= dayKey(first))
  return {
    step: "day",
    says,
    mood: face,
    choices: dayChoices(Math.max(0, from)),
    column: "6.5rem",
    field: { hint: "Or write “friday at 8 pm”" },
  }
}

/**
 * What the reader wrote about the day or the time (`lib/read-date.ts`), as the next question. Gri
 * always says the date that it stands for, so a wrong guess shows.
 */
async function understand(step: "day" | "time", text: string): Promise<Question> {
  const { readDate } = await import("../lib/read-date")
  const found = readDate(text, step)
  if (!found && step === "day")
    return offer(
      ["I do not know that day. You can write “tomorrow”, “next friday” or “20 Dec”."],
      undefined,
      "oops",
    )
  if (!found) {
    note = "I do not know that time. You can write “8 pm” or “20:00”."
    return { ...(await question("time")), step: "time", mood: "oops" }
  }

  const today = addDays(new Date(), 0)
  // A time alone is for the day that the reader chose, or for today.
  const day = found.day ?? (step === "time" ? dayOf(answers.day!).date : today)
  if (dayKey(day) < dayKey(today))
    return offer([`That is ${dateOf(day)}, and it is over.`, "Which day is best?"], today, "oops")
  if (day > addDays(today, MOST))
    return offer([`That is ${longDateOf(day)}. I look only 3 months ahead.`], today, "oops")
  // Some more days, so there is a choice near the one that the reader wrote.
  if (day > addDays(loaded, -7)) await loadTo(addDays(day, 14))
  if (found.open) return offer([`These days are free from ${dateOf(day)}. Which one is best?`], day)

  const free = days.find(({ date }) => dayKey(date) === dayKey(day))
  if (!free) return offer([`${dateOf(day)} is full. These days are near it.`], day, "oops")
  answers.day = free.date.toISOString()
  const minuteOf = (at: Date) => at.getHours() * 60 + at.getMinutes()
  const time = found.times
    .map((wanted) => free.times.find((at) => minuteOf(at) === wanted))
    .find((at) => at !== undefined)
  if (time) {
    answers.time = time.toISOString()
    return { ...(await question("name")), step: "name" }
  }
  const [wanted] = found.times
  note =
    wanted === undefined
      ? `${dateOf(day)} is free.`
      : `${timeOf(new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, wanted))} is not free on ${dateOf(day)}.`
  return {
    ...(await question("time")),
    step: "time",
    mood: wanted === undefined ? undefined : "oops",
  }
}

const dayChoices = (from: number): Choice[] => [
  ...days.slice(from, from + DAYS).map(({ date }) => ({
    text: dayName(date),
    value: date.toISOString(),
  })),
  ...(from + DAYS < days.length
    ? [{ text: "Later days", run: () => offerDays(from + DAYS) }]
    : from > 0
      ? [{ text: "Back to the first days", run: () => offerDays(0) }]
      : []),
]
function offerDays(from: number) {
  const old = thread.querySelector<HTMLElement>(".ch-turn:last-child .ch-choices")!
  const fresh = choicesOf("day", offer(["Which day?"], days[from]!.date))
  old.replaceWith(fresh)
  fresh.querySelector("button")!.focus({ preventScroll: true })
  toEnd()
}

function choicesOf(step: Step, { says, choices = [], column }: Question) {
  const box = element("div", "ch-choices")
  if (column) box.style.setProperty("--column", column)
  box.role = "group"
  box.ariaLabel = says.at(-1)!
  for (const [index, { text, value = text, run }] of choices.entries()) {
    const button = element("button", run ? "is-more" : "", text)
    button.type = "button"
    button.style.setProperty("--at", String(index))
    button.addEventListener("click", run ?? (() => answer(step, value, text, button)))
    box.append(button)
  }
  return box
}

/** Gri writes: three dots until `ready` is there, and at least as long as `text` takes. */
async function writing<T>(turn: HTMLElement, text: string, ready?: Promise<T>) {
  const dots = element("p", "ch-in ch-dots")
  const row = element("span", "")
  dots.ariaHidden = "true"
  row.append(...[0, 1, 2].map(() => document.createElement("i")))
  dots.append(row)
  add(turn, dots)
  mood("think")
  try {
    const [value] = await Promise.all([ready, wait(Math.min(1300, 620 + text.length * 11))])
    return { value: value as T, dots }
  } catch (error) {
    dots.remove()
    throw error
  }
}

/** A message from Gri, in the place of the dots: their bubble grows until the text fits. */
function message(dots: HTMLElement, text: string, last: boolean) {
  const bubble = element("p", `ch-in${last ? " is-last" : ""}`)
  const grow = element("span", "ch-grow")
  const words = element("span", "", text)
  const row = dots.firstElementChild as HTMLElement
  const from = { width: `${row.offsetWidth}px`, height: `${row.offsetHeight}px` }
  grow.append(words)
  bubble.append(grow)
  dots.replaceWith(bubble)
  toEnd()
  if (reducedMotion()) return
  const { width, height } = grow.getBoundingClientRect()
  // The text keeps its full width, so its lines do not break again while the bubble grows.
  words.style.width = `${width}px`
  grow.style.overflow = "hidden"
  words.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: "ease-out" })
  grow.animate([from, { width: `${width}px`, height: `${height}px` }], {
    duration: 340,
    easing: "cubic-bezier(0.25, 1, 0.5, 1)",
  }).onfinish = () => {
    words.style.width = ""
    grow.style.overflow = ""
    toEnd()
  }
}

function openField(field: Question["field"], text = "") {
  input.disabled = !field
  input.type = field?.type ?? "text"
  input.autocomplete = field?.auto ?? "off"
  input.placeholder = field?.hint ?? ""
  input.value = text
  input.maxLength = 300
  send.disabled = !text.trim()
}

/** Asks `ready`, which is the question of `step` or what Gri says to the reader's own words. */
async function ask(step: Step, ready = question(step), focus = true) {
  const now = round
  const typed = document.activeElement === input
  const turn = element("div", "ch-turn")
  turn.dataset.step = step
  thread.append(turn)
  asked = null
  openField(undefined)
  let next: Question
  try {
    const first = await writing(turn, "Which one is best?", ready)
    next = first.value
    if (now !== round) return
    step = next.step ?? step
    turn.dataset.step = step
    let { dots } = first
    for (const [index, says] of next.says.entries()) {
      if (index) ({ dots } = await writing(turn, says))
      if (now !== round) return
      message(dots, says, index === next.says.length - 1)
      // "oops" is the face for an answer that Gri cannot use.
      playSound(next.mood === "oops" ? "warning" : "notify", { emphasis: "subtle" })
    }
  } catch {
    if (now === round) fail(turn, step)
    return
  }
  mood(next.mood ?? "smile")
  asked = step
  if (next.choices) add(turn, choicesOf(step, next))
  if (next.field) {
    openField(next.field, next.field.text ?? (next.choices ? "" : answers[step]))
  } else input.placeholder = "Choose an answer above"
  if (!focus) return
  // A field gets the focus only with a mouse, because on a phone it opens the keyboard. With
  // choices too, it gets it when the reader wrote the last answer.
  if (next.choices && !(typed && next.field))
    turn.querySelector("button")!.focus({ preventScroll: true })
  else if (matchMedia("(pointer: fine)").matches) input.focus({ preventScroll: true })
}

function fail(turn: HTMLElement, step: Step) {
  mood("sad")
  playSound("error")
  add(turn, element("p", "ch-in is-last", "The calendar does not answer."))
  const box = element("div", "ch-choices")
  const again = element("button", "", "Try again")
  again.type = "button"
  again.addEventListener("click", () => back(step))
  const open = element("a", "", "Open it on Cal.com")
  open.href = root.dataset.calendar!
  box.append(again, open)
  add(turn, box)
  input.placeholder = "Choose an answer above"
  // The answer that the reader pressed is gone, and the focus with it.
  again.focus({ preventScroll: true })
}

/** The reader's bubble. It moves out of the choice, or up from the field. */
function say(step: Step, text: string, from: HTMLElement = write) {
  const turn = thread.lastElementChild as HTMLElement
  const start = from.getBoundingClientRect()
  const bubble = element("button", "ch-out")
  bubble.type = "button"
  bubble.append(element("small", "", "Change"), element("span", "", text))
  bubble.addEventListener("click", () => back(step))
  turn.querySelector(".ch-choices")?.remove()
  const before = [...turn.querySelectorAll(".ch-in")]
  before.at(-1)?.classList.add("is-last")
  turn.append(bubble)
  thread.scrollTop = thread.scrollHeight
  const end = bubble.getBoundingClientRect()
  const [x, y] = [start.left - end.left, start.top - end.top]
  if (!reducedMotion())
    bubble.animate([{ translate: `${x}px ${y}px`, opacity: from === write ? 0.3 : 1 }, {}], {
      duration: 420,
      easing: "cubic-bezier(0.2, 0.9, 0.25, 1)",
    })
}

function answer(step: Step, value: string, text: string, from?: HTMLElement) {
  if (asked !== step) return
  asked = null
  answers[step] = value
  say(step, text, from)
  showEnd()
  openField(undefined)
  const next = STEPS[STEPS.indexOf(step) + 1]
  void (next ? ask(next) : finish())
}

/** Back to a question: it and everything after it go, and Gri asks it again. */
function back(step: Step) {
  round++
  const turns = [...thread.querySelectorAll<HTMLElement>(".ch-turn")]
  const first = turns.findIndex((turn) => turn.dataset.step === step)
  for (const turn of turns.slice(first)) turn.remove()
  void ask(step)
}

async function finish() {
  const now = round
  const turn = element("div", "ch-turn")
  thread.append(turn)
  const at = timeNow()
  const until = new Date(at.getTime() + minutes() * 60_000)
  const says = "That is all. Press Confirm on Cal.com, and Griko answers by email."
  const { dots } = await writing(turn, says)
  if (now !== round) return
  message(dots, says, false)
  const card = element("div", "ch-in ch-card is-last")
  const open = element("a", "", "Finish on Cal.com")
  open.href = bookUrl(at, minutes(), {
    name: answers.name!,
    email: answers.email!,
    notes: answers.topic!,
  })
  card.append(
    element("b", "", `${dateOf(at)}, ${rangeOf(at, until)}`),
    element("span", "", `${answers.topic} · ${lengthName(minutes())}`),
    element("span", "", `${answers.name} · ${answers.email}`),
    open,
  )
  add(turn, card)
  input.placeholder = "Press a message to change it"
  mood("laugh")
  playSound("success")
  open.focus({ preventScroll: true })
}

input.addEventListener("input", () => (send.disabled = !input.value.trim()))
write.addEventListener("submit", (event) => {
  event.preventDefault()
  const text = input.value.trim().replace(/\s+/g, " ")
  const step = asked
  if (!text || !step) return
  if (step === "day" || step === "time" || (step === "email" && !input.validity.valid)) {
    asked = null
    say(step, text)
    showEnd()
    void ask(step, step === "email" ? Promise.resolve(wrongEmail(text)) : understand(step, text))
  } else answer(step, text, text)
})

const wrongEmail = (text: string): Question => ({
  says: ["That does not look like an email. Can you check it?"],
  mood: "oops",
  field: { hint: "you@example.com", type: "email", auto: "email", text },
})

root.querySelector("[data-when]")!.textContent = `Today ${timeOf(new Date())}`

// A link can bring the topic, such as /schedule?topic=A+review from /consulting. The first
// question is then answered, and the reader can still press the bubble to change it.
const topic = new URLSearchParams(location.search).get("topic")?.trim().replace(/\s+/g, " ")
if (topic) {
  const turn = element("div", "ch-turn")
  turn.dataset.step = "topic"
  turn.append(element("p", "ch-in is-last", TOPIC))
  thread.append(turn)
  answers.topic = topic.slice(0, 300)
  say("topic", answers.topic)
  void ask("length", undefined, false)
} else void ask("topic", undefined, false)
