'use strict';
const assert = require('assert');
const Blocks = require('../blocks.js');

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok   ' + name); }
  catch (e) { console.error('FAIL ' + name + '\n' + e.stack); process.exitCode = 1; }
}
const tx = (en) => ({ en: en, it: en });

// starter (2 steps) and first (2 steps) feed the second dough; aroma (1 step) feeds it too
function fixture() {
  return [
    { id: 'starter', ingredients: [], needs: [{ block: 'first', step: 'first-dough' }],
      steps: [{ id: 'starter-1', name: tx('Refresh 1') }, { id: 'starter-2', name: tx('Refresh 2') }] },
    { id: 'first', ingredients: [], needs: [{ block: 'second', step: 'second-dough' }],
      steps: [{ id: 'first-dough', name: tx('First dough') }, { id: 'first-rise', name: tx('Rise') }] },
    { id: 'aroma', ingredients: [], needs: [{ block: 'second', step: 'second-dough' }],
      steps: [{ id: 'aroma-1', name: tx('Aroma') }] },
    { id: 'second', ingredients: [], needs: [],
      steps: [{ id: 'second-dough', name: tx('Second dough') }, { id: 'bake', name: tx('Bake') }] }
  ];
}

test('finalId: the one block that nobody needs', () => {
  assert.strictEqual(Blocks.finalId(fixture()), 'second');
});
test('order: the final block first, and every feeder after the block it feeds', () => {
  const o = Blocks.order(fixture());
  assert.deepStrictEqual(o.slice().sort(), ['aroma', 'first', 'second', 'starter']);
  assert.strictEqual(o[0], 'second');
  assert.ok(o.indexOf('first') < o.indexOf('starter'));
  assert.ok(o.indexOf('second') < o.indexOf('aroma'));
});
test('a loop of needs: no order and no final block', () => {
  const b = fixture(); b[3].needs = [{ block: 'first', step: 'first-dough' }];
  assert.strictEqual(Blocks.order(b), null);
  assert.strictEqual(Blocks.finalId(b), null);
});
test('a need that names a missing block: no order', () => {
  const b = fixture(); b[2].needs = [{ block: 'ghost', step: 'x' }];
  assert.strictEqual(Blocks.order(b), null);
});
test('feeders: the blocks whose result a step uses', () => {
  assert.deepStrictEqual(Blocks.feeders(fixture(), 'second-dough').slice().sort(), ['aroma', 'first']);
  assert.deepStrictEqual(Blocks.feeders(fixture(), 'bake'), []);
});
test('stepIndex: each step maps to its block and position', () => {
  const idx = Blocks.stepIndex(fixture());
  assert.deepStrictEqual(idx['bake'], { block: 'second', i: 1 });
  assert.deepStrictEqual(idx['starter-1'], { block: 'starter', i: 0 });
});
test('dependentSteps: redoing a step redoes its later steps and everything fed from them, not the aroma', () => {
  const got = Blocks.dependentSteps(fixture(), 'starter-2').slice().sort();
  assert.deepStrictEqual(got, ['bake', 'first-dough', 'first-rise', 'second-dough', 'starter-2']);
});

console.log(passed + ' test passati');
