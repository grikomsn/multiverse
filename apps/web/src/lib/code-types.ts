import { transformerTwoslash } from "@shikijs/twoslash"
import { createRenderer } from "shiki-twoslash-renderer"
import ts from "typescript"

/**
 * What TypeScript reads: the hidden setup, a cut, then the code of the post. Only the code after
 * the cut is on the page.
 */
export const withSetup = (code: string, setup?: string | null) =>
  setup ? `${setup.trimEnd()}\n// ---cut---\n${code}` : code

const popups = createRenderer()

/** A popup has the type and its description. The JSDoc tags (`@see`, `@example`) stay out. */
const renderer: typeof popups = {
  ...popups,
  nodeStaticInfo(info, node) {
    return popups.nodeStaticInfo.call(this, { ...info, tags: undefined }, node)
  },
}

/**
 * Runs TypeScript on a code block during the build and puts the type of each name in a tooltip
 * (Twoslash, with the elements of shiki-twoslash-renderer). A type error stops the build, so a
 * tooltip is never a guess. The setup of the block declares what the code does not.
 */
export const codeTypes = transformerTwoslash({
  renderer,
  twoslashOptions: {
    compilerOptions: {
      target: ts.ScriptTarget.ESNext,
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      jsx: ts.JsxEmit.Preserve,
      strict: true,
      types: ["node", "react"],
    },
  },
})
