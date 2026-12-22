import assert from "node:assert/strict"
import { describe, it } from "node:test"

import { codeToHtml } from "shiki"

import { codeTypes, withSetup } from "./code-types"
import { showsTypes } from "./typed-block"

const render = (code: string, setup?: string) =>
  codeToHtml(withSetup(code, setup), {
    lang: "ts",
    theme: "github-light",
    transformers: [codeTypes],
  })

describe("types in code blocks", () => {
  it("puts the type of a name in a popup and keeps the setup out", async () => {
    const setup = "declare function add(a: number, b: number): number"
    const html = await render("const total = add(1, 2)", setup)
    assert.match(html, /<twoslash-popup/)
    assert.match(html.replace(/<[^>]+>/g, ""), /const total: number/)
    assert.doesNotMatch(html, /declare/)
  })

  it("fails on a type error, so the build stops", async () => {
    await assert.rejects(render('const total: number = "three"'), /2322/)
  })

  it("needs the switch and a TypeScript language", () => {
    assert.equal(showsTypes({ language: "tsx", showTypes: true }), true)
    assert.equal(showsTypes({ language: "tsx" }), false)
    assert.equal(showsTypes({ language: "jsx", showTypes: true }), false)
  })
})
