---
"@pixerate/flair": minor
---

`.cube` colour LUTs for `image-lut-grade`. `parseCubeLut`, `applyCubeLut`, `cubeLutImage` and `cubeLutDataUrl` (browser-safe, no dependencies) read a `.cube` file (3D or 1D, with its domain; errors name the line) and lay it out as the LUT image the effect's `uLut` takes, keeping 3D lattices up to 65 points exact and resampling the rest. `image-lut-grade` gains `uInterpolation` (0 trilinear, the default; 1 tetrahedral, as grading apps look LUTs up). On the CLI, `--set uLut=look.cube` reads the file; agents use the new editor command `lut.load` with the file's text.
