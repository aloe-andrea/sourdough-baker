(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Catalog = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // A few ready recipes for someone who has none yet. Written as plain recipe text, read by RecipeImport like a pasted recipe.
  var LIST = [
    {
      id: 'country-loaf',
      name: { en: 'Country loaf', it: 'Pane di campagna' },
      desc: { en: 'Starter, folds, a night in the fridge', it: 'Pasta madre, pieghe, una notte in frigo' },
      text: {
        en: 'Recipe: Country loaf\n\nIngredients\n450 g bread flour\n50 g whole wheat flour\n375 g water\n100 g active starter\n10 g salt\n\nMethod\n1. Autolyse the flour and water for 45 minutes.\n2. Mix in the starter and salt.\n3. Bulk ferment for 4-6 hours with 3 stretch and folds every 30 minutes.\n4. Pre-shape and rest for 20 minutes, then shape.\n5. Proof in the fridge overnight, 8-12 hours.\n6. Preheat the oven to 250°C for 45 minutes.\n7. Bake covered for 20 minutes, then uncovered for 25 minutes.\n8. Cool for 1 hour.',
        it: 'Ricetta: Pane di campagna\n\nIngredienti\n450 g di farina forte\n50 g di farina integrale\n375 g di acqua\n100 g di lievito madre attivo\n10 g di sale\n\nProcedimento\n1. Autolisi di farina e acqua per 45 minuti.\n2. Incorpora il lievito e il sale.\n3. Fermentazione di massa per 4-6 ore con 3 pieghe ogni 30 minuti.\n4. Preforma e riposo di 20 minuti, poi formatura.\n5. Lievitazione in frigo per tutta la notte, 8-12 ore.\n6. Preriscalda il forno a 250°C per 45 minuti.\n7. Cuoci coperto per 20 minuti, poi scoperto per 25 minuti.\n8. Raffredda per 1 ora.'
      }
    },
    {
      id: 'pizza',
      name: { en: 'Pizza', it: 'Pizza' },
      desc: { en: 'Fresh yeast, ready in an afternoon', it: 'Lievito di birra, pronta in un pomeriggio' },
      text: {
        en: 'Recipe: Pizza\n\nIngredients\n500 g bread flour\n325 g water\n3 g fresh yeast\n10 g salt\n\nMethod\n1. Mix the dough until smooth.\n2. Let it rise for 1-2 hours.\n3. Shape the pizzas and rest for 30 minutes.\n4. Preheat the oven to 250°C for 45 minutes.\n5. Bake for 10 minutes.',
        it: 'Ricetta: Pizza\n\nIngredienti\n500 g di farina forte\n325 g di acqua\n3 g di lievito di birra fresco\n10 g di sale\n\nProcedimento\n1. Impasta fino a ottenere un composto liscio.\n2. Lascia lievitare per 1-2 ore.\n3. Forma le pizze e lascia riposare per 30 minuti.\n4. Preriscalda il forno a 250°C per 45 minuti.\n5. Cuoci per 10 minuti.'
      }
    },
    {
      id: 'focaccia',
      name: { en: 'Focaccia', it: 'Focaccia' },
      desc: { en: 'Fresh yeast, olive oil, two folds', it: 'Lievito di birra, olio, due pieghe' },
      text: {
        en: 'Recipe: Focaccia\n\nIngredients\n500 g bread flour\n400 g water\n5 g fresh yeast\n12 g salt\n30 g olive oil\n\nMethod\n1. Mix the flour, water and yeast, then add the salt and the oil.\n2. Bulk ferment for 2-3 hours with 2 stretch and folds every 30 minutes.\n3. Spread the dough in the pan and proof for 45 minutes.\n4. Preheat the oven to 230°C for 30 minutes.\n5. Bake for 25 minutes.',
        it: 'Ricetta: Focaccia\n\nIngredienti\n500 g di farina forte\n400 g di acqua\n5 g di lievito di birra fresco\n12 g di sale\n30 g di olio d’oliva\n\nProcedimento\n1. Mescola farina, acqua e lievito, poi aggiungi il sale e l’olio.\n2. Fermentazione di massa per 2-3 ore con 2 pieghe ogni 30 minuti.\n3. Stendi l’impasto nella teglia e lascia lievitare per 45 minuti.\n4. Preriscalda il forno a 230°C per 30 minuti.\n5. Cuoci per 25 minuti.'
      }
    }
  ];

  function find(id) { return LIST.filter(function (r) { return r.id === id; })[0] || null; }
  function text(id, lang) { var r = find(id); return r ? (r.text[lang] || r.text.en) : ''; }

  return { LIST: LIST, find: find, text: text };
});
