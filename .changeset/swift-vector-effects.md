---
"@pixerate/flair": minor
---

The Swift package can play vector effects. A new library, `FlairVectorEffects`, has `FlairVectorEffectView(FlairVectorEffect("item-unlock"))` for SwiftUI and `FlairVectorEngine` for drawing frames yourself. It runs Flair's own vector engine in JavaScriptCore and draws each frame with the Pixerate editors' Swift vector renderer, so 167 of the 203 vector effects that play on their own work now; those that need filters or luminance masks are refused until the editor's renderer draws them.

`item-unlock` takes a picture of your own: set its new `picture` control to a `data:image/` URL and it springs out of the tile in place of the icon.
