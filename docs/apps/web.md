# nibras.co (`apps/web`)

The whole site: blog, pages, Work, the resume, the media gallery, and the Markdown and MCP views for AI tools. Static Astro output served as Workers static assets. A small Worker (`src/worker/index.ts`) runs only for the paths in `run_worker_first` (`wrangler.jsonc`). Every other path is a static file.

The resume and the gallery were separate sites (resume.nibras.co, media.nibras.co) until November 2026.

## Routes

| Route                                              | Served by      | Notes                                                                                                                                                                                 |
| -------------------------------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/`                                                | Worker → asset | Browsers get the page. `Accept: text/markdown` and curl get `/llms.txt`                                                                                                               |
| `/<slug>`                                          | asset          | Posts and pages, at their Bear Blog URLs                                                                                                                                              |
| `/work`, `/blog`                                   | asset          | Usage numbers on Work come from GitHub, npm and the Marketplace at build (`lib/metrics`)                                                                                              |
| `/work/<slug>`                                     | asset          | One page for each project with a slug: its cover, facts, numbers and links. The home page links them from a row of app icons (`public/icons/projects/`)                               |
| `/resume`                                          | Worker → asset | Same negotiation as `/`, with `/resume.md`                                                                                                                                            |
| `/resume/ats`                                      | asset          | The resume alone, light, `noindex`. The source of `/resume.pdf`                                                                                                                       |
| `/resume/cover-letters/<slug>`                     | asset          | `coverLetter` documents. `noindex`, not in the sitemap, disallowed in robots.txt                                                                                                      |
| `/resume/og`                                       | asset          | Source of `public/resume.png` (the Open Graph card). Screenshot command in the file                                                                                                   |
| `/og/<page>.png`                                   | asset          | The social card of each page, drawn in the build: `.jpg` with a cover. See [social-cards.md](../social-cards.md)                                                                      |
| `/resume.pdf`                                      | Worker         | Browser Run renders `/resume/ats` once per Worker version, kept in R2 (`blob1`) and cache                                                                                             |
| `/resume.docx`                                     | asset          | The resume as a Word file, made in the build (`lib/resume/docx.ts`). The same text as the PDF                                                                                         |
| `/consulting`                                      | asset          | What the owner builds for other people. The form is a reply card. See [redesign.md](../redesign.md#consulting)                                                                        |
| `/consulting/send`                                 | Worker         | Takes the form on `/consulting` and emails it to the owner. See [Consulting form](#consulting-form)                                                                                   |
| `/schedule`                                        | asset          | Books a call in a chat. Free times come from Cal.com in the browser, and Cal.com takes the booking. `?topic=…` answers the first question. See [redesign.md](../redesign.md#schedule) |
| `/media`                                           | asset          | Portrait gallery with a lightbox and download links. Pictures develop from dots (`src/scripts/develop.ts`)                                                                            |
| `/gri`                                             | asset          | The mascot's page: moods, layers, a face mixer and the drawing in dots. `/mascot` goes to it. See [redesign.md](../redesign.md#the-mascots-page)                                      |
| `/nia`, `/ash`                                     | asset          | The same page for the two faces next to Gri. `/nia` also changes the color of the cloth. See [redesign.md](../redesign.md#the-family)                                                 |
| `/ai`                                              | asset          | How to use the site with AI tools: MCP setup and Markdown files                                                                                                                       |
| `/llms.txt`, `/llms-full.txt`                      | asset          | An index of every Markdown page, and all of them in one file                                                                                                                          |
| `/<page>.md`                                       | asset          | Markdown copy of each post, page, `/resume`, `/work`, `/consulting`, `/blog` and `/media`                                                                                             |
| `/llms.json`                                       | asset          | Every document as JSON. The MCP server reads it                                                                                                                                       |
| `/card.json`                                       | asset          | The facts that `npx grikomsn` shows (`getCard()` in `@multiverse/content/card`). See [cli.md](cli.md)                                                                                 |
| `/commands.json`                                   | asset          | Titles and addresses for the command bar (`src/lib/commands.ts`). The archive reads it too, so `public/_headers` allows it                                                            |
| `/feed.xml`, `/rss.xml`, `/atom.xml`, `/feed.json` | asset          | Listed posts as RSS 2.0, Atom and JSON Feed (`src/lib/feed.ts`). Version 9 served `/rss.xml`, `/atom.xml` and `/feed.json`                                                            |
| `/mcp`                                             | Worker         | Stateless Streamable HTTP (`agents/mcp/server`, MCP SDK v2). No sign-in                                                                                                               |
| `/.well-known/atproto-did`                         | asset          | The DID of the Executor publisher, and nothing else. Executor app names under `@nibras.co/` resolve only while this file is live                                                      |
| `/live`                                            | Worker         | A WebSocket to the Durable Object of the live visitors. See [Live visitors](#live-visitors)                                                                                           |

## Markdown and MCP

`src/lib/llms.ts` builds one index of the site at build time: top-level documents (resume, Work, blog, media, each page and post) and one entry per role, project, talk, community role and school. Posts and pages go through `src/lib/markdown.ts` (Portable Text to Markdown). The resume text comes from `src/lib/resume/markdown.ts`, the same text as the page and the PDF.

The MCP server (`src/worker/mcp.ts`) reads `/llms.json` from the deployed assets, so its answers match the pages. Tools: `search`, `get_document`, `list_documents`, `get_resume`. Prompt: `assess_fit`. Resources: `nibras://llms.txt`, `nibras://resume.md`. Search lives in `packages/content/src/site-index.ts`, which has no Astro or Sanity imports. The Worker uses it, and so does the command bar in the browser (see [redesign.md](../redesign.md#command-bar)), so both give the same results.

## Consulting form

Added on 2026-12-25. A reader of `/consulting` posts a card with what they need, and the Worker emails it to the owner with [Cloudflare Email Sending](https://developers.cloudflare.com/email-service/).

- **Parts.** `src/lib/brief.ts` has the choices, the checks and the text of the email. The page, the browser, the Worker and the tests read it. `src/worker/brief.ts` is the route.
- **Nothing is stored or logged.** The inbox is the only copy. Do not write the forms to Sanity: the dataset is public, so everybody could read the names and the emails.
- **The address.** The `EMAIL` binding (`wrangler.jsonc`) can write to `griko@nibras.co` only, from `consulting@nibras.co` only. The inbox must be a verified destination address of the Cloudflare account. The reader's address is in `Reply-To`.
- **No email to the reader.** Then nobody can use the form to write to other people.
- **Against spam.** The Worker takes a form only from a page of the same host, refuses more than 16 KB, and takes 3 forms in a minute from one address (`BRIEF_LIMIT`). A field that people do not see catches simple bots. Add Turnstile if spam still comes.
- **In dev**, start the Worker with `bun run --filter web dev:worker`. It writes the email to its log and sends nothing.

## Live visitors

Added on 2026-12-22. A visitor sees the pointers of the other visitors on the same page, as in Figma. `/` opens a field at the pointer, and the others see the line while the visitor types it. A small count in the lower left corner names every other visitor of the site, with the page each one is on. The count answers the reader as the rest of the page does: a press goes in by one pixel, its dots hop under the pointer, a number that changes comes up from below, and its panel comes up and goes out.

- **Parts.** `src/lib/live.ts` is the protocol: the messages, the checks on them, and `toPage()`. It has no DOM and no Workers types, so the browser, the Worker and the tests read the same file. `src/worker/live.ts` is the Durable Object. `src/components/live.astro` is the markup, `src/scripts/live.ts` the browser code, and `src/styles/live.css` the look.
- **One Durable Object** (`Live`, named `site`) holds a WebSocket for each visitor. The sockets hibernate, so the object sleeps while nobody sends anything. It stores nothing. What it knows about a visitor is the attachment of the socket: an id, a country, a page and the size of that page.
- **Who sees what.** A pointer, a click and a line go to the visitors on the same page (a socket has a tag for its page). Who is on the site goes to everyone.
- **A visitor has no name.** The tag of a pointer shows the country, from `request.cf.country`. The id comes from a key that the tab keeps in `sessionStorage`: the Worker hashes it, so nobody can take the place of another visitor. The color follows from the id.
- **Places.** A pointer is sent as pixels from the middle of the column and from the top of the page. Between columns of the same width that is the same text. Between two widths, `toPage()` follows the width of the column and the height of the page, which is near the same text.
- **The dots behind the page** answer the pointer of another visitor as they answer the reader's own: a trail, and a wave for a click (`ditherTrail()` in `@multiverse/ui/dither-trail`).
- **The line.** 60 characters at most, as plain text. Enter keeps it for 4 seconds, and Escape takes it away. A line comes up with a small pop and fades out when it ends. A field without a key closes after 9 seconds. `/` opens the field only while another visitor is on the page; alone, the key does nothing. The command bar had `/` until this feature came, and now opens with ⌘K or Ctrl K only. A phone shows the pointers, and has no field.
- **Cost.** The script loads at the first sign of a reader, so a crawler opens no connection. A page sends the pointer only while another visitor is on it, 20 times in a second at most. Alone, it sends a heartbeat every 30 seconds, which the object answers in its sleep. A tab that is hidden for 20 seconds closes its connection.
- **Limits.** 100 visitors at a time, and 60 messages a second from one of them. The Worker takes a connection only from a page of the same host.
- **Not on unlisted pages.** `layouts/base.astro` leaves the component out of a page with `noIndex`, because the others see which page a visitor is on. The count shows the name of a page only when `/commands.json` has its path.
- **Off.** "Hide other visitors" in the count or in the command bar closes the connection and keeps the choice (`live` in `localStorage`). `data-live-off` on `<html>` says that it is off.
- **Anyone can write a line**, and every visitor on the page reads it. Nothing filters the words. Turn the feature off for everyone by taking `<Live />` out of `layouts/base.astro`.

In dev, `astro dev` does not run the Worker. Start it in a second terminal with `bun run --filter web dev:worker`; the dev server sends `/live` to it (`vite.server.proxy` in `astro.config.ts`). Without it the site works, and shows no visitors. To see a pointer, open the page in two windows: a tab in the background closes its connection.

## Redirects in dev

Live, Cloudflare follows the rules in `_redirects`, which `pages/[file].ts` writes. `astro dev` does not know that file, so `src/lib/dev-redirects.ts` follows the plain rules there: `/contact` opens `/links` in both. Rules with `*` or `:name` work only live.

## Resume data

`RESUME_QUERY` reads everything with `onResume != false`, in `orderRank` order. `src/lib/resume/resume.ts` maps it to flat entries that the page, the PDF, Markdown and MCP share. Experience uses `highlights`. Projects with VS Code extensions get a usage line from the Marketplace (`src/lib/resume/usage.ts`).

## Resume PDF

A job site does not look at the PDF. It reads the text out of the file, and then finds the name, the jobs and the dates in that text. `src/styles/print.css` keeps the text in order:

- One column. Nothing is set at the right edge: a date follows its title on the same line. Some tools put text from the right edge after the bullets, or next to a different job.
- Bullets and the dots between parts are characters, so the text keeps them.
- No letter spacing and no tabular numbers. Spaced letters can come out as one word for each letter, and tabular numbers can lose their digits with a variable font.
- The body is 10 pt, and no text is smaller than 9 pt.
- `/resume/ats` loads the font as one file for each weight (`resumeFont()` in `@multiverse/ui/fonts`). Chromium does not put a variable font in a PDF. It draws each letter as a shape, and the file has no font name and no weight. With fixed weights the PDF holds three fonts with the names Regular, Semibold and Bold, and is half the size.

The resume fills two pages, with room for about two more lines. When a new entry makes a third page, set `onResume` to off for an old entry in Studio, or make a summary shorter.

`/resume.docx` is for a job site that asks for a Word file. `src/lib/resume/docx.ts` writes it from the same entries, in the same order: one column of paragraphs, with no tables, text boxes, headers or footers. An address is text and not a link field, because some tools drop the text of a link field. The font is Calibri, because the licensed site font cannot go into the file.

The web page `/resume` shows an icon before each entry, as Work does (`icons` on `document.astro`). On screen an entry reads as on Work: the title, then its dates or address on a line of their own, bullets with the same spacing, and the technologies in small mono type (the `@media screen` part of `resume.css`). Its contact line gives the place, the email and an icon for each profile, without the address of this site; printing the page gives every address as text, as the PDF does. `/resume/ats`, the PDF, printing and the Word file have no icons: their markup and text do not change.

The "Community" section of Work has the heading "Volunteering" on the resume, which job sites know. The MCP section name stays `community`.

To test a change, print `/resume/ats` to a PDF and read its text with two tools, for example pdfminer and pypdf. The lines must come out in the order of the page, and each date on the line of its title.

## Types in code blocks

A code block in TypeScript can show the type of each name in a tooltip, under the pointer or after a tap. Turn on "Show Types" on the block in Studio.

- TypeScript reads the block during the build ([Twoslash](https://twoslash.netlify.app/), `src/lib/code-types.ts`). The browser gets the finished text.
- The code must pass a strict type check. **A type error stops the build**, so a tooltip is never a guess. Run `bun run --filter web dev` and open the post before you publish it.
- "Types Setup" holds what the code needs and the post does not show. It goes before the code. For a package, copy its declarations from the version that the post is about, and name the version in a comment. Start each file with `// @filename: name.d.ts`, and end with the name of the file for the code, such as `// @filename: index.tsx`. The types of Node and React are there already.
- The post `exploring-undocumented-get-initial-props-properties-on-next-js` is an example.
- The elements come from `shiki-twoslash-renderer`, and `src/styles/code-types.css` gives them the look of the site. Only a page with such a block loads the script (13 KB with Brotli) and the styles (`components/portable/code-types.astro`).
- A name in the code does not take the focus of the keyboard: a block can have 60 of them, and each would be a stop for the Tab key.
- The feeds, the Markdown pages and the archive show the code with no types.

## Performance

Measured on 2026-11-22 with mobile Lighthouse 13.6.0: a slow 4G network and a slow phone, both simulated. The build was served from a local server with Brotli. 14 pages, three runs each, the middle value.

| Measure                             | Before         | After          |
| ----------------------------------- | -------------- | -------------- |
| Performance score                   | 99 to 100      | 99 to 100      |
| First paint                         | 0.96 to 1.11 s | 0.78 s         |
| Largest paint, text pages           | 0.96 to 1.11 s | 0.78 s         |
| Largest paint, About, Media, Uses   | 1.80 to 2.16 s | 1.84 to 1.99 s |
| Accessibility on posts with code    | 96             | 100            |
| Page weight, Blog                   | 71 KB          | 59 KB          |
| Page weight, a post with two tweets | 425 KB         | 108 KB         |

What made the difference:

- The CSS is inside each page (`build.inlineStylesheets` in `astro.config.ts`). A page is about 9 KB larger, and the first paint does not wait for a style sheet.
- The font keeps only the common OpenType features, with tabular numbers: 40 KB where it was 50 KB (`scripts/subset-fonts.sh`). It is the largest download on most pages.
- The console greeting is a constant in the script that every page shares, not text in each page.
- A frame from a different site loads only near the view (`components/portable/embed.astro`).
- Two code colors were too faint and are now one step clearer (`components/portable/code-block.astro`).

What was tried and left out:

- Photos served from nibras.co in place of `cdn.sanity.io`: no gain. On a slow network the largest paint of a photo page depends on the bytes before the photo, not on the second connection.
- One file for the five small scripts of a page, and Early Hints for the font: no change in any measure.

The live site needs no work on delivery: Cloudflare answers in about 50 ms, with Brotli, and hashed files are cached for a year.

## Commands

```bash
bun run --filter web dev          # http://localhost:4321 (Astro only; no Worker routes)
bun run --filter web dev:worker   # the Worker on :8787, for the live visitors in dev
bun run --filter web build
bun run --filter web preview      # wrangler dev on the build; Browser Run and R2 need Cloudflare auth
bun run --filter web deploy
bun run --filter web cf-typegen   # after changing wrangler.jsonc bindings
```
