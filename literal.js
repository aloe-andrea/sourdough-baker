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
    s = String(s || '').replace(/omogena(?![a-z])/gi, 'omogenea');
    return String(s || '').replace(/[ \t]+/g, ' ')
      .replace(/\s\d{1,2}(?=\s*(?:[.,;:!?)]|$))/g, '')
      .replace(/(\S+)\s(\d{1,2})(?=\s+(?:e|ed|o|poi|quindi|dopodich[eé])\s)/gi, function (m, w, n) { return /^(tra|fra|da|dai|di|circa|a)$/i.test(w) ? m : w; })
      .replace(/(\S+)\s(\d{1,2})(?=\s+[a-zàèéìòù]+(?:ate|ete|ite)(?:lo|la|li|le|ne|ci|gli|vi)?[\s.,;:])/gi, function (m, w, n, off, str) {
        var nx = str.slice(off + m.length).trim().split(/[\s.,;:]/)[0].toLowerCase();
        return /^(patate|frittate|crostate|serate|giornate|annate|spatolate|cucchiaiate|forchettate)$/.test(nx) || /^(tra|fra|da|dai|di|circa|a)$/i.test(w) ? m : w;
      })
      .replace(/\s+([.,;:!?])/g, '$1')
      .replace(/\s{2,}/g, ' ').trim();
  }

  function tidyIng(l) {
    l = String(l || '').replace(/\s+/g, ' ').trim();
    var m = /^([^\d\s].*?[^\d\s])\s+(\d+(?:[.,]\d+)?)\s*(g|gr|grammi|kg|ml|l|cl|dl|litri|litro)\b\.?\s*(.*)$/i.exec(l);
    if (!m) return l;
    var rest = m[4].replace(/^[,;:\s-]+/, '').replace(/[.,;\s]+$/, '');
    if (!rest) return l;
    return m[1] + ' (' + rest.replace(/[()]/g, '') + ') ' + m[2] + ' ' + m[3];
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
  var WE = { mettiamo: 'Metti', aggiungiamo: 'Aggiungi', copriamo: 'Copri', cuociamo: 'Cuoci', uniamo: 'Unisci', diamo: 'Dai', facciamo: 'Fai',
    prendiamo: 'Prendi', spegniamo: 'Spegni', accendiamo: 'Accendi', scegliamo: 'Scegli', stendiamo: 'Stendi', dividiamo: 'Dividi', sciogliamo: 'Sciogli',
    rompiamo: 'Rompi', riponiamo: 'Riponi', togliamo: 'Togli', scoliamo: 'Scola', possiamo: null, siamo: null, abbiamo: null, vogliamo: null,
    dobbiamo: null, andiamo: null, vediamo: null, sappiamo: null, "facciamo": 'Fai' };
  function imperative(w) {
    var low = w.toLowerCase().replace(/[.,;:!?]+$/, '');
    if (IRREG[low]) return IRREG[low];
    if (Object.prototype.hasOwnProperty.call(WE, low)) return WE[low];
    if (/iamo$/.test(low) && low.length > 6) {
      var root = low.slice(0, -4), v2 = /(c|g|sc)$/.test(root) ? root + 'ia' : root + 'a';
      return v2.charAt(0).toUpperCase() + v2.slice(1);
    }
    var m = low.match(/^(.+?)(ate|ete|ite)(lo|la|li|le|ne|ci|gli|vi)?$/);
    if (!m || m[1].length < 2) return null;
    var base = low.slice(0, low.length - (m[3] ? m[3].length : 0));
    var v = IRREG[base];
    if (!v) v = m[2] === 'ate' ? m[1] + 'a' : m[2] === 'ete' ? m[1] + 'i' : m[1] + 'isci';
    return v.charAt(0).toUpperCase() + v.slice(1);
  }
  // A general title for the common actions: "Mescola gli ingredienti" rather than the first words of the sentence.
  function generalTitle(verb, text) {
    var v = verb.toLowerCase(), tx = norm(text);
    if (/^(mescola|sciogli|monta|frulla|emulsiona|metti)$/.test(v)) return 'Mescola gli ingredienti';
    if (/^(unisci|aggiungi|versa|incorpora)$/.test(v)) return verb + ' gli ingredienti';
    if (/^(inizia|comincia|prepara|realizza|stacca|prendi)$/.test(v) && /impast|mescol|planetaria|aggiung/.test(tx)) return 'Mescola gli ingredienti';
    if (/^(impasta|lavora|incordi)/.test(v)) return 'Impasta';
    if (v === 'lascia') {
      if (/inforn|cuoc|cottura/.test(tx)) return /raffredd/.test(tx) ? 'Cuoci e lascia raffreddare' : 'Cuoci';
      if (/lievit/.test(tx)) return 'Lascia lievitare';
      if (/raffredd/.test(tx)) return 'Lascia raffreddare';
      if (/riposar|riposo/.test(tx)) return 'Lascia riposare';
      return null;
    }
    if (/^(copri)$/.test(v)) return /lievit/.test(tx) ? 'Copri e lascia lievitare' : "Copri l'impasto";
    if (/^(dai|forma|arrotonda|sagoma|pirla)$/.test(v)) return "Forma l'impasto";
    if (/^(trasferisci|sposta)$/.test(v)) return "Trasferisci l'impasto";
    if (/^(inforna|cuoci)$/.test(v)) return 'Cuoci';
    if (v === 'sforna') return 'Sforna';
    if (/^(scalda|accendi|preriscalda)$/.test(v) && /forno/.test(tx)) return 'Scalda il forno';
    if (/^(dividi|preleva|taglia|pesa)$/.test(v) && /impast/.test(tx)) return "Dividi l'impasto";
    return null;
  }
  function stepName(text) {
    var first = (text.split(/(?<=[.!?])\s/)[0] || text).replace(/[.!?]+$/, '');
    var ord = /(?:^|[^a-zà-ù])(primo|secondo|terzo) impasto(?![a-zà-ù])/i.exec(first);
    if (ord) return ord[1].charAt(0).toUpperCase() + ord[1].slice(1).toLowerCase() + ' impasto';
    var ws = first.split(/\s+/), at = -1, verb = null;
    for (var i = 0; i < ws.length && i < 14; i++) {
      var v = imperative(ws[i]);
      if (v && (ws[i].length > 4 || IRREG[ws[i].toLowerCase()])) { at = i; verb = v; break; }
    }
    var phrase, gen = verb ? generalTitle(verb, text) : null;
    if (gen) return gen;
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

  var WORKING = /(basteranno|bastano|bastera|ci vorranno|ci vogliono|serviranno|occorreranno|it will take|takes about)\s*(circa |about )?$/i;
  // minutes of waiting written in a step: [min, target, max]
  function waitOf(text) {
    var ds = (RI.durations(text, true) || []).filter(function (d) {
      return !WORKING.test(text.slice(Math.max(0, d.at - 26), d.at));
    }), night = NIGHT.test(text);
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

  // ---------- which ingredients a step uses ----------
  var SKIP = /^(di|del|della|dei|delle|degli|dello|al|alla|con|per|una|uno|the|and|of|temperatura|ambiente|rinfrescato|rinfrescata|volte|nell|arco|giornata|morbido|morbida|fino|fine|fresco|fresca|biologico|biologica|semolato|sultanina|circa|tre|come|scritto)$/;
  function norm(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  function stems(name) {
    var out = [];
    norm(name).replace(/\([^)]*\)/g, ' ').split(/[^a-z]+/).forEach(function (w) {
      if (w.length >= 4 && !SKIP.test(w)) out.push(w.length === 4 && /[ao]$/.test(w) ? w.slice(0, 3) : w.slice(0, 5));
    });
    return out;
  }
  // each ingredient goes to the step that uses it: the step that writes its weight next to its name (a few
  // percent off is fine), or, when the recipe never writes that weight, the step that names it with an action
  // ("add", "mix"). The same ingredient written twice (flour for two doughs) goes to the first and then the
  // second step that fits. An ingredient no step uses stays only in the full list.
  var ACTION = /(uniam|mettiam|mescoliam|incorporiam|aggiungiam|versiam|sciogliam|impastiam|lavoriam|aggiung|unit[ei]|unisc|vers|incorpor|mescol|mett|add\b|pour|mix|combin|cospargh|condit|salat|bagn|spennell|ungete|infarin|stendete|sciogl)/;
  function assignItems(items, steps) {
    var texts = steps.map(function (s) { return norm(s.text); });
    steps.forEach(function (s) { s.items = []; });
    function written(tx, st) {   // weights written in the text right before the ingredient name
      var out = [], re = new RegExp('(\\d+(?:[.,]\\d+)?)\\s*(?:g|gr|grammi)\\s*(?:di |d\'|del |della |dei )?(?:[a-z]+ ){0,2}(?:' + st.join('|') + ')', 'g'), m;
      while ((m = re.exec(tx))) out.push(parseFloat(m[1].replace(',', '.')));
      return out;
    }
    function acts(tx, st) {   // an action ("add", "mix") and the ingredient in the same sentence, the action first
      var sentences = tx.split(/[.;]/);
      return sentences.some(function (s) {
        var m = ACTION.exec(s);
        return m && st.some(function (w) { return new RegExp('(^|[^a-z])' + w).test(s.slice(m.index)); });
      });
    }
    function naming(st) {   // the steps that name the ingredient, in order
      var out = [];
      texts.forEach(function (tx, i) { if (st.some(function (w) { return new RegExp('(^|[^a-z])' + w).test(tx); })) out.push(i); });
      return out;
    }
    var groups = {};
    items.forEach(function (it) {
      var st = stems(it.name.en);
      if (!st.length) return;
      var key = st.join(',');
      (groups[key] = groups[key] || []).push({ it: it, st: st });
    });
    Object.keys(groups).forEach(function (key) {
      var list = groups[key], names = naming(list[0].st), claimed = {}, done = [];
      var anyWritten = names.some(function (i) { return written(texts[i], list[0].st).length > 0; });
      // 1. the step that writes this weight next to the name (a few percent off is fine)
      list.forEach(function (x) {
        if (x.it.g == null) return;
        var at = names.filter(function (i) {
          return !claimed[i] && written(texts[i], x.st).some(function (n) { return Math.abs(n - x.it.g) <= Math.max(1, x.it.g * 0.1); });
        })[0];
        if (at != null) { claimed[at] = true; steps[at].items.push(x.it); done.push(x); }
      });
      // 2. the others: the recipe never writes the weight (a step that names it with an action gets it), or it is
      // written a second time (same weight as one placed already: the earliest step left; another weight: the last)
      list.forEach(function (x) {
        if (done.indexOf(x) >= 0) return;
        var left = names.filter(function (i) { return !claimed[i]; }), at = null;
        if (!left.length) return;
        if (x.it.g == null || !anyWritten) {
          at = left.filter(function (i) { return acts(texts[i], x.st); })[0];
        } else if (done.some(function (d) { return d.it.g === x.it.g; })) at = left[0];
        else at = left[left.length - 1];
        if (at != null) { claimed[at] = true; steps[at].items.push(x.it); done.push(x); }
      });
    });
  }

  // ---------- "about half of the yolks", "the rest of the emulsion" ----------
  // A step that uses part of an ingredient, or of a mixture made before ("add half of it"), gets a note with
  // the exact quantity worked out from the weights of the recipe.
  var HALF = /(^|[^a-z])(meta|half|mezzo)([^a-z]|$)/;
  var REST = /(restant|rimanent|il resto|the rest|remaining|rest of)/;
  var MIX = /(emulsione|composto|miscela|crema|sciroppo|emulsion|mixture|syrup)/;
  var CUT = /(in modo da|modo da|per ottenere|ottenere|fino a |fino ad |so that|until|to get)/;
  // sentences; one that has both "half" and "the rest" is cut at its "and" so each gets its own meaning
  function clauses(tx) {
    var out = [];
    out.idx = [];
    tx.split(/[.;\n]/).forEach(function (s, k) {
      if (HALF.test(s) && REST.test(s)) s.split(/ e | and /).forEach(function (c) { out.push(c); out.idx.push(k); });
      else { out.push(s); out.idx.push(k); }
    });
    return out;
  }
  function computeNotes(steps, items) {
    steps.forEach(function (s) { s.notes = []; });
    var ents = {}, mixes = [], last = null;
    function pick(pred, at) {   // an item that matches, from this step first, then the steps before, then anywhere
      var order = [];
      for (var k = at; k >= 0; k--) order.push(k);
      for (var j = at + 1; j < steps.length; j++) order.push(j);
      for (var q = 0; q < order.length; q++) {
        var f = steps[order[q]].items.filter(pred)[0];
        if (f) return f;
      }
      return items.filter(pred)[0] || null;
    }
    function ingEntity(st, at) {
      var key = st.join(',');
      if (ents[key]) return ents[key];
      var it = pick(function (x) { var s2 = stems(x.name.en).join(','); return s2 === key; }, at);
      if (!it) return null;
      return (ents[key] = { parts: [it], used: 0 });
    }
    function anyStem(tx, st) { return st.some(function (w) { return new RegExp('(^|[^a-z])' + w).test(tx); }); }
    steps.forEach(function (step, at) {
      var cl = clauses(norm(step.text));
      cl.forEach(function (sentence, ci) {
        var cutAt = sentence.search(CUT), head = cutAt >= 0 ? sentence.slice(0, cutAt) : sentence;
        var frac = HALF.test(head) ? 'half' : REST.test(head) ? 'rest' : null;
        if (frac && /(restant\w*|rimanent\w*|remaining|meta|half)\s+(del |of the )?(minut|ore\b|min\b|tempo|time|giorn|volt|cottura)/.test(head)) frac = null;
        var mm = MIX.exec(head), noun = mm ? mm[1] : null, mix = null;
        for (var i = mixes.length - 1; i >= 0 && noun; i--) if (mixes[i].noun === noun) { mix = mixes[i]; break; }
        var named = [];   // ingredient groups named in the sentence, in order
        var seenKeys = {};
        items.forEach(function (it) {
          var st = stems(it.name.en), key = st.join(',');
          if (!st.length || seenKeys[key]) return;
          seenKeys[key] = true;
          if (anyStem(head, st)) named.push(st);
        });
        if (frac) {
          var target = mix || (named.length ? ingEntity(named[0], at) : null) || last;
          if (target) {
            var f = frac === 'half' ? 0.5 : 1 - target.used;
            if (f > 0.001 && target.parts.length) {
              step.notes.push({
                sent: cl.idx[ci], type: frac, what: target.noun ? { en: target.noun, it: target.noun } : null,
                parts: target.parts.filter(function (p) { return p.g != null; }).map(function (p) { return { name: p.name, g: Math.round(p.g * f * 10) / 10, type: p.type }; })
              });
              target.used = frac === 'half' ? target.used + 0.5 : 1;
            }
            last = target;
          }
          var after = MIX.exec(sentence);
          if (after) for (var q = mixes.length - 1; q >= 0; q--) if (mixes[q].noun === after[1]) { last = mixes[q]; break; }
          return;
        }
        // a mixture is made: "prepare an emulsion of butter and yolks"
        var def = noun && !mix ? new RegExp(noun + '\\s+(?:di|con|of|from)\\s+([^.;]{1,70})').exec(sentence) : null;
        if (def) {
          var parts = [];
          def[1].split(/,| e | and /).forEach(function (chunk) {
            var st = stems(chunk);
            if (!st.length) return;
            var it = pick(function (x) { return stems(x.name.en).some(function (w) { return st.indexOf(w) >= 0; }); }, at);
            if (it && parts.indexOf(it) < 0) parts.push(it);
          });
          if (parts.length) { var m = { noun: noun, parts: parts, used: 0 }; mixes.push(m); last = m; return; }
        }
        // the latest thing named becomes what "it" or "half" will mean next
        var bestPos = -1, bestEnt = null;
        if (mix) { bestPos = sentence.indexOf(noun); bestEnt = mix; }
        named.forEach(function (st) {
          st.forEach(function (w) {
            var p = sentence.search(new RegExp('(^|[^a-z])' + w));
            if (p > bestPos) { var e = ingEntity(st, at); if (e) { bestPos = p; bestEnt = e; } }
          });
        });
        if (noun && !mix && bestEnt === null) bestEnt = last;
        if (bestEnt) last = bestEnt;
      });
    });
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
    ingLines = (ingLines || []).map(tidyIng);
    var parsed = RI.parseText('Ingredienti\n' + ingLines.join('\n'));
    var ings = (parsed.recipe && parsed.recipe.ingredients) || [];
    var T = function (s) { return { en: s, it: s }; };
    var items = ings.map(function (x) {
      var o = { name: T(x.name), type: x.type || 'other' };
      if (x.g > 0) o.g = x.g;
      else {
        var line = (ingLines || []).filter(function (l) { return l.toLowerCase().indexOf(String(x.name).toLowerCase().slice(0, 12)) === 0; })[0] || '';
        var left = line.slice(String(x.name).length).replace(/^[\s:,-]+/, '').trim() || line.replace(/^\D*?(\d.*)$/, '$1').trim();
        if (/^\d+$/.test(left)) o.qty = { en: left + ' pc', it: left + ' pz' };
        else o.qty = left ? { en: left, it: left } : { en: 'as written', it: 'come scritto' };
      }
      return o;
    });
    var steps = kept.map(function (txt, k) {
      var w = waitOf(txt);
      return { text: txt, name: stepName(txt), min: w.min, target: w.target, max: w.max, written: w.written, fixed: /\d{2,3}\s*(°|º|gradi|degrees)/i.test(txt), photo: photoOf(txt) };
    });
    // no written time after a step means no break before the next one: both are one step
    var merged = [];
    steps.forEach(function (s) {
      var prev = merged[merged.length - 1];
      if (prev && !prev.written) {
        prev.text += '\n' + s.text;
        prev.min = s.min; prev.target = s.target; prev.max = s.max; prev.written = s.written;
        prev.fixed = prev.fixed || s.fixed;
        if (s.written) prev.photo = s.photo;
      } else merged.push(s);
    });
    steps = merged;
    // a long wait is part of the title: "Impasta e lascia lievitare"
    steps.forEach(function (s) {
      var tx = norm(s.text);
      if (!s.written || s.target < 60 || /lievit|riposa|raffredd|cuoc|inforn|notte/.test(norm(s.name))) return;
      if (/inforn|cottura/.test(tx)) return;
      if (/lievit/.test(tx)) s.name += ' e lascia lievitare';
      else if (/riposar|riposo/.test(tx)) s.name += ' e lascia riposare';
    });
    var tail = dropped.map(function (l) { return { text: l }; });
    assignItems(items, steps.concat(tail));
    var optional = [];
    tail.forEach(function (t2) { (t2.items || []).forEach(function (it) { optional.push(it); }); });
    // a raw material of another ingredient that only the optional part works on (mandarins for the mandarin paste)
    items.forEach(function (it) {
      var st = stems(it.name.en);
      if (!st.length || optional.indexOf(it) >= 0) return;
      var raw = items.some(function (o) { var so = stems(o.name.en); return o !== it && so.length > st.length && st.every(function (w) { return so.indexOf(w) >= 0; }); });
      var named = tail.some(function (t2) { var tx = norm(t2.text); return st.some(function (w) { return new RegExp('(^|[^a-z])' + w).test(tx); }); });
      if (raw && named) optional.push(it);
    });
    steps.forEach(function (s) { s.items = (s.items || []).filter(function (it) { return optional.indexOf(it) < 0; }); });
    items = items.filter(function (it) { return optional.indexOf(it) < 0; });
    computeNotes(steps, items);
    return { name: name || '', optional: optional, items: items, steps: steps, dropped: dropped, warnings: parsed.warnings || [] };
  }

  // the edited result, as a recipe made of blocks
  function toStaged(draft) {
    var T = function (s) { return { en: s, it: s }; };
    function inline(s) {
      var notes = (s.notes || []).filter(function (n) { return n.sent != null && n.parts && n.parts.length; });
      if (!notes.length) { var o1 = T(s.text.replace(/(\d+(?:,\d+)?)\s*(?:g|gr|grammi)(?![a-z])/gi, function (m, n) { return '{w:' + n.replace(',', '.') + '}'; })); return o1; }
      var out = {};
      ['en', 'it'].forEach(function (lg) {
        var bits = String(s.text).split(/([.;\n])/).map(function (b) {
          return b.replace(/(\d+(?:,\d+)?)\s*(?:g|gr|grammi)(?![a-z])/gi, function (m, n) { return '{w:' + n.replace(',', '.') + '}'; });
        });
        notes.forEach(function (n) {
          var at = n.sent * 2;
          if (at >= bits.length) return;
          var add = n.parts.map(function (q) { return ((q.name && (q.name[lg] || q.name.en)) || '') + ' {g:' + Math.round(q.g) + '}'; }).join(' · ');
          bits[at] = bits[at].replace(/\s+$/, '') + ' (= ' + add + ')' + (bits[at].match(/\s+$/) || [''])[0];
        });
        out[lg] = bits.join('');
      });
      return out;
    }
    var blockName = draft.name || 'Recipe';
    return {
      name: draft.name || '', finalBlock: 'main',
      blocks: [{
        id: 'main', name: T(blockName), consumed: false, needs: [], ingredients: draft.items,
        steps: draft.steps.map(function (s, i) {
          return {
            id: 'step-' + (i + 1), name: T(s.name), instructions: inline(s), signal: T(''),
            minutes: { min: s.min, target: s.target, max: s.max }, temperatureFixed: !!s.fixed, photo: s.photo,
            estimated: !s.written || NIGHT.test(s.text),
            items: s.items || [], notes: s.notes || [], uses: [], includes: []
          };
        })
      }]
    };
  }

  return { build: build, toStaged: toStaged, cleanText: cleanText, waitOf: waitOf };
});
