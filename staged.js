(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./blocks.js'));
  else root.Staged = factory(root.Blocks);
})(typeof self !== 'undefined' ? self : this, function (Blocks) {
  'use strict';

  // A recipe made of blocks (for example a panettone: starter, aroma, first dough, second dough).
  // normalize() reads the blocks shape, or the older stages shape, and returns blocks.
  // validate() checks one, toRecipe() turns a good one into what the app saves.
  var PHOTOS = ['starter', 'impasto', 'pieghe', 'bulk', 'forma', 'frigo', 'forno', 'cottura', 'pane'];
  var ID = /^[a-z0-9-]+$/;

  function isObj(x) { return x && typeof x === 'object' && !Array.isArray(x); }
  function arr(x) { return Array.isArray(x) ? x : []; }
  function clone(x) { return x === undefined ? undefined : JSON.parse(JSON.stringify(x)); }
  function err(list, code, detail) { list.push({ code: code, detail: detail == null ? '' : String(detail) }); }

  // Returns { recipe, unresolved } in the blocks shape, or null when the input is not a recipe.
  // Legacy stages shape: each stage becomes a block and its steps are the flat steps with that stage.
  // A stage that another stage includes gets a `needs` on the step that includes it. A consumed stage
  // that nobody includes is needed by the first step of the next block. References to a missing
  // block are kept in `unresolved`, so validate can report them.
  function normalize(obj) {
    if (!isObj(obj)) return null;
    var unresolved = [];
    if (Array.isArray(obj.blocks)) {
      var copy = clone(obj);
      copy.blocks.forEach(function (b) {
        if (!isObj(b)) return;
        b.needs = arr(b.needs); b.steps = arr(b.steps);
        b.steps.forEach(function (s) { if (isObj(s)) s.stage = b.id; });
      });
      return { recipe: copy, unresolved: unresolved };
    }
    if (!Array.isArray(obj.stages) || !Array.isArray(obj.steps)) return null;

    var rec = {};
    Object.keys(obj).forEach(function (k) { if (k !== 'stages' && k !== 'steps') rec[k] = clone(obj[k]); });
    var blocks = obj.stages.map(function (st) {
      var s = isObj(st) ? st : {};
      return { id: s.id, name: clone(s.name), consumed: !!s.consumed, ingredients: clone(arr(s.ingredients)), needs: [], steps: [] };
    });
    var byBlock = {};
    blocks.forEach(function (b) { if (typeof b.id === 'string' && byBlock[b.id] == null) byBlock[b.id] = b; });
    function addNeed(from, to) {
      if (!from.needs.some(function (n) { return n.block === to.block && n.step === to.step; })) from.needs.push(to);
    }

    obj.steps.forEach(function (st) {
      var s = isObj(st) ? st : {};
      var b = typeof s.stage === 'string' ? byBlock[s.stage] : null;
      if (!b) { unresolved.push({ detail: s.id + ' in ' + s.stage }); return; }
      var step = clone(s); step.stage = b.id; b.steps.push(step);
    });
    blocks.forEach(function (b) {
      b.steps.forEach(function (s) {
        arr(s.includes).forEach(function (inc) {
          var from = byBlock[inc];
          if (from && from !== b) addNeed(from, { block: b.id, step: s.id });
        });
      });
    });
    obj.stages.forEach(function (st) {
      var b = isObj(st) && typeof st.id === 'string' ? byBlock[st.id] : null;
      if (!b) return;
      arr(st.includes).forEach(function (inc) {
        var from = byBlock[inc];
        if (!from) { unresolved.push({ detail: b.id + ' includes ' + inc }); return; }
        var covered = b.steps.some(function (s) { return arr(s.includes).indexOf(inc) >= 0; });
        if (!covered && from !== b && b.steps.length) addNeed(from, { block: b.id, step: b.steps[0].id });
      });
    });
    // The old flat steps ran one after the other in stage order, so every block that nobody includes is
    // needed by the first step of the next block that has steps; only the last block stays final.
    blocks.forEach(function (b, k) {
      if (b.needs.length) return;
      for (var j = k + 1; j < blocks.length; j++) {
        if (blocks[j].steps.length) { addNeed(b, { block: blocks[j].id, step: blocks[j].steps[0].id }); break; }
      }
    });

    rec.blocks = blocks;
    rec.finalBlock = blocks.filter(function (b) { return !b.needs.length; }).length === 1
      ? blocks.filter(function (b) { return !b.needs.length; })[0].id : null;
    return { recipe: rec, unresolved: unresolved };
  }

  function validate(obj) {
    var errors = [];
    var n = normalize(obj);
    var blocks = n ? n.recipe.blocks : [];
    if (!blocks.length) { err(errors, 'staged-shape'); return { ok: false, errors: errors }; }
    n.unresolved.forEach(function (u) { err(errors, 'step-ref', u.detail); });

    var blockIdx = {};
    blocks.forEach(function (b, i) {
      if (!isObj(b) || typeof b.id !== 'string' || !ID.test(b.id) || blockIdx[b.id] != null) { err(errors, 'block-id', isObj(b) ? b.id : i); return; }
      blockIdx[b.id] = i;
    });
    var seen = {};
    blocks.forEach(function (b) {
      if (!isObj(b)) return;
      if (!arr(b.steps).length && !arr(b.ingredients).length) err(errors, 'staged-shape', 'block ' + b.id);
      arr(b.ingredients).forEach(function (ing, k) {
        var ok = isObj(ing) && ((ing.g != null && typeof ing.g === 'number' && ing.g >= 0) || (ing.g == null && ing.qty != null));
        if (!ok) err(errors, 'ingredient', b.id + ' #' + (k + 1));
      });
      arr(b.steps).forEach(function (s, i) {
        var id = isObj(s) ? s.id : null;
        if (typeof id !== 'string' || !ID.test(id) || id.indexOf('rinfresco') === 0 || seen[id]) { err(errors, 'step-id', id == null ? '#' + (i + 1) : id); return; }
        seen[id] = true;
        [].concat(s.uses || [], s.includes || []).forEach(function (r) { if (blockIdx[r] == null) err(errors, 'step-ref', id + ' refers to ' + r); });
        var m = s.minutes;
        if (!isObj(m) || !(m.min > 0) || !(m.target >= m.min) || !(m.max >= m.target)) err(errors, 'minutes', id);
      });
      arr(b.needs).forEach(function (nd) {
        var t = isObj(nd) && blockIdx[nd.block] != null ? blocks[blockIdx[nd.block]] : null;
        var ok = !!t && arr(t.steps).some(function (s) { return isObj(s) && s.id === nd.step; });
        if (!ok) err(errors, 'needs-ref', b.id + ' needs ' + (isObj(nd) ? nd.block + '/' + nd.step : nd));
      });
    });
    var finals = blocks.filter(function (b) { return isObj(b) && !arr(b.needs).length; });
    if (finals.length !== 1) err(errors, 'final-block', finals.length);
    var hasRefErr = errors.some(function (e) { return e.code === 'needs-ref' || e.code === 'block-id'; });
    if (!hasRefErr && !Blocks.order(blocks.filter(isObj))) err(errors, 'needs-cycle');
    return { ok: !errors.length, errors: errors };
  }

  function toRecipe(obj) {
    var v = validate(obj);
    if (!v.ok) return { recipe: null, errors: v.errors };
    var rec = normalize(obj).recipe;
    rec.kind = 'staged';
    rec.steps = [];
    rec.blocks.forEach(function (b) {
      b.steps.forEach(function (s) {
        if (PHOTOS.indexOf(s.photo) < 0) s.photo = 'pane';
        rec.steps.push(s);
      });
    });
    rec.ingredients = [];
    rec.blocks.forEach(function (b) {
      if (b.consumed) return;
      arr(b.ingredients).forEach(function (i) {
        if (i.g != null) rec.ingredients.push({ name: (i.name && (i.name.en || i.name.it)) || '', g: i.g, type: i.type || 'other' });
      });
    });
    // The stages view (each block with the blocks it takes in) is what Recipe.fromStaged reads for now.
    rec.stages = rec.blocks.map(function (b) {
      var feeds = rec.blocks.filter(function (x) {
        return !x.consumed && arr(x.needs).some(function (nd) { return nd.block === b.id; });
      });
      return { id: b.id, name: b.name, consumed: !!b.consumed, ingredients: b.ingredients, includes: feeds.map(function (x) { return x.id; }) };
    });
    return { recipe: rec, errors: [] };
  }

  var PROMPT = {
    en: 'If the recipe is made of several parts (for example a panettone: starter, aroma, first dough, second dough), do NOT use the structure above. Answer instead with one JSON object like this: {"name": "Recipe name", "finalBlock": "second", "blocks": [{"id": "first", "name": {"en": "First dough", "it": "Primo impasto"}, "consumed": false, "needs": [{"block": "second", "step": "second-dough"}], "ingredients": [{"name": {"en": "Flour", "it": "Farina"}, "g": 500, "type": "flour"}, {"name": {"en": "Orange zest", "it": "Scorza di arancia"}, "qty": {"en": "1 orange", "it": "1 arancia"}}], "steps": [{"id": "first-dough", "name": {"en": "First dough", "it": "Primo impasto"}, "instructions": {"en": "Mix, then keep covered at 26 to 28 degrees.", "it": "Impasta, poi lascia coperto a 26-28 gradi."}, "signal": {"en": "About 1.5 times the volume.", "it": "Circa 1,5 volte il volume."}, "minutes": {"min": 660, "target": 720, "max": 780}, "temperatureFixed": true, "photo": "impasto", "uses": ["first"], "includes": []}]}, {"id": "second", "name": {"en": "Second dough", "it": "Secondo impasto"}, "consumed": false, "needs": [], "ingredients": [], "steps": []}]}. The second block is written the same way with its own steps. Rules: each block is one part with its own ingredients and steps. Ids use lowercase letters, digits and hyphens, and step ids are unique in the whole recipe. "needs" lists the step of another block that uses this block result. Exactly one block has no needs: that block is "finalBlock". A block used up before the main doughs (such as a starter refresh) has "consumed": true. All grams for the whole recipe as written. "type" is one of flour, water, starter, yeast, salt, other. An ingredient without a weight uses "qty" instead of "g". In a step, "uses" lists the blocks whose ingredients the step shows, and "includes" lists blocks added as a whole. Each step is the moment you act; "minutes" is the waiting time in minutes until the next step. "temperatureFixed" is true when the step happens at a set temperature, not the kitchen. "photo" is one of starter, impasto, pieghe, bulk, forma, frigo, forno, cottura, pane. Write every text in English and Italian.',
    it: 'Se la ricetta e composta da piu parti (per esempio un panettone: lievito, aroma, primo impasto, secondo impasto), NON usare la struttura sopra. Rispondi invece con un solo oggetto JSON cosi: {"name": "Nome ricetta", "finalBlock": "second", "blocks": [{"id": "first", "name": {"en": "First dough", "it": "Primo impasto"}, "consumed": false, "needs": [{"block": "second", "step": "second-dough"}], "ingredients": [{"name": {"en": "Flour", "it": "Farina"}, "g": 500, "type": "flour"}, {"name": {"en": "Orange zest", "it": "Scorza di arancia"}, "qty": {"en": "1 orange", "it": "1 arancia"}}], "steps": [{"id": "first-dough", "name": {"en": "First dough", "it": "Primo impasto"}, "instructions": {"en": "Mix, then keep covered at 26 to 28 degrees.", "it": "Impasta, poi lascia coperto a 26-28 gradi."}, "signal": {"en": "About 1.5 times the volume.", "it": "Circa 1,5 volte il volume."}, "minutes": {"min": 660, "target": 720, "max": 780}, "temperatureFixed": true, "photo": "impasto", "uses": ["first"], "includes": []}]}, {"id": "second", "name": {"en": "Second dough", "it": "Secondo impasto"}, "consumed": false, "needs": [], "ingredients": [], "steps": []}]}. Il secondo blocco si scrive allo stesso modo, con i suoi passi. Regole: ogni blocco e una parte con i propri ingredienti e passi. Gli id usano lettere minuscole, cifre e trattini, e gli id dei passi sono unici in tutta la ricetta. "needs" elenca il passo di un altro blocco che usa il risultato di questo blocco. Esattamente un blocco non ha needs: quel blocco e "finalBlock". Un blocco che si esaurisce prima degli impasti principali (come un rinfresco del lievito) ha "consumed": true. Tutti i grammi per l intera ricetta come scritta. "type" e uno tra flour, water, starter, yeast, salt, other. Un ingrediente senza peso usa "qty" al posto di "g". In un passo, "uses" elenca i blocchi di cui il passo mostra gli ingredienti, e "includes" elenca blocchi aggiunti per intero. Ogni passo e il momento in cui agisci; "minutes" e l attesa in minuti fino al passo dopo. "temperatureFixed" e true quando il passo avviene a una temperatura fissa, non quella della cucina. "photo" e uno tra starter, impasto, pieghe, bulk, forma, frigo, forno, cottura, pane. Scrivi ogni testo in inglese e in italiano.'
  };
  function promptFor(lang) { return PROMPT[lang] || PROMPT.en; }

  return { PHOTOS: PHOTOS, normalize: normalize, validate: validate, toRecipe: toRecipe, promptFor: promptFor };
});
