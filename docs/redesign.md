# Redesign: the lineage design

Plan dated 2026-11-16. It replaces the "bus seat" design (paper and ink palette, stickers, speech bubbles, tilted cards, serif headings). That design came from the game art in `references/`, not from the earlier versions of this site.

## What the earlier versions have in common

The source for this list is the 14 rebuilt editions in `apps/archive` and the live sites (nibras.co on Bear Blog, resume.nibras.co, media.nibras.co).

| Trait                     | Where it shows                                                                                   | Keep it as                                                                      |
| ------------------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| Greeting headline         | "Hey there" (v3, v4b, v5), "Hi, I'm Griko Nibras." (v6), "Hey! I'm Griko Nibras." (v7)           | `Hey there, I'm Griko.` as the home `h1`                                        |
| Illustrated avatar        | Cartoon (v3), memoji (v4b, v5, v7), line art (v6, 2024), photo (v8, 2023b)                       | Gri, the cartoon face on amber, in a circle (see "Mascot and icons")            |
| Yellow or amber accent    | Yellow background (v2, v3), yellow links (v6, v7, v9), amber (2023c), underlined links (2024)    | Amber underlines on links; the only accent color                                |
| Highlighted stack words   | Red, green and blue marks on "Laravel, Node, and React" (v4, v4b, v5)                            | Soft marks on today's stack: "I make TypeScript, React, and Tauri things."      |
| Grotesque sans type       | Inter (v4, v4b, v5, v7, 2023b), Figtree (2023c), system fonts (2024)                             | Timeless Sans for all text; a system monospace font for dates and labels        |
| Bio with inline org links | Every version since v4                                                                           | One short paragraph with links to the current and past organizations            |
| Email call to action      | "Drop a mail at…" (v4b, v5), "Reach me via email…" (v7), "email me at…" (2023b–2024)             | "Send an email to griko@nibras.co, or book a call."                             |
| Light and dark            | Light (v2–v4, 2023b, 2024); dark (v4b–v9, 2022b, 2023a); toggle (v8, v9, 2023b, 2023c)           | Follow the system setting, with a toggle                                        |
| Narrow single column      | About 40–45 rem from v4 to 2024                                                                  | `max-w-2xl` reading column; wider only for project grids                        |
| Plain post list           | Title, date and description (v8, v9, 2023c, 2024)                                                | The title, then the date in monospace on the right; no cards                    |
| Colophon footer           | "Made with Next.js, Tailwind CSS… Hosted on…", "Contents licensed under CC BY-NC-SA 4.0" (v4–v7) | Colophon line, plus links to every older version                                |
| Top text navigation       | Top right (v2–v7), floating dock (v9, 2023b, 2023c), sidebar list (2024)                         | Top-right text links: About, Blog, Work (Now moved to the footer on 2026-12-17) |

What to remove: the paper, ink and terracotta palette, stickers, speech bubbles, tilted cards, hard drop shadows, Timeless Serif headings, the "station" rail, and the spring entrance animations. Motion stays only for theme changes, hover states, and view transitions between pages. (Superseded on 2026-11-22: see "Motion and dither".)

A scratch mockup with current CMS data was reviewed on 2026-11-16 in light, dark and at 390 px. In the build, each experience row puts its dates on a new line at narrow widths.

## Design tokens

`packages/theme` becomes `packages/ui` (see "Code layout" below). The tokens:

| Token          | Light                         | Dark                          |
| -------------- | ----------------------------- | ----------------------------- |
| `bg`           | `#fbfaf7`                     | `#17181c`                     |
| `fg`           | `#18181b`                     | `#ececf1`                     |
| `soft`         | `#5b5b66`                     | `#a1a1ad`                     |
| `line`         | `#e7e5e0`                     | `#2b2d34`                     |
| `card`         | `#ffffff`                     | `#1e2025`                     |
| `accent`       | `#eab308` (underlines)        | `#facc15`                     |
| `accent-ink`   | `#8a5a00` (text, 4.5:1)       | `#facc15`                     |
| `mark-{r,g,b}` | `#fde2e1` `#dcf3e4` `#dde9fb` | `#5b2422` `#1f4a33` `#1f3a63` |

Type: Timeless Sans 400–700 (already subset by `scripts/subset-fonts.sh`). Remove Timeless Serif and Neue Regrade from the build.

## Scope per app

| App                | Change                                                                                    |
| ------------------ | ----------------------------------------------------------------------------------------- |
| `web`              | Full redesign: home, blog, post, work, pages (about, now, uses), 404                      |
| `media`            | Same shell as `web`; the portrait grid keeps square tiles; lightbox in the new tokens     |
| `resume`           | Keep its layout (it is already plain and print-first); swap in the shared tokens and font |
| `archive` index    | Same shell as `web`; one row per version with a screenshot; no tilts                      |
| `archive` editions | No change to their design                                                                 |

## Code layout (breaking changes, no backward compatibility)

Today each app has its own copy of the Sanity client, date and image helpers, the rich-text renderer, and the header and footer. The redesign moves the shared parts into two packages:

| Package            | Holds                                                                                                                                                                                                                                         | Replaces                                                                                                    |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `packages/ui`      | `tokens.css` (Tailwind `@theme`), base and prose CSS, the Astro Fonts config helper, and the shell components: `SiteHeader`, `SiteFooter`, `ThemeToggle`, `RichText` with figure, code and embed blocks                                       | `packages/theme`, `apps/web/src/components/*`, the media header and footer                                  |
| `packages/content` | `createSanityClient()`, shared GROQ fragments, view models (`Person`, `Stop`, `PostSummary`, `ProjectCard`, `Talk`, `SiteLinks`), format helpers (`formatDate`, `formatRange`, `imageUrl`, `srcset`, `groupByOrganization`, `readingMinutes`) | the four `src/lib/sanity.ts` files, `apps/web/src/lib/format.ts`, `apps/media/src/lib/portraits.ts` helpers |

Rules:

- An app keeps only its routes, the queries for those routes, and components that no other app uses.
- Queries stay next to their consumer: one `queries.ts` per app, plus `packages/content/src/fragments.ts`. Typegen also scans `packages/content/src`.
- Components live next to the feature that uses them (`src/components/<feature>/`), not in one flat folder.
- Each archive edition stays self-contained in `src/editions/<key>/`. It gets its data through the adapter described below, not through its own GROQ.

## Archive on current data

Goal: each older version keeps its design but shows today's profile, posts, projects, talks and links.

### Finding

Changing the query is not enough. Every edition reads one `edition` document through `getEdition(key)`, and many layouts depend on the shape of that document's period content. For example:

- v4b and v5 need an intro of exactly two blocks, with framework names as colored links.
- v8 splits the intro at "based on ".
- v9 needs the `!@…@!` lead syntax.
- Most editions list posts from `extras` rows, not from `posts`.

The full field map is in [legacy/data-map.md](legacy/data-map.md).

### Design: one current-data layer, one adapter, per-edition settings

```
apps/archive      LIVE_SITE_QUERY    profile, home, posts, projects, talks, experience, skills, pages
                        │                (the same fragments as apps/web, so both sites read the same data)
apps/archive      toEdition(live, edition, settings)  →  the existing `Edition` shape
                        │
src/editions/<key>/settings.ts       label for each platform, talk icon for each kind, intro template,
                                     list limits, which period-only items to keep
```

- `getEdition(key)` returns `toEdition(…)`. Edition code does not change, except where noted below. (Superseded: see "How the archive shows current content".)
- The adapter builds the rows that editions expect from current documents:
  - `extras` "post" rows and `posts` references come from `post`;
  - `projects` come from `project`, and `featured` sets the "featured" category;
  - `talks` come from `talk`;
  - `links` come from `profile.socialLinks`, `site.navigation`, `email` and `scheduleUrl`;
  - `skills` come from `skillGroup`;
- Intro and bio: each edition's `settings.ts` has an `intro(live)` function. It writes the edition's own sentence pattern with current facts. For example, v4b gives "Hey there. I make TypeScript, React, and Tauri things." with marks colored from a shared map of framework colors. If an edition has no template, it keeps its period intro.
- Period-only items stay in the `edition` document and are merged in: v2 wordmark, signatures, the 2023c polaroid, 2023a textures, v5 now playing, and the v8/v9 playground pages.
- The archive banner says the page shows today's content.

### Rollout

| Phase | Editions                   | Work                                                                                                                                    |
| ----- | -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | 2024, 2023c, v6, v9        | Adapter and settings; post `cover` in the query; embeds with only a `url`                                                               |
| 2     | v7, v8, 2022b              | Stop blurring real covers (v7, v9); label lookups by platform                                                                           |
| 3     | v4, v4b, v5, v2, v3, 2023a | Intro templates, talk-kind icon maps, project covers in the CMS (v4/v4b/v5 hide projects without one), 2023a media page from `portrait` |

Schema additions in current documents, and only where an edition needs them:

- `post.tags`: needed by 2022b tag pages and v6/v7 tags.
- Covers on `project`: content work, not schema.
- `talk.kind` already exists; each edition maps it to its own icons.

### Archive code cleanup

The editions repeat the same helpers. The duplicates move to `apps/archive/src/editions/_kit/`:

- the PortableText wrapper (8 copies);
- `embed` (2 sets of identical copies);
- `link-mark`;
- `assetUrl` and `assetSize` (10 copies);
- `postEntries` (7 copies);
- the ordinal date format;
- `trimProtocol`;
- `pageOf`.

Each edition keeps its own visual components.

### Decided: today's content only (2026-11-21)

`/original/<key>/` served each version's period copy from 2026-11-17 to 2026-11-21. It is gone: every version shows today's content, and `/original/*` redirects to the same page. The period copy is deleted from Sanity; the dataset export in `tmp/` and the git history keep it. The Wayback links and screenshots on the index show each version as it was.

## Order of work

All steps done on 2026-11-16, one commit each:

1. `packages/content`: shared client and format helpers.
2. `packages/ui` and the new tokens; redesign of `web` (home, blog, post, work, pages, 404).
3. `media` and the archive index on the shared shell. `resume` gets the tokens and font, and stays light because it is a printed document.
4. `getLiveSite()` and `LIVE_SITE_QUERY` in `packages/content` (moved to `apps/archive/src/lib` on 2026-11-28, the only app that reads them). `web` keeps its own per-page queries. They fetch only what each page shows; the live query loads every post body for the archive.
5. Archive adapter (`apps/archive/src/lib/live.ts`), with a `live.ts` for all 14 editions.
6. `src/editions/_kit`: shared asset helpers, dates and the embed component.

## How the archive shows current content

- `bun run --filter archive build` builds every version with today's content at `/<key>/`. Then `scripts/check-period-facts.ts` fails the build if a page states a period fact: an old host, a dead profile or a period address.
- `getEdition(key)` (`src/lib/editions.ts`) returns `toEdition(meta, live, settings)` from `src/lib/live.ts`. `meta` is the `edition` document: dates, status and design `assets` (the v2 wordmark and plug images, the v3 signature and 404 GIF, the 2023a textures, favicons, the v3 mascot and v5/v7 animojis, the v7/v8 about cover).
- `src/editions/<key>/live.ts` holds what belongs to the design:
  - `pages`: every page the design has, with its heading and description in the version's own words. A page shows a current page (`from`) or a body built from current facts (`body`), such as a contact list.
  - `links`: navigation and footer links that are not profiles, in the version's labels.
  - `group`: the heading each profile goes under, from the shared kind of each platform (`SOCIAL_PLATFORMS` in `@multiverse/sanity/constants`).
  - the intro, headline and description in the version's own sentence pattern, with current facts;
  - post URLs, project and talk categories, and a final `transform` for edition-only rows.
- What each part shows:
  - Profiles: every `profile.socialLinks` entry, with today's name for each network. Featured ones fill headers and footers. Each design uses its own icon set and falls back to a Simple Icons mark (`@multiverse/ui/brand-marks`), because Font Awesome 5.5 has no X, Bluesky or Matrix.
  - Projects: every current project; all have a `cover`. v2 shows featured projects as "Recent works" and projects with a repository as "Open Source".
  - Avatar: a version drawn around a mascot keeps it (an edition asset named `mascot`); the rest show the site's mascot (the profile's `icon`), rounded where the design is round.
  - Photos: v7 and v8 keep their about-page cover as a design asset. The 2023c polaroid is gone, and that about page shows only text.
  - Covers: every project and post cover sits in a fixed frame, because today's covers come in a few ratios.
  - Footers: "Made with" names Astro and the version's own CSS framework, "Hosted on" names Cloudflare, and copyright years run from 2018 to the build year (`_kit/colophon.ts`).
  - Post pages share `nibras.co/blog/<slug>` on X with today's handle (`_kit/share.ts`).
- Kept as 2018 copy because it is still true: v2's specialty cards and "Shameless plug" cards, which link to today's DEV, Medium and DeviantArt profiles. v9 keeps its tagline as its headline.
- Removed because no current fact stands behind them: v5's now-playing page and ticker, v8's thanks page, v9's sponsors page and its unfinished post, v3's hello-world post and `griko.dev` links, 2022b's Unsplash credits.
- Removed editions (2026-11-21): v4b, folded into v5 because they share one design (`/v4b/*` redirects to `/v5/`), and 2023b, which was never rebuilt.
- Edition base paths read `import.meta.env.BASE_URL`. Never hard-code `/<key>/` in edition code.

## Motion and dither

Decided on 2026-11-22, after a look at Framer portfolio sites and [Paper Shaders](https://shaders.paper.design/). It replaces the rule that motion stays only for theme changes, hover states and view transitions.

### Rules

- Dither is the one visual motif: dots in a 4×4 Bayer pattern, in the accent color or the text color. Use it for decoration, never for text.
- The page keeps the browser's own scrolling. No smooth-scroll library, custom cursor, loading screen, ticker or horizontal scroll.
- Motion that follows the scroll position uses CSS scroll timelines. It needs no script, and nothing plays by itself.
- Motion that plays by itself runs once (the fade of a page, a chart that draws) or stays in a decorative canvas (the 404 number). The dots behind a page move only after the pointer.
- Text is transparent only while a block fades in, once, for 600 ms (owner's choice, 2026-12-17; before that, text never was). A script hides only what the reader cannot see yet, so a page whose script does not run shows everything.
- `prefers-reduced-motion` stops all of it, and pictures load as usual.
- Every effect is optional. Without JavaScript or scroll timelines the page shows the same content.

### Parts

| Part                | Where                                  | How                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Pointer dots        | Every List page, and the archive index | `@multiverse/ui/dither-trail.astro`: dots of 3 px behind the page, very faint (`--color-trail`). A trail follows a mouse or a pen. A click or a tap sends a wave over most of the page, with a random shape, speed and gaps each time. Every dot has its own random wait and time, so nothing starts or ends in a line. Both drop a few living dots, which follow the Game of Life (`life.ts`) for some seconds and die out. It draws only while a dot is awake. None with reduced motion or on paper. Added on 2026-12-17 in place of the earlier hero wave |
| Small reactions     | Every List page, and the archive index | `@multiverse/ui/interactions.css`: an amber line draws over the line of a link, and the line of the current page moves to the next one in the header. The picture before a name tilts, the chart of a project draws again, arrows point a little further, a button goes in by 1 px with a press, opened text fades in, and "Copied" comes up from below (`pop.ts`). Under 0.7 s each, and no reaction moves the text around it. With reduced motion only the colors change                                                                                   |
| Fade in             | Every List page, and the archive index | Each block goes from clear to solid and moves up 8 px, 70 ms after the one before. The first screen: CSS in `@multiverse/ui/list.css`, when the page opens. Below it: `@multiverse/ui/reveal`, once, when a block comes into view; a tall block gives its children instead. Back, forward, and the way from a post to its list show at once (`reveal-head.astro`), and the title of a post does not fade, because it moves from its row                                                                                                                      |
| Developing pictures | `/media`, figures in posts and pages   | `src/scripts/develop.ts`: coarse dots, finer dots, then the picture                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 404 number          | `/404`                                 | The fours as a shape, filled with the wave. The zero is the mascot, dizzy: its wobble plays once when the page opens, and again under the pointer                                                                                                                                                                                                                                                                                                                                                                                                            |
| Theme change        | The toggle                             | The new theme opens as a circle from the button (view transition). The mascot puts on sunglasses for the dark theme, and squints at the light one                                                                                                                                                                                                                                                                                                                                                                                                            |
| Mascot moods        | Home, every header, `/404`             | `face.astro` and `face.css`: a mood has a resting pose and one short move, which plays once when the mood starts. See "Mascot and icons"                                                                                                                                                                                                                                                                                                                                                                                                                     |
| The mascot's page   | `/gri`                                 | A face to pull, the moods, the layers, a face mixer, the drawing in dots, and small copies of the places below. See "The mascot's page"                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Reading line        | Work                                   | CSS in `@multiverse/ui/list.css`: the roles at one company hang from a thin grey line under its icon. While the page scrolls, an amber line fills it down to the middle of the window (`animation-timeline: view()`). Without scroll timelines, or with reduced motion, only the grey line shows                                                                                                                                                                                                                                                             |

### Costs

- All dither is one module, `@multiverse/ui/dither`. A canvas holds one pixel for each dot, so a frame is a few thousand pixels.
- The dots behind a page (`dither-trail.ts`) read only the part of the window that has dots awake, and stop when none is. At 2560 × 1440 a frame takes about 2 ms, and a click 8 to 15 ms.
- There is no WebGL. The earlier hero wave was a shader (`@paper-design/shaders`) until 2026-12-17.

### Pictures for a canvas

A canvas must read pixels, and a browser cannot read them from `cdn.sanity.io` (see AGENTS.md). The build inlines a small copy as a data URI (`apps/web/src/lib/inline-image.ts`): a 96 px JPEG for a picture that develops.

### Project icons

nibras.co shows app icons and line icons from files (see [The List look](#the-list-look)). `project.icon` in Sanity still holds the earlier pictures of square dots, and no page draws them.

### Mascot and icons

Decided on 2026-11-22. The mascot is Gri: a cartoon face of Griko with a tuft of black hair, thick glasses, smiling eyes and a blush, on the accent amber (`#eab308`). It is new vector work, drawn from what the owner's avatars share (glasses, a side-swept quiff, an amber ground), not traced from them. For a few hours on the same day the mascot was the Tinypfp drawing on amber; that drawing stays in the gallery as `portrait-tinypfp`.

- `packages/ui/src/gri.ts` is the one drawing. It holds every mood as separate parts, and `face.ts` puts them in one <svg> (see "The family"). Its frame leaves space around the head: the head reaches 72% of the way from the centre to the edge of a circle cut from the square. So a round frame, a rounded square and a maskable icon all show the whole head. The first frame (93%) was too tight in a circle. `./scripts/make-icons.sh` writes `packages/ui/src/mascot.svg` (the smile, as a file) and the favicons for `web`, `archive` and Studio from it: a circle for browser tabs, the full square for home screens.
- `theme-head.astro` names the icons, so every page with the shared design has them. An archived version that names no icon of its own gets the same favicon, because it is the default file at the root.
- nbr.st has no icon files. Its Worker sends `/favicon.ico` and `/favicon.svg` to nibras.co.
- In Sanity the drawing is `portrait-gri`, and the profile's `icon` points at it: the home page, site headers and footers show it. An archived version without its own mascot shows it too.
- The resume shows a photo: the profile's `avatar` is the "Formal" portrait. `apps/web/public/resume.png`, the resume's social card, is a screenshot of `/resume/og` and was taken again with that photo.
- Gri has 16 moods: smile (the mascot), laugh, wink, cheeky, wow, love, starstruck, cool, think, side-eye, sleepy, shy, oops, sad, grumpy and dizzy. The sketches and the boards that led to them are local working files in `tmp/branding`.

#### Moods

Decided on 2026-11-22, from a board of 13 places. The owner chose six. On 2026-11-23 the owner chose five more from a board of 14: a reaction for each marked word, the look, the dizzy face, the sleep at night and the city time.

- While the profile's `icon` is the mascot document (`MASCOT_ID`), `apps/web` draws the mascot in the page with `@multiverse/ui/gri.astro`, and does not load the picture. A different icon shows as a picture, with no moods.
- A drawing holds only the moods its place needs: all 16 on `/gri`, four in the header, one on `/404`.
- A mood has a resting pose (a turn of the head from -14 to 9 degrees) and one short move. The move plays once, when the mood starts. Nothing moves when a page opens, and nothing loops. The one exception is the look of the faces on About and on their own pages: they follow the pointer. `prefers-reduced-motion` keeps the change of mood and stops the moves.
- `showMood()` from `@multiverse/ui/gri-moods` changes the mood. A mood hides its parts, not its groups: Chromium does not start an animation again for a part inside a hidden group.

| Place           | What the mascot does                                                                                                                     |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Header          | It winks under the pointer                                                                                                               |
| Theme change    | Every drawing that holds the two moods: cool for 2 seconds in the dark theme, cheeky (a squint) for 1.2 seconds in the light theme       |
| Tab icon        | While the tab is in the background, the icon is `favicon-asleep`: the sleepy face on a grey ground. An icon is a file, so it has no move |
| `/404`          | The dizzy face is the zero between the dotted fours                                                                                      |
| Browser console | A wink and the address of the repository (`REPOSITORY_URL`)                                                                              |

#### The mascot's page

Built on 2026-11-25, when the owner asked for a page that shows the mascot with as much motion as possible. The page is `/gri` (`apps/web/src/components/mascot-page.astro`, `styles/mascot-page.css`, `scripts/mascot-page.ts`); `/mascot` goes to it. The command bar lists it. Every face on it comes from `gri.ts`. Since 2026-11-26 the same component is also `/nia` and `/ash` (see "The family"); `pages/gri.astro` holds the text and the one part that only Gri has, "Where Gri lives".

Changed on 2026-12-17: the page has the List look. The faces stand on the page with no card or frame, the rings fade into it, and the amber line under a name shows which face, layer or color is on. The row of counted numbers is gone.

| Part            | What it does                                                                                                                                                                                                                                                            |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Stage           | A large face that looks at the pointer. A press shows the next mood. A pull moves the face, and a spring takes it back: laugh after a short pull, dizzy after a long or fast one. Dotted rings spread from the face (a canvas), with one ripple for each change of mood |
| Moods           | One tile for each mood, with its name. The faces pop in when the list enters the view, and each plays its move. A press puts that mood in the tab icon of the page                                                                                                      |
| Layers          | `faceLayers()` gives the drawing as seven layers. A view timeline moves them apart in 3D while the part scrolls into view. A row of the list makes the other layers faint                                                                                               |
| Mix a face      | `MIX` in `gri.ts` lists the moods whose eyes, mouths and marks differ: 15, 11 and 11, so 1,815 faces. Three reels spin and stop one after another. The address holds the face (`/gri#wink.laugh.love`)                                                                  |
| Gri in dots     | The drawing as dots on a dark plate: dots in the colors of the drawing for the head, amber dots for the ground, and the plate where the drawing is ink. The pointer is a light. A new mood develops from coarse dots to fine ones                                       |
| Where Gri lives | Small live copies: the header face, the theme change, two browser tabs, the 404 number, the console and the terminal, which types `npx grikomsn`                                                                                                                        |
| The family      | Three cards, one for each face, with a link to its page. A face looks at the pointer and plays one mood under it                                                                                                                                                        |
| Colors          | `PALETTE` in `gri.ts`. A press copies a value                                                                                                                                                                                                                           |

The page keeps the motion rules, with two exceptions that hold for this page only:

- The stage face blinks every few seconds, and the light of "Gri in dots" moves by itself. On every other page, a mascot never moves by itself.
- The pull is motion from a script. It follows the pointer, as the look does, and the spring stops in about two seconds.

`prefers-reduced-motion` stops all of it: a press still changes a mood, the layers stay apart, and the reels do not spin. Without scroll timelines the layers stay apart too. Without JavaScript the page shows the same faces and text. Nothing on a canvas is drawn before it comes near the view. Mobile Lighthouse on the built page: 97 to 100 for performance, and 100 for the other three (three runs, 2026-11-25).

A mixed face (`mix` on `face.astro`) has no mood: `showMood()` leaves it alone, so a theme change does not put a second pair of eyes on it.

#### The family

Decided on 2026-11-26, from five boards of sketches. Gri has two more faces next to him: Nia and Ash. They are new vector work in Gri's line, drawn from photos and not traced. Only Gri is the mascot: the icons, the header, the 404 page and the CLI show Gri.

| Face | Drawing                  | What the owner chose                                                                                                                                        |
| ---- | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nia  | `packages/ui/src/nia.ts` | A close hijab with a soft peak, in ink, with no scarf tail. Smiling eyes with lashes. A thin grey hem round the face, because ink cloth alone reads as hair |
| Ash  | `packages/ui/src/ash.ts` | Hair that sweeps to one side, shiny dot eyes 50 apart with brows, and a plain smile. Eyes that show the white all round were rejected                       |

- `packages/ui/src/face.ts` is the drawing that the three share. A face gives its fixed layers (head, hair or cloth, glasses), its pose for each mood and the parts of each mood. `kit()` holds the eyes, mouths and marks that the faces have in common. `faceSvg()` puts a face in one <svg>.
- Every drawing has the class `gri`, so `face.css`, `showMood()` and the page script work for all three. A face other than Gri has its name in `data-who`. The rules for its poses name it, so they are stronger than Gri's on a page with both.
- Gri's output did not change: `mascot.svg`, every mood file and every layer were the same bytes before and after the move to `face.ts`.
- The moods are the same 16. Nia leans the other way from Gri, so the two lean toward each other. Ash leans as Gri does.
- Brows are a part of their own (`.brow`), and only Ash has them. They rise for wow and come down for grumpy. Nia's lashes are part of each eye, so they blink and wink with it.
- For the cool mood, Nia wears cat-eye sunglasses and Ash wears round cream ones. Both are the `lenses` of the face, so they drop onto it as Gri's dark lenses do.
- `/nia` has one part of its own: "Cloth". A press gives every hijab on the page one of six colors (`NIA_CLOTHS`). The script changes the `fill` of `.cloth` and the `stroke` of `.hem`, so the tab icon and the dots take the color too. The drawing in the repository stays ink.
- `/ash` has no part of its own.
- The About page shows the three in one picture, where its family photo is (`apps/web/src/components/family-band.astro`). They stand as in the photo: Gri on the left, Nia on the right and Ash in front. Each face is a link to its page. The photo stays in Sanity: it is the social card of the page, and the older versions show it. `pages/[...slug].astro` leaves out a figure at the start of the body of that page.
- The picture is calm, because the owner asked for smoother motion than the first sketch had. A face takes its mood only after the pointer stayed on it for a moment, and keeps it for a moment after. The change is soft: `showMood()` with `soft` sets `data-soft`, and `face.css` then fades the parts in and plays no move. The three lean toward the pointer at half the speed of the home face (`look()` in `gri-moods.ts`, which the home page and the mascot pages use too).
- The sketches, the boards and the generator that led here are local working files in `tmp/branding` (`family/`, `src/family.ts`).

## The List look

Decided on 2026-12-10, after trials of several looks on real pages: the owner chose the most minimal one. It is on nibras.co since 2026-12-16. It replaced the hero, the cards and the rows with dot icons there. The archive index has it since 2026-12-17.

- A page is one column of 36rem with small type. `packages/ui/src/list.css` holds the look, and its classes start with `l-`. A page builds from a head (`l-head`), sections (`l-section`) with a quiet heading (`l-label`), rows (`l-rows`) and prose.
- The header (`packages/ui/src/site-header.astro`) has the mascot, the name and the main pages. It does not stay at the top of the window.
- The footer (`packages/ui/src/site-footer.astro`) has two lists with a heading each: "Elsewhere" (the featured profiles and the feed) and "More pages", which lists the key pages that the header leaves out (`KEY_PAGES` with `nav: false`: Now and Uses). Both lists go from A to Z, as the profiles on `/links` do. The last line has the name, the search button and the theme button. The owner chose this on 2026-12-16 from three amounts. A footer with only the two buttons was too little.
- The home page has the headline, the intro, Projects and Blog. Experience and Talks are on Work.
- Projects on the home page is one row of app icons, as wide as the column (`list/project-row.astro`). It shows every project that has a slug, in Studio's order. One line under the row names the chosen project, with its tagline and its numbers.
- The pointer or the focus chooses an icon. On a touch screen the first tap chooses, and the second opens the page. The row scrolls sideways where the icons do not fit, and the arrows in the heading move it. It never moves by itself. The owner asked for this row, so the rule against horizontal scroll does not cover it.
- The intro of the home page ends with the next steps in one sentence, worded as on About: "View my resume, book a call, or email me at …" (`/schedule` and `profile.email`). It replaces the two buttons of the earlier home page.
- The Blog rows on the home page give a post's age in words ("3 years ago"), in whole units, so a post never reads older than it is (`components/list/ago.astro`). The pointer or the focus on a row shows the date. The page is built once, so the browser writes the words; without JavaScript the date shows. The line under the title of a post or a page says it the same way; with no pointer, as on a phone, the date follows the words there. `/blog` keeps the dates, because its posts are in groups by year.
- The home page shows each project as an app icon: a file in `apps/web/public/icons/projects/`, by slug (`appIconOf()` in `apps/web/src/lib/projects.ts`). A project with its own icon has a copy of it there. `scripts/make-app-icons.ts` draws the others: the project's line icon on a ground of colors. The page cuts the round corners. The icons in the row are grey and a little faded, and the chosen project (the pointer or the focus chooses it too) shows its colors. The line about the chosen project sits in one cell with the lines of the others, so the cell is as tall as the longest one and the page below does not move. The owner chose the grey icons on 2026-12-17 over line icons on grey squares, line icons alone, and an amber square for the chosen one. The owner did not want the dot icons in this look. `project.icon` in Sanity still holds them, and nibras.co does not draw them.
- On Work, the roles at one company sit under its name, on a thin line down from its icon. An amber line fills it while the page scrolls (see [Motion and dither](#motion-and-dither)).
- Every entry on Work has a 16 px picture before its name (`components/list/entry-mark.astro`). The pictures line up with the headings at the left edge of the column, and the text starts after a 12 px gap (`--mark` and `--mark-gap` in `list.css`).
- A project's use sits at the right of its name, small and grey (`components/list/project-usage.astro`): a chart of its npm downloads each week of the last year with the count for the last month, then its VS Code installs and its GitHub stars, each with an icon. The chart is a quiet amber. It replaces the earlier project stats and sparkline.
  - A project shows only its line icon, in grey, with no ground: `PROJECT_GLYPHS` in `apps/web/src/lib/glyphs.ts`, the same icons that the home page's app icons draw. A new project needs a line there.
  - A company, a community or a school shows its own site icon, cut like an app icon. The icon is a 64 px copy in `apps/web/public/icons/organizations/`, by the organization's `_id` without `organization-` (`organizationIconOf()`). The copy fills the square with the icon's own ground, so a round icon shows on light and dark. Skip Protocol's site now opens cosmos.network, and hyper.space has no icon: their files, and those of the GitHub communities, are GitHub avatars. dilo.id now opens another site, so DILo x Cilsy has no file.
  - An organization with no file shows a line icon: a building, people or a graduation cap.
  - A talk shows the line icon of its kind (`TALK_GLYPHS`), because a talk names its event only as text.
- A project with a slug has a page at `/work/<slug>`: its cover, its facts, its numbers and its links. Work lists every project as a row with a small app icon, in the same three lists as before.
- Since 2026-12-17 every page has this look: Media, AI tools, Links, the resume, the cover letters and the three mascot pages took it last.
- An action is text with a thin line under it, as a link is (`l-button`). There are no pill buttons. The two arrows over the large picture on `/media` are the exception, because text does not read on a photo.
- A row with one action (`list/action-rows.astro`) has a title and a note, and the action at its end: the MCP setup on `/ai`, and the formats at the end of `/resume`.
- A picture can be wider than the column (`l-bleed`, up to 46rem): a project's cover, the moods and the dots on a mascot's page. Text never is.
- `/media` is in the column too, with three pictures in a row and two on a phone. The size of a picture is the link that downloads it.
- The archive index has a row for each version: its name, one line of facts, a summary, and a small screenshot at the right. The header and the footer take the address of nibras.co (`origin`), so their links go there.
- A range that starts and ends in the same year shows one year: `2019`, not `2019 – 2019`.
- The resume has no frame on the screen, and its headings are quiet. These rules are in `@media screen` (`styles/resume.css`), so paper and `/resume.pdf` do not change.

### Schedule

Decided on 2026-12-17, from five working options: a chat, a list of free times, a week of dots, a letter with gaps, and Cal.com's own calendar. The owner asked for the chat, in the look of Messages.

- `/schedule` asks for a call in a chat (`components/schedule-chat.astro`, `scripts/schedule-chat.ts`, `styles/schedule.css`). Gri writes, not Griko, so nobody thinks that a person types.
- There are six questions: the topic, the length, the day, the time, the name and the email. Fixed answers stand on the reader's side as replies that are not sent yet, with a blue outline. The one that the reader chooses fills with blue and moves to its place. The length is the only answer that the reader cannot write in the field.
- The bubbles are grey and blue as in Messages, not amber: the owner asked for it. This blue is only in the chat.
- The free times come from the public API of Cal.com, in the reader's own time zone (`lib/calendar.ts`). The build reads the lengths of a call from it too.
- The chat sends nothing and needs no key. Its last bubble opens Cal.com with everything filled in, and the reader presses Confirm there. Each call needs the owner's approval, so the page says that the confirmation comes by email.
- The reader can also write the day and the time: "next friday", "20 dec at 8 pm", "in 3 days". [chrono](https://github.com/wanasit/chrono) reads the words, and `lib/read-date.ts` corrects what it gets wrong for a booking. Gri says the date that the words stand for, so a wrong guess shows. A free time skips the next question. For a day that is over, full or more than 3 months away, Gri says so and offers free days. chrono loads only for a written answer. It reads English only.
- The reader's own bubble goes back to that question. The answers after it go too.
- While Gri writes, three dots move in a bubble, and the bubble grows into the message. A chosen answer moves from its button to its place. With reduced motion, nothing moves.
- When Cal.com does not answer, the chat offers to try again. A link to the calendar is always under the chat, also for a reader with no JavaScript.

## Sound

Added on 2026-12-21, when the owner asked for sound effects in the whole site. nibras.co and the archive index have them. The older versions keep their original behavior and have none.

- The sounds come from [ruido](https://ruido.ana.sh): code makes them in the browser, with no audio files. The theme is its "wood" (marimba and wood blocks in a small room), at half volume. Version 0.2.0 was two days old when it was added, so its code was read first. It has no dependencies and makes no requests.
- A sound answers a press, a key or a message in the chat. Nothing plays when a page opens or under a pointer that only moves.
- Sound is on until a reader turns it off, with the button next to the theme button or with "Turn the sound off" in the command bar. The browser keeps the choice (`sound` in `localStorage`), for each site on its own. `data-muted` on `<html>` says that it is off.
- `packages/ui/src/sound.ts` has one listener for the page. A link or a button plays "tap", a button with `aria-pressed` plays "select", a `<summary>` plays "open" or "close", and a text field plays "type". `data-cue="toggle"` on an element names another cue.
- `data-cue="none"` is for a press whose end is not known yet, such as a copy. The code of that part calls `playSound("success")` or `playSound("error")`.
- A mouse plays a link when the button goes down, so the sound is heard before the next page opens.
- `sound-engine.ts` holds ruido: 7 KB (Brotli), loaded when the reader first moves the pointer, touches the page or presses a key. It gives a cue a head start of 50 ms after a silence, because the audio clock jumps when it wakes and cuts the start of a sound.

| Cue             | Where                                                                                |
| --------------- | ------------------------------------------------------------------------------------ |
| tap             | Links (softer) and buttons                                                           |
| type            | Letters in the command bar and the chat; the reels of the face mixer                 |
| select          | Rows of the command bar, projects, portraits, layers. Each mood of a face has a note |
| toggle          | Theme, sound, and a face that springs back after a pull                              |
| open, close     | The command bar, the portrait viewer, folded text                                    |
| success, error  | A copy, the end of the chat, a calendar that does not answer                         |
| notify, warning | A message from Gri; an answer that Gri cannot use                                    |

## Command bar

Decided on 2026-11-23, from a board with five choices. The owner chose a dialog in the centre, an icon in the header, the dither veil, the mascot in the field and the full depth.

- ⌘K, Ctrl K or `/` opens the bar, and so does the search button in the footer. nibras.co and the archive index have it. The older versions keep their original look and have no bar.
- `packages/ui/src/command-bar.astro` is the dialog: a native `<dialog>`, so the browser keeps the focus inside and Escape closes it. `command-bar.ts` loads the first time someone asks for the bar. A page carries about 1.5 KB for it (gzip); the script is 8 KB (Brotli) and most readers never load it.
- No library. `cmdk` needs React, and these sites send none.
- The bar reads two files from nibras.co. `/commands.json` (2 KB) has the title and the address of every page, post, role, project and talk, the older versions and the profile links. `/llms.json` (42 KB) has the text of every page; it loads at the second letter of a search.
- Titles are ranked in `command-index.ts`: the start of the title counts most, then the start of a word, then any place in the title, then a keyword. A group shows five rows at most. The text search is `searchDocuments()` from `@multiverse/content/site-index`, which the MCP server uses too, so both give the same results.
- With no search, the bar shows four suggestions (the latest post, "Book a call", "Copy the email address", the theme), then the pages, the actions and the links to other places. "Older versions", "Ask AI" and "Change theme" open a second list; Escape, Backspace or the label in the field goes back.
- "Change theme" has three choices: light, dark and system. The button in the footer goes through the same three: system, light, dark. System is the choice until a reader makes one. The icon of the button shows the choice in use. The bar sends a `theme:set` event, and `theme-toggle.astro` does the change: one place for the circle and for the saved choice.
- A search with no result offers to ask Claude about the site.
- A row that opens an address is a link, so a click with ⌘ opens a new tab as on any link.
- The veil behind the bar is dither: two CSS gradients of dots in the page color, no canvas. The panel moves in with `translate` only.
- The mascot sits in the field where its site shows it. It thinks while the reader types, is sad when nothing matches, and winks when a row runs. A move plays once, as in every other place.
- Each role and talk on `/work` has its own address, such as `/work#talk-…` (`apps/web/src/lib/anchors.ts`). A project opens its own page, `/work/<slug>`; one without a slug keeps `/work#project-…`. An entry that a link opened shows an amber frame for two seconds.
- nbr.st links are not in the bar: they live only in KV.
