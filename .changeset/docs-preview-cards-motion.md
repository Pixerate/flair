---
"@pixerate/flair-docs": patch
"demo": patch
---

Effect preview cards ask for no animation frames they do not draw: camera previews and scroll demos run only near the viewport and, with reduced motion, only while hovered. With reduced motion, SVG previews that play by themselves rest at their end until hovered, the camera-moves boards hold a settled first shot, a tag jump scrolls instantly, and sections fade in without sliding. Catalog cards drop their animated shadow so the focus ring shows at once, and lift slightly on hover with a fine pointer. The demo cursor over interactive cards no longer reappears during a real hover, presses in 120 ms, glides in 240 ms, steps aside in 100 ms, and its click ring grows from 0.85 rather than a dot. Camera pan blur is capped at 18 px.
