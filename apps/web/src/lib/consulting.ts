import { type Art, ASKS } from "./brief"
import { PROJECT_PAGES_QUERY, SITE_SHELL_QUERY } from "./queries"
import { sanity } from "./sanity"
import { siteTitle } from "./site"

/*
 * What the /consulting page says, for the page and for /consulting.md. The facts (the name, the
 * email, the work) come from Sanity, and the offers are the choices of the form (`lib/brief.ts`).
 */

/** Opens the chat on /schedule with its first question answered (`scripts/schedule-chat.ts`). */
export const BOOK = `/schedule?${new URLSearchParams({ topic: "A consulting project" })}`

/** Work that a reader can open, by slug. */
const WORK = ["r8ro", "heldback", "mascotify", "copilot-chat-userland"]

export async function getConsulting() {
  const [{ profile }, projects] = await Promise.all([
    sanity.fetch(SITE_SHELL_QUERY),
    sanity.fetch(PROJECT_PAGES_QUERY),
  ])
  return {
    intro:
      "Websites, apps and AI agents, by one senior engineer. You talk to the person who writes the code.",
    /** For search results and link previews: the first line, with the three offers. */
    description:
      "Websites, apps and AI agents, by one senior engineer. Ask for a build, a review or ongoing help. You talk to the person who writes the code.",
    name: siteTitle(profile),
    email: profile?.email,
    work: WORK.flatMap((slug) => {
      const project = projects.find((item) => item.slug === slug)
      if (!project?.name) return []
      return [
        { label: project.name, href: `/work/${slug}`, note: project.tagline, cover: project.cover },
      ]
    }),
    /** What the offers have in common, as a line above them. */
    lead: "Each stamp starts one kind of work. Here is what you get, step by step.",
    /** The last line of the page, next to the way back to the card. */
    close: "Write what you need on the card. I answer by email.",
    /** What a build can be: the goal decides, so this is a list of kinds and not of tools. */
    platforms: {
      title: "On any platform",
      note: "The goal decides the tools. I build it where your users are.",
      kinds: [
        { art: "web", title: "Website", text: "A site, a shop or a dashboard." },
        { art: "phone", title: "Phone app", text: "One codebase for iPhone and Android." },
        { art: "desktop", title: "Desktop app", text: "For Mac and Windows." },
        { art: "agent", title: "AI agent", text: "It answers, sorts or writes for you." },
        { art: "tool", title: "Team tool", text: "An extension, a bot or a script." },
      ] satisfies { art: Art; title: string; text: string }[],
    },
    terms: [
      { title: "The cost comes first", text: "We agree on the goal and the cost before I start." },
      { title: "One build at a time", text: "Your build does not wait behind another one." },
      { title: "You see it early", text: "First a sketch, then a version that you can click." },
    ],
  }
}

type Consulting = Awaited<ReturnType<typeof getConsulting>>

/**
 * /consulting for search engines: one service with its three offers, from the person of the home
 * page (the same `@id`). It states no price and no place, because the page has none.
 */
export function consultingJsonLd(page: Consulting, origin: string) {
  const url = `${origin}/consulting/`
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": `${url}#webpage`,
        url,
        name: "Consulting",
        description: page.description,
        isPartOf: { "@id": `${origin}/#website` },
        about: { "@id": `${url}#service` },
      },
      {
        "@type": "Service",
        "@id": `${url}#service`,
        url,
        name: "Consulting",
        description: page.description,
        serviceType: "Software development",
        provider: { "@type": "Person", "@id": `${origin}/#person`, name: page.name, url: origin },
        availableChannel: { "@type": "ServiceChannel", serviceUrl: `${url}#start` },
        hasOfferCatalog: {
          "@type": "OfferCatalog",
          name: "Consulting",
          itemListElement: ASKS.map(({ title, note, steps }) => ({
            "@type": "Offer",
            itemOffered: {
              "@type": "Service",
              name: title,
              description: `${note} ${steps.map((step) => step.title).join(", ")}.`,
            },
          })),
        },
      },
    ],
  }
}

/** /consulting.md: the same page as Markdown, with full addresses. */
export function consultingMarkdown(page: Consulting, origin: string): string {
  const link = (label: string, href: string) => `[${label}](${origin}${href})`
  return `${[
    "# Consulting",
    page.intro,
    page.lead,
    ...ASKS.map(({ title, note, steps, more }) =>
      [
        `## ${title}\n\n${note}\n`,
        ...steps.map((step) => `- **${step.title}**: ${step.text}`),
        `- **${more.title}** (if you want it): ${more.text}`,
      ].join("\n"),
    ),
    [
      `## ${page.platforms.title}\n\n${page.platforms.note}\n`,
      ...page.platforms.kinds.map(({ title, text }) => `- **${title}**: ${text}`),
    ].join("\n"),
    `Recent work: ${page.work.map(({ label, href }) => link(label, href)).join(", ")}.`,
    page.terms.map(({ title, text }) => `- **${title}**: ${text}`).join("\n"),
    page.close,
    `${link("Send what you need", "/consulting#start")}, ${link("book a call", "/schedule")}${page.email ? `, or email ${page.email}` : ""}.`,
  ].join("\n\n")}\n`
}
