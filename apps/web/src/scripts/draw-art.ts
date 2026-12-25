/**
 * The pictures of the offers draw themselves once, step by step, when their row comes into view
 * (`components/offer-art.astro`), and one draws again under the pointer. Without this script, and
 * with reduced motion, they are there.
 */
import { reducedMotion } from "@multiverse/ui/dither"

import { SNAP } from "./ease"

/** The lines draw, and the colors come up behind them. */
function draw(picture: SVGSVGElement, delay: number) {
  const shapes = [
    ...picture.querySelectorAll<SVGGeometryElement>("path, rect, circle"),
    ...picture.querySelectorAll<SVGElement>("text, image"),
  ]
  shapes.forEach((shape, index) => {
    const wait = delay + index * 28
    const style = getComputedStyle(shape)
    const line =
      shape instanceof SVGGeometryElement &&
      style.stroke !== "none" &&
      style.strokeDasharray === "none"
    if (line) {
      // A round end of no length would show as a dot, so the gap is a little longer.
      const length = shape.getTotalLength() + 1
      shape.animate(
        [
          { strokeDasharray: `${length} ${length + 8}`, strokeDashoffset: length + 4 },
          { strokeDasharray: `${length} ${length + 8}`, strokeDashoffset: 0 },
        ],
        { duration: 420, delay: wait, easing: SNAP, fill: "backwards" },
      )
      if (style.fill !== "none")
        shape.animate([{ fillOpacity: 0 }, { fillOpacity: 1 }], {
          duration: 260,
          delay: wait + 160,
          fill: "backwards",
        })
    } else
      shape.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 260,
        delay: wait + 160,
        fill: "backwards",
      })
  })
}

/** `first` is how long the rows in the first screen wait, so they come after what is above them. */
export function startDrawing(rows: Iterable<HTMLElement>, first = 900) {
  if (reducedMotion() || "still" in document.documentElement.dataset) return
  const play = (row: HTMLElement, delay: number) => {
    delete row.dataset.undrawn
    row
      .querySelectorAll<SVGSVGElement>("svg.oa")
      .forEach((picture, index) => draw(picture, delay + index * 130))
  }
  const seen = new IntersectionObserver(
    (entries) => {
      for (const { isIntersecting, target } of entries) {
        if (!isIntersecting) continue
        seen.unobserve(target)
        play(target as HTMLElement, 120)
      }
    },
    { rootMargin: "0px 0px -12% 0px" },
  )
  // Under the pointer a picture draws again, as the charts of the site do.
  if (matchMedia("(hover: hover)").matches)
    for (const row of rows)
      for (const step of row.querySelectorAll<HTMLElement>("[data-step]"))
        step.addEventListener("pointerenter", () => {
          const picture = step.querySelector<SVGSVGElement>("svg.oa")!
          if ("undrawn" in row.dataset || picture.getAnimations({ subtree: true }).length) return
          draw(picture, 0)
        })
  // Read every place first, then write: the page has one layout.
  const places = [...rows].map((row) => ({
    row,
    top: row.querySelector("svg.oa")!.getBoundingClientRect().top,
  }))
  for (const { row, top } of places) {
    if (top < innerHeight) {
      play(row, first)
      continue
    }
    // The reader does not see it yet, so it can wait without its lines.
    row.dataset.undrawn = ""
    seen.observe(row)
  }
}
