'use strict';
const assert = require('assert');
const Catalog = require('../catalog.js');
const RecipeImport = require('../recipeimport.js');
const Recipe = require('../recipe.js');
const Planner = require('../planner.js');
const Staged = require('../staged.js');

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok   ' + name); }
  catch (e) { console.error('FAIL ' + name + '\n' + e.stack); process.exitCode = 1; }
}
const sum = (ing, type) => ing.reduce((a, i) => a + (i.type === type ? i.g : 0), 0);

test('the catalog has at least three recipes with names and descriptions in both languages', () => {
  assert.ok(Catalog.LIST.length >= 4);
  Catalog.LIST.forEach(r => ['en', 'it'].forEach(l => { assert.ok(r.name[l] && r.desc[l] && (r.text ? r.text[l] : r.staged), r.id + ' ' + l); }));
});
Catalog.LIST.filter(r => !r.staged).forEach(r => ['en', 'it'].forEach(l => {
  test('catalog recipe ' + r.id + ' (' + l + ') is read as a full recipe', () => {
    const res = RecipeImport.parseText(Catalog.text(r.id, l));
    const rec = res.recipe;
    assert.strictEqual(rec.name, r.name[l]);
    assert.ok(sum(rec.ingredients, 'flour') > 0, 'flour');
    assert.ok(sum(rec.ingredients, 'water') > 0, 'water');
    assert.ok(sum(rec.ingredients, 'starter') + sum(rec.ingredients, 'yeast') > 0, 'leaven');
    assert.ok(rec.steps.some(s => s.phase === 'bake'), 'bake step');
    assert.deepStrictEqual(res.warnings.filter(w => w.code === 'unknown-phase'), []);
  });
  test('catalog recipe ' + r.id + ' (' + l + ') makes a plan', () => {
    const rec = RecipeImport.parseText(Catalog.text(r.id, l)).recipe;
    const built = Recipe.fromImported(rec, 'uno11-uno12', {});
    const res = Planner.earliest({ steps: built.steps, tempC: 22, quiet: null, start: new Date(2026, 10, 24, 9, 0).getTime() });
    assert.strictEqual(res.ok, true);
  });
}));
test('Catalog.text falls back to English and to an empty string', () => {
  assert.ok(Catalog.text('pizza', 'xx').indexOf('Pizza') >= 0);
  assert.strictEqual(Catalog.text('nope', 'en'), '');
});

// ---------- staged recipes: the panettone ----------
const MIN = 60000;
const pan = Catalog.find('panettone');
test('panettone: a valid staged recipe with 10 steps and unique stable ids', () => {
  assert.ok(pan && pan.staged);
  const v = Staged.validate(pan.staged);
  assert.deepStrictEqual(v.errors, []);
  assert.deepStrictEqual(pan.staged.steps.map(s => s.id), ['aroma', 'starter-liquid', 'starter-solid', 'first-dough', 'second-dough', 'divide', 'shape', 'oven', 'bake', 'cool']);
});
test('panettone: every text exists in English and Italian and has no em dash', () => {
  const texts = [];
  (function walk(o) { if (o && typeof o === 'object') { if (typeof o.en === 'string' && typeof o.it === 'string') { texts.push(o.en, o.it); } else Object.keys(o).forEach(k => walk(o[k])); } })(pan.staged);
  assert.ok(texts.length > 60);
  texts.forEach(s => { assert.ok(s.length > 0); assert.ok(s.indexOf('—') < 0, s); });
  pan.staged.steps.forEach(s => ['name', 'instructions', 'signal'].forEach(k => assert.ok(s[k].en && s[k].it, s.id + ' ' + k)));
});
test('panettone: weights are the Mulino Padano recipe divided by 10', () => {
  const rec = Staged.toRecipe(pan.staged).recipe;
  const b = Recipe.fromStaged(rec, 'uno11-uno12', {});
  const st = id => b.stages.filter(s => s.id === id)[0];
  const g = (stage, re) => st(stage).items.filter(i => i.g != null && re.test(i.name.en)).map(i => i.g)[0];
  assert.strictEqual(g('first', /Flour/), 500);
  assert.strictEqual(g('first', /Water/), 250);
  assert.strictEqual(g('first', /starter/i), 120);
  assert.strictEqual(g('first', /Sugar/), 100);
  assert.strictEqual(g('first', /yolks/), 100);
  assert.strictEqual(g('first', /Butter/), 150);
  assert.strictEqual(g('second', /Flour/), 120);
  assert.strictEqual(g('second', /Salt/), 8);
  assert.strictEqual(g('second', /yolks/), 120);
  assert.strictEqual(g('second', /Sugar/), 150);
  assert.strictEqual(g('second', /Butter/), 200);
  assert.strictEqual(g('second', /Raisins/), 180);
  assert.strictEqual(g('second', /orange/), 180);
  assert.strictEqual(g('second', /citron/), 90);
  assert.strictEqual(g('aroma', /Honey/), 40);
  assert.strictEqual(b.loafG, 2308);                 // every stage once, the starter stages not counted, the water to taste not counted
  assert.strictEqual(b.starterG, 0);
});
test('panettone: step texts follow the size ({g:1100} at base size, half at half size)', () => {
  const rec = Staged.toRecipe(pan.staged).recipe;
  const base = Recipe.fromStaged(rec, 'x', {}), half = Recipe.fromStaged(rec, 'x', { loafG: 1154 });
  const divide = b => b.steps.filter(s => s.id === 'divide')[0].istruzioni.en;
  assert.ok(divide(base).indexOf('1100 g') >= 0);
  assert.ok(divide(half).indexOf('550 g') >= 0);
});
test('panettone: only the two starter steps follow the house temperature', () => {
  const b = Recipe.fromStaged(Staged.toRecipe(pan.staged).recipe, 'x', {});
  assert.deepStrictEqual(b.steps.filter(s => s.sensibileTemperatura).map(s => s.id), ['starter-liquid', 'starter-solid']);
});
test('panettone: the plan works backwards from a ready time, and for starting now', () => {
  const b = Recipe.fromStaged(Staged.toRecipe(pan.staged).recipe, 'x', {});
  const now = new Date(2026, 11, 1, 9, 0).getTime();
  const e = Planner.earliest({ steps: b.steps, tempC: 22, quiet: null, start: now });
  assert.strictEqual(e.ok, true);
  const span = (e.target - e.steps[0].inizio) / 60 / MIN;
  assert.ok(span > 55 && span < 70, 'about two and a half days of waits: ' + span + ' h');
  const target = new Date(2026, 11, 12, 18, 0).getTime();
  const p = Planner.plan({ steps: b.steps, target: target, tempC: 22, quiet: null, now: now, done: {} });
  assert.strictEqual(p.ok, true);
  assert.strictEqual(p.steps.length, 10);
  assert.ok(p.steps.every(s => s.stage));
  const q = Planner.plan({ steps: b.steps, target: target, tempC: 22, quiet: { start: '23:00', end: '07:00' }, now: now, done: {} });
  assert.strictEqual(q.ok, true);
});
test('panettone: starter amounts at half size never round down', () => {
  const b = Recipe.fromStaged(Staged.toRecipe(pan.staged).recipe, 'x', { loafG: 1154 });
  const liquid = b.steps.filter(s => s.id === 'starter-liquid')[0].grammi.map(x => x.g);
  assert.deepStrictEqual(liquid, [15, 15, 15]);
  const solid = b.steps.filter(s => s.id === 'starter-solid')[0].grammi.map(x => x.g);
  assert.deepStrictEqual(solid, [40, 20]);
});
console.log(passed + ' test passati');
