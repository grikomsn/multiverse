import assert from "node:assert/strict"
import { test } from "node:test"

import LINES from "../data/hand/hand.json"
import { ASKS } from "./brief"

test("the pen knows every letter that the page writes by itself", () => {
  const texts = [
    ...ASKS.flatMap(({ such, hints }) => [...such, ...hints]),
    "I read it myself, and answer at a@b.co.",
  ]
  for (const letter of new Set(texts.join("").replaceAll(" ", "")))
    assert.ok(letter in LINES, `no line for "${letter}"`)
})

test("a letter is a brush and strokes of whole points", () => {
  for (const [letter, [brush, ...strokes]] of Object.entries(LINES) as [
    string,
    [number, ...number[][]],
  ][]) {
    assert.ok(brush > 0 && strokes.length > 0, letter)
    for (const stroke of strokes) assert.ok(stroke.length >= 4 && stroke.length % 2 === 0, letter)
  }
})
