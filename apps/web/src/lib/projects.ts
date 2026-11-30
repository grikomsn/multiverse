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
