---
"@pixerate/flair": patch
---

The SVG sanitiser (`parseSvg`, `svgFrameMarkup` and the standalone scene page) now drops SMIL `<animate>`, `<set>`, `<animateTransform>` and `<animateMotion>` elements that target `href`, `xlink:href`, `src` or an `on*` handler, which could otherwise rewrite a safe link to a `javascript:` URL while the picture plays. Harmless SMIL animations are kept.
