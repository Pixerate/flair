---
"@pixerate/flair": minor
---

Before/after thumbnails for grades. Shader effects can declare `before`, the values that show their picture untouched (`colour-grade` and `film-emulation` `{ uAmount: 0 }`, `image-lut-grade` `{ uIntensity: 0 }`), and the lazy catalog's metadata carries it. `ThumbnailPool` (and `registerThumbnail`) take it as `ThumbnailOptions.before`: the thumbnail shows the picture before the effect on its left half and the effect on its right, with a divider, so a grade's change reads in a gallery.
