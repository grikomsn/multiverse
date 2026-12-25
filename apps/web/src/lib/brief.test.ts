import assert from "node:assert/strict"
import { describe, it } from "node:test"

import { briefMail, NEED_MAX, readBrief } from "./brief"

const good = { ask: "build", more: "on", need: "A booking page", email: "sari@example.com" }

describe("readBrief", () => {
  it("takes a good form", () => {
    const { brief, problems } = readBrief(good)
    assert.deepEqual(problems, {})
    assert.equal(brief?.ask.id, "build")
    assert.equal(brief?.more, true)
    assert.equal(brief?.email, "sari@example.com")
  })

  it("names each problem", () => {
    assert.deepEqual(Object.keys(readBrief({}).problems), ["need", "email"])
    assert.match(readBrief({ ...good, need: "x".repeat(NEED_MAX + 1) }).problems.need!, /fewer/)
  })

  it("refuses an address that could change the headers of the email", () => {
    for (const email of ["a@b", "a b@c.de", "a@b.co\nBcc: x@y.zz", "a@b.co,x@y.zz", "<a@b.co>"])
      assert.equal(readBrief({ ...good, email }).brief, undefined, email)
  })

  it("does not trust the choice or the types", () => {
    assert.equal(readBrief({ ...good, ask: "free work" }).brief?.ask.id, "build")
    assert.ok(readBrief({ ...good, need: { length: 3 } }).problems.need)
  })
})

describe("briefMail", () => {
  it("has a subject on one line", () => {
    const need = `First line\r\nBcc: x@y.zz ${"long ".repeat(40)}`
    const { subject, text } = briefMail(readBrief({ ...good, need }).brief!, "ID")
    assert.doesNotMatch(subject, /[\r\n]/)
    assert.ok(subject.length < 80)
    assert.match(text, /^I want to build First line/)
    assert.match(text, /Extra: Keep improving it/)
    assert.match(text, /Country: ID/)
  })
})
