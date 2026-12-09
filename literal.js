(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./recipeimport.js'));
  else root.Literal = factory(root.RecipeImport);
})(typeof self !== 'undefined' ? self : this, function (RI) {
  'use strict';

  // "Follow the recipe": every written step of a recipe page or pasted text becomes one step, with its own
  // words and the times written in it. Nothing is mapped onto the phases of a plain bread.
  // The result has the shape of a recipe made of blocks (one block), so the app plans and cooks it like any other.

  var HEAD_ING = /^\s*(ingredienti|ingredients|ingrediënten)\b/i;
  var HEAD_METHOD = /^\s*(preparazione|procedimento|metodo|method|instructions|directions|istruzioni|come si prepara|how to make)\b/i;
  var TAIL = /^\s*(se volete|se preferite|se desiderate|se vuoi|in alternativa|facoltativ|opzional|consiglio|consigli|nota\b|note\b|conservazione|if you like|if you prefer|optional|tip\b|notes?\b|storage)/i;
  var NIGHT = /(tutta la notte|per una notte|overnight|per tutta la notte)/i;

  // photo numbers such as " 3 ." or " 12 ," that some recipe sites leave in the text
  function cleanText(s) {
    return String(s || '').replace(/[ \t]+/g, ' ')
      .replace(/\s\d{1,2}(?=\s*(?:[.,;:!?)]|$))/g, '')
      .replace(/\s+([.,;:!?])/g, '$1')
      .replace(/\s{2,}/g, ' ').trim();
  }

  // lines that continue the sentence of the line before (a page cut in the middle of a step)
  function mergeLines(lines) {
    var out = [];
    lines.forEach(function (l) {
      var prev = out[out.length - 1];
      if (prev && /^[a-zàèéìòù]/.test(l) && !/[.!?]\s*$/.test(prev)) out[out.length - 1] = prev + ' ' + l;
      else out.push(l);
    });
    return out;
  }

  // A short title that says what to do: the first action of the step ("Mescolate con una frusta fino a..."
  // becomes "Mescola con una frusta"). Italian "voi" commands are turned into "tu" commands; other
  // languages keep the first words of the sentence.
  var IRREG = { date: 'Dai', fate: 'Fai', coprite: 'Copri', scoprite: 'Scopri', aprite: 'Apri', servite: 'Servi', partite: 'Parti', sentite: 'Senti' };
  var STOP = /(,|;|:|\(| fino | finch[eé] | per circa | per almeno | in modo | cos[iì] | quando | non appena | dopodich[eé] | poi | mentre | nel frattempo | utilizzando | aiutandovi )/i;
  function imperative(w) {
    var low = w.toLowerCase().replace(/[.,;:!?]+$/, '');
    if (IRREG[low]) return IRREG[low];
    var m = low.match(/^(.+?)(ate|ete|ite)(lo|la|li|le|ne|ci|gli|vi)?$/);
    if (!m || m[1].length < 2) return null;
    var base = low.slice(0, low.length - (m[3] ? m[3].length : 0));
    var v = IRREG[base];
    if (!v) v = m[2] === 'ate' ? m[1] + 'a' : m[2] === 'ete' ? m[1] + 'i' : m[1] + 'isci';
    return v.charAt(0).toUpperCase() + v.slice(1);
  }
  function stepName(text) {
    var first = (text.split(/(?<=[.!?])\s/)[0] || text).replace(/[.!?]+$/, '');
    var ws = first.split(/\s+/), at = -1, verb = null;
    for (var i = 0; i < ws.length && i < 14; i++) {
      var v = imperative(ws[i]);
      if (v && (ws[i].length > 4 || IRREG[ws[i].toLowerCase()])) { at = i; verb = v; break; }
    }
    var phrase;
    if (verb) {
      var rest = ws.slice(at + 1).join(' ');
      var cut = rest.search(STOP);
      if (cut >= 0) rest = rest.slice(0, cut);
      rest = rest.replace(/^poi /i, '');
      var rw = rest.split(/\s+/), ae = -1;
      rw.forEach(function (x, k) { if (ae < 0 && k > 0 && /^e$/i.test(rw[k - 1]) && imperative(x)) ae = k - 1; });
      if (ae >= 0) rest = rw.slice(0, ae).join(' ');
      phrase = (verb + ' ' + rest).trim();
    } else {
      phrase = first.split(STOP)[0].trim() || first;
      phrase = phrase.charAt(0).toUpperCase() + phrase.slice(1);
    }
    var w = phrase.split(/\s+/);
    return w.length > 7 ? w.slice(0, 7).join(' ') : phrase;
  }

  // minutes of waiting written in a step: [min, target, max]
  function waitOf(text) {
    var ds = RI.durations(text, true) || [], night = NIGHT.test(text);
    // "after 20 minutes take out the small ones" or "after the 30 minutes" is a moment, not another wait
    if (ds.length > 1 || (ds.length && night)) {
      var kept = ds.filter(function (d) { return !/(dopo|after|trascors\w*|già|already)\s*(i |le |circa |the )?$/i.test(text.slice(Math.max(0, d.at - 16), d.at)); });
      if (kept.length || night) ds = kept;
    }
    if (!ds.length && !night) return { min: 5, target: 10, max: 20, written: false };
    var lo = 0, hi = 0;
    ds.forEach(function (d) { lo += d.min; hi += d.max; });
    if (lo === hi && lo > 0) {
      var sp = /(infornate|infornare|cuocete|cottura|bake)/i.test(text) ? 0.05 : (lo >= 60 ? 0.15 : 0.1);
      lo = Math.max(1, Math.round(lo * (1 - sp))); hi = Math.max(lo, Math.round(hi * (1 + sp)));
      if (!night) return { min: lo, target: Math.round((lo + hi) / 2), max: hi, written: true };
      return { min: lo + 480, target: Math.round((lo + hi) / 2) + 600, max: hi + 720, written: true };
    }
    if (night) { lo += 480; hi += 720; }
    return { min: lo, target: Math.round((lo + hi) / 2) + (night ? 0 : 0), max: hi, written: true };
  }

  function photoOf(text) {
    if (/\b(infornate|infornare|cuocete|cuoci|cottura|sfornate|bake|baking)\b/i.test(text)) return 'cottura';
    if (/\b(piega|pieghe|fold)/i.test(text)) return 'pieghe';
    if (/\b(frigo|frigorifero|fridge)\b/i.test(text)) return 'frigo';
    if (/\b(stampo|sferica|sagomat|shape|mould|mold)\b/i.test(text)) return 'forma';
    if (/\b(lievit|riposare|riposo|prova|proof|rise|rest)/i.test(text)) return 'bulk';
    if (/\b(rinfresc|lievito madre|starter)/i.test(text)) return 'starter';
    return 'impasto';
  }

  function sections(text) {
    var lines = String(text || '').split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
    var iIng = -1, iMeth = -1;
    lines.forEach(function (l, i) {
      if (iIng < 0 && HEAD_ING.test(l) && l.length < 40) iIng = i;
      else if (iMeth < 0 && iIng >= 0 && HEAD_METHOD.test(l) && l.length < 60) iMeth = i;
    });
    var name = lines[0] && iIng !== 0 ? lines[0] : '';
    if (iIng < 0) return { name: name, ing: [], steps: [] };
    var ing = lines.slice(iIng + 1, iMeth < 0 ? lines.length : iMeth);
    var steps = iMeth < 0 ? [] : lines.slice(iMeth + 1);
    return { name: name, ing: ing, steps: steps };
  }

  // input: { name, ingredients: [lines], steps: [lines] }  or  { text }
  // returns { recipe (blocks shape), steps: [{ text, wait }], dropped: [text], warnings }
  function build(input) {
    var name = input.name, ingLines = input.ingredients, stepLines = input.steps;
    if (input.text != null) {
      var sec = sections(input.text);
      name = name || sec.name; ingLines = sec.ing; stepLines = sec.steps;
    }
    stepLines = mergeLines((stepLines || []).map(function (l) { return String(l).replace(/^\s*(?:\d+[.)]|[-•*])\s+/, ''); }).map(cleanText).filter(Boolean));
    var dropped = [], kept = [];
    for (var i = 0; i < stepLines.length; i++) {
      if (TAIL.test(stepLines[i])) { dropped = stepLines.slice(i); break; }
      kept.push(stepLines[i]);
    }
    var parsed = RI.parseText('Ingredienti\n' + (ingLines || []).join('\n'));
    var ings = (parsed.recipe && parsed.recipe.ingredients) || [];
    var T = function (s) { return { en: s, it: s }; };
    var items = ings.map(function (x) {
      var o = { name: T(x.name), type: x.type || 'other' };
      if (x.g > 0) o.g = x.g; else o.qty = { en: 'as written', it: 'come scritto' };
      return o;
    });
    var steps = kept.map(function (txt, k) {
      var w = waitOf(txt);
      return { text: txt, name: stepName(txt), min: w.min, target: w.target, max: w.max, written: w.written, fixed: /\d{2,3}\s*(°|º|gradi|degrees)/i.test(txt), photo: photoOf(txt) };
    });
    return { name: name || '', items: items, steps: steps, dropped: dropped, warnings: parsed.warnings || [] };
  }

  // the edited result, as a recipe made of blocks
  function toStaged(draft) {
    var T = function (s) { return { en: s, it: s }; };
    var blockName = draft.name || 'Recipe';
    return {
      name: draft.name || '', finalBlock: 'main',
      blocks: [{
        id: 'main', name: T(blockName), consumed: false, needs: [], ingredients: draft.items,
        steps: draft.steps.map(function (s, i) {
          return {
            id: 'step-' + (i + 1), name: T(s.name), instructions: T(s.text), signal: T(''),
            minutes: { min: s.min, target: s.target, max: s.max }, temperatureFixed: !!s.fixed, photo: s.photo,
            uses: i === 0 ? ['main'] : [], includes: []
          };
        })
      }]
    };
  }

  return { build: build, toStaged: toStaged, cleanText: cleanText, waitOf: waitOf };
});
