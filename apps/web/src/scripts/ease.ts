/**
 * The curves of the motion on /consulting, for the scripts. The styles have the same ones:
 * `--ease-snap` of the site, and `--ease-away` in `styles/reply-card.css`.
 */

/** To a place: fast at first, then soft. Most motion has this one. */
export const SNAP = "cubic-bezier(0.2, 0, 0, 1)"
/** Away, or down on something: it starts slow and ends fast. */
export const AWAY = "cubic-bezier(0.5, 0, 0.9, 0.5)"
/** Through the air, from one place to another. */
export const AIR = "ease-in-out"
