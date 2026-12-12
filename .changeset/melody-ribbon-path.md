---
"@pixerate/flair": minor
---

Melody ribbon can follow a path. Its new `uPath` control (SVG path data, or points in frame pixels) replaces the figure-eight: the ribbon laps a closed path, and along an open one it draws on at the start, travels and leaves past the end, so `uProgress` from 0 to 1 (with `uAnimate` off) plays it once. `uLength` sets how much of the path the ribbon covers (default 0.78). The ribbons draw over each other where a path crosses itself. Without a path it draws its figure-eight as before.

Because it takes a path, Melody ribbon moves from the Magic category to Paths (it keeps its `magic` tag, and gains `path`).
