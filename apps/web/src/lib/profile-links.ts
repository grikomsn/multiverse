import { platformLabel } from "@multiverse/sanity/constants"

interface Link {
  platform?: string | null
  label?: string | null
  url?: string | null
  featured?: boolean | null
}

/** What the `profileLinks` block of a page lists: the email and the profiles, from A to Z. */
export function profileLinks(node: {
  featuredOnly?: boolean | null
  email?: string | null
  links?: Link[] | null
}) {
  const links = (node.links ?? []).flatMap(({ platform, label, url, featured }) =>
    url && (!node.featuredOnly || featured)
      ? [{ platform: platform ?? "", label: platformLabel(platform, label), url }]
      : [],
  )
  if (!node.featuredOnly && node.email)
    links.push({ platform: "email", label: "Email", url: `mailto:${node.email}` })
  return links.sort((a, b) => a.label.localeCompare(b.label, "en"))
}
