---
title: Shader Effects
description: WebGL2 fragment shaders, categories, and presets.
---

# WebGL2 Shader Effects

Flair includes over 300 GLSL ES 3.00 fragment shaders designed for high performance and visual richness.

## Categories

- **Loaders**: Liquid fill, glowing spinners, flame progress bars, gooey metaballs.
- **Fire & Pyrotechnics**: Flame borders, burning text, campfire, fireballs, burning edges.
- **Holograms**: Scanlines, chromatic aberration, holo projection, HUD displays.
- **Space & Atmosphere**: Star trails, meteor showers, northern lights, clouds, weather.
- **Cinematic**: Anamorphic lens streaks, rack focus with bokeh, bleach bypass, Technicolor, day for night, letterbox bars, academy leader, cinema projector, trailer title slam, dolly zoom, focus-pull and flare-wipe transitions.
- **Grade**: A colourist-style colour grade (exposure, white balance, contrast and highlight roll-off in linear light, lift/gamma/gain, matte fade, vibrance, hue secondaries, split toning, skin protection) with looks as presets; film emulation (a characteristic curve per dye layer, dye coupling, halation and grain) with film stocks as presets; and a grade from a 3D LUT (a `.cube` file through `cubeLutDataUrl`, or a LUT image), trilinear or tetrahedral. Finished grades made with them are in the [looks catalog](/#looks): `LOOKS`, `findLooks` and `lookStack` from `@pixerate/flair/catalog`.
- **Relief**: Raised hexagon tiles, ink-splashed hexagons, paper-cut waves, letters cut into or raised from paper, embossed pictures.
- **Optical illusions**: Peripheral drift (rotating snakes), op art waves and bulge, scintillating and Hermann grids, café wall, Ouchi float, barrier-grid animation, red-cyan anaglyph, lenticular flip, colour afterimage, motion aftereffect, stepping feet, a shape hidden in moving noise, an ambiguous spinning sphere, magic-eye autostereogram, Penrose triangle, Fraser spiral, Pinna rings, checker shadow, same-grey contrast, Troxler fading.
- **Beauty**: Skin smoothing, dewy glow, soft focus, lip tint, blush, eyeshadow, highlighter, product shine.
- **Distortions & Glitch**: CRT scanlines, pixelation, ripple, chromatic split.
- **Transitions**: Cross-zooms, light leaks, twister, wipes, dissolve.

## Live Shaders via `@pixerate/flair/catalog/lazy`

To avoid inflating initial web bundle sizes, load shaders dynamically:

```ts
import { loadEffect } from "@pixerate/flair/catalog/lazy";

const effect = await loadEffect("liquid-loader");
console.log("Controls:", effect.controls);
console.log("Presets:", effect.presets);
```
