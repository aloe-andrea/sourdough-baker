# Blocks as micro recipes with parallel planning: design

Date: 2026-12-01. Status: draft for Andrea's approval.

## Intent

The panettone does not work today because its stages are only ingredient containers. Steps are one flat list with a `stage` tag, the planner chains them in a single line, and the only links between stages are `includes` and `consumed`. Andrea wants each block (starter, aroma, first dough, second dough, bake) to be a micro recipe: its own ingredients, its own steps, its own state, and its own deadline, with blocks running in parallel (for example the aroma and a starter refresh while the first dough rises). Applies to built-in and imported recipes.

## Goals

- A block holds its ingredients and its steps, and says which step of which other block uses its result (`needs`).
- Planning runs backwards per block, in parallel, outside the night window.
- Recipe card: one card per block with ingredients, steps and state (todo, doing, done).
- Cook ("Now"): one active step per block, the next due step in front, blocks done are collapsed.
- Rescheduling after "Done" or a delay moves only the blocks that depend on it.
- The built-in panettone is converted to the new shape. The AI import route produces it.

## Non-goals

- A global optimal scheduler (a full graph solver on the 15 minute grid).
- Detecting blocks from a plain link or pasted text without AI.
- Changing flat recipes (country loaf, pizza, focaccia): they keep working as one block.

## Anti-goals

- A satellite block silently ending after the step that needs it.
- Losing saved staged recipes: old data must still open.

## Approaches considered

- A. Main chain plus satellite blocks (chosen). The final block is planned like today; every other block is planned backwards to end when its consumer step starts. Reuses `plan()`, the quiet window and the slack logic. Trade-off: satellites follow the main chain and do not optimise it.
- B. Full graph scheduler. Optimal, but rewrites the grid DP and the node budget. Too much risk for the gain.
- C. Structure and card only, steps still in sequence. Rejected: Andrea wants parallel.

## Data model

A staged recipe becomes `blocks`:

```
blocks: [ { id, name:{en,it}, ingredients:[...],
            steps:[ { id, name, instructions, signal, minutes:{min,target,max},
                      temperatureFixed, photo, uses:[ingredient refs] } ],
            needs: [ { block: <id>, step: <stepId> } ],   // this block's result is used by that step
            readyWindow: { maxHoursBefore: N }            // optional, for starters
        } ],
  finalBlock: <id>
```

- `needs` replaces `includes` (the consumer step also shows the included weight) and `consumed` (a block used up before the main doughs is just a block with a `needs`).
- `validate()` checks: unique ids, every `needs` target exists, no cycles, exactly one final block, every non-final block is needed by someone. Old `stages` plus flat `steps` are migrated on load (each stage becomes a block, steps grouped by `stage`, `includes` becomes `needs` on the first step of the including stage).

## Planner

- Plan the final block with the current `plan()` against the requested ready time.
- Walk the dependency graph backwards. Each satellite block is planned with `plan()` using as target the planned start of its consumer step (minus an optional gap), same quiet window and temperature. `readyWindow` limits how long before the consumer a starter may be ready.
- If a satellite cannot fit (night, minimum durations), shift the global target with the existing search and report `target-spostato` with the block id. Same warning mechanism as today.
- Output: the existing step list plus `block` on each step, steps sorted by start time, plus a per-block summary (start, end, state).
- `earliest()` ("if I start now"): the earliest start is the earliest first step across all blocks that have no prerequisite; computed by planning each block forward from now and taking the latest satisfied chain.
- Done tracking: `done[stepId]` per block; the finished steps of a block pin that block only. A late step moves its dependents, not unrelated blocks.

## UI

- Card: one card per block (name, ingredients, step count, "serves step X of block Y", state).
- Confirm: lanes per block on a time axis, night shaded, warnings per block.
- Cook "Now": list of active steps (one per active block), sorted by due time; next due step highlighted; done blocks collapsed. The swipeable Now stays for the focus on one step.
- i18n: new keys in EN and IT. Sketches were agreed in the 2026-12-01 session.

## AI import

The prompt asks for `blocks` with `needs` (EN and IT). `Staged.validate` returns error codes with block and step ids shown through the existing message path. A link or text without blocks stays flat.

## Constraints

Vanilla JS PWA, EN/IT, no em dash in text, tests must stay green (calc 12, import 20, recipe 11, planner 27, convert 26, flow 14, i18n 3, catalog 21, staged 18, relay 9) plus new tests for: needs validation and cycles, migration of old staged data, satellite planning (ends before consumer, respects night, shifts target), done in one block moves only dependents, Cook list with parallel steps. Bump `sw.js` version. Test servers on a port other than 8765.

## Left to the builder

Exact data field names beyond the above, the lane drawing details, how to split the existing panettone steps into blocks (use the current ids), the gap between a satellite end and its consumer, and the visual style (reuse the three looks).
