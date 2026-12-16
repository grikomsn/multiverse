import { existsSync } from "node:fs"
import { join } from "node:path"

import { PROJECT_KINDS, PROJECT_STATUSES } from "@multiverse/sanity/constants"

/** The name of a `project.kind`. */
export const kindTitle = (kind?: string | null) =>
  PROJECT_KINDS.find(({ value }) => value === kind)?.title ?? "Project"

/** The statuses that the Work page and llms.txt name. Active projects need none. */
const NAMED_STATUSES = new Set<string>(["maintained", "archived"])

/** The name of a status worth showing, or nothing. */
export const statusTitle = (status?: string | null) =>
  status && NAMED_STATUSES.has(status)
    ? PROJECT_STATUSES.find(({ value }) => value === status)?.title
    : undefined

/** The lists of the Work page's Projects section. */
export const GROUPS = [
  { title: "Libraries and tools", kinds: ["library", "extension"] },
  { title: "Apps", kinds: ["app"] },
  { title: "Built at work", kinds: ["work"] },
]

/**
 * The app icon of a project: a square picture in `public/icons/projects/`, by slug. A project
 * with its own icon has a copy of it there. `scripts/make-app-icons.ts` draws the others. The
 * page cuts the round corners.
 */
export function appIconOf(slug?: string | null) {
  if (!slug) return undefined
  const file = ["svg", "webp"]
    .map((extension) => `icons/projects/${slug}.${extension}`)
    .find((path) => existsSync(join(process.cwd(), "public", path)))
  return file && `/${file}`
}
