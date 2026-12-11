---
"@pixerate/flair": minor
---

Looks of several steps: a grade, then a finish over it. Six new looks add one: `golden-hour-pro-mist` (diffusion), `teal-and-orange-anamorphic` and `day-for-night-city-lights` (lens streaks), `noir-on-film` (grain and gate weave), `archive-print` (scratches and dust) and `dreamy-pastel` (bloom). `lookStack` runs every step. Scene layers take `then`, a list of picture filters run over what the layer draws in order (each a catalog shader that takes a picture, with a preset and values, checked like the layer's own), carried in the plan as the layer's `then` and drawn by the web player. `lookLayer(look)` gives a look as a layer's `effect` and `then`. Agents get the scene tools `find_looks` and `apply_look`. The editor holds one effect, so its `look.apply` refuses a look of several steps unless `gradeOnly: true`, which loads just the grade (and says what it left out); `looks.search` shows a look's later steps as `then`.
