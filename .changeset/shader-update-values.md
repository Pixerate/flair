---
"@pixerate/flair": minor
---

Add `updateValues(changes)` to `ShaderFrames` and `ShaderRenderer`: it changes only the values given and keeps the rest. `setValues` replaces every value, so a per-frame `setValues({ uProgress })` put the other controls back to their defaults (`uAnimate` back to `true`, so the effect ran on its own clock); its documentation now says so.
