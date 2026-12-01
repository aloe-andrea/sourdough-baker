(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Blocks = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // A recipe made of blocks: each block has its own ingredients and steps. A block's `needs` lists
  // the step of another block that uses this block's result: { block, step }. The block that nobody
  // needs is the final one. The planner and the cards read these helpers.

  function byId(blocks) {
    var m = {};
    (blocks || []).forEach(function (b) { if (m[b.id] == null) m[b.id] = b; });
    return m;
  }

  function finalId(blocks) {
    var f = (blocks || []).filter(function (b) { return !(b.needs && b.needs.length); });
    return f.length === 1 ? f[0].id : null;
  }

  // Consumers before producers: the final block first, then the blocks that feed it, and so on.
  // null when a chain of needs loops or names a block that does not exist.
  function order(blocks) {
    var map = byId(blocks), state = {}, out = [], bad = false;
    function visit(id) {
      if (bad || state[id] === 2) return;
      if (state[id] === 1 || map[id] == null) { bad = true; return; }
      state[id] = 1;
      (map[id].needs || []).forEach(function (n) { visit(n.block); });
      state[id] = 2;
      out.push(id);
    }
    (blocks || []).forEach(function (b) { visit(b.id); });
    return bad ? null : out;
  }

  // step id -> { block, i } where i is the position of the step in its block
  function stepIndex(blocks) {
    var idx = {};
    (blocks || []).forEach(function (b) {
      (b.steps || []).forEach(function (s, i) { idx[s.id] = { block: b.id, i: i }; });
    });
    return idx;
  }

  // ids of the blocks whose result the given step uses
  function feeders(blocks, stepId) {
    return (blocks || []).filter(function (b) {
      return (b.needs || []).some(function (n) { return n.step === stepId; });
    }).map(function (b) { return b.id; });
  }

  // Steps that have to be done again when this step is redone: the step itself, the later steps of
  // its block, and the same for every step that the block's result feeds into.
  function dependentSteps(blocks, stepId) {
    var map = byId(blocks), idx = stepIndex(blocks), seen = {}, out = [];
    function walk(sid) {
      if (seen[sid] || idx[sid] == null) return;
      seen[sid] = true;
      out.push(sid);
      var b = map[idx[sid].block];
      (b.steps || []).slice(idx[sid].i + 1).forEach(function (s) { walk(s.id); });
      (b.needs || []).forEach(function (n) { walk(n.step); });
    }
    walk(stepId);
    return out;
  }

  return { finalId: finalId, order: order, stepIndex: stepIndex, feeders: feeders, dependentSteps: dependentSteps };
});
