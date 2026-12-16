/**
 * Change the text of a control, and let the new text come up from below, so the reader sees
 * that something happened ("Copy" turns to "Copied"). With reduced motion it only changes.
 */
export function popText(element: HTMLElement, text: string | null) {
  element.textContent = text
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return
  element.animate(
    [
      { opacity: 0, translate: "0 0.35em" },
      { opacity: 1, translate: "0 0" },
    ],
    {
      duration: 240,
      easing: "cubic-bezier(0.25, 1, 0.5, 1)",
    },
  )
}
