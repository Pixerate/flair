---
"@pixerate/flair": minor
---

A catalog of looks: finished colour grades for pictures and video, browsed and applied by look instead of by effect. `LOOKS` (in `@pixerate/flair/catalog` and `/catalog/lazy`) has 39: the colour-grade looks, the film stocks, bleach bypass, Technicolor, day for night and the built-in LUTs. Each has a stable `id`, a `name`, a `description`, `tags` and the effect that runs it. `findLooks({ text, tags, effect })`, `getLook`, `lookTags` and `LOOK_TAGS` find them. `lookSteps(id)` gives a look's effect and full values, and `lookStack(id, { source })` gives `ShaderPipeline` passes grading a picture or video. The colour-grade and film-emulation looks now live in the looks catalog and become those effects' presets, with the same names and values as before. Agents get the editor commands `looks.search` and `look.apply`; `look.apply` keeps the picture being graded.
