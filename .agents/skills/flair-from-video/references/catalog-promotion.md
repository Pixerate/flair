# Promoting a validated effect to `src/catalog/`

Once a standalone effect from `.agents/skills/flair-from-video` is approved, follow this checklist to promote it into `@pixerate/flair`:

1. **Choose the right home & kind**
   - Shaders: add to the matching module under `src/catalog/shaders/` (e.g., `overlay.ts`, `magic.ts`, `moments.ts`, `particles.ts`, `text.ts`) and ensure it is exported and included in `src/catalog/index.ts`.
   - Vector effects: add to the matching module in `src/catalog/` (`icons.ts`, `loaders.ts`, `text.ts`, `ui.ts`, `broadcast.ts`, `annotation.ts`, `data.ts`, `game.ts`).
   - Inline editor text treatments: add to `src/catalog/treatment.ts` as a `TextTreatmentEffect` with `stages` (`caret`, `checking`, `selecting`, `typing`, `landed`), `layer` plans, and `textTreatmentPlan` parity in Swift.

2. **Use `glsl(...)` and shared catalog helpers**
   - Import `glsl`, `HASH`, `NOISE`, `FBM`, `ROTATE`, `OKLAB_MIX`, `PALETTE`, `PATH` from `../glsl.js`.
   - Keep shader sources self-contained (inline helpers in dependency order, e.g., `HASH` before `NOISE` before `FBM`).
   - Use `withBackgroundOpacity` conventions (`uBackground` + `uBackgroundAlpha`) when a shader paints an optional backdrop.

3. **Complete catalog metadata & presets**
   - Provide `id` (kebab-case), `name`, `kind`, `category` (valid `EFFECT_CATEGORIES` value), `description`, `tags`.
   - Set `transparent: true` for overlays, `loop` (seconds) for periodic effects, `build` (seconds) for draw-ons, and `rest` (seconds) for `prefers-reduced-motion` stills.
   - Add 3–4 presets whose keys match declared controls. In TypeScript definitions, shader `vec3` colour preset values use `[r, g, b]` 0–1 arrays.

4. **Check Paint & UI hints**
   - `src/catalog/paint.ts`: if it is a generator or overlay shader that paints well along a brush stroke or canvas, add an `EffectPaintHint`; otherwise omit it (per `AGENTS.md`).
   - `src/catalog/ui-hints.ts`: if offered as a UI component, add a `ui` descriptor and control `bindings`.

5. **Regenerate metadata, Swift/Metal outputs, and verify**
   ```bash
   npx tsup
   node ./dist/cli.js export metal --verify
   pnpm catalog:meta
   pnpm swift:vector
   pnpm swift:meta
   pnpm lint
   pnpm typecheck
   pnpm build
   pnpm test
   ```
   Also run `pnpm dev` and open `http://localhost:3100/#check` (and `#bench?only=<id>` for heavier shaders) to verify GPU compilation and keep 1080p frame cost cheap (`<= ~4 ms` per shader, using AABB early-outs before heavy trig/noise/SDF loops and comparing frames before and after).
