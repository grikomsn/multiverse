/**
 * The line icons (Lucide) of the entries on Work: one for each project, one for each kind of
 * talk, and the icons of a community or a school that has no site icon of its own.
 * `scripts/make-app-icons.ts` draws the app icons of the home page from the same project icons.
 */
import {
  ArrowLeftRight,
  BellOff,
  Building2,
  ClipboardCopy,
  GraduationCap,
  Kanban,
  KeyRound,
  Laptop,
  LayoutDashboard,
  MessagesSquare,
  Mic,
  MonitorSmartphone,
  Orbit,
  Package,
  Plug,
  Podcast,
  Presentation,
  Puzzle,
  Radio,
  Shapes,
  Smile,
  SquareTerminal,
  Sticker,
  Table2,
  Terminal,
  Users,
  Wallet,
  Waypoints,
} from "lucide-static"

/** The icon of each project, by slug. */
export const PROJECT_GLYPHS: Record<string, string> = {
  "ai-sdk-provider-chatgpt-oauth": KeyRound,
  "airtable-deno": Table2,
  bundle: Package,
  "chakra-icons": Shapes,
  "coding-agent-providers": Plug,
  "copilot-chat-userland": MessagesSquare,
  "copy-as-markdown": ClipboardCopy,
  graz: Wallet,
  heldback: BellOff,
  "ibc-fun": ArrowLeftRight,
  "juno-tools": LayoutDashboard,
  mascotify: Smile,
  "nostromo-theme": SquareTerminal,
  oc3: Waypoints,
  r8ro: Kanban,
  "rex-gnome": Terminal,
  stickers: Sticker,
  universe: Orbit,
  "use-tailwind-breakpoint": MonitorSmartphone,
  "vite-plugin-ngmi-polyfill": Puzzle,
}

/** The icon of each kind of talk (`talk.kind`). */
export const TALK_GLYPHS: Record<string, string> = {
  talk: Presentation,
  workshop: Laptop,
  panel: MessagesSquare,
  podcast: Podcast,
  interview: Mic,
  livestream: Radio,
}

export const ORGANIZATION_GLYPH = Building2
export const COMMUNITY_GLYPH = Users
export const EDUCATION_GLYPH = GraduationCap
