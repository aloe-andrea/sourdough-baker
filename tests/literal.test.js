'use strict';
const assert = require('assert');
const Literal = require('../literal.js');
const Staged = require('../staged.js');
let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok   ' + name); }
  catch (e) { console.error('FAIL ' + name + '\n' + e.stack); process.exitCode = 1; }
}

const sample = {
  name: 'Brioche',
  ingredients: ['Farina 500 g', 'Acqua 250 g', 'Burro 100 g', 'Sale 10 g'],
  steps: [
    'Mescolate farina e acqua 1 , poi lasciate riposare 10 minuti 2 .',
    'Lasciate lievitare per circa 12 ore a 26° 3 ,',
    'e poi trasferite sul piano.',
    'Trascorsi i 30 minuti formate e lasciate lievitare 6-8 ore.',
    'Infornate a 180° per 40 minuti, dopo 20 minuti abbassate.',
    'Lasciate raffreddare per tutta la notte.',
    'Se volete potete glassare.',
    'Per la glassa sciogliete lo zucchero.'
  ]
};

test('one step per written step, a line that goes on is joined, the optional tail is left out', () => {
  const d = Literal.build(sample);
  assert.strictEqual(d.steps.length, 5);
  assert.ok(/Lasciate lievitare per circa 12 ore a 26°, e poi trasferite sul piano\./.test(d.steps[1].text));
  assert.strictEqual(d.dropped.length, 2);
});
test('photo numbers are removed, quantities are not', () => {
  const d = Literal.build(sample);
  assert.strictEqual(d.steps[0].text, 'Mescolate farina e acqua, poi lasciate riposare 10 minuti.');
  assert.ok(/1050 g/.test(Literal.cleanText('prelevate 1050 g di impasto 1 .')));
});
test('waits come from the written times', () => {
  const d = Literal.build(sample);
  assert.strictEqual(d.steps[0].target, 10);
  assert.ok(d.steps[1].min < 720 && d.steps[1].max > 720 && d.steps[1].target === 720);
  assert.deepStrictEqual([d.steps[2].min, d.steps[2].max], [360, 480]);        // "after the 30 minutes" is not a wait
  assert.ok(d.steps[3].target === 40 || (d.steps[3].min <= 40 && d.steps[3].max >= 40));  // "after 20 minutes" is not added
  assert.deepStrictEqual([d.steps[4].min, d.steps[4].max], [480, 720]);        // all night
});
test('a step with no time is a short action, marked as estimated', () => {
  const d = Literal.build({ name: 'X', ingredients: ['Farina 100 g'], steps: ['Mescolate bene.'] });
  assert.strictEqual(d.steps[0].written, false);
  assert.strictEqual(d.steps[0].target, 10);
});
test('a fixed temperature in the text fixes the step', () => {
  const d = Literal.build(sample);
  assert.strictEqual(d.steps[1].fixed, true);
  assert.strictEqual(d.steps[0].fixed, false);
});
test('text with Ingredienti and Preparazione headings is read', () => {
  const d = Literal.build({ text: 'Pane\nIngredienti\nFarina 500 g\nAcqua 350 g\nPreparazione\n1. Mescolate e lasciate riposare 10 minuti.\n2. Lasciate lievitare 2 ore.' });
  assert.strictEqual(d.name, 'Pane');
  assert.strictEqual(d.items.length, 2);
  assert.strictEqual(d.steps.length, 2);
  assert.strictEqual(d.steps[1].target, 120);
});
test('the result is a valid recipe made of one block, with the written words', () => {
  const d = Literal.build(sample);
  const r = Staged.toRecipe(Literal.toStaged(d));
  assert.ok(r.recipe, JSON.stringify(r.errors));
  assert.strictEqual(r.recipe.blocks.length, 1);
  assert.strictEqual(r.recipe.blocks[0].steps.length, 5);
  assert.strictEqual(r.recipe.blocks[0].steps[0].instructions.it, d.steps[0].text);
});

test('step titles say what to do', () => {
  const name = s => Literal.build({ name: 'X', ingredients: ['Farina 100 g'], steps: [s] }).steps[0].name;
  assert.strictEqual(name('Mescolate con una frusta fino a far sciogliere lo zucchero.'), 'Mescola gli ingredienti');
  assert.strictEqual(name('Per preparare il panettone iniziate a realizzare il primo impasto.'), 'Primo impasto');
  assert.strictEqual(name('Coprite con un canovaccio e lasciate riposare 20 minuti.'), "Copri l'impasto");
  assert.strictEqual(name('Date una forma sferica, trasferitelo in una ciotola.'), "Forma l'impasto");
  assert.strictEqual(name('Mix the flour and water until smooth.'), 'Mix the flour and water');
});

test('each step lists only the ingredients it uses, and a lone number before "e" is a photo number', () => {
  const d = Literal.build({ name: 'X', ingredients: ['Farina 500 g', 'Acqua 300 g', 'Sale 10 g', 'Zucchero 40 g'], steps: [
    'Sciogliete 300 g di acqua con lo zucchero 1 e unite 500 g di farina.',
    'Aggiungete il sale e impastate.',
    'Lasciate lievitare 2 ore.'] });
  const names = i => d.steps[i].items.map(x => x.name.en).sort().join(',');
  assert.strictEqual(d.steps.length, 1);   // no break between the steps: one step
  assert.strictEqual(names(0), 'Acqua,Farina,Sale,Zucchero');
  assert.ok(!/zucchero 1 e/.test(d.steps[0].text));
  assert.ok(/zucchero e unite/.test(d.steps[0].text));
});

test('a step with no written wait joins the next one', () => {
  const d = Literal.build({ name: 'X', ingredients: ['Farina 100 g', 'Acqua 60 g'], steps: [
    'Versate l acqua nella ciotola.', 'Aggiungete la farina e mescolate.', 'Lasciate lievitare 2 ore.', 'Infornate per 40 minuti.'] });
  assert.strictEqual(d.steps.length, 2);
  assert.ok(/acqua nella ciotola\.\nAggiungete la farina/.test(d.steps[0].text));
  assert.strictEqual(d.steps[0].target, 120);
  assert.strictEqual(d.steps[1].target, 40);
  assert.strictEqual(d.steps[0].name, 'Versa gli ingredienti e lascia lievitare');
});

test('a photo number before a verb is removed, one written twice goes to two steps', () => {
  const d = Literal.build({ name: 'X', ingredients: ['Farina 300 g', 'Tuorli 50 g', 'Tuorli 50 g'], steps: [
    'Mescolate la farina fino a consistenza 7 aggiungete la meta dei tuorli.',
    'Lasciate riposare 1 ora.',
    'Unite 50 g di tuorli e impastate 10 minuti.'] });
  assert.ok(!/consistenza 7/.test(d.steps[0].text));
  assert.strictEqual(d.steps.reduce((a, s) => a + s.items.filter(i => i.name.en === 'Tuorli').length, 0), 2);
});

test('half of an ingredient and the rest get exact quantities, also for a mixture', () => {
  const d = Literal.build({ name: 'X', ingredients: ['Farina 500 g', 'Burro 80 g', 'Tuorli 40 g'], steps: [
    'Preparate un emulsione di burro e tuorli. Aggiungete la meta della farina e mescolate 5 minuti.',
    'Unite la farina restante e aggiungetene meta dell emulsione. Lasciate riposare 1 ora.',
    'Unite la parte restante dell emulsione e infornate per i restanti 20 minuti.'] });
  const notes = d.steps.map(s => s.notes.map(x => x.type + ':' + x.parts.map(p => p.name.en + ' ' + p.g).join(',')));
  const all = [].concat.apply([], notes);
  assert.ok(all.indexOf('half:Farina 250') >= 0, JSON.stringify(notes));
  assert.ok(all.indexOf('rest:Farina 250') >= 0, JSON.stringify(notes));
  assert.ok(all.indexOf('half:Burro 40,Tuorli 20') >= 0, JSON.stringify(notes));
  assert.ok(all.indexOf('rest:Burro 40,Tuorli 20') >= 0, JSON.stringify(notes));
  assert.strictEqual(all.length, 4, 'time words are not ingredients: ' + JSON.stringify(notes));
});

test('working time is not a wait, the optional box keeps its ingredients out of the totals, weights in the text get the scaled weight', () => {
  const d = Literal.build({ name: 'X', ingredients: ['Farina 250 g', 'Zucchero 100 g', 'Mandarini 250 g', 'Pasta di mandarini 30 g', 'Zucchero 125 g'], steps: [
    'Mescolate 250 g di farina con lo zucchero.', 'Basteranno circa 5 minuti e non appena l impasto e liscio unite la pasta di mandarini.', 'Lasciate lievitare 2 ore.',
    'Se volete potete preparare la pasta in casa. Lavate i mandarini e unite 125 g di zucchero.'] });
  assert.strictEqual(d.steps.length, 1, JSON.stringify(d.steps.map(s => s.name)));
  assert.deepStrictEqual(d.optional.map(i => i.name.en).sort(), ['Mandarini', 'Zucchero']);
  assert.strictEqual(d.items.length, 3);
  assert.ok(Literal.toStaged(d).blocks[0].steps[0].instructions.it.indexOf('{w:250}') >= 0);
});

test('ingredient lines with a note after the unit are read, and "we" steps get titles and ingredients', () => {
  const d = Literal.build({ name: 'Brioche', ingredients: ['farina 500 g metà 00 e metà manitoba', 'latte 250  ml tiepido', 'uova 1', 'sale fino 10 g'], steps: [
    'In una ciotola mettiamo la farina con il sale e diamo una mescolata.', 'In un altra ciotola uniamo il latte e l uovo.', 'Lasciamo lievitare per circa 2 ore.',
    'Trascorso il tempo, diamo la forma al nostro impasto e lasciamo lievitare ancora per 20 minuti. Possiamo preparare delle trecce.'] });
  assert.deepStrictEqual(d.items.map(i => i.g || 0), [500, 250, 0, 10]);
  assert.strictEqual(d.items[2].qty.it, '1 pz');
  assert.strictEqual(d.steps[0].name, 'Mescola gli ingredienti e lascia lievitare');
  assert.strictEqual(d.steps[1].name, "Forma l'impasto");
  assert.strictEqual(d.steps[0].items.length, 4, 'flour, salt, milk, egg: ' + JSON.stringify(d.steps[0].items.map(i => i.name.it)));
});

test('other ingredient forms and wording: bracket weights, no-weight lines, English, mixed fractions, rise then bake', () => {
  const d = Literal.build({ name: 'X', ingredients: ['5 cups (600g) Unbleached Flour*', '1 1/2 cups (340g) water, lukewarm', '2 1/2 teaspoons (15g) table salt', '1 tuorlo', 'sale q.b.', 'un pizzico di zucchero'], steps: [
    'Combine all of the ingredients, kneading to form a smooth dough (see step 3). Allow the dough to rise for about 1 1/2 hours.',
    'Divide the dough in half; it will deflate. Bake for 25 to 30 minutes. If you are unsure, bake 5 minutes more.',
    'Store loosely wrapped.'] });
  assert.deepStrictEqual(d.items.map(i => (i.g || i.qty.it)), [600, 340, 15, '1', 'q.b.', 'un pizzico']);
  assert.strictEqual(d.steps[0].target, 90);
  assert.ok(d.steps[0].text.indexOf('(see step 3)') >= 0);
  assert.strictEqual(d.steps[0].name, 'Combine all of the ingredients and let rise');
  assert.strictEqual(d.dropped.length, 1);
  assert.ok(d.steps[1].notes.length === 0, 'divide in half is not an ingredient: ' + JSON.stringify(d.steps[1].notes));
  assert.strictEqual(d.steps[1].target, 28, 'the if-sentence is not a wait');
  assert.strictEqual(d.steps[0].items.length, 6, 'unnamed ingredients go to the step that says all the ingredients');
  const z = Literal.build({ name: 'Y', ingredients: ['farina 500 g'], steps: [
    'Impastiamo la farina. Facciamo lievitare per 30-40 minuti e infine inforniamo a 180° per circa 20-25 minuti. La nostra pizza e pronta per essere servita!'] });
  assert.strictEqual(z.steps.length, 2);
  assert.strictEqual(z.steps[0].max, 40);
  assert.strictEqual(z.steps[1].target > 20, true);
  assert.ok(z.steps[1].text.indexOf('pronta') >= 0);
});

test('round 2: weight ranges, kneading is not a wait, tips are not an optional box, odd lines kept', () => {
  const d = Literal.build({ name: 'X', ingredients: ['7/8 to 1 1/8 cups (198g to 255g) lukewarm water*', '6 1/4 cups (750g) King Arthur Unbleached All-Purpose Flour', '1 tablespoon (9g) malt powder or 1 tablespoon (14g) brown sugar', '1 cup (113g) diced pecans or walnuts, toasted', '1 tsp baking powder', 'handful dried chips for decoration', 'Bicarbonato 1 pizzico', 'sel fin'], steps: [
    'Knead for about 10 minutes. Cover and let rise for 1 1/2 to 2 hours.', 'Bake for 20 to 25 minutes, turning them over about 15 minutes into the baking time.',
    'Would it be better to use bread flour? Yes, you can.'] });
  const nm = d.items.map(i => i.name.it + ' ' + (i.g || i.qty.it));
  assert.deepStrictEqual(nm, ['Lukewarm water 226.5', 'King Arthur Unbleached All-Purpose Flour 750', 'malt powder 9'.replace(/^m/, 'M'), 'Diced pecans or walnuts (toasted) 113', 'Baking powder 1 tsp', 'Dried chips for decoration handful'.replace(/^.*$/, 'Dried chips for decoration handful'), 'Bicarbonato 1 pizzico', 'Sel fin come scritto']);
  assert.strictEqual(d.steps[0].min, 90);
  assert.strictEqual(d.steps[0].max, 120);
  assert.strictEqual(d.steps[1].target, 23);
  assert.deepStrictEqual(d.optional, []);
});

console.log(passed + ' test passati');
