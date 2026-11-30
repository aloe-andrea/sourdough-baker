'use strict';
const assert = require('assert');
const Staged = require('../staged.js');
const Recipe = require('../recipe.js');
const Planner = require('../planner.js');

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok   ' + name); }
  catch (e) { console.error('FAIL ' + name + '\n' + e.stack); process.exitCode = 1; }
}
const tx = (en, it) => ({ en: en, it: it || en });

// a small staged recipe: a starter stage that is consumed, a first dough, a second dough that includes the first
function fixture() {
  return {
    id: 'demo', name: tx('Demo', 'Demo'), kind: 'staged',
    stages: [
      { id: 'refresh', name: tx('Refresh'), consumed: true, ingredients: [
        { name: tx('Starter'), g: 30, type: 'starter', roundUp: true }, { name: tx('Flour'), g: 30, type: 'flour', roundUp: true } ] },
      { id: 'first', name: tx('First dough'), ingredients: [
        { name: tx('Flour'), g: 500, type: 'flour' }, { name: tx('Water'), g: 250, type: 'water' }, { name: tx('Butter'), g: 150, type: 'other' } ] },
      { id: 'second', name: tx('Second dough'), includes: ['first'], ingredients: [
        { name: tx('Flour'), g: 120, type: 'flour' }, { name: tx('Salt'), g: 8, type: 'salt' }, { name: tx('Orange zest'), qty: tx('1 orange') } ] }
    ],
    steps: [
      { id: 'refresh', stage: 'refresh', name: tx('Refresh'), instructions: tx('Refresh the starter.'), signal: tx('Doubled.'), minutes: { min: 180, target: 195, max: 210 }, temperatureFixed: false, photo: 'starter', uses: ['refresh'] },
      { id: 'first-dough', stage: 'first', name: tx('First dough'), instructions: tx('Mix.'), signal: tx('Risen.'), minutes: { min: 660, target: 720, max: 780 }, temperatureFixed: true, photo: 'impasto', uses: ['first'] },
      { id: 'second-dough', stage: 'second', name: tx('Second dough'), instructions: tx('Mix {g:1100} pieces.'), signal: tx('Smooth.'), minutes: { min: 120, target: 130, max: 150 }, temperatureFixed: true, photo: 'impasto', uses: ['second'], includes: ['first'] },
      { id: 'bake', stage: 'second', name: tx('Bake'), instructions: tx('Bake.'), signal: tx('Core 94.'), minutes: { min: 45, target: 50, max: 55 }, temperatureFixed: true, photo: 'cottura' }
    ]
  };
}
const codes = (r) => r.errors.map(e => e.code);

test('validate: a good recipe passes', () => {
  const r = Staged.validate(fixture());
  assert.strictEqual(r.ok, true); assert.deepStrictEqual(r.errors, []);
});
test('validate: not an object, or no stages or steps, is a shape error', () => {
  assert.deepStrictEqual(codes(Staged.validate(null)), ['staged-shape']);
  assert.deepStrictEqual(codes(Staged.validate({ stages: [], steps: [] })), ['staged-shape']);
});
test('validate: duplicate or missing stage ids', () => {
  const a = fixture(); a.stages[1].id = 'refresh';
  assert.ok(codes(Staged.validate(a)).includes('stage-id'));
  const b = fixture(); delete b.stages[0].id;
  assert.ok(codes(Staged.validate(b)).includes('stage-id'));
});
test('validate: step ids must be unique, simple, and not start with rinfresco', () => {
  const a = fixture(); a.steps[1].id = 'refresh';
  assert.ok(codes(Staged.validate(a)).includes('step-id'));
  const b = fixture(); b.steps[0].id = 'rinfresco-1';
  assert.ok(codes(Staged.validate(b)).includes('step-id'));
  const c = fixture(); c.steps[0].id = 'Has Space';
  assert.ok(codes(Staged.validate(c)).includes('step-id'));
  const d = fixture(); delete d.steps[0].id;
  assert.ok(codes(Staged.validate(d)).includes('step-id'));
});
test('validate: a step in an unknown stage, or using an unknown stage', () => {
  const a = fixture(); a.steps[0].stage = 'nope';
  assert.ok(codes(Staged.validate(a)).includes('step-stage'));
  const b = fixture(); b.steps[0].uses = ['nope'];
  const r = Staged.validate(b);
  assert.ok(codes(r).includes('step-ref')); assert.ok(r.errors.some(e => String(e.detail).indexOf('refresh') >= 0));
});
test('validate: a stage may only include earlier stages', () => {
  const a = fixture(); a.stages[1].includes = ['second'];
  assert.ok(codes(Staged.validate(a)).includes('include-order'));
  const b = fixture(); b.stages[2].includes = ['ghost'];
  assert.ok(codes(Staged.validate(b)).includes('step-ref'));
});
test('validate: minutes must be positive and min <= target <= max', () => {
  const a = fixture(); a.steps[0].minutes = { min: 200, target: 195, max: 210 };
  assert.ok(codes(Staged.validate(a)).includes('minutes'));
  const b = fixture(); b.steps[0].minutes = { min: 0, target: 10, max: 20 };
  assert.ok(codes(Staged.validate(b)).includes('minutes'));
  const c = fixture(); delete c.steps[0].minutes;
  assert.ok(codes(Staged.validate(c)).includes('minutes'));
});
test('validate: an ingredient needs grams or a quantity text, and grams cannot be negative', () => {
  const a = fixture(); a.stages[1].ingredients[0] = { name: tx('Flour'), type: 'flour' };
  assert.ok(codes(Staged.validate(a)).includes('ingredient'));
  const b = fixture(); b.stages[1].ingredients[0].g = -5;
  assert.ok(codes(Staged.validate(b)).includes('ingredient'));
});
test('toRecipe: adds kind, a flat ingredient list that skips consumed stages and non-weighed items, and unknown photos fall back to pane', () => {
  const f = fixture(); f.steps[3].photo = 'unicorn';
  const res = Staged.toRecipe(f);
  assert.deepStrictEqual(res.errors, []);
  const r = res.recipe;
  assert.strictEqual(r.kind, 'staged');
  assert.strictEqual(r.steps[3].photo, 'pane');
  const grams = r.ingredients.reduce((a, i) => a + i.g, 0);
  assert.strictEqual(grams, 500 + 250 + 150 + 120 + 8);
  assert.ok(r.ingredients.every(i => typeof i.name === 'string' && typeof i.g === 'number'));
});
test('toRecipe: an invalid recipe returns the errors and no recipe', () => {
  const f = fixture(); f.steps[0].uses = ['nope'];
  const res = Staged.toRecipe(f);
  assert.strictEqual(res.recipe, null); assert.ok(res.errors.length);
});
test('toRecipe does not change its input', () => {
  const f = fixture(), snap = JSON.parse(JSON.stringify(f));
  Staged.toRecipe(f);
  assert.deepStrictEqual(f, snap);
});

// ---------- scaling and steps ----------
const build = (loafG) => Recipe.fromStaged(Staged.toRecipe(fixture()).recipe, 'uno11-uno12', loafG ? { loafG: loafG } : {});

test('fromStaged: base size, total counts every stage once and skips consumed and non-weighed items', () => {
  const b = build();
  assert.strictEqual(b.loafG, 500 + 250 + 150 + 120 + 8);
  assert.strictEqual(b.scale, 1);
  assert.strictEqual(b.starterG, 0);
  assert.deepStrictEqual(b.feeds, {});
});
test('fromStaged: the steps use the shape the planner expects', () => {
  const b = build();
  assert.strictEqual(b.steps.length, 4);
  const s = b.steps[1];
  assert.strictEqual(s.id, 'first-dough');
  assert.deepStrictEqual(s.durata, { min: 660, target: 720, max: 780 });
  assert.strictEqual(s.sensibileTemperatura, false);
  assert.strictEqual(b.steps[0].sensibileTemperatura, true);
  assert.strictEqual(s.stage, 'first');
  assert.deepStrictEqual(s.nome, tx('First dough'));
  assert.ok(s.istruzioni.en && s.segnale.en && s.foto === 'impasto' && s.tipo);
});
test('fromStaged: a step shows the ingredients of the stages it uses, with qty items as text and included stages as one line', () => {
  const b = build();
  const second = b.steps[2].grammi;
  assert.deepStrictEqual(second.filter(x => x.g != null && !x.included).map(x => x.g), [120, 8]);
  assert.ok(second.some(x => x.text && x.text.en === '1 orange' && x.g == null));
  const inc = second.filter(x => x.included);
  assert.strictEqual(inc.length, 1); assert.strictEqual(inc[0].g, 900); assert.deepStrictEqual(inc[0].name, tx('First dough'));
  assert.deepStrictEqual(b.steps[3].grammi, []);
});
test('fromStaged: half size halves weighed items, keeps qty items, and {g:N} follows the scale', () => {
  const b = build((500 + 250 + 150 + 120 + 8) / 2);
  const second = b.steps[2];
  assert.deepStrictEqual(second.grammi.filter(x => x.g != null && !x.included).map(x => x.g), [60, 4]);
  assert.ok(second.grammi.some(x => x.text && x.text.en === '1 orange'));
  assert.strictEqual(second.istruzioni.en, 'Mix 550 g pieces.');
  assert.strictEqual(second.grammi.filter(x => x.included)[0].g, 450);
});
test('fromStaged: roundUp items never round down', () => {
  const b = build(1029 * 0.3333);   // scale about 0.333: 30 g becomes 10 g exactly or more, never less
  const g = b.steps[0].grammi.map(x => x.g);
  g.forEach(v => assert.ok(v >= 30 * (b.scale) - 1e-9, v + ' < ' + 30 * b.scale));
  assert.ok(g.every(v => Number.isInteger(v) || v < 10));
});
test('fromStaged: flat ingredients of the built recipe are scaled', () => {
  const b = build(1029);
  assert.strictEqual(b.ingredients.reduce((a, i) => a + i.g, 0), 1028);
});
test('fromStaged: the planner can plan the chain and passes the stage through', () => {
  const b = build();
  const res = Planner.earliest({ steps: b.steps, tempC: 22, quiet: null, start: new Date(2026, 10, 30, 9, 0).getTime() });
  assert.strictEqual(res.ok, true);
  assert.strictEqual(res.steps[1].stage, 'first');
  const target = new Date(2026, 11, 3, 12, 0).getTime();
  const p = Planner.plan({ steps: b.steps, target: target, tempC: 22, quiet: null, now: new Date(2026, 10, 30, 9, 0).getTime(), done: {} });
  assert.strictEqual(p.ok, true);
  assert.strictEqual(p.steps[3].stage, 'second');
  const withDone = Planner.plan({ steps: b.steps, target: res.target, tempC: 22, quiet: null, now: new Date(2026, 10, 30, 9, 0).getTime(), done: { refresh: res.startAt } });
  assert.strictEqual(withDone.ok, true);
  assert.strictEqual(withDone.steps[0].stage, 'refresh');
});

console.log(passed + ' test passati');
