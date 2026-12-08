---
"@pixerate/flair": minor
---

Add stateless hardware-instanced sprite pass (`// @vertex`, `// @fragment`, `// @instances`, `// @field`) across WebGL2 and Metal (`FlairEffects`), `instances` control schema/editor/CLI/agent support, `setInstances` / `setLiveInstances` host APIs, and three catalog effects (`sprite-morph`, `sprite-emitter`, `tile-fold`).

- Instanced effects render everywhere a shader does: `ShaderRenderer`, `ShaderFrames`, `ShaderPipeline` (an instanced pass hands the next pass straight alpha), thumbnails, `standaloneHtml`, `mountEffect` (`mounted.setInstances(name, data, count)`), and the Node export and recorder (`flair export`, `exportMotionGraphic`). The editor (`documentIssues`) and scene tools accept a custom `source` with the `mainVertex` / `mainSprite` pair, and their refusals name both forms.
- `MountedEffect.setInstances` is no longer optional: shader mounts feed the renderer, and other kinds refuse with a sentence. Code that builds its own `MountedEffect` objects must add it.
- `setInstances` on `ShaderRenderer`, `ShaderFrames` and `mountEffect` throws for a name that is not an `instances` control, naming the ones the shader has, as `ShaderPipeline.setInstances` does. Pass the array again after refilling it in place.
- Instance data is uploaded only when the value, live buffer or fallback count changes, and vertex arrays are rebuilt when a recompiled source changes the layout; each thumbnail has its own buffers.
- `// @field` lines may have comments between them; a field outside its `// @instances` block is reported with its line. Metal export refuses a vertex stage that samples an image control, with its line.
- An `instances` control takes its items as JSON text too (as a parameters form edits them), refusing text that is not JSON.
- Swift: `FlairJSONValue` gains `.items` and `.object` cases, which is source-breaking for exhaustive `switch` statements over it (add the cases or a `default`). `setLiveInstances` / `setLiveInstanceBuffer` take an optional `effectId`; without one they only feed effects whose stride the data fits. Per-instance data uses `setVertexBytes` up to 4 KB and otherwise a buffer kept while it is unchanged. The instance fallback count rounds its count controls as TypeScript does.
- Swift fix: pictures (`.cgImage`, sample images) are now sampled with straight alpha, as WebGL uploads them, instead of Core Graphics' premultiplied colour, so partly transparent pictures look the same on both.
