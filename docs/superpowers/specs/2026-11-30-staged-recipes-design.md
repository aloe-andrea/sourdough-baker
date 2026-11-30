# Recipes in stages (panettone and others): design

Date: 2026-11-30. Owner: Andrea. Size: a project (new recipe model, one new built-in recipe, small changes to the recipe card and the Ingredients tab).

## Intent

Andrea wants to bake a classic sourdough panettone with the app: two doughs (the second contains the first), a starter that is prepared in its own steps, an aroma made a day before, fixed-temperature rises (26 to 28 degrees, not the kitchen temperature), baking to a core temperature, and 12 hours hanging upside down. Today a recipe is one dough with one ingredient list and a fixed set of phases, so none of this can be expressed. He also wants the same model to work for other recipes made of stages later, so the panettone must not be a special case.

Source recipe: https://www.mulinopadano.it/blog/ricette/ricetta-panettone-classico-a-lievitazione-naturale/ (written for 20 panettoni of 1 kg, divided by 10 for two). Starter method: https://www.trattoriadamartina.com/2023/01/panettone-ezio-marinato-classico/ (Ezio Marinato). The recipe is rewritten in the app's own words; the numbers are facts.

## Goals

- A recipe can have stages, each with its own ingredients and its own steps. The panettone is the first one, shipped as a suggested recipe.
- Stages show up where they help: ingredients grouped by stage on the recipe card and the Ingredients tab, and each step shows only the ingredients it uses.
- The plan (Confirm, Now, Plan, calendar export, night check, set-current-step) works on staged recipes with no change to `planner.js`.
- Steps can be fixed-temperature (not stretched or shrunk by the house temperature).
- Another staged recipe can be added by writing data, or by pasting a JSON answer from an AI in the existing AI route.
- All current single-dough recipes keep working unchanged.

## Non-goals

- No automatic reading of staged recipes from a link or pasted text (the text parser stays single-dough). Later.
- No editing of a staged recipe in the review screen (it stays read-only; "Edit ingredients and steps" is hidden for them).
- No yeast or starter conversion for staged recipes (the leaven question is skipped for them).
- Creating a starter from scratch is a separate project that will use this model.

## Approaches considered

- **A. Staged recipe model (chosen by Andrea, 2026-11-30).** Explicit steps and stage ingredients as data; the existing flat-chain planner unchanged.
- B. Teach the text parser to read any multi-stage recipe. Too fragile for now.
- C. Hard-code the panettone. Quick, not reusable.

## Data model

A staged recipe is a saved recipe with `stages`:

```
{ id, name, kind: 'staged', savedAt,
  stages: [ { id, name: {en,it}, ingredients: [ { name: {en,it}, g, type } | { name, qty: {en,it} } ] } ],
  steps:  [ { id, stage, name: {en,it}, instructions: {en,it}, signal: {en,it},
              minutes: { min, target, max }, temperatureFixed: bool, photo: <existing step photo key>,
              uses: [ stageId ... ], includes: [ stageId ... ], note: {en,it}? } ],
  ingredients: [ ... flat list for compatibility, built at save time ] }
```

- `type` is one of flour, water, starter, yeast, salt, other. `g` is in grams for the base size (two panettoni). An ingredient with `qty` instead of `g` is a non-weighed item ("1 orange zest") and is never scaled.
- `uses` lists the stages whose ingredients the step shows ("you need"). `includes` lists stages added as a whole, shown as one line with their weight (the second dough includes the first dough).
- Stage ingredients are the additions of that stage. The weight of an included stage is the sum of its own ingredients (and of what it includes).
- `temperatureFixed: true` maps to `sensibileTemperatura: false` in the planner step.
- `minutes` are durations until the next step, as in the existing steps (a step is the moment you act, its duration is the wait that follows).
- Compatibility: `recipe.ingredients` (flat, each ingredient once, no included stages counted twice) is filled at save time so code that reads it (totals, size chips) keeps working.

## Scaling

`Recipe.fromStaged(recipe, presetId, { loafG })` returns the same shape as `fromImported` (`steps`, `ingredients`, `feeds: []`, `starterG: 0`, `scale`, `loafG`) plus `stages: [{ id, name, ingredients (scaled) }]`. The factor is `loafG / total weight`, with the total counting every stage once. Grams are rounded to whole grams (to 1 g under 100 g, like the existing app). `qty` items are not scaled. The preset parameter is ignored (the feeds are part of the recipe), and the starter-feed choice in Personalizza is hidden for staged recipes.

## UI changes

- Recipe card and Ingredients tab: ingredients grouped under stage headings, one card per stage; included stages shown as one line.
- "Edit ingredients and steps" hidden for staged recipes; the leaven question and switch are skipped.
- Now, Plan, calendar: unchanged (the stage name may be shown as a small label on the step slide; builder's call).
- Personalizza: "How much bread" works (scale); feeds and the kitchen choice stay but the kitchen choice only affects the steps that are not fixed-temperature.
- AI route: the prompt and `RecipeImport.fromJson` accept a staged recipe (an object with `stages` and `steps`) and validate it with `Staged.validate`; errors are shown with the existing message mechanism.

## Panettone, as shipped (two panettoni of 1 kg, base size)

Stages and weights (from the Mulino Padano recipe divided by 10; the starter routine from Ezio Marinato):

- **Aroma:** honey 40 g, zest of 1 organic orange, zest of 1 organic lemon, 1 vanilla pod (the last three as `qty`).
- **Starter:** liquid starter 30 g, flour 30 g, water 30 g (refresh 1:1:1, 100% hydration); then 80 g of the refreshed starter plus 40 g flour make 120 g of solid starter (refresh 1:0.5).
- **First dough:** flour 500, water 250, solid starter 120, sugar 100, egg yolks 100, butter 150.
- **Second dough:** includes the first dough; flour 120, salt 8, egg yolks 120, sugar 150, aroma (whole, 40 g), butter 200, water up to 100 (added gradually, shown as `qty` "up to 100 g"), raisins 180, candied orange 180, candied citron 90.

Steps (duration until the next step, in minutes, min / target / max; F = fixed temperature):

1. Prepare the aroma (honey, zests, vanilla), refrigerate: 1320 / 1440 / 1800, F.
2. Refresh the starter 1:1:1: 180 / 195 / 210 (house temperature).
3. Make the starter solid (1:0.5): 180 / 210 / 240, estimated (the source gives only the volume target of 2.3 times), house temperature.
4. First dough, then rise at 26 to 28 degrees until about 1.5 times the volume: 660 / 720 / 780, F.
5. Second dough (35 to 40 minutes of mixing), then rest 1.5 hours: 125 / 130 / 150, F.
6. Divide into two pieces of 1.1 kg, round, rest 20 minutes: 15 / 20 / 30, F.
7. Shape again into the paper moulds, final rise at 26 to 28 degrees until 1 to 2 cm below the rim: 300 / 330 / 360, F.
8. Heat the oven to 165 degrees: 30 / 40 / 45, F.
9. Cut a cross, add a knob of butter, bake 50 minutes at 165 degrees until the core is 94 degrees: 45 / 50 / 55, F.
10. Pierce the base with a skewer and hang upside down to cool for 12 hours; then it can be wrapped: 720 / 720 / 780, F (this is the last step, the end is "ready").

Each step has its own instructions and its success signal (for example the first dough: about 1.5 times the volume, not touching the cover; the bake: core 94 degrees).

## Constraints

- Vanilla JS, UMD modules, no build step. New code in `C:\Claude_Projects\Sourdough_Baker\recipe.js` (`fromStaged`) and a small new module `C:\Claude_Projects\Sourdough_Baker\staged.js` (`Staged.validate(obj)` and `Staged.toRecipe`), data in `C:\Claude_Projects\Sourdough_Baker\catalog.js`. Add the new file to `index.html` and `sw.js`, bump the cache version.
- `planner.js`, `convert.js`, `calc.js` unchanged. Tests: a new `tests\staged.test.js`, additions to `tests\catalog.test.js`, and a headless walk-through.
- English and Italian for every string, same keys in both dictionaries; no em dash anywhere.
- Public repo: no personal data. The recipe text is written in the app's own words.

## What is left to the builder

Exact step texts (English and Italian), the visual treatment of stage headings, the validation messages, and the exact shape of the AI prompt addition.

## Test plan

- `Staged.validate`: valid recipe passes; missing stage, unknown stage in `uses`, negative minutes, min greater than max, step with no id, each rejected with a clear code.
- `Recipe.fromStaged`: base size gives the listed weights; a loaf size of half scales every weighed item and no `qty`; included stage shows its weight once; flat `ingredients` counts each item once; `starterG` is 0 and `feeds` empty; fixed-temperature steps have `sensibileTemperatura: false`.
- Planner: the panettone chain plans backwards from a target (ready on a given day), and "start now" gives a first step now; a plan with night steps reports them; set-current-step works.
- Catalog: the panettone appears in the suggested list in both languages and loads as a staged recipe.
- Headless: pick the panettone, see ingredients grouped by stage, start now, swipe the steps, set a later step as current, ingredients tab grouped, no leaven question, no feeds choice.

## Builder-check answers (my calls, settled before planning)

1. **Planner.** One small change is allowed in `C:\Claude_Projects\Sourdough_Baker\planner.js`: the step it rebuilds also copies `stage` (stage id) from the input step. Everything else stays. The ingredients a step shows are flattened into `grammi`-shaped items: a weighed item is `{ name, g }`; a `qty` item is `{ name, text }` (shown as its text, never scaled); an included stage is `{ name, g, included: true }` (its total weight, shown as one line). `gramsText` and `needList` in `app.js` show `text` when present, else the grams.
2. **Saving.** The whole staged object (bilingual) is saved under `cat-<id>` and the language is applied at render time. It counts toward the cap of 5 recipes. A staged recipe is a few kilobytes, no storage risk. Anything without `kind: 'staged'` keeps the old path. The service worker is network first for app files, so a cached older build is replaced on the next online load. `Staged.toRecipe` returns the stored shape: the validated input plus the flat `ingredients` list.
3. **Weights and sizes.** The total weight counts every weighed item of every stage once (the aroma stage included; the starter stage is marked `consumed: true` and not counted; included stages are not counted twice). For the panettone the base total is about 2.4 kg. The size chips show the dough weight, as today. Step texts may contain `{g:N}` placeholders (N grams at base size), replaced by the scaled, rounded weight (for example `{g:1100}`), so texts stay right at other sizes.
4. **Starter amounts at other sizes.** Starter stage amounts scale with the same factor and are rounded individually; ingredients flagged `roundUp: true` (the liquid refresh) round up so the refreshed starter is never less than what the next step needs. Small inconsistencies of 1 g are accepted.
5. **Hints.** The dough-temperature (water) hint is hidden for staged recipes. The feeds choice stays hidden because `starterG` is 0 (intended); `S.preset` is kept in state and ignored. The kitchen choice still works, for the steps that are not fixed.
6. **Leaven.** `build()` and `origKind` check `r.kind === 'staged'` first: no conversion, no leaven question or switch.
7. **Step ids.** Unique within the recipe, lowercase letters, digits and hyphens, and not starting with `rinfresco` (that prefix means a feed in the existing code). `Staged.validate` rejects duplicates. Panettone ids: `aroma`, `starter-liquid`, `starter-solid`, `first-dough`, `second-dough`, `divide`, `shape`, `oven`, `bake`, `cool`.
8. **Calendar.** Unchanged: one event per step and a "ready" event at the plan target. For the panettone that is the end of the 12 hours hanging, meaning it can be wrapped.
9. **AI route.** A staged answer has exactly the shape in "Data model". Allowed photo keys: `starter, impasto, pieghe, bulk, forma, frigo, forno, cottura, pane`; an unknown key falls back to `pane`. Errors carry a code and the stage or step id and are shown with the existing message mechanism. `uses` may refer to later stages; `includes` must refer to earlier stages; any unknown reference is an error.
10. **Photos.** Aroma uses `frigo`, hanging upside down uses `pane`, the starter steps use `starter`, the doughs use `impasto`, shaping `forma`, the oven steps `forno` and `cottura`.
