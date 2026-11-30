'use strict';
const assert = require('assert');
const Catalog = require('../catalog.js');
const RecipeImport = require('../recipeimport.js');
const Recipe = require('../recipe.js');
const Planner = require('../planner.js');

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok   ' + name); }
  catch (e) { console.error('FAIL ' + name + '\n' + e.stack); process.exitCode = 1; }
}
const sum = (ing, type) => ing.reduce((a, i) => a + (i.type === type ? i.g : 0), 0);

test('the catalog has at least three recipes with names and descriptions in both languages', () => {
  assert.ok(Catalog.LIST.length >= 3);
  Catalog.LIST.forEach(r => ['en', 'it'].forEach(l => { assert.ok(r.name[l] && r.desc[l] && r.text[l], r.id + ' ' + l); }));
});
Catalog.LIST.forEach(r => ['en', 'it'].forEach(l => {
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
console.log(passed + ' test passati');
