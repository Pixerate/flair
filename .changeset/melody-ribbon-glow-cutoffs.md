---
"@pixerate/flair": patch
---

Fix `melody-ribbon` glow cutoffs on dark backgrounds by expanding thickness-scaled element bounds, windowing each glow smoothly to zero inside its bounds, and computing true 2D distances past open-path endpoints.
