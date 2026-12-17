import assert from "node:assert/strict"
import { describe, it } from "node:test"

import { readDate } from "./read-date"

// A Thursday.
const NOW = new Date(2026, 11, 17, 9, 40)

/** "2026-12-25 20:00", with a "~" for a week or a month. */
const read = (text: string, bare: "day" | "time" = "day", monthFirst = false) => {
  const found = readDate(text, bare, NOW, monthFirst)
  if (!found) return null
  const { day, open, times } = found
  const date =
    day && `${day.getFullYear()}-${day.getMonth() + 1}-${day.getDate()}${open ? "~" : ""}`
  const clock = times.map((at) => `${Math.floor(at / 60)}:${String(at % 60).padStart(2, "0")}`)
  return [date, clock.join("/")].filter(Boolean).join(" ")
}

describe("readDate", () => {
  const same = (cases: Record<string, string | null>, bare: "day" | "time" = "day") => {
    for (const [text, expected] of Object.entries(cases))
      assert.equal(read(text, bare), expected, text)
  }

  it("reads a day", () =>
    same({
      today: "2026-12-17",
      Tomorrow: "2026-12-18",
      "day after tomorrow": "2026-12-19",
      "the day after tomorrow": "2026-12-19",
      friday: "2026-12-18",
      "next friday": "2026-12-25",
      "in 3 days": "2026-12-20",
      "2 weeks from now": "2026-12-31",
      "in 2 months": "2027-2-17",
      "a month from now": "2027-1-17",
      "20 dec": "2026-12-20",
      "sat 19 dec": "2026-12-19",
      "5 january": "2027-1-5",
      "the 22nd": "2026-12-22",
      "3rd": "2027-1-3",
      "20": "2026-12-20",
      "how about next friday?": "2026-12-25",
    }))

  it("keeps a day that is over in the past", () =>
    same({
      yesterday: "2026-12-16",
      "day before yesterday": "2026-12-15",
      "last friday": "2026-12-11",
      "2 days ago": "2026-12-15",
      "16 dec": "2026-12-16",
    }))

  it("reads a week or a month as its first day", () =>
    same({
      "this week": "2026-12-17~",
      "next week": "2026-12-21~",
      "next month": "2027-1-1~",
      february: "2027-2-1~",
    }))

  it("reads a day with a time", () =>
    same({
      "tomorrow at 8pm": "2026-12-18 20:00",
      "next friday 20:30": "2026-12-25 20:30",
      "sat 19 dec 20.30": "2026-12-19 20:30",
      "saturday 8": "2026-12-19 8:00/20:00",
      "monday after 7pm": "2026-12-21 19:00",
    }))

  it("reads a time alone", () =>
    same(
      {
        "8pm": "20:00",
        "20:00": "20:00",
        "9": "9:00/21:00",
        "half past 8": "8:30/20:30",
        noon: "12:00",
      },
      "time",
    ))

  it("follows the order of the reader's dates", () => {
    assert.equal(read("5/1"), "2027-1-5")
    assert.equal(read("5/1", "day", true), "2027-5-1")
  })

  it("does not guess", () => same({ "whatever works": null, "": null, "99": null }))
})
