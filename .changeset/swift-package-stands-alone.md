---
"@pixerate/flair": minor
---

The Swift package no longer depends on any other package, so apps that use `FlairEffects` resolve it on its own. `FlairEditorEffects` and `FlairVectorEffects` have moved to the Pixerate editors' Swift package; the data they are built on is in the new `FlairEffectData`, `FlairVectorData` and `FlairEditorFixtures` products.
