# Staged recipes Implementation Plan

> Executed inline (Native), one fresh review at the end. Spec: `C:\Claude_Projects\Sourdough_Baker\docs\superpowers\specs\2026-11-30-staged-recipes-design.md` (its "Builder-check answers" are binding).

**Goal:** Recipes made of stages (first the classic panettone), with grouped ingredients, fixed-temperature steps, and the same plan, Now, set-current-step and calendar features.

**Architecture:** `staged.js` validates and converts a staged recipe; `Recipe.fromStaged` scales it and builds the flat step chain; `planner.js` only passes `stage` through; `catalog.js` ships the panettone; `app.js` skips conversion and leaven for staged recipes and groups ingredients by stage; the AI route accepts a staged answer.

## Tasks (each: failing test first, then code, then the whole suite)

1. `C:\Claude_Projects\Sourdough_Baker\staged.js` with `tests\staged.test.js`: `Staged.validate(obj) -> { ok, errors: [{ code, detail }] }`, `Staged.toRecipe(obj) -> { recipe, errors }` (adds `kind: 'staged'` and the flat `ingredients`, drops nothing else). Codes: `staged-shape`, `stage-id`, `step-id`, `step-stage`, `step-ref`, `include-order`, `minutes`, `ingredient`.
2. `Recipe.fromStaged(recipe, presetId, { loafG })` in `C:\Claude_Projects\Sourdough_Baker\recipe.js` and the `stage` pass-through in `C:\Claude_Projects\Sourdough_Baker\planner.js`, tests in `tests\staged.test.js` and `tests\planner.test.js`.
3. The panettone in `C:\Claude_Projects\Sourdough_Baker\catalog.js` (both languages) with tests in `tests\catalog.test.js`.
4. `C:\Claude_Projects\Sourdough_Baker\app.js`, `index.html`, `i18n.js`: staged path in `build()` and `origKind`, ingredients grouped by stage on the card and the Ingredients tab, `text` and bilingual names in the need chips, hidden water hint and edit link, suggestion pick, AI route (`recipeimport.js` `fromJson` and the prompt). Headless walk-through.
5. README, cache version, push.
