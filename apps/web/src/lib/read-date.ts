/**
 * Reads a day or a time that someone writes in English: "next friday at 8 pm", "20 dec", "tomorrow".
 * chrono does the reading, and the rules here correct what it gets wrong for a booking. The chat
 * on /schedule loads this file when it asks for a day, so no other page carries it.
 */
import { casual, GB } from "chrono-node/en"

export interface ReadDate {
  /** Midnight of the day. It is missing when the text has only a time. */
  day?: Date
  /** The text names a week or a month, and `day` is the first day of it, or today. */
  open: boolean
  /** Minutes after midnight, the most likely first: "at 9" is 9:00 or 21:00. */
  times: number[]
}

const MONTH = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i
const DAY_WORD = "today|tonight|tomorrow|tmrw?|(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*"

const midnight = (date: Date, days = 0) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)

/** Whether the reader writes 12/20 for 20 December. */
const writesMonthFirst = () =>
  new Intl.DateTimeFormat().formatToParts().find(({ type }) => type !== "literal")?.type === "month"

/** The words that chrono does not know, or reads as something else. */
function plain(text: string, now: Date) {
  const known = text
    .trim()
    .replace(/\b(the )?day after (tomorrow|tmrw?)\b/i, "in 2 days")
    .replace(/\b(the )?day before yesterday\b/i, "2 days ago")
    .replace(/\bhalf past (\d{1,2})\b/i, "$1:30")
    .replace(/\b([01]?\d|2[0-3])\.(00|15|30|45)\b/, "$1:$2")
    .replace(new RegExp(`\\b(${DAY_WORD}) (1[0-2]|[1-9])$`, "i"), "$1 at $2")
  if (MONTH.test(known)) return known
  // "the 22nd" is this month, or the next one when that day is over.
  return known.replace(/\b(?:the )?(\d{1,2})(?:st|nd|rd|th)\b/i, (all, number: string) => {
    const day = Number(number)
    const date = new Date(now.getFullYear(), now.getMonth() + (day < now.getDate() ? 1 : 0), day)
    if (date.getDate() !== day) return all
    return [date.getFullYear(), date.getMonth() + 1, day]
      .map((part) => String(part).padStart(2, "0"))
      .join("-")
  })
}

/**
 * The day and the time in `text`, or null. `bare` says what a number alone is: "20" is a day of
 * the month when the question is about the day, and an hour when it is about the time.
 */
export function readDate(
  text: string,
  bare: "day" | "time",
  now = new Date(),
  monthFirst = writesMonthFirst(),
): ReadDate | null {
  const words = plain(
    text
      .trim()
      .replace(/^(\d{1,2})$/, (_, number) => (bare === "day" ? `${number}th` : `at ${number}`)),
    now,
  )
  const parser = monthFirst ? casual : GB
  const near = parser.parse(words, now)[0]
  let start = parser.parse(words, now, { forwardDate: true })[0]?.start
  if (!near || !start) return null
  // "friday" is the next one. But "last friday" is over, and so is a date of the last month.
  const age = midnight(now).getTime() - midnight(near.start.date()).getTime()
  const isDate = start.isCertain("day") && start.isCertain("month")
  if (/\b(last|past|ago)\b/i.test(words) || (isDate && age > 0 && age < 31 * 86_400_000))
    start = near.start

  const at = start.date()
  const minutes = at.getHours() * 60 + at.getMinutes()
  const times = !start.isCertain("hour")
    ? []
    : start.isCertain("meridiem") || /\b(noon|midday|midnight)\b/i.test(words)
      ? [minutes]
      : [minutes, (minutes + 720) % 1440]

  if (/\b(this|next) week\b/i.test(words)) {
    const monday = midnight(at, -((at.getDay() + 6) % 7))
    return { day: new Date(Math.max(monday.getTime(), midnight(now).getTime())), open: true, times }
  }
  // "in 2 months" is one day, and "next month" is the whole month.
  const counted = /\b(\d+|an?|one|two|three) (months?|years?)\b/i.test(words)
  if (counted || start.isCertain("day") || start.isCertain("weekday"))
    return { day: midnight(at), open: false, times }
  if (start.isCertain("month") || start.isCertain("year")) {
    const first = new Date(at.getFullYear(), start.isCertain("month") ? at.getMonth() : 0, 1)
    return { day: new Date(Math.max(first.getTime(), midnight(now).getTime())), open: true, times }
  }
  return times.length ? { open: false, times } : null
}
