import assert from "node:assert/strict"
import { describe, it } from "node:test"

import { cleanPath, cleanText, colorOf, COLORS, readClient, SAY_MAX, toPage } from "./live"

describe("cleanPath", () => {
  it("keeps a page of the site", () => {
    assert.equal(cleanPath("/"), "/")
    assert.equal(cleanPath("/work/graz/"), "/work/graz")
  })

  it("refuses another site, a sentence and a long path", () => {
    assert.equal(cleanPath("//evil.example"), undefined)
    assert.equal(cleanPath("/buy this"), undefined)
    assert.equal(cleanPath("/a?b=c"), undefined)
    assert.equal(cleanPath("work"), undefined)
    assert.equal(cleanPath(`/${"a".repeat(200)}`), undefined)
    assert.equal(cleanPath(4), undefined)
  })
})

describe("cleanText", () => {
  it("removes control characters and characters that turn the text", () => {
    assert.equal(cleanText("hi\u0000\n there\u202e"), "hi there")
  })

  it("keeps a space at the end, for a line that is still typed", () => {
    assert.equal(cleanText("  hello  "), "hello ")
  })

  it("cuts a long line by characters, not by parts of one", () => {
    assert.equal([...cleanText("😀".repeat(SAY_MAX + 5))].length, SAY_MAX)
  })

  it("gives an empty line for anything that is not text", () => {
    assert.equal(cleanText(undefined), "")
    assert.equal(cleanText({}), "")
  })
})

describe("readClient", () => {
  it("reads a move and rounds it", () => {
    assert.deepEqual(readClient('{"type":"move","x":-12.4,"y":900.6}'), {
      type: "move",
      x: -12,
      y: 901,
    })
  })

  it("keeps a spot inside the limits", () => {
    assert.deepEqual(readClient('{"type":"press","x":1e9,"y":-5}'), {
      type: "press",
      x: 20_000,
      y: 0,
    })
  })

  it("refuses what is not a message", () => {
    assert.equal(readClient("ping"), undefined)
    assert.equal(readClient("null"), undefined)
    assert.equal(readClient('{"type":"move","x":"1","y":2}'), undefined)
    assert.equal(readClient('{"type":"hello"}'), undefined)
    assert.equal(readClient(`{"type":"say","text":"${"a".repeat(2000)}"}`), undefined)
  })

  it("cleans a line", () => {
    assert.deepEqual(readClient('{"type":"say","text":"a\\u0007b"}'), { type: "say", text: "ab" })
  })
})

describe("colorOf", () => {
  it("gives the same color for the same id, from 1 to COLORS", () => {
    for (const id of ["a", "0f3c9a1b", "zzzzzzzz"]) {
      assert.equal(colorOf(id), colorOf(id))
      assert.ok(colorOf(id) >= 1 && colorOf(id) <= COLORS)
    }
  })
})

describe("toPage", () => {
  it("keeps the pixels between columns of one width", () => {
    assert.deepEqual(
      toPage(
        { x: -100, y: 2400 },
        { wide: 528, high: 5000 },
        { middle: 720, wide: 528, high: 5200 },
      ),
      { x: 620, y: 2400 },
    )
  })

  it("follows the column and the height between columns of two widths", () => {
    assert.deepEqual(
      toPage(
        { x: 132, y: 1000 },
        { wide: 528, high: 4000 },
        { middle: 195, wide: 264, high: 8000 },
      ),
      { x: 261, y: 2000 },
    )
  })
})
