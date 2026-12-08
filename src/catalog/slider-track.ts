/**
 * Slider scrub's track in its 360 × 160 picture: where it starts (`x`), how
 * long it is (`w`) and its height (`y`). Shared by the effect, which draws
 * the knob along it, and its UI hint, whose scrub binding maps the pointer
 * onto it (kept apart so the hint does not load the effect).
 */
export const SLIDER_TRACK = { x: 40, y: 90, w: 280 } as const;
