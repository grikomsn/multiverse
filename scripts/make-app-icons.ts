/**
 * Draws the app icon of each project that has no icon of its own: a square with a blend of
 * colors and one light picture, in the manner of the rex-gnome icon. The picture is a Lucide
 * icon (ISC license). Run it from the root: `bun scripts/make-app-icons.ts`.
 *
 * It writes `apps/web/public/icons/projects/<slug>.svg`. The square has no round corners: the
 * page cuts them (`list/project-row.astro`). A project with its own icon keeps it: the files
 * of rex-gnome, Heldback, Mascotify, r8ro, Graz, Bundle and ibc.fun are copies from their
 * sites, and this script does not write them.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises"
import { join } from "node:path"

const OUT = "apps/web/public/icons/projects"
const LUCIDE = "node_modules/lucide-static/icons"

interface Icon {
  /** The Lucide icon in the middle. */
  glyph: string
  /** The ground, from left to right. */
  base: [string, string, string]
  /** Three soft lights: top right, the top right corner, and the bottom left corner. */
  warm: string
  light: string
  cool: string
  /** The shadow of the picture, and the darker end of its own color. */
  shadow: string
  tint: string
}

const ICONS: Record<string, Icon> = {
  "copilot-chat-bridges": {
    glyph: "messages-square",
    base: ["#5b6cff", "#7a5cf5", "#b05cf0"],
    warm: "#ff6ac1",
    light: "#ffc2ea",
    cool: "#2fd6ff",
    shadow: "#2b1f8f",
    tint: "#dfe4ff",
  },
  "use-tailwind-breakpoint": {
    glyph: "monitor-smartphone",
    base: ["#06b6d4", "#22b8e8", "#3b82f6"],
    warm: "#34e3b0",
    light: "#d6fff2",
    cool: "#6366f1",
    shadow: "#0b4f8a",
    tint: "#d9f6ff",
  },
  "coding-agent-providers": {
    glyph: "plug",
    base: ["#10b981", "#22c1a0", "#14b8a6"],
    warm: "#a3e635",
    light: "#fef08a",
    cool: "#0ea5e9",
    shadow: "#065f46",
    tint: "#dcfce7",
  },
  "ai-sdk-provider-chatgpt-oauth": {
    glyph: "key-round",
    base: ["#1f2937", "#134e4a", "#0f766e"],
    warm: "#10a37f",
    light: "#6ee7b7",
    cool: "#334155",
    shadow: "#020617",
    tint: "#d1fae5",
  },
  oc3: {
    glyph: "waypoints",
    base: ["#f97316", "#f9632b", "#ef4444"],
    warm: "#fbbf24",
    light: "#fde68a",
    cool: "#db2777",
    shadow: "#7c2d12",
    tint: "#ffedd5",
  },
  universe: {
    glyph: "orbit",
    base: ["#312e81", "#4c1d95", "#6d28d9"],
    warm: "#db2777",
    light: "#f0abfc",
    cool: "#2563eb",
    shadow: "#0f0a3c",
    tint: "#e9d5ff",
  },
  "chakra-icons": {
    glyph: "shapes",
    base: ["#2c9c94", "#38b2ac", "#4fd1c5"],
    warm: "#9ae6b4",
    light: "#f0fff4",
    cool: "#3182ce",
    shadow: "#1d4044",
    tint: "#e6fffa",
  },
  "airtable-deno": {
    glyph: "table-2",
    base: ["#18bfff", "#3b9dff", "#6d6bff"],
    warm: "#fcb400",
    light: "#ffe08a",
    cool: "#f82b60",
    shadow: "#1e3a8a",
    tint: "#e0f2fe",
  },
  "vite-plugin-ngmi-polyfill": {
    glyph: "puzzle",
    base: ["#646cff", "#8b5cf6", "#bd34fe"],
    warm: "#ffc61e",
    light: "#ffe98a",
    cool: "#41d1ff",
    shadow: "#3b1a8f",
    tint: "#f3e8ff",
  },
  "nostromo-theme": {
    glyph: "square-terminal",
    base: ["#052e16", "#064e3b", "#14532d"],
    warm: "#16a34a",
    light: "#86efac",
    cool: "#0f172a",
    shadow: "#000000",
    tint: "#bbf7d0",
  },
  "copy-as-markdown": {
    glyph: "clipboard-copy",
    base: ["#3f3f46", "#52525b", "#27272a"],
    warm: "#a1a1aa",
    light: "#e4e4e7",
    cool: "#18181b",
    shadow: "#09090b",
    tint: "#e4e4e7",
  },
  stickers: {
    glyph: "sticker",
    base: ["#facc15", "#fbbf24", "#fb923c"],
    warm: "#fef08a",
    light: "#ffffff",
    cool: "#f472b6",
    shadow: "#92400e",
    tint: "#fffbeb",
  },
  "juno-tools": {
    glyph: "layout-dashboard",
    base: ["#f0827d", "#ee6d85", "#c95a9c"],
    warm: "#ffb199",
    light: "#ffe1d6",
    cool: "#7c5cff",
    shadow: "#7f1d3a",
    tint: "#ffe4e6",
  },
}

/** The shapes of a Lucide icon, without its <svg> element. */
async function shapes(name: string) {
  const file = await readFile(join(LUCIDE, `${name}.svg`), "utf8")
  const body = /<svg[^>]*>([\s\S]*)<\/svg>/.exec(file)?.[1]
  if (!body) throw new Error(`No shapes in the Lucide icon "${name}".`)
  return body.replaceAll(/\s+/g, " ").replaceAll("> <", "><").trim()
}

const light = (id: string, at: string, color: string, mid: number) =>
  `<radialGradient id="${id}" ${at}><stop offset="0" stop-color="${color}"/>` +
  `<stop offset="0.5" stop-color="${color}" stop-opacity="${mid}"/>` +
  `<stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`

await mkdir(OUT, { recursive: true })
for (const [slug, icon] of Object.entries(ICONS)) {
  const [from, middle, to] = icon.base
  // The Lucide icon is 24 wide. Here it is 70 wide, in the middle of a square of 128.
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">
<defs>
<linearGradient id="base" x1="0" y1="0.5" x2="1" y2="0.5"><stop offset="0" stop-color="${from}"/><stop offset="0.55" stop-color="${middle}"/><stop offset="1" stop-color="${to}"/></linearGradient>
${light("warm", 'cx="0.72" cy="0.2" r="0.5"', icon.warm, 0.7)}
${light("light", 'cx="0.97" cy="0.03" r="0.42"', icon.light, 0.6)}
${light("cool", 'cx="0.02" cy="0.92" r="0.42"', icon.cool, 0.65)}
<linearGradient id="glyph" gradientUnits="userSpaceOnUse" x1="21" y1="2" x2="3" y2="22"><stop offset="0" stop-color="#fffdfa"/><stop offset="1" stop-color="${icon.tint}"/></linearGradient>
<filter id="soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="1.3"/></filter>
<g id="picture" fill="none" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">${await shapes(icon.glyph)}</g>
</defs>
<rect width="128" height="128" fill="url(#base)"/>
<rect width="128" height="128" fill="url(#warm)"/>
<rect width="128" height="128" fill="url(#light)"/>
<rect width="128" height="128" fill="url(#cool)"/>
<g transform="translate(29 29) scale(2.9167)">
<use href="#picture" stroke="${icon.shadow}" opacity="0.4" filter="url(#soft)" transform="translate(-0.5 1.1)"/>
<use href="#picture" stroke="url(#glyph)"/>
</g>
</svg>
`
  await writeFile(join(OUT, `${slug}.svg`), svg)
  console.log(`${OUT}/${slug}.svg`)
}
