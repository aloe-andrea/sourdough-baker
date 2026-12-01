# Parallel Blocks Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A staged recipe becomes blocks (micro recipes) that own their ingredients and steps, are planned in parallel backwards from the step that uses them, and are shown as one card per block, with one active step per block while cooking.

**Architecture:** Blocks are nested data (`blocks[].steps[]`, `needs`). `Planner.plan` and `Planner.earliest` take `opts.blocks`: the final block is planned like today, every other block is planned backwards (existing `plan()`, exact) to end at the start of the step that uses it; if a satellite cannot fit, the global target shifts with the existing search. `app.js` keeps a flat, time-sorted `PLAN.steps` (each step has `block`), so the existing timeline, ICS and night logic keep working. Flat recipes are one implicit block and keep the old code path unchanged.

**Tech Stack:** Vanilla JS PWA (UMD modules, no build), node `assert` tests run with `node tests/<name>.test.js`.

**Spec:** `C:\Claude_Projects\Sourdough_Baker\docs\superpowers\specs\2026-12-01-parallel-blocks-design.md`

## Global Constraints

- No em dash in any text, code comment or string. English and Italian for every UI string (`i18n.js`).
- Vanilla JS, UMD wrapper like `staged.js`. Works in node (tests) and in the browser. Follow how `recipe.js` reaches `Calc` for cross-module access.
- Planner grid 15 minutes, existing quiet window and `richiedePresenza` semantics unchanged.
- Existing tests stay green: calc 12, import 20, recipe 11, planner 27, convert 26, flow 14, i18n 3, catalog 21, relay 9. staged 18 is updated (see Task 1). Test servers use a port other than 8765.
- Old saved staged recipes (`stages` plus flat `steps`) must still open: they are migrated on load.
- Bump `VERSION` in `C:\Claude_Projects\Sourdough_Baker\sw.js` (now `sourdough-v25`) and add `blocks.js` to `CORE` there and to `index.html` (before `staged.js`).
- Deviation from the spec: keep the `consumed` flag on a block. `needs` replaces it for ordering, but the total weight (starter refreshes are not counted, their output is an ingredient of the first dough) still needs it, and it cannot be derived.
- Commit after each task. Pushes to `main` are authorized at the end (Task 8). Delete scratch files.

## Review Focus

- Starting too close to now: a 2 day panettone planned for tomorrow. Expected: the target shifts later with a `target-spostato` notice, never a crash or a step in the past (Task 3).
- AI import with a cycle, an orphan block, two final blocks or a `needs` pointing nowhere. Expected: validation error with the block and step id, nothing saved (Task 1).
- A recipe saved before this change (stages and flat steps). Expected: opens, plans and cooks like before (Task 1, Task 5).
- A flat recipe (country loaf). Expected: plan output identical to today (Task 3).
- One block used by two later steps. Expected: it ends when the earliest of them starts (Task 3).

---

### Task 1: Block graph helpers, validation and migration

**Files:**
- Create: `C:\Claude_Projects\Sourdough_Baker\blocks.js`
- Modify: `C:\Claude_Projects\Sourdough_Baker\staged.js`, `C:\Claude_Projects\Sourdough_Baker\index.html`, `C:\Claude_Projects\Sourdough_Baker\sw.js`
- Test: `C:\Claude_Projects\Sourdough_Baker\tests\blocks.test.js` (new), `C:\Claude_Projects\Sourdough_Baker\tests\staged.test.js`

**Interfaces:**
- Produces, `blocks.js` (global `Blocks`):
  - `Blocks.finalId(blocks): string|null` the one block with no `needs`.
  - `Blocks.order(blocks): string[]` block ids, consumers before producers (final first). Throws nothing; returns `null` if there is a cycle.
  - `Blocks.stepIndex(blocks): { [stepId]: { block: string, i: number } }`.
  - `Blocks.feeders(blocks, stepId): string[]` ids of blocks whose `needs` target is that step.
  - `Blocks.dependentSteps(blocks, stepId): string[]` the step itself, the later steps of its block, and recursively the same for the step each of its block's `needs` points to.
- Produces, `staged.js`: `Staged.normalize(obj): object` returns a blocks-shaped copy: `{ ...obj, blocks: [...], finalBlock }`; if `obj.blocks` exists it is just copied. `Staged.validate(obj)` and `Staged.toRecipe(obj)` accept both shapes (they normalize first).
- Blocks shape: `blocks: [{ id, name, consumed?, ingredients, steps: [{ id, name, instructions, signal, minutes, temperatureFixed, photo, uses?, includes?, estimated? }], needs: [{ block, step }], readyWindow?: { maxHours } }]`, `finalBlock: id`. `needs` means "the result of this block is used by step `step` of block `block`". Step `uses` and `includes` refer to block ids as `uses`/`includes` refer to stage ids today.

- [ ] **Step 1: Write the failing tests** in `tests/blocks.test.js` using a fixture of four blocks: `starter` (2 steps) needs `{block:'first', step:'first-dough'}`; `first` (2 steps) needs `{block:'second', step:'second-dough'}`; `aroma` (1 step) needs `{block:'second', step:'second-dough'}`; `second` final (2 steps `second-dough`, `bake`). Assert: `Blocks.finalId` is `second`; `Blocks.order` puts `second` first and `starter` after `first`; `Blocks.feeders(blocks,'second-dough')` equals `['first','aroma']`; `Blocks.dependentSteps(blocks,'starter-2')` includes `starter-2`, `first-dough`, `first-dough`'s later steps, `second-dough`, `bake`; a cycle makes `Blocks.order` return `null`.
- [ ] **Step 2: Add migration and validation tests** in `tests/staged.test.js`: (a) the existing legacy `fixture()` (stages plus flat steps, `refresh` consumed with no includer) normalizes to three blocks where `refresh` has `needs` to the first step of the next block in array order (`first`), `first` has `needs` to `second-dough` (from `includes`), and `second` is final; (b) `normalize` of a blocks-shaped object is deep-equal to itself and idempotent; (c) `validate` error codes, each with the block or step id in `detail`: `staged-shape` (no blocks or a block without steps), `block-id` (bad or duplicate block id), `step-id` (bad or duplicate step id across the whole recipe, or starts with `rinfresco`), `step-ref` (a `uses` or `includes` that is not a block), `needs-ref` (a `needs` whose block or step does not exist), `needs-cycle`, `final-block` (zero or more than one block without `needs`), `minutes`, `ingredient`. Update the old tests that expected `stage-id`, `step-stage` and `include-order`: those codes disappear (renamed or dropped as listed).
- [ ] **Step 3: Run to confirm failure.** Run: `node tests/blocks.test.js; node tests/staged.test.js`. Expected: FAIL (module missing, new codes missing).
- [ ] **Step 4: Implement `blocks.js`** with the signatures above (plain iteration, no recursion limit issues for ten blocks).
- [ ] **Step 5: Implement `Staged.normalize`** in `staged.js`. Legacy rules: each stage becomes a block with `ingredients`, `consumed`, `includes` dropped from the block; its steps are the flat steps with `stage === id`, in order; a stage listed in a step's `includes` gets `needs: {block: that step's stage, step: that step's id}`; a `consumed` stage with no includer gets `needs` to the first step of the next block in array order; the block with no `needs` is `finalBlock`. Rewrite `validate` and `toRecipe` over the blocks shape (`rec.kind = 'staged'`, photo fallback `pane`, flat `rec.ingredients` skips consumed blocks, as today).
- [ ] **Step 6: Wire `blocks.js`** into `index.html` before `staged.js` and into `CORE` in `sw.js`.
- [ ] **Step 7: Run to confirm pass.** Run: `node tests/blocks.test.js; node tests/staged.test.js`. Expected: all ok, no FAIL.
- [ ] **Step 8: Commit.** `git add blocks.js staged.js index.html sw.js tests/blocks.test.js tests/staged.test.js && git commit -m "Blocks: graph helpers, validation, migration from stages"`

### Task 2: Recipe.fromStaged builds blocks

**Files:**
- Modify: `C:\Claude_Projects\Sourdough_Baker\recipe.js` (`fromStaged`, around lines 297-351)
- Test: `C:\Claude_Projects\Sourdough_Baker\tests\recipe.test.js`, `C:\Claude_Projects\Sourdough_Baker\tests\staged.test.js`

**Interfaces:**
- Consumes: `Staged.normalize`, blocks shape from Task 1.
- Produces: `Recipe.fromStaged(recipe, presetId, opts)` returns `{ steps, ingredients, blocks, feeds: {}, starterG: 0, scale, loafG }` where:
  - `steps` is the flat list over all blocks in `blocks` array order, each built step as today plus `block: <block id>`.
  - `blocks: [{ id, name, consumed, final: boolean, needs, readyWindow, steps: <the same built step objects>, items }]`, `items` is the card content of that block (included blocks as one `{name, g, included: true}` line each, taken from the `includes` of its steps, followed by its own ingredients), as `stages[].items` is today.
  - `stages` is removed.
  - Scaling, `{g:N}` placeholders, `roundUp` and totals are unchanged (`consumed` blocks are not counted).

- [ ] **Step 1: Update the failing tests** in `tests/staged.test.js` and `tests/recipe.test.js` that read `built.stages` to read `built.blocks`; add: every step has `block`; `blocks[i].steps` are the same objects as in `steps`; the card items of `second` start with an `included` line for `first` weighing the first block's scaled total; `final` is true only for the final block; an old-shape fixture gives the same totals as before.
- [ ] **Step 2: Run to confirm failure.** Run: `node tests/staged.test.js; node tests/recipe.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement** `fromStaged` over the normalized blocks shape (call `Staged.normalize` first).
- [ ] **Step 4: Run to confirm pass.** Run: `node tests/staged.test.js; node tests/recipe.test.js`. Expected: all ok.
- [ ] **Step 5: Commit.** `git commit -am "Recipe.fromStaged returns blocks with their own steps"`

### Task 3: Planner plans blocks in parallel

**Files:**
- Modify: `C:\Claude_Projects\Sourdough_Baker\planner.js`
- Test: `C:\Claude_Projects\Sourdough_Baker\tests\planner.test.js`

**Interfaces:**
- Consumes: `Blocks.order`, `Blocks.finalId` (reach `Blocks` the way `recipe.js` reaches `Calc`), built blocks from Task 2.
- Produces: `Planner.plan(opts)` and `Planner.earliest(opts)` accept `opts.blocks` (array as in Task 2 output: `id, final, needs, readyWindow, steps`). When `opts.blocks` has more than one block they use the block planner; otherwise `opts.steps` and the current code path, unchanged. Block result: same shape as today plus `block` on every step, steps sorted by `inizio` (ties by block array order, done steps by their `inizio`), and `blocks: [{ id, inizio, fine, stato }]` with `stato` one of `todo`, `doing`, `done`. `done` is the existing map `{ [stepId]: timestamp }`.

Algorithm (decisions, not code):
- Outer loop identical to today's `plan()`: try `req + off` for the same offsets, `exact` option stops at offset 0. For one global target `t`, plan blocks in `Blocks.order`: final block with `plan({steps, target: t, ..., exact: true, done: its done})`, every other block with `target` = the earliest planned `inizio` among the steps it feeds (its `needs` targets), `exact: true`, same `tempC`, `quiet`, `now`. Any block failing makes `t` fail and the loop tries the next offset.
- A block with every step done is output as `fatto` steps and does not constrain anything. A block's `done` entries are only those of its own step ids; so a late step in one block never replans an unrelated block.
- `readyWindow.maxHours`: plan the block with its last step's `minutes` (min, target, max) clamped to `maxHours * 60`.
- `avvisi`: same codes as today (`target-spostato`, `nessun-orario`, `passo-oltre-massimo`), the shift notice computed once for the global target.
- `earliest` with blocks: scan candidate ready times `T` from `start + (sum of the minimum durations along the longest chain)` upward on the 15 minute grid, up to `searchHours` (default 36) beyond; the first `T` for which the block planner with `exact: true` and `now: start` succeeds is the answer. Return `{ ...plan, startAt: <earliest step inizio>, delayed: startAt > start }`. (My call: this differs from the linear version, which pins the first step to `start`.)

- [ ] **Step 1: Write the failing tests** in `tests/planner.test.js` with the four block fixture of Task 1 (built-step shape: `id, nome, durata{min,target,max}, sensibileTemperatura, richiedePresenza?, foto`, plus `block`): (a) `plan({blocks, target, now, tempC:24, quiet})` is ok; for every `needs` the feeder block's last step `fine` equals the `inizio` of the step it feeds; (b) no step with presence required starts inside the quiet window when `quiet` is given; (c) `PLAN.steps` is sorted by `inizio` and every step carries `block`; (d) two feeders of one step (`first` and `aroma`) both end at that step's `inizio`; (e) marking `aroma` done leaves the `starter` and `first` times identical to the plan without that done entry; (f) with `now` one hour before the requested target for a 2 day recipe, the result is ok, `spostamentoMin > 0`, `avvisi` contains `target-spostato`, and no step has `inizio < now`; (g) a flat recipe: `plan({blocks: [one block]})` equals `plan({steps})` on `inizio`/`fine` of every step; (h) `earliest({blocks, start})` returns `ok` and every step `inizio >= start`.
- [ ] **Step 2: Run to confirm failure.** Run: `node tests/planner.test.js`. Expected: FAIL on the new tests only.
- [ ] **Step 3: Implement `planBlocks`** inside `planner.js` and the dispatch in `plan` and `earliest` per the decisions above. Do not change the linear code.
- [ ] **Step 4: Run to confirm pass.** Run: `node tests/planner.test.js`. Expected: 27 old tests and the new ones ok.
- [ ] **Step 5: Commit.** `git commit -am "Planner: plan blocks in parallel, each ending when the step that uses it starts"`

### Task 4: Flow helpers for parallel cooking

**Files:**
- Modify: `C:\Claude_Projects\Sourdough_Baker\flow.js`
- Test: `C:\Claude_Projects\Sourdough_Baker\tests\flow.test.js`

**Interfaces:**
- Consumes: `Blocks.stepIndex`, `Blocks.feeders`, `Blocks.dependentSteps`; `plan` as returned in Task 3.
- Produces:
  - `Flow.activeSteps(plan, blocks, done): step[]` the not done steps that can be acted on: all earlier steps of their block are done and every feeder of that step has its last step done. Sorted by `inizio`. For a flat plan (no `block` fields) it returns the first not done step only.
  - `Flow.setCurrent(blocks, done, stepId, now): { done, count }` returns a new done map with all earlier steps of the step's block marked done, and every block that feeds that step (transitively) marked fully done; `count` is the number of newly marked steps (for the existing confirm text).
  - `Flow.restart(blocks, done, stepId): done` returns a new done map without `Blocks.dependentSteps(blocks, stepId)`.

- [ ] **Step 1: Write the failing tests** in `tests/flow.test.js` with the same four block fixture and a hand built plan: `activeSteps` at the start returns the first step of `starter` and of `aroma` (and not `first-dough`); after `starter` is fully done and `first`'s earlier steps are done, `first-dough` becomes active only when `starter`'s last step is done; `second-dough` is not active until `first` and `aroma` are done; `setCurrent` on `second-dough` marks all of `starter`, `first`, `aroma` done and returns the count; `restart` on `starter-2` removes `starter-2`, `first-dough` and later, `second-dough` and later, and keeps `aroma`.
- [ ] **Step 2: Run to confirm failure.** Run: `node tests/flow.test.js`. Expected: FAIL on the new tests only.
- [ ] **Step 3: Implement** the three functions in `flow.js`.
- [ ] **Step 4: Run to confirm pass.** Run: `node tests/flow.test.js`. Expected: 14 old and new ok.
- [ ] **Step 5: Commit.** `git commit -am "Flow: active steps per block, set current and restart across blocks"`

### Task 5: The panettone as blocks, AI prompt and import

**Files:**
- Modify: `C:\Claude_Projects\Sourdough_Baker\catalog.js` (the `PANETTONE` object), `C:\Claude_Projects\Sourdough_Baker\staged.js` (`PROMPT`), `C:\Claude_Projects\Sourdough_Baker\app.js` (around line 1020: `Array.isArray(obj.stages)`)
- Test: `C:\Claude_Projects\Sourdough_Baker\tests\catalog.test.js`, `C:\Claude_Projects\Sourdough_Baker\tests\staged.test.js`

**Interfaces:**
- Consumes: Task 1 shape.
- Produces: `Catalog` panettone in blocks shape: blocks `starter-liquid` (consumed, needs `starter-solid`/its step), `starter-solid` (consumed, needs `first`/`first-dough`), `aroma` (needs `second`/`second-dough`), `first` (needs `second`/`second-dough`), `second` (final, steps `second-dough, divide, shape, oven, bake, cool`). All step ids, texts, durations and ingredient weights unchanged from today. `Staged.promptFor(lang)` describes `blocks`, `needs` and `finalBlock` (EN and IT), keeps accepting nothing else in the prompt. App import accepts an object with `blocks` or the legacy `stages`.

- [ ] **Step 1: Write the failing tests:** catalog test asserts the panettone has `blocks`, validates ok, `Blocks.finalId` is `second`, and its flat total weight and step count equal the values asserted today; staged test asserts the prompt text mentions `blocks` and `needs` in both languages and does not mention `stages`.
- [ ] **Step 2: Run to confirm failure.** Run: `node tests/catalog.test.js; node tests/staged.test.js`. Expected: FAIL.
- [ ] **Step 3: Rewrite the `PANETTONE` data** in blocks shape by moving each step into its block; update `PROMPT` (both languages, no em dash) and the app import check.
- [ ] **Step 4: Run to confirm pass.** Run: `node tests/catalog.test.js; node tests/staged.test.js`. Expected: all ok.
- [ ] **Step 5: Commit.** `git commit -am "Panettone and the AI prompt use blocks"`

### Task 6: App plumbing and the recipe card

**Files:**
- Modify: `C:\Claude_Projects\Sourdough_Baker\app.js` (`build` near line 56, `compute` 187, `activeStep` 197, `markDone`/`unmarkDone`/`setCurrent` 212-244, `earliestNow` 550, `appendDough` 493), `C:\Claude_Projects\Sourdough_Baker\i18n.js`
- Test: `C:\Claude_Projects\Sourdough_Baker\tests\i18n.test.js` (existing key parity test), browser check

**Interfaces:**
- Consumes: Task 2 (`BUILT.blocks`), Task 3 (`opts.blocks`), Task 4 (`Flow.*`).
- Produces: in `app.js`, `compute` and `earliestNow` pass `blocks: BUILT.blocks` when the recipe is staged (flat recipes unchanged); `activeSteps()` returns `Flow.activeSteps(PLAN, BUILT.blocks, S.done)` (for flat plans it is the single first not done step); `activeStep()` stays and returns the earliest of them; `setCurrent` and `unmarkDone` use `Flow.setCurrent` and `Flow.restart` for staged recipes and the current code for flat ones. The card (`appendDough`) draws one card per block from `b.blocks`: title, the block's `items`, step count, and a line "Used in: <step name> of <block name>" built from `needs`, state chip todo/doing/done once a plan is running. i18n keys (EN and IT, same keys in both): `blk.usedIn`, `blk.steps`, `blk.todo`, `blk.doing`, `blk.done`.

- [ ] **Step 1: Add the i18n keys** in both languages and run `node tests/i18n.test.js`. Expected: ok.
- [ ] **Step 2: Implement the plumbing** and the card as above. `BUILT.stages` is gone, use `BUILT.blocks` everywhere it was read (`renderCard`, `renderIngredients` around line 900).
- [ ] **Step 3: Headless browser check** on a port other than 8765: load the panettone from the suggestions, open the card, confirm five block cards with ingredients, a "Used in" line on the starters, aroma and first dough, and no console errors. Delete the scratch script afterwards.
- [ ] **Step 4: Run all tests.** Run: `for f in tests/*.test.js; do node $f || exit 1; done`. Expected: no FAIL.
- [ ] **Step 5: Commit.** `git commit -am "App: blocks in the plan inputs, active steps per block, block cards"`

### Task 7: Now, Plan and Confirm for parallel blocks

**Files:**
- Modify: `C:\Claude_Projects\Sourdough_Baker\app.js` (`renderConfirm` 628, `renderNow` 754, `nowButtons` 746, `stepItem` 851), `C:\Claude_Projects\Sourdough_Baker\styles.css`, `C:\Claude_Projects\Sourdough_Baker\index.html`, `C:\Claude_Projects\Sourdough_Baker\i18n.js`

**Interfaces:**
- Consumes: `activeSteps()` (Task 6), `PLAN.blocks`.
- Produces (behaviour):
  - Confirm: below the ready time, a lane view with one row per block (name, start to end, bar on a time axis, night shaded when the night window is on). Warnings stay per notice as today; the `target-spostato` notice stays global.
  - Now: with more than one active step, the screen lists the active steps, one card per block, sorted by due time (card: block name, step name, time or "due", Done button); the next step to come (earliest not active, not done) is shown below as preview; blocks fully done are collapsed into one line. With one active step it behaves exactly as today (swipeable carousel). The Done button of a card calls `markDone(step.id)`.
  - Plan timeline: each step shows its block name as a small tag when the recipe has blocks.
  - i18n keys (EN and IT): `now.parallel`, `now.next`, `now.blocksDone`, `cf.lanes`.

- [ ] **Step 1: Add the i18n keys**, run `node tests/i18n.test.js`. Expected: ok.
- [ ] **Step 2: Implement** the three views as above, reusing the existing three looks and fonts, no new photos.
- [ ] **Step 3: Headless browser walk-through** (port not 8765) of the panettone: pick it, choose a ready time, Confirm shows five lanes, start; Now shows the active starter and aroma cards in parallel; mark the aroma step done and confirm the starter card is unchanged; mark starter steps done until `first-dough` becomes active; check no step is in the quiet window when "avoid night" is on. Save screenshots to a scratch folder and delete it afterwards. Also run a flat recipe (country loaf) through Confirm and Now and confirm nothing changed.
- [ ] **Step 4: Run all tests.** Run: `for f in tests/*.test.js; do node $f || exit 1; done`. Expected: no FAIL.
- [ ] **Step 5: Commit.** `git commit -am "Now, Plan and Confirm show blocks in parallel"`

### Task 8: Docs, version, review, push

**Files:**
- Modify: `C:\Claude_Projects\Sourdough_Baker\README.md`, `C:\Claude_Projects\Sourdough_Baker\sw.js`

- [ ] **Step 1:** Add `node tests/blocks.test.js` and `node tests/staged.test.js` to the Tests list in `README.md`, and a short "Recipes in blocks" paragraph (what a block is, `needs`, parallel planning).
- [ ] **Step 2:** Bump `VERSION` in `sw.js` to `sourdough-v26`.
- [ ] **Step 3:** Run all tests: `for f in tests/*.test.js; do node $f || exit 1; done`. Expected: no FAIL, counts as in Global Constraints plus the new ones.
- [ ] **Step 4:** Dispatch one fresh read-only reviewer on the whole diff (`git diff 35e0dab..HEAD`) with the spec and this plan; fix real problems found.
- [ ] **Step 5:** Commit and push: `git push origin main` (authorized by Andrea for this project).
- [ ] **Step 6:** Update the memory file `C:\Users\aloeandr\.claude\projects\c--Claude-Projects-Cookidoo-Digital\memory\sourdough-baker-project.md` with the new state (blocks, planner, version).
