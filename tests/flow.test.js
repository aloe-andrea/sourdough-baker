'use strict';
const assert = require('assert');
let Flow;
let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok   ' + name); }
  catch (e) { console.error('FAIL ' + name + '\n' + e.stack); process.exitCode = 1; }
}
try { Flow = require('../flow.js'); } catch (e) { console.error('FAIL load flow.js: ' + e.message); process.exit(1); }

const at = (h, m) => new Date(2026, 10, 24, h, m).getTime();
const Q = { start: '23:00', end: '07:00' };
const recipes = [{ id: 'r1' }];
const step = (h, m, extra) => Object.assign({ nome: { en: 'Step', it: 'Passo' }, inizio: at(h, m), fatto: false }, extra || {});

test('isNight: 23:00 is night, 22:59 is not, 06:59 is night, 07:00 is not', () => {
  assert.strictEqual(Flow.isNight(at(23, 0), Q), true);
  assert.strictEqual(Flow.isNight(at(22, 59), Q), false);
  assert.strictEqual(Flow.isNight(at(6, 59), Q), true);
  assert.strictEqual(Flow.isNight(at(7, 0), Q), false);
  assert.strictEqual(Flow.isNight(at(0, 0), Q), true);
});
test('isNight: null quiet is never night, and a window that does not wrap works', () => {
  assert.strictEqual(Flow.isNight(at(3, 0), null), false);
  const day = { start: '13:00', end: '15:00' };
  assert.strictEqual(Flow.isNight(at(14, 0), day), true);
  assert.strictEqual(Flow.isNight(at(15, 0), day), false);
});
test('startView: the very first launch (nothing saved, never welcomed) opens welcome', () => {
  assert.strictEqual(Flow.startView({ recipes: [], recipeId: null }, false), 'welcome');
  assert.strictEqual(Flow.startView({ welcomed: true, recipes: [], recipeId: null }, false), 'import');
  assert.strictEqual(Flow.startView({ welcomed: false, recipes, recipeId: 'r1' }, false), 'import');
});
test('startView: started and plan ok opens now', () => {
  assert.strictEqual(Flow.startView({ started: true, recipes, recipeId: 'r1' }, true), 'now');
});
test('startView: started but plan not ok opens import', () => {
  assert.strictEqual(Flow.startView({ started: true, recipes, recipeId: 'r1' }, false), 'import');
});
test('startView: not started with a saved recipe still opens import, where the last recipe is offered', () => {
  assert.strictEqual(Flow.startView({ started: false, recipes, recipeId: 'r1' }, true), 'import');
});
test('startView: no recipe, or recipeId pointing nowhere, opens import', () => {
  assert.strictEqual(Flow.startView({ welcomed: true, started: true, recipes: [], recipeId: null }, true), 'import');
  assert.strictEqual(Flow.startView({ welcomed: true, started: false, recipes, recipeId: 'zzz' }, true), 'import');
});
test('migrateView: new view names pass through', () => {
  ['import', 'card', 'review', 'recipes', 'home', 'advanced', 'confirm', 'ai', 'welcome', 'suggest', 'leaven'].forEach(v => assert.strictEqual(Flow.migrateView(v, { recipes, recipeId: 'r1' }, false), v));
});
test('migrateView: now, plan, ingredients need a started plan, otherwise home', () => {
  const on = { started: true, recipes, recipeId: 'r1' }, off = { started: false, recipes, recipeId: 'r1' };
  ['now', 'plan', 'ingredients'].forEach(v => {
    assert.strictEqual(Flow.migrateView(v, on, true), v);
    assert.strictEqual(Flow.migrateView(v, off, true), 'home');
    assert.strictEqual(Flow.migrateView(v, on, false), 'home');
  });
});
test('migrateView: intro, again, unknown and undefined map to home or import by recipe presence', () => {
  ['intro', 'again', 'bogus', undefined, null, ''].forEach(v => {
    assert.strictEqual(Flow.migrateView(v, { recipes, recipeId: 'r1' }, false), 'home');
    assert.strictEqual(Flow.migrateView(v, { recipes: [], recipeId: null }, false), 'import');
  });
});
test('nightSteps: only steps in the window, skipping done ones, in order', () => {
  const plan = { steps: [step(21, 30), step(23, 0), step(1, 30), step(2, 0, { fatto: true }), step(6, 59), step(7, 0)] };
  const n = Flow.nightSteps(plan, Q);
  assert.deepStrictEqual(n.map(x => x.at), [at(23, 0), at(1, 30), at(6, 59)]);
  assert.deepStrictEqual(n[0].name, { en: 'Step', it: 'Passo' });
});
test('nightSteps: none in the window returns an empty list', () => {
  assert.deepStrictEqual(Flow.nightSteps({ steps: [step(8, 0), step(14, 0), step(22, 59)] }, Q), []);
  assert.deepStrictEqual(Flow.nightSteps({ steps: [] }, Q), []);
});
test('summary: first step not done, ready time, notices and night steps', () => {
  const plan = { target: at(19, 0), avvisi: [{ codice: 'target-spostato' }], steps: [step(21, 30, { fatto: true }), step(22, 45, { nome: { en: 'Feed 1:2', it: 'Rinfresco 1:2' } }), step(1, 30)] };
  const s = Flow.summary(plan, { quiet: Q });
  assert.strictEqual(s.firstAt, at(22, 45));
  assert.deepStrictEqual(s.firstName, { en: 'Feed 1:2', it: 'Rinfresco 1:2' });
  assert.strictEqual(s.readyAt, at(19, 0));
  assert.deepStrictEqual(s.notices, [{ codice: 'target-spostato' }]);
  assert.strictEqual(s.nightSteps.length, 1);
});
test('summary: a plan that is not ok gives nulls and no crash', () => {
  const s = Flow.summary({ ok: false, steps: [], avvisi: [] }, { quiet: Q });
  assert.strictEqual(s.firstAt, null);
  assert.strictEqual(s.readyAt, null);
  assert.deepStrictEqual(s.nightSteps, []);
});
// ---------- blocks cooked in parallel ----------
const mkStep = (id, block, h) => ({ id: id, block: block, inizio: at(h, 0), fatto: false });
const BLK = [
  { id: 'starter', needs: [{ block: 'first', step: 'first-dough' }], steps: [{ id: 'starter-1' }, { id: 'starter-2' }] },
  { id: 'first', needs: [{ block: 'second', step: 'second-dough' }], steps: [{ id: 'first-dough' }, { id: 'first-rise' }] },
  { id: 'aroma', needs: [{ block: 'second', step: 'second-dough' }], steps: [{ id: 'aroma-1' }] },
  { id: 'second', needs: [], steps: [{ id: 'second-dough' }, { id: 'bake' }] }
];
const PLAN = { steps: [mkStep('starter-1', 'starter', 8), mkStep('aroma-1', 'aroma', 9), mkStep('starter-2', 'starter', 11),
  mkStep('first-dough', 'first', 14), mkStep('first-rise', 'first', 20), mkStep('second-dough', 'second', 23), mkStep('bake', 'second', 24)] };
const ids = (a) => a.map(s => s.id);

test('activeSteps: at the start the first step of each block without a feeder is active, not the dependent ones', () => {
  assert.deepStrictEqual(ids(Flow.activeSteps(PLAN, BLK, {})), ['starter-1', 'aroma-1']);
});
test('activeSteps: first-dough waits for the last starter step to be done', () => {
  assert.ok(!ids(Flow.activeSteps(PLAN, BLK, { 'starter-1': 1 })).includes('first-dough'));
  assert.deepStrictEqual(ids(Flow.activeSteps(PLAN, BLK, { 'starter-1': 1, 'starter-2': 2 })), ['aroma-1', 'first-dough']);
});
test('activeSteps: the second dough is active only when first and aroma are done', () => {
  const d = { 'starter-1': 1, 'starter-2': 2, 'first-dough': 3, 'first-rise': 4 };
  assert.ok(!ids(Flow.activeSteps(PLAN, BLK, d)).includes('second-dough'));
  d['aroma-1'] = 5;
  assert.deepStrictEqual(ids(Flow.activeSteps(PLAN, BLK, d)), ['second-dough']);
});
test('activeSteps: a flat plan has one active step, the first not done', () => {
  const flat = { steps: [{ id: 'a', fatto: true }, { id: 'b', fatto: false }, { id: 'c', fatto: false }] };
  assert.deepStrictEqual(ids(Flow.activeSteps(flat, null, {})), ['b']);
});
test('setCurrent: choosing the second dough marks every feeder block done and counts the new steps', () => {
  const r = Flow.setCurrent(BLK, {}, 'second-dough', 100);
  assert.deepStrictEqual(Object.keys(r.done).sort(), ['aroma-1', 'first-dough', 'first-rise', 'starter-1', 'starter-2']);
  assert.strictEqual(r.count, 5);
  assert.strictEqual(Flow.setCurrent(BLK, r.done, 'second-dough', 200).count, 0);
});
test('setCurrent: choosing the rise of the first dough marks its first step and the starter, not the aroma', () => {
  const r = Flow.setCurrent(BLK, {}, 'first-rise', 100);
  assert.deepStrictEqual(Object.keys(r.done).sort(), ['first-dough', 'starter-1', 'starter-2']);
});
test('restart: going back to the second starter feed clears everything fed from it and keeps the aroma', () => {
  const all = { 'starter-1': 1, 'starter-2': 2, 'first-dough': 3, 'first-rise': 4, 'aroma-1': 5, 'second-dough': 6 };
  assert.deepStrictEqual(Object.keys(Flow.restart(BLK, all, 'starter-2')).sort(), ['aroma-1', 'starter-1']);
});

test('activeSteps: a block that has only ingredients and no steps does not stop the dough from being active', () => {
  const blk = [
    { id: 'filling', needs: [{ block: 'dough', step: 'mix' }], steps: [] },
    { id: 'dough', needs: [], steps: [{ id: 'mix' }, { id: 'bake' }] }
  ];
  const plan = { steps: [mkStep('mix', 'dough', 8), mkStep('bake', 'dough', 12)] };
  assert.deepStrictEqual(ids(Flow.activeSteps(plan, blk, {})), ['mix']);
});

console.log(passed + ' test passati');
