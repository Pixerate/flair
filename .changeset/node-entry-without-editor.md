---
"@pixerate/flair": patch
---

`@pixerate/flair/node` loads again without `@pixerate/editor` installed. Since the Metal export (`attachFlairMetal`), `src/export/metal-document.ts` imported plan helpers from `src/integrations/effects.ts`, which imports `@pixerate/editor/effects` at runtime, so any server without the optional peer failed with `Cannot find package '@pixerate/editor'`. The helpers now live in an editor-free `src/integrations/plan.ts` (`/integrations` exports are unchanged), and `src/entries.test.ts` checks that every entry other than `/editor` and `/integrations` never loads `@pixerate/editor` up front.
