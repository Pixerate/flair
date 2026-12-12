---
"@pixerate/flair": minor
---

`flair demo render plan.json -o out.mp4 [--stills 2,8,20] [--poster poster.png]` compiles a demo video plan with `demoVideoScene`, prints its issues, shots and the poster as an `HH:MM:SS:FF` timecode, and renders it in headless Chrome: the video, stills with a contact sheet, and the poster PNG (`--check` only compiles, `--no-video` writes only stills and the poster). `@pixerate/flair/node` gains `renderScene` (any scene to MP4, WebM, MOV, GIF or PNG frames, drawn by the scene compositor, local videos made seekable as VP9 WebM once), `renderDemoVideo` and `prepareDemoVideo`. Demo themes take font files (`fonts.files`), embedded as `@font-face` in the words that name their family, so headless Chrome draws a brand's fonts too. New agent skill `flair-demo-video`: recordings and marks into a plan, framings, timing, themes and fonts, checking with stills and the poster, and handing the master to a delivery spec.
