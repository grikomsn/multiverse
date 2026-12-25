/**
 * The form on /consulting: what the reader can ask for, and the checks on what they send. The
 * page, the browser and the Worker (`worker/brief.ts`) read this file, so it has no DOM and no
 * Workers types.
 */

export const BRIEF_PATH = "/consulting/send"
/** The longest line that the headline takes. */
export const NEED_MAX = 400
/** The longest address that email allows. */
export const EMAIL_MAX = 254

/** The pictures that `offer-art.astro` draws. */
export type Art =
  | "board"
  | "calendar"
  | "call"
  | "changes"
  | "fixes"
  | "grow"
  | "launch"
  | "list"
  | "look"
  | "prototype"
  | "sketch"
  // What a build can be (`lib/consulting.ts`).
  | "agent"
  | "desktop"
  | "phone"
  | "tool"
  | "web"

interface Step {
  art: Art
  title: string
  text: string
}
interface Ask {
  id: "review" | "build" | "help"
  title: string
  /** The start of the line on the card. The reader says it, and finishes it. */
  line: string
  note: string
  /** What the reader could write. The card lists these. */
  such: string[]
  /** More of them. The pencil writes one of all, a new one with every visit. */
  hints: string[]
  /** What the reader gets, in order. */
  steps: Step[]
  /** The next step that fits it. The reader can add it with one press. */
  more: Step
}

/** What the reader can ask for. */
export const ASKS: Ask[] = [
  {
    id: "build",
    title: "A build",
    line: "I want to build",
    note: "For an idea, or a tool that your business needs.",
    such: [
      "a booking page for my clinic",
      "an app for my gym members",
      "a Mac app for my team",
      "an agent that answers support email",
    ],
    hints: [
      "a shop for my batik",
      "a bot that takes orders on WhatsApp",
      "a dashboard for my sales team",
      "a menu app for my cafe",
      "a browser extension for my team",
    ],
    steps: [
      { art: "call", title: "First call", text: "We agree on one goal, and on the cost." },
      { art: "sketch", title: "Sketch", text: "You correct the screens before I write code." },
      { art: "prototype", title: "Prototype", text: "You click through a rough version." },
      { art: "launch", title: "Launch", text: "The real product, online." },
    ],
    more: { art: "grow", title: "Keep improving it", text: "Fixes and new features, every week." },
  },
  {
    id: "review",
    title: "A review",
    line: "I want a review of",
    note: "For a product or a plan that you have.",
    such: ["a website that loads slowly", "the plan for my app", "code that an AI wrote"],
    hints: ["a checkout that loses buyers", "an app before its launch", "the costs of my servers"],
    steps: [
      { art: "look", title: "I read it", text: "Your code, your app or your plan." },
      { art: "list", title: "You get a list", text: "What to fix first, in plain words." },
      { art: "call", title: "We talk", text: "We go through the list on a call." },
    ],
    more: { art: "fixes", title: "Build the fixes", text: "I do the first ones for you." },
  },
  {
    id: "help",
    title: "Ongoing help",
    line: "I want help with",
    note: "For a team whose product has users.",
    such: ["an app that my agency left", "a list of bugs that only grows", "my first AI feature"],
    hints: [
      "a product with one tired engineer",
      "releases that break things",
      "a move to a new stack",
    ],
    steps: [
      { art: "board", title: "We choose", text: "What matters most, and what can wait." },
      { art: "calendar", title: "I work on it", text: "Every week, on what we chose." },
      { art: "changes", title: "You see it", text: "What changed, and why." },
    ],
    more: {
      art: "look",
      title: "Start with a review",
      text: "So the first weeks go to the right work.",
    },
  },
]

export interface Brief {
  ask: Ask
  more: boolean
  need: string
  email: string
}

/** What is wrong with a field, in words for the reader. */
export type Problems = Partial<Record<"need" | "email", string>>

/** One @ with a dot after it, and no space or control character: a header cannot hold those. */
export const isEmail = (email: string) =>
  email.length <= EMAIL_MAX &&
  /^[^\s@<>,;:"\p{Cc}]+@[^\s@<>,;:"\p{Cc}]+\.[^\s@<>,;:"\p{Cc}]+$/u.test(email)

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "")

/** Reads what the form sent. It trusts nothing: anyone can send anything to the Worker. */
export function readBrief(sent: Record<string, unknown>): {
  brief?: Brief
  problems: Problems
} {
  const need = text(sent.need)
  const email = text(sent.email)
  const ask = ASKS.find(({ id }) => id === sent.ask) ?? ASKS[0]!
  const problems: Problems = {}
  if (!need) problems.need = "Write what you need on the line."
  else if (need.length > NEED_MAX) problems.need = `Use ${NEED_MAX} characters or fewer.`
  if (!isEmail(email)) problems.email = "Check your email address. I answer there."
  if (problems.need || problems.email) return { problems }
  return { brief: { ask, more: sent.more === "on", need, email }, problems }
}

/** The email that the owner gets. */
export function briefMail({ ask, more, need, email }: Brief, country = "") {
  const start = need.replace(/\s+/g, " ")
  return {
    subject: `${ask.title}: ${start.length > 60 ? `${start.slice(0, 59)}…` : start}`,
    text: [
      `${ask.line} ${need}`,
      [
        `Asks for: ${ask.title}`,
        more && `Extra: ${ask.more.title}`,
        `Email: ${email}`,
        country && `Country: ${country}`,
      ]
        .filter(Boolean)
        .join("\n"),
      "Sent from the form on nibras.co/consulting. Reply to this email to answer.",
    ].join("\n\n"),
  }
}
