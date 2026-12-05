---
"@pixerate/flair": patch
---

Swift: `FlairEffectView` now shows transparent effects correctly over light backgrounds. Shaders write straight alpha, but a layer reads its drawable as premultiplied, so glows such as `pulsing-halo`, `level-up-aura` and `loot-beam` burned out to solid white over anything pale. The view now premultiplies what it draws, as the web renderer does. `FlairRenderer.render(anyEffect:)` and `renderBytes(anyEffect:)` take `premultiplied:` for the same purpose. An opaque effect floated with `uBackgroundAlpha` below 1, such as `aura`, now counts as transparent, so the view no longer shows it as an opaque box.
