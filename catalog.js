(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Catalog = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // A few ready recipes for someone who has none yet. Written as plain recipe text, read by RecipeImport like a pasted recipe.
  // a recipe made of stages, see staged.js and the design in docs
  var PANETTONE = {
  "id": "panettone",
  "name": {
    "en": "Classic panettone",
    "it": "Panettone classico"
  },
  "kind": "staged",
  "stages": [
    {
      "id": "aroma",
      "name": {
        "en": "Aroma",
        "it": "Aroma"
      },
      "ingredients": [
        {
          "name": {
            "en": "Honey",
            "it": "Miele"
          },
          "g": 40,
          "type": "other"
        },
        {
          "name": {
            "en": "Zest of an organic orange",
            "it": "Scorza di un’arancia biologica"
          },
          "qty": {
            "en": "1 orange",
            "it": "1 arancia"
          }
        },
        {
          "name": {
            "en": "Zest of an organic lemon",
            "it": "Scorza di un limone biologico"
          },
          "qty": {
            "en": "1 lemon",
            "it": "1 limone"
          }
        },
        {
          "name": {
            "en": "Vanilla pod",
            "it": "Bacello di vaniglia"
          },
          "qty": {
            "en": "1 pod",
            "it": "1 bacello"
          }
        }
      ]
    },
    {
      "id": "starter-liquid",
      "consumed": true,
      "name": {
        "en": "Starter, refresh 1:1:1",
        "it": "Lievito, rinfresco 1:1:1"
      },
      "ingredients": [
        {
          "name": {
            "en": "Liquid starter (100% hydration)",
            "it": "Lievito madre liquido (idratazione 100%)"
          },
          "g": 30,
          "type": "starter",
          "roundUp": true
        },
        {
          "name": {
            "en": "Flour",
            "it": "Farina"
          },
          "g": 30,
          "type": "flour",
          "roundUp": true
        },
        {
          "name": {
            "en": "Water",
            "it": "Acqua"
          },
          "g": 30,
          "type": "water",
          "roundUp": true
        }
      ]
    },
    {
      "id": "starter-solid",
      "consumed": true,
      "name": {
        "en": "Starter, solid",
        "it": "Lievito, solido"
      },
      "ingredients": [
        {
          "name": {
            "en": "Refreshed liquid starter",
            "it": "Lievito liquido rinfrescato"
          },
          "g": 80,
          "type": "starter",
          "roundUp": true
        },
        {
          "name": {
            "en": "Flour",
            "it": "Farina"
          },
          "g": 40,
          "type": "flour",
          "roundUp": true
        }
      ]
    },
    {
      "id": "first",
      "name": {
        "en": "First dough",
        "it": "Primo impasto"
      },
      "ingredients": [
        {
          "name": {
            "en": "Flour 00",
            "it": "Farina 00"
          },
          "g": 500,
          "type": "flour"
        },
        {
          "name": {
            "en": "Water",
            "it": "Acqua"
          },
          "g": 250,
          "type": "water"
        },
        {
          "name": {
            "en": "Solid starter",
            "it": "Lievito solido"
          },
          "g": 120,
          "type": "starter"
        },
        {
          "name": {
            "en": "Sugar",
            "it": "Zucchero"
          },
          "g": 100,
          "type": "other"
        },
        {
          "name": {
            "en": "Egg yolks",
            "it": "Tuorli"
          },
          "g": 100,
          "type": "other"
        },
        {
          "name": {
            "en": "Butter",
            "it": "Burro"
          },
          "g": 150,
          "type": "other"
        }
      ]
    },
    {
      "id": "second",
      "includes": [
        "first",
        "aroma"
      ],
      "name": {
        "en": "Second dough",
        "it": "Secondo impasto"
      },
      "ingredients": [
        {
          "name": {
            "en": "Flour 00",
            "it": "Farina 00"
          },
          "g": 120,
          "type": "flour"
        },
        {
          "name": {
            "en": "Salt",
            "it": "Sale"
          },
          "g": 8,
          "type": "salt"
        },
        {
          "name": {
            "en": "Egg yolks",
            "it": "Tuorli"
          },
          "g": 120,
          "type": "other"
        },
        {
          "name": {
            "en": "Sugar",
            "it": "Zucchero"
          },
          "g": 150,
          "type": "other"
        },
        {
          "name": {
            "en": "Butter",
            "it": "Burro"
          },
          "g": 200,
          "type": "other"
        },
        {
          "name": {
            "en": "Water",
            "it": "Acqua"
          },
          "qty": {
            "en": "up to 100 g, a little at a time",
            "it": "fino a 100 g, poco alla volta"
          },
          "type": "water"
        },
        {
          "name": {
            "en": "Raisins, soaked the day before",
            "it": "Uvetta, ammollata il giorno prima"
          },
          "g": 180,
          "type": "other"
        },
        {
          "name": {
            "en": "Candied orange",
            "it": "Arancia candita"
          },
          "g": 180,
          "type": "other"
        },
        {
          "name": {
            "en": "Candied citron",
            "it": "Cedro candito"
          },
          "g": 90,
          "type": "other"
        }
      ]
    }
  ],
  "steps": [
    {
      "id": "aroma",
      "stage": "aroma",
      "name": {
        "en": "Prepare the aroma",
        "it": "Prepara l’aroma"
      },
      "instructions": {
        "en": "Grate the zest of 1 orange and 1 lemon and mix it with the honey and the seeds of the vanilla pod. Cover and keep it in the fridge for 24 hours.",
        "it": "Grattugia la scorza di 1 arancia e 1 limone e mescolala con il miele e i semi del bacello di vaniglia. Copri e tieni in frigo per 24 ore."
      },
      "signal": {
        "en": "A fragrant, loose paste.",
        "it": "Un composto profumato e morbido."
      },
      "minutes": {
        "min": 1320,
        "target": 1440,
        "max": 1800
      },
      "temperatureFixed": true,
      "photo": "frigo",
      "uses": [
        "aroma"
      ]
    },
    {
      "id": "starter-liquid",
      "stage": "starter-liquid",
      "name": {
        "en": "Refresh the starter 1:1:1",
        "it": "Rinfresca il lievito 1:1:1"
      },
      "instructions": {
        "en": "Refresh the liquid starter with the same weight of flour and of water (100% hydration). Use a tall, narrow jar and mark the level at the base of the dome.",
        "it": "Rinfresca il lievito liquido con lo stesso peso di farina e di acqua (idratazione 100%). Usa un barattolo alto e stretto e segna il livello alla base della cupola."
      },
      "signal": {
        "en": "It doubles in 3 to 3.5 hours.",
        "it": "Raddoppia in 3-3,5 ore."
      },
      "minutes": {
        "min": 180,
        "target": 195,
        "max": 210
      },
      "temperatureFixed": false,
      "photo": "starter",
      "uses": [
        "starter-liquid"
      ]
    },
    {
      "id": "starter-solid",
      "stage": "starter-solid",
      "name": {
        "en": "Make the starter solid",
        "it": "Rendi solido il lievito"
      },
      "instructions": {
        "en": "Take part of the refreshed starter and work it with the flour (1:0.5) until it is smooth and elastic. Press it flat in a container and mark the level.",
        "it": "Prendi una parte del lievito rinfrescato e lavoralo con la farina (1:0,5) fino a un impasto liscio ed elastico. Schiaccialo in un contenitore e segna il livello."
      },
      "signal": {
        "en": "About 2.3 times its volume. It makes 120 g, what the first dough needs.",
        "it": "Circa 2,3 volte il volume. Fa 120 g, quanti ne servono per il primo impasto."
      },
      "minutes": {
        "min": 180,
        "target": 210,
        "max": 240
      },
      "temperatureFixed": false,
      "estimated": true,
      "photo": "starter",
      "uses": [
        "starter-solid"
      ]
    },
    {
      "id": "first-dough",
      "stage": "first",
      "name": {
        "en": "First dough",
        "it": "Primo impasto"
      },
      "instructions": {
        "en": "Whip the sugar into the water, add the flour and mix. Add the solid starter in pieces, then the yolks little by little, and the butter last. Mix for 20 to 25 minutes in a spiral mixer. Then keep it covered at 26 to 28 degrees.",
        "it": "Sbatti lo zucchero nell’acqua, aggiungi la farina e impasta. Unisci il lievito solido a pezzi, poi i tuorli a poco a poco e il burro per ultimo. Impasta 20-25 minuti in impastatrice a spirale. Poi lascia coperto a 26-28 °C."
      },
      "signal": {
        "en": "After 12 hours it is about 1.5 times its volume, without touching the cover.",
        "it": "Dopo 12 ore è circa 1,5 volte il volume, senza toccare il coperchio."
      },
      "minutes": {
        "min": 660,
        "target": 720,
        "max": 780
      },
      "temperatureFixed": true,
      "photo": "impasto",
      "uses": [
        "first"
      ]
    },
    {
      "id": "second-dough",
      "stage": "second",
      "name": {
        "en": "Second dough",
        "it": "Secondo impasto"
      },
      "instructions": {
        "en": "Mix the first dough with the flour and the salt. Add the yolks and the sugar alternately, then the aroma and the butter. Add the water a little at a time, judging by the gloss and the stretch of the dough, and finally the raisins and the candied fruit. Mixing takes 35 to 40 minutes. Rest covered at 26 to 28 degrees for about 1.5 hours.",
        "it": "Mescola il primo impasto con la farina e il sale. Aggiungi i tuorli e lo zucchero alternandoli, poi l’aroma e il burro. Unisci l’acqua poco alla volta, giudicando dalla lucentezza e dall’elasticità, e infine l’uvetta e i canditi. L’impasto richiede 35-40 minuti. Lascia riposare coperto a 26-28 °C per circa 1,5 ore."
      },
      "signal": {
        "en": "Smooth, glossy and stretchy; after the rest it is puffy.",
        "it": "Liscio, lucido ed elastico; dopo il riposo è gonfio."
      },
      "minutes": {
        "min": 125,
        "target": 130,
        "max": 150
      },
      "temperatureFixed": true,
      "photo": "impasto",
      "uses": [
        "second"
      ],
      "includes": [
        "first",
        "aroma"
      ]
    },
    {
      "id": "divide",
      "stage": "second",
      "name": {
        "en": "Divide and round",
        "it": "Dividi e pirla"
      },
      "instructions": {
        "en": "Cut two pieces of {g:1100} each (10% more than the baked weight). Shape each into a tight ball and rest on the bench for about 20 minutes.",
        "it": "Taglia due pezzi da {g:1100} ciascuno (il 10% in più del peso cotto). Forma una palla compatta e lascia riposare sul piano per circa 20 minuti."
      },
      "signal": {
        "en": "Round, tight balls that relax a little.",
        "it": "Palle tonde e tese che si rilassano un poco."
      },
      "minutes": {
        "min": 15,
        "target": 20,
        "max": 30
      },
      "temperatureFixed": true,
      "photo": "forma"
    },
    {
      "id": "shape",
      "stage": "second",
      "name": {
        "en": "Shape and mould",
        "it": "Forma e metti nei pirottini"
      },
      "instructions": {
        "en": "Shape the balls again without tearing the surface and put each in a paper mould. Keep covered at 26 to 28 degrees until the dough is 1 cm below the rim of a low mould, or 2 cm below a tall one.",
        "it": "Rilavora le palle senza strappare la superficie e metti ciascuna in un pirottino. Tieni coperto a 26-28 °C finché l’impasto è a 1 cm dal bordo di un pirottino basso, o a 2 cm da uno alto."
      },
      "signal": {
        "en": "1 to 2 cm below the rim.",
        "it": "A 1-2 cm dal bordo."
      },
      "minutes": {
        "min": 300,
        "target": 330,
        "max": 360
      },
      "temperatureFixed": true,
      "photo": "forma"
    },
    {
      "id": "oven",
      "stage": "second",
      "name": {
        "en": "Heat the oven",
        "it": "Accendi il forno"
      },
      "instructions": {
        "en": "Heat the oven to 165 °C.",
        "it": "Accendi il forno a 165 °C."
      },
      "signal": {
        "en": "The oven is properly hot.",
        "it": "Il forno è ben caldo."
      },
      "minutes": {
        "min": 30,
        "target": 40,
        "max": 45
      },
      "temperatureFixed": true,
      "photo": "forno"
    },
    {
      "id": "bake",
      "stage": "second",
      "name": {
        "en": "Cut and bake",
        "it": "Incidi e inforna"
      },
      "instructions": {
        "en": "Cut a cross on top and put a knob of butter in the centre of the cut. Bake for about 50 minutes at 165 °C, until the core reaches 94 °C. For smaller sizes bake a little less and a little hotter.",
        "it": "Incidi una croce sopra e metti una noce di burro al centro del taglio. Cuoci circa 50 minuti a 165 °C, finché il cuore arriva a 94 °C. Per formati più piccoli cuoci un po’ meno e un po’ più caldo."
      },
      "signal": {
        "en": "Deep golden, core at 94 °C.",
        "it": "Dorato intenso, cuore a 94 °C."
      },
      "minutes": {
        "min": 45,
        "target": 50,
        "max": 55
      },
      "temperatureFixed": true,
      "photo": "cottura"
    },
    {
      "id": "cool",
      "stage": "second",
      "name": {
        "en": "Hang upside down",
        "it": "Appendi a testa in giù"
      },
      "instructions": {
        "en": "As soon as they are out, pierce the base of each mould with a skewer and hang the panettoni upside down to cool for 12 hours. Then wrap them.",
        "it": "Appena sfornati, infilza la base di ogni pirottino con uno spiedo e appendi i panettoni a testa in giù a raffreddare per 12 ore. Poi confezionali."
      },
      "signal": {
        "en": "Cold and firm, ready to wrap.",
        "it": "Freddi e compatti, pronti da confezionare."
      },
      "minutes": {
        "min": 720,
        "target": 720,
        "max": 780
      },
      "temperatureFixed": true,
      "photo": "pane"
    }
  ]
};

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
    },
    {
      id: 'panettone',
      name: { en: 'Classic panettone', it: 'Panettone classico' },
      desc: { en: 'Starter, two doughs, two days, two panettoni of 1 kg', it: 'Lievito madre, due impasti, due giorni, due panettoni da 1 kg' },
      staged: PANETTONE
    }
  ];

  function find(id) { return LIST.filter(function (r) { return r.id === id; })[0] || null; }
  function text(id, lang) { var r = find(id); return r && r.text ? (r.text[lang] || r.text.en) : ''; }

  return { LIST: LIST, find: find, text: text };
});
