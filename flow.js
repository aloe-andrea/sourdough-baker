(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./blocks.js'));
  else root.Flow = factory(root.Blocks);
})(typeof self !== 'undefined' ? self : this, function (Blocks) {
  'use strict';

  // Which screen opens, which old saved screen names still make sense, and what the Confirm step reports.
  var VIEWS = ['welcome', 'import', 'suggest', 'leaven', 'ai', 'card', 'review', 'lit', 'recipes', 'home', 'advanced', 'confirm', 'now', 'plan', 'ingredients'];
  var COOK = ['now', 'plan', 'ingredients'];

  function hm(s) { var p = String(s).split(':'); return (+p[0]) * 60 + (+p[1] || 0); }

  // quiet = { start: 'HH:MM', end: 'HH:MM' }; the window may wrap midnight. Start is inside, end is outside.
  function isNight(ms, quiet) {
    if (!quiet) return false;
    var d = new Date(ms), m = d.getHours() * 60 + d.getMinutes(), a = hm(quiet.start), b = hm(quiet.end);
    return a <= b ? (m >= a && m < b) : (m >= a || m < b);
  }

  function hasRecipe(state) {
    return !!(state && (state.recipes || []).some(function (r) { return r.id === state.recipeId; }));
  }

  function startView(state, planOk) {
    if (state && state.started && planOk && hasRecipe(state)) return 'now';
    if (state && !state.welcomed && !hasRecipe(state)) return 'welcome';   // the very first launch
    return 'import';   // a new bake always starts from the recipe; the last recipe is offered there
  }

  function migrateView(view, state, planOk) {
    var fallback = hasRecipe(state) ? 'home' : 'import';
    if (COOK.indexOf(view) >= 0) return state && state.started && planOk && hasRecipe(state) ? view : fallback;
    if (VIEWS.indexOf(view) >= 0) return hasRecipe(state) || ['import', 'ai', 'welcome', 'suggest'].indexOf(view) >= 0 ? view : 'import';
    return fallback;
  }

  // steps not done yet whose action moment is in the quiet window
  function nightSteps(plan, quiet) {
    return ((plan && plan.steps) || []).filter(function (s) { return !s.fatto && s.inizio != null && isNight(s.inizio, quiet); })
      .map(function (s) { return { at: s.inizio, name: s.nome }; });
  }

  function summary(plan, state) {
    var steps = (plan && plan.steps) || [];
    var first = steps.filter(function (s) { return !s.fatto && s.inizio != null; })[0] || null;
    return {
      firstAt: first ? first.inizio : null,
      firstName: first ? first.nome : null,
      readyAt: plan && plan.target != null ? plan.target : null,
      nightSteps: nightSteps(plan, state && state.quiet),
      notices: (plan && plan.avvisi) || []
    };
  }

  // ---------- cooking several blocks at once ----------
  // done is the map { stepId: time }. A step can be acted on when the steps before it in its block are
  // done and the last step of every block that feeds it is done. A flat plan (no blocks) has one active
  // step: the first one not done.
  function activeSteps(plan, blocks, done) {
    var steps = ((plan && plan.steps) || []).filter(function (s) { return !s.fatto && done[s.id] == null; });
    if (!blocks || !blocks.length || !steps.length || steps[0].block == null) return steps.slice(0, 1);
    var byId = {};
    blocks.forEach(function (b) { byId[b.id] = b; });
    var isDone = function (id) { return done[id] != null; };
    function lastDone(blockId) {
      var st = byId[blockId].steps;
      return !st.length || isDone(st[st.length - 1].id);   // a block with only ingredients has nothing to do
    }
    return steps.filter(function (s) {
      var b = byId[s.block], i = b.steps.map(function (x) { return x.id; }).indexOf(s.id);
      for (var k = 0; k < i; k++) if (!isDone(b.steps[k].id)) return false;
      return Blocks.feeders(blocks, s.id).every(lastDone);
    }).sort(function (a, b) { return a.inizio - b.inizio; });
  }

  // Make a step the current one: the steps before it in its block, and every block that feeds those
  // steps (and their own feeders), count as done. Returns the new done map and how many steps were added.
  function setCurrent(blocks, done, stepId, now) {
    var idx = Blocks.stepIndex(blocks), at = idx[stepId];
    var next = Object.assign({}, done), count = 0;
    if (!at) return { done: next, count: 0 };
    var byId = {};
    blocks.forEach(function (b) { byId[b.id] = b; });
    function mark(id) { if (next[id] == null) { next[id] = now; count++; } }
    function finish(blockId) {
      byId[blockId].steps.forEach(function (s) { mark(s.id); Blocks.feeders(blocks, s.id).forEach(finish); });
    }
    byId[at.block].steps.forEach(function (s, i) {
      if (i > at.i) return;
      Blocks.feeders(blocks, s.id).forEach(finish);
      if (i < at.i) mark(s.id);
    });
    return { done: next, count: count };
  }

  // Go back to a step: it, the later steps of its block, and everything fed from them are not done any more.
  function restart(blocks, done, stepId) {
    var drop = {};
    Blocks.dependentSteps(blocks, stepId).forEach(function (id) { drop[id] = true; });
    var next = {};
    Object.keys(done).forEach(function (k) { if (!drop[k]) next[k] = done[k]; });
    return next;
  }

  return { VIEWS: VIEWS, isNight: isNight, startView: startView, migrateView: migrateView, nightSteps: nightSteps, summary: summary,
           activeSteps: activeSteps, setCurrent: setCurrent, restart: restart };
});
