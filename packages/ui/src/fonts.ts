import { fontProviders } from "astro/config"

type Variant = { src: [string]; weight: string; style: "normal" }

/**
 * Timeless Sans for the Astro Fonts API. The file is licensed for embedding only and lives in
 * the gitignored `assets/fonts/web`, written by `scripts/subset-fonts.sh`. Every app sits two
 * levels below the root, so the default path works from each app's `astro.config.ts`.
 */
export function timelessSans(dir = "../../assets/fonts/web") {
  const variants: [Variant] = [
    { src: [`${dir}/timeless-sans.woff2`], weight: "400 700", style: "normal" },
  ]
  return {
    provider: fontProviders.local(),
    name: "Timeless Sans",
    cssVariable: "--font-timeless-sans",
    fallbacks: ["ui-sans-serif", "system-ui", "sans-serif"],
    options: { variants },
  }
}

/**
 * Trial: Allo by Josh Puckett (SIL OFL 1.1), written by `scripts/fetch-allo.sh`. It takes the
 * same CSS variable as Timeless Sans, so no page changes when the font does.
 */
export function allo(dir = "../../assets/fonts/web") {
  const variants: [Variant] = [
    { src: [`${dir}/allo-sans.woff2`], weight: "400 700", style: "normal" },
  ]
  return {
    provider: fontProviders.local(),
    name: "Allo",
    cssVariable: "--font-timeless-sans",
    fallbacks: ["ui-sans-serif", "system-ui", "sans-serif"],
    options: { variants },
  }
}

/** The site font: Timeless Sans, or Allo when the build runs with `SITE_FONT=allo`. */
export function siteFont(dir?: string) {
  return process.env.SITE_FONT === "allo" ? allo(dir) : timelessSans(dir)
}

/**
 * The site font for `/resume/ats`, the page that becomes `/resume.pdf`: one file for each weight.
 * Chromium does not put a variable font in a PDF. It draws each letter as a shape (a Type 3
 * font), and the PDF has no font name and no weight. A fixed weight goes in as a font. With
 * `SITE_FONT=allo` the page gets Allo, which is a variable font.
 */
export function resumeFont(dir = "../../assets/fonts/web") {
  const cssVariable = "--font-resume"
  if (process.env.SITE_FONT === "allo") return { ...allo(dir), cssVariable }
  // The weights that `scripts/subset-fonts.sh` writes, and the only ones the resume uses.
  const variant = (weight: number): Variant => ({
    src: [`${dir}/timeless-sans-${weight}.woff2`],
    weight: String(weight),
    style: "normal",
  })
  const variants: [Variant, Variant, Variant] = [variant(400), variant(600), variant(700)]
  return { ...timelessSans(dir), cssVariable, options: { variants } }
}
