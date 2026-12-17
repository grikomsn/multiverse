/**
 * The free times of the calendar, from the public API of Cal.com, in the reader's own time zone.
 * Reading them needs no key. Nothing here makes a booking: `bookUrl()` opens Cal.com's own form.
 */

/** The event on Cal.com that `profile.scheduleUrl` (an nbr.st link) also opens. */
const CAL = { user: "griko", event: "schedule" }

/** The lengths of a call, in minutes, for the build. One that fails does not stop a deploy. */
export async function callLengths(): Promise<number[]> {
  const query = new URLSearchParams({ username: CAL.user, eventSlug: CAL.event })
  try {
    const answer = await fetch(`https://api.cal.com/v2/event-types?${query}`, {
      headers: { "cal-api-version": "2024-06-14" },
      signal: AbortSignal.timeout(8000),
    })
    const { data } = (await answer.json()) as { data: { lengthInMinutesOptions?: number[] }[] }
    if (data[0]?.lengthInMinutesOptions?.length) return data[0].lengthInMinutesOptions
  } catch (error) {
    console.warn("Cal.com did not give the lengths of a call.", error)
  }
  return [30, 60]
}

const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
const clock = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" })
const calendar = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
})

/** "2026-12-18", for the reader. */
export const dayKey = (date: Date) =>
  [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, "0"))
    .join("-")
export const addDays = (date: Date, days: number) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
export const timeOf = (date: Date) => clock.format(date)
/** "20:00 – 20:30", or "8:00 – 8:30 PM". */
export const rangeOf = (from: Date, to: Date) => clock.formatRange(from, to)
/** Whether the reader's clock has AM and PM, so a time is longer. */
export const hasDayPeriod = clock.resolvedOptions().hour12 === true
export const dateOf = (date: Date) => calendar.format(date).replace(",", "")
export const dayName = (date: Date) =>
  dayKey(date) === dayKey(new Date())
    ? "Today"
    : dayKey(date) === dayKey(addDays(new Date(), 1))
      ? "Tomorrow"
      : dateOf(date)
/** "Wed 16 Dec 2026", for a day that is far away. */
export const longDateOf = (date: Date) => `${dateOf(date)} ${date.getFullYear()}`
/** "GMT+7". */
const offset =
  new Intl.DateTimeFormat("en", { timeZoneName: "shortOffset" })
    .formatToParts(new Date())
    .find((part) => part.type === "timeZoneName")?.value ?? ""
/** "Jakarta (GMT+7)". */
export const zoneName = `${zone.split("/").at(-1)!.replaceAll("_", " ")} (${offset})`

export interface Day {
  date: Date
  times: Date[]
}

const seen = new Map<string, Promise<Day[]>>()

/** The free times of some days, one entry for each day, also for a full one. */
export function freeTimes(minutes: number, from: Date, days: number): Promise<Day[]> {
  const key = [minutes, dayKey(from), days].join()
  const known = seen.get(key)
  if (known) return known
  const query = new URLSearchParams({
    username: CAL.user,
    eventTypeSlug: CAL.event,
    start: dayKey(from),
    end: dayKey(addDays(from, days - 1)),
    duration: String(minutes),
    timeZone: zone,
  })
  const answer = fetch(`https://api.cal.com/v2/slots?${query}`, {
    headers: { "cal-api-version": "2024-09-04" },
    signal: AbortSignal.timeout(8000),
  })
    .then((response) => {
      if (!response.ok) throw new Error(`Cal.com answered ${response.status}`)
      return response.json() as Promise<{ data: Record<string, { start: string }[]> }>
    })
    .then(({ data }) => {
      const times = Object.values(data)
        .flat()
        .map((slot) => new Date(slot.start))
      return Array.from({ length: days }, (_, index) => {
        const date = addDays(from, index)
        return { date, times: times.filter((time) => dayKey(time) === dayKey(date)) }
      })
    })
  seen.set(key, answer)
  answer.catch(() => seen.delete(key))
  return answer
}

/** The form on Cal.com with everything filled in, so only Confirm is left. */
export const bookUrl = (
  time: Date,
  minutes: number,
  guest: { name: string; email: string; notes: string },
) =>
  `https://cal.com/${CAL.user}/${CAL.event}?${new URLSearchParams({ duration: String(minutes), date: dayKey(time), slot: time.toISOString(), ...guest })}`
