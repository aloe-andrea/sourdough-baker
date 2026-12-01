# Sourdough, planned backwards

A personal web app that plans a sourdough bake backwards from the time you want your bread, or forwards from "if I start the first feed now". It keeps every step out of your rest hours (default 23:00 to 07:00), scales the timings with your house temperature, and re-plans live when a step runs late.

## What it does

- **Backwards plan.** Pick when the bread should be on the table. The app works out each feed, mix, fold, shaping, chill and bake, with an "earliest" and a "latest by" time for every step, all on :00, :15, :30 or :45.
- **If I start now.** Tells you when the bread is ready if you feed the starter now, or the best moment to start when starting now cannot avoid a night step.
- **Your recipe.** Load it once: paste the text, or use your own AI (Claude, ChatGPT) to read a link, screenshot or photo and paste its short answer. The app checks it with you, then works out the grams for the loaf size you want, the feeds backwards from the starter the dough needs, and the water temperature. Next time it asks whether to continue with the same recipe.
- **Live re-plan.** "Done now" on a step moves the following steps; if the delay makes the plan impossible it says so instead of inventing one.
- **Calendar.** Exports every step with alarms (10 minutes before and on time) as an `.ics` file.
- **Welcome and questions.** A welcome on the first launch, then "what do you want to bake today?" with your last recipe, a few suggested recipes, or a link or text to paste. After the recipe, it asks which leaven you use.
- **Any step can be the current one.** Swipe sideways on Now to preview the other steps, and set one as the current step; the steps before it count as done.
- **Recipes in blocks.** A recipe can be made of blocks (micro recipes), each with its own ingredients and steps, for example the built-in classic panettone: starter, aroma, first dough, second dough. A block says which step of another block uses its result (`needs`), and blocks run in parallel: each one is planned backwards so it is ready when that step starts. Confirm shows one lane per block, Now shows one active step per block, the recipe card one card per block. Blocks can come from an AI answer in the JSON format described in `staged.js`; recipes saved with the older stages format are converted when they open.
- **Four steps.** Recipe, When, Confirm, Cook. A running plan opens straight on the current step, with Now, Plan and Ingredients as tabs.
- **Night hours.** The plan is made first; if some steps fall between 23:00 and 07:00 the Confirm screen says so, lists them, and lets you start anyway or replan without night steps.
- **Starter or yeast, both ways.** A yeast recipe can run on your starter and a starter recipe on fresh yeast, with a switch on the recipe card.
- **English and Italian**, switchable from the menu.
- **Three looks.** Mustard to prepare, burgundy to cook, cream to read and adjust, with a photo card on each main screen.
- **Offline.** A service worker caches the app and all photos (needs `https://` or `localhost`).

## Run it

Open `index.html`, or serve the folder:

```
python -m http.server 8080
```

`serve.bat` does the same on your local network, so you can open the app from your phone on the same Wi-Fi.

## Tests

```
node tests/planner.test.js
node tests/calc.test.js
node tests/import.test.js
node tests/recipe.test.js
node tests/convert.test.js
node tests/flow.test.js
node tests/i18n.test.js
node tests/catalog.test.js
node tests/staged.test.js
node tests/relay.test.mjs
```

The planner is plain JavaScript with no dependencies. It finds plans with dynamic programming on a 15 minute grid, so the "earliest" answer is the real earliest.

## Files

| File | Purpose |
|---|---|
| `planner.js` | Planning engine: backwards plan, flexibility windows, "if I start now" |
| `recipe.js` | Feed presets, standard steps, and turning an imported recipe into steps with grams |
| `recipeimport.js` | Reads pasted text or the AI's JSON, assembles the steps |
| `calc.js` | Grams, scaling, feeds worked backwards, water temperature |
| `ics.js` | Calendar export |
| `convert.js` | Yeast to starter and starter to yeast conversion |
| `flow.js` | Which screen opens, old saved screens, the night check |
| `blocks.js` | Blocks of a recipe: order, feeders, what to redo |
| `staged.js` | Recipes in blocks: checking, converting from the older stages, the AI prompt |
| `catalog.js` | Suggested recipes, including the panettone |
| `i18n.js` | Texts, English and Italian |
| `app.js`, `index.html`, `styles.css` | Interface |
| `assets/img/`, `assets/fonts/` | Photos and fonts (Bricolage Grotesque, DM Sans, both open licence) |
| `sw.js`, `manifest.webmanifest` | Offline and install |
| `reference/` | Original images the app photos were cut from |

## Photos

The photos were generated with Gemini for personal use. See `CREDITS.md`.

## Recipe link relay

Browsers cannot read other recipe sites (CORS), so pasted links go through a small Cloudflare Worker, `worker/relay.mjs`. It returns the schema.org recipe data of the page, or the page text, and stores nothing.

Setup: Cloudflare dashboard, Workers & Pages, Create application, Hello World, Deploy, Edit code, paste `worker/relay.mjs`, Deploy. Put the `*.workers.dev` address in `config.js` (`window.SOURDOUGH_RELAY`). Only the GitHub Pages site and localhost may call it (`ALLOWED_ORIGINS` in the worker). If `config.js` has an empty address, the app asks for pasted page text instead.

## Recipes with commercial yeast

A recipe that uses yeast and no starter is converted to sourdough when it is built (`convert.js`): starter at 20% of the flour weight at 100% hydration, with half of its weight taken out of the flour and half out of the water, and the written bulk and final-proof times multiplied by 3 (by 4 for rich doughs with butter, eggs or sugar). Feeds are then planned as for any starter recipe. The ingredients screen explains what changed and has a switch to go back to the original recipe. The saved recipe is never modified.
