/**
 * Content below the first screen fades in when it comes into view, once. The styles are in
 * `list.css`, with the fade of the first screen, which needs no script.
 *
 * Only this script hides content, and only what the reader cannot see yet. So a page whose
 * script does not run shows everything.
 */
export function startReveal() {
  const root = document.documentElement
  const main = document.querySelector<HTMLElement>("#main")
  if (!main || "still" in root.dataset || !("IntersectionObserver" in window)) return
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return

  const observer = new IntersectionObserver(
    (entries) => {
      // Blocks that come into view together follow each other, as on the first screen.
      let order = 0
      for (const { isIntersecting, target } of entries) {
        if (!isIntersecting) continue
        observer.unobserve(target)
        const block = target as HTMLElement
        block.style.setProperty("--reveal-order", String(Math.min(order++, 5)))
        block.dataset.reveal = "in"
      }
    },
    { rootMargin: "0px 0px -6% 0px" },
  )

  // Read every position first, then write: the page has one layout.
  const below = blocks(main).filter(
    (block) =>
      block.getBoundingClientRect().top > innerHeight &&
      // The entry that the address names shows its own frame (`/work#project-graz`).
      !block.matches(":target, :has(:target)"),
  )
  for (const block of below) {
    block.dataset.reveal = "wait"
    observer.observe(block)
  }
}

/** These are one thing to the eye, and some have a motion of their own. */
const WHOLE = "figure, pre, table, details, [data-inview]"

/** The parts of a page that fade in one by one: a tall block gives its children instead. */
function blocks(element: HTMLElement): HTMLElement[] {
  const height = element.offsetHeight
  if (!height) return []
  const children = [...element.children].filter((child) => child instanceof HTMLElement)
  const hasText = [...element.childNodes].some(
    (node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim(),
  )
  if (height < innerHeight * 0.6 || !children.length || hasText || element.matches(WHOLE))
    return [element]
  return children.flatMap(blocks)
}
