import { TYPED_LANGUAGES } from "@multiverse/sanity/constants"

export type TypedBlock = {
  language?: string | null
  showTypes?: boolean | null
  typesSetup?: string | null
}

/** A code block shows types when its switch in Studio is on and its language has types. */
export const showsTypes = ({ language, showTypes }: TypedBlock) =>
  Boolean(showTypes && language && TYPED_LANGUAGES.includes(language))
