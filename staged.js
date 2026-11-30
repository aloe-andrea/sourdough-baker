(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Staged = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // A recipe made of stages (for example a panettone: starter, aroma, first dough, second dough).
  // validate() checks one, toRecipe() turns a good one into what the app saves.
  var PHOTOS = ['starter', 'impasto', 'pieghe', 'bulk', 'forma', 'frigo', 'forno', 'cottura', 'pane'];
  var ID = /^[a-z0-9-]+$/;

  function isObj(x) { return x && typeof x === 'object' && !Array.isArray(x); }
  function err(list, code, detail) { list.push({ code: code, detail: detail == null ? '' : String(detail) }); }

  function validate(obj) {
    var errors = [];
    if (!isObj(obj) || !Array.isArray(obj.stages) || !obj.stages.length || !Array.isArray(obj.steps) || !obj.steps.length) {
      err(errors, 'staged-shape'); return { ok: false, errors: errors };
    }
    var stageIdx = {};
    obj.stages.forEach(function (st, i) {
      if (!isObj(st) || typeof st.id !== 'string' || !ID.test(st.id) || stageIdx[st.id] != null) { err(errors, 'stage-id', isObj(st) ? st.id : i); return; }
      stageIdx[st.id] = i;
    });
    obj.stages.forEach(function (st, i) {
      if (!isObj(st) || stageIdx[st.id] !== i) return;
      (st.includes || []).forEach(function (id) {
        if (stageIdx[id] == null) err(errors, 'step-ref', 'stage ' + st.id + ' includes ' + id);
        else if (stageIdx[id] >= i) err(errors, 'include-order', st.id + ' includes ' + id);
      });
      (st.ingredients || []).forEach(function (ing, k) {
        var ok = isObj(ing) && ((ing.g != null && typeof ing.g === 'number' && ing.g >= 0) || (ing.g == null && ing.qty != null));
        if (!ok) err(errors, 'ingredient', st.id + ' #' + (k + 1));
      });
    });
    var seen = {};
    obj.steps.forEach(function (s, i) {
      var id = isObj(s) ? s.id : null;
      if (typeof id !== 'string' || !ID.test(id) || id.indexOf('rinfresco') === 0 || seen[id]) { err(errors, 'step-id', id == null ? '#' + (i + 1) : id); return; }
      seen[id] = true;
      if (stageIdx[s.stage] == null) err(errors, 'step-stage', id + ' in ' + s.stage);
      (s.uses || []).concat(s.includes || []).forEach(function (r) { if (stageIdx[r] == null) err(errors, 'step-ref', id + ' uses ' + r); });
      var m = s.minutes;
      if (!isObj(m) || !(m.min > 0) || !(m.target >= m.min) || !(m.max >= m.target)) err(errors, 'minutes', id);
    });
    return { ok: !errors.length, errors: errors };
  }

  function toRecipe(obj) {
    var v = validate(obj);
    if (!v.ok) return { recipe: null, errors: v.errors };
    var rec = JSON.parse(JSON.stringify(obj));
    rec.kind = 'staged';
    rec.steps.forEach(function (s) { if (PHOTOS.indexOf(s.photo) < 0) s.photo = 'pane'; });
    rec.ingredients = [];
    rec.stages.forEach(function (st) {
      if (st.consumed) return;
      (st.ingredients || []).forEach(function (i) {
        if (i.g != null) rec.ingredients.push({ name: (i.name && (i.name.en || i.name.it)) || '', g: i.g, type: i.type || 'other' });
      });
    });
    return { recipe: rec, errors: [] };
  }


  var PROMPT = {
    en: 'If the recipe is made of several doughs or stages (for example a panettone: starter, first dough, second dough), do NOT use the structure above. Answer instead with one JSON object like this: {"name": "Recipe name", "stages": [{"id": "first", "name": {"en": "First dough", "it": "Primo impasto"}, "consumed": false, "includes": [], "ingredients": [{"name": {"en": "Flour", "it": "Farina"}, "g": 500, "type": "flour"}, {"name": {"en": "Orange zest", "it": "Scorza di arancia"}, "qty": {"en": "1 orange", "it": "1 arancia"}}]}], "steps": [{"id": "first-dough", "stage": "first", "name": {"en": "First dough", "it": "Primo impasto"}, "instructions": {"en": "Mix, then keep covered at 26 to 28 degrees.", "it": "Impasta, poi lascia coperto a 26-28 gradi."}, "signal": {"en": "About 1.5 times the volume.", "it": "Circa 1,5 volte il volume."}, "minutes": {"min": 660, "target": 720, "max": 780}, "temperatureFixed": true, "photo": "impasto", "uses": ["first"], "includes": []}]}. Rules: ids use lowercase letters, digits and hyphens. All grams for the whole recipe as written. "type" is one of flour, water, starter, yeast, salt, other. An ingredient without a weight uses "qty" instead of "g". A stage that is used up before the main doughs (such as a starter refresh) has "consumed": true. A later stage lists the earlier stages it contains in "includes" (the second dough includes the first). Each step is the moment you act; "minutes" is the waiting time in minutes until the next step. "temperatureFixed" is true when the step happens at a set temperature, not the kitchen. "photo" is one of starter, impasto, pieghe, bulk, forma, frigo, forno, cottura, pane. Write every text in English and Italian.',
    it: 'Se la ricetta e composta da piu impasti o fasi (per esempio un panettone: lievito, primo impasto, secondo impasto), NON usare la struttura sopra. Rispondi invece con un solo oggetto JSON cosi: {"name": "Nome ricetta", "stages": [{"id": "first", "name": {"en": "First dough", "it": "Primo impasto"}, "consumed": false, "includes": [], "ingredients": [{"name": {"en": "Flour", "it": "Farina"}, "g": 500, "type": "flour"}, {"name": {"en": "Orange zest", "it": "Scorza di arancia"}, "qty": {"en": "1 orange", "it": "1 arancia"}}]}], "steps": [{"id": "first-dough", "stage": "first", "name": {"en": "First dough", "it": "Primo impasto"}, "instructions": {"en": "Mix, then keep covered at 26 to 28 degrees.", "it": "Impasta, poi lascia coperto a 26-28 gradi."}, "signal": {"en": "About 1.5 times the volume.", "it": "Circa 1,5 volte il volume."}, "minutes": {"min": 660, "target": 720, "max": 780}, "temperatureFixed": true, "photo": "impasto", "uses": ["first"], "includes": []}]}. Regole: gli id usano lettere minuscole, cifre e trattini. Tutti i grammi per l intera ricetta come scritta. "type" e uno tra flour, water, starter, yeast, salt, other. Un ingrediente senza peso usa "qty" al posto di "g". Una fase che si esaurisce prima degli impasti principali (come un rinfresco del lievito) ha "consumed": true. Una fase successiva elenca in "includes" le fasi precedenti che contiene (il secondo impasto include il primo). Ogni passo e il momento in cui agisci; "minutes" e l attesa in minuti fino al passo dopo. "temperatureFixed" e true quando il passo avviene a una temperatura fissa, non quella della cucina. "photo" e uno tra starter, impasto, pieghe, bulk, forma, frigo, forno, cottura, pane. Scrivi ogni testo in inglese e in italiano.'
  };
  function promptFor(lang) { return PROMPT[lang] || PROMPT.en; }

  return { PHOTOS: PHOTOS, validate: validate, toRecipe: toRecipe, promptFor: promptFor };
});
