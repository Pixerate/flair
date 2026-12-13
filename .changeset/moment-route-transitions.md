---
"@pixerate/flair": minor
---

Moments can drive page and route transitions. Effects can name cue points (`cues`, such as `goo-drop-reveal`'s `covered` at 890 ms and `uncovering` at 1150 ms; also in `EffectMeta.cues` and the skill's effect index), and `playMoment` (in `/embed`, `/embed/lazy`, and through `useFlairMoment` in `/react`) takes `onCue(name)`, called at each one; `hold: { at, until }`, which pauses on a cue's frame until a promise settles; and `fit: "contain" | "cover"`, which fills the overlay with a vector effect's picture (`preserveAspectRatio` `slice`) instead of letterboxing it. The new `playRouteTransition({ effect, navigate, ready })` covers the viewport, changes the route while covered, holds until the new page is ready and uncovers it, falling back to a view-transition crossfade under reduced motion. `momentCues` gives a moment's cue times.
