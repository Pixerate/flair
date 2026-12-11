---
"@pixerate/flair": minor
---

A new `grade` category (under Pictures) for colour grading pictures and video. `colour-grade` grades the way a colourist does: exposure, white balance, contrast and a soft highlight roll-off in linear light; lift, gamma and gain per channel; a matte fade; saturation, vibrance, greens and blues secondaries and split toning in Oklab; and skin tones protected. It is neutral at its defaults, and its looks are presets: teal and orange, golden hour, steel thriller, matte film, warm and cool slide film, cross-processed, vintage 70s, pastel, bright and airy, moody forest, noir and warm mono. `image-lut-grade` moves from `image` to `grade`. The catalog's GLSL helpers gain `COLOUR_SPACE`: exact sRGB and Oklab conversions.
