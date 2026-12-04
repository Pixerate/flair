---
"@pixerate/flair": patch
---

The standalone scene page (`standaloneSceneHtml`, `flair scene html`) moves its timeline progress with a `scaleX` transform instead of resizing it every frame, gives its buttons a small press scale (none under `prefers-reduced-motion`), and keeps their hover style to pointers that hover, so a tap does not leave it stuck on a touch screen.
