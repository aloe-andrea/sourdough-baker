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

  return { PHOTOS: PHOTOS, validate: validate, toRecipe: toRecipe };
});
