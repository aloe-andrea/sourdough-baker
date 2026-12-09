(function () {
  'use strict';

  var MIN = 60000;
  var KEY = 'sourdough.v2';
  var $ = function (s) { return document.querySelector(s); };
  var t = I18n.t, L = I18n.L;

  var DEFAULTS = {
    lang: 'en', target: null, preset: 'uno11-uno12', recipes: [], recipeId: null, loafG: null, leaven: null, ddt: 25, tempC: 22,
    quietOn: true, quiet: { start: '23:00', end: '07:00' }, avoidNight: false, started: false, nowMode: false,
    welcomed: false, leavenPref: null, followLit: true,
    done: {}, view: 'import'
  };

  function load() {
    var st;
    try { st = Object.assign({}, DEFAULTS, JSON.parse(localStorage.getItem(KEY)) || {}); }
    catch (e) { st = Object.assign({}, DEFAULTS); }
    var raw = {};
    try { raw = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { /* none */ }
    if (raw.useStarter === false && !raw.leaven) st.leaven = 'yeast';          // older saves
    if (raw.started === undefined) {                                           // older saves: a plan was running
      st.started = ['now', 'plan', 'ingredients'].indexOf(raw.view) >= 0;
      if (st.started) st.avoidNight = raw.quietOn !== false;
    }
    if (raw.welcomed === undefined && (raw.recipes || []).length) st.welcomed = true;      // not a first launch
    delete st.useStarter; delete st.intro; delete st.hint;
    (st.recipes || []).forEach(function (r, i) {   // a saved copy of a suggested recipe that is now in blocks: use the current one
      var e = /^cat-/.test(r.id) ? Catalog.find(r.id.slice(4)) : null;
      if (e && e.staged && r.kind !== 'staged') {
        var n = Staged.toRecipe(e.staged).recipe; n.id = r.id; n.savedAt = r.savedAt;
        st.recipes[i] = n;
        if (st.recipeId === r.id) { st.started = false; st.done = {}; }
      }
    });
    return st;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* storage unavailable */ } }

  var IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var S = load();
  I18n.set(S.lang);
  var PLAN = null;       // the plan being followed
  var BUILT = null;      // the current recipe turned into steps and grams
  var CONV = null;       // result of the leaven conversion for the current recipe, or null
  var CF = null;         // the plans offered on the Confirm screen
  var view = null, HIST = [];
  var pending = { target: null };   // the time picked on When, not saved until the plan is started
  var tickTimer;
  var dayIdx = null;

  // ---------- recipe and leaven ----------
  function currentRecipe() { return S.recipes.filter(function (r) { return r.id === S.recipeId; })[0] || null; }
  function isStaged(r) { return !!(r && r.kind === 'staged'); }
  function rname(r) { return !r ? '' : (r.name && typeof r.name === 'object') ? L(r.name) : r.name; }
  function origKind(r) { return !r || isStaged(r) ? null : Convert.isYeastRecipe(r) ? 'yeast' : Convert.isStarterRecipe(r) ? 'starter' : null; }
  function leavenMode() { return S.leaven || 'starter'; }
  function build() {
    var r = currentRecipe(), kind = origKind(r);
    CONV = null;
    if (kind === 'yeast' && leavenMode() === 'starter') CONV = Convert.yeastToStarter(r, t('ty.starter'));
    else if (kind === 'starter' && leavenMode() === 'yeast') CONV = Convert.starterToYeast(r, t('ty.yeastFresh'), t('ty.water'));
    BUILT = !r ? null : isStaged(r) ? Recipe.fromStaged(r, S.preset, { loafG: S.loafG }) : Recipe.fromImported(CONV ? CONV.recipe : r, S.preset, { loafG: S.loafG });
    return BUILT;
  }
  function currentSteps() { return BUILT ? BUILT.steps : []; }
  function waterStepId() {
    if (isStaged(currentRecipe())) return null;
    var st = currentSteps().filter(function (x) { return x.id.indexOf('rinfresco') !== 0 && (x.grammi || []).some(function (g) { return g.type === 'water'; }); })[0];
    return st ? st.id : null;
  }
  function waterC() { return Calc.waterTempCheck({ ddt: S.ddt, room: S.tempC }); }
  function itemName(x) { return x.key ? t('ty.' + x.key) : (x.name && typeof x.name === 'object') ? L(x.name) : x.name; }
  function itemLabel(x) { return itemName(x) + ' ' + (x.text ? L(x.text) : Calc.formatG(x.g)); }
  function gramsText(st) {
    return (st.grammi || []).map(itemLabel).join(' · ');
  }
  function noteLines(st) {
    var out = [];
    (st.note || []).forEach(function (n) {
      var list = (n.parts || []).map(itemLabel).join(' · ');
      if (list) out.push(t(n.what ? (n.type === 'half' ? 'lit.noteHalfOf' : 'lit.noteRestOf') : (n.type === 'half' ? 'lit.noteHalf' : 'lit.noteRest'), { what: n.what ? L(n.what) : '', list: list }));
    });
    return out;
  }
  function needList(st) {
    var out = (st.grammi || []).map(itemLabel).concat(noteLines(st));
    if (st.id === waterStepId()) out.push(t('step.water', { c: waterC().c }));
    return out;
  }
  function needText(st) { return needList(st).join(' · '); }

  // ---------- formatting ----------
  var pad = function (n) { return (n < 10 ? '0' : '') + n; };
  var hhmm = function (ms) { var d = new Date(ms); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  var cap = function (s) { return s.charAt(0).toUpperCase() + s.slice(1); };
  var dayLabel = function (ms) { return cap(new Date(ms).toLocaleDateString(I18n.locale(), { weekday: 'long', day: 'numeric', month: 'long' })); };
  var dayMid = function (ms) { var s = dayLabel(ms); return I18n.get() === 'it' ? s.toLowerCase() : s; };
  var dayShort = function (ms) { return cap(new Date(ms).toLocaleDateString(I18n.locale(), { weekday: 'short', day: 'numeric' })); };
  var dayBrief = function (ms) { return cap(new Date(ms).toLocaleDateString(I18n.locale(), { weekday: 'short', day: 'numeric', month: 'short' })); };
  var dayKey = function (ms) { var d = new Date(ms); return d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate(); };
  function dur(min) {
    var h = Math.floor(min / 60), m = min % 60;
    if (!h) return m + ' min';
    return h + ' h' + (m ? ' ' + m + ' min' : '');
  }
  function toLocalInput(ms) {
    var d = new Date(ms);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function defaultTarget() {
    var d = new Date();
    d.setHours(13, 0, 0, 0);
    do { d.setDate(d.getDate() + 1); } while (d.getDay() !== 6);
    return d.getTime();
  }
  function txt(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; e.textContent = text; return e; }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; }
  var MOON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/></svg>';

  var toastTimer;
  function toast(msg, ms) {
    var e = $('#toast');
    e.textContent = msg; e.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { e.hidden = true; }, ms || 4500);
  }

  // ---------- photos ----------
  var STEP_IMG = { starter: 'mood_01', impasto: 'dough_00', pieghe: 'dough_01', bulk: 'dough_00', forma: 'dough_01',
                   frigo: 'loaf_00', forno: 'loaf_00', cottura: 'mood_00', pane: 'mood_00' };
  function photoUrl(name, over) { return (over ? 'url("assets/img/' + over + '-p.webp"), ' : '') + 'url("assets/img/' + name + '-p.webp")'; }
  // Recipes that have a photo of their own (assets/img/<key>-p.webp): add the key here when the file is there.
  var RECIPE_PHOTOS = [];
  function recipePhotoKey(r) {
    if (!r) return null;
    var n = r.name && typeof r.name === 'object' ? (r.name.en || '') + ' ' + (r.name.it || '') : String(r.name || '');
    var key = r.photo || (/panettone/i.test(n) ? 'panettone' : null);
    return key && RECIPE_PHOTOS.indexOf(key) >= 0 ? key : null;
  }
  function paintPhotos() {
    var key = recipePhotoKey(currentRecipe());
    document.querySelectorAll('.photo[data-img]').forEach(function (p) { p.style.backgroundImage = photoUrl(p.dataset.img, p.dataset.recipe ? key : null); });
  }

  // ---------- language ----------
  function applyLang() {
    build(); recompute();
    document.documentElement.lang = I18n.get();
    document.title = 'Sourdough';
    document.querySelectorAll('[data-i18n]').forEach(function (e) { e.textContent = t(e.dataset.i18n); });
    document.querySelectorAll('[data-i18n-ph]').forEach(function (e) { e.placeholder = t(e.dataset.i18nPh); });
    if (view) renderView(view);
    setChrome(view);
  }

  // ---------- views ----------
  var VIEWS = Flow.VIEWS;
  var COOK = ['now', 'plan', 'ingredients'];
  var THEME = { welcome: 'y', suggest: 'y', leaven: 'y', import: 'y', ai: 'y', card: 'y', home: 'y', review: 'c', lit: 'c', recipes: 'c', advanced: 'c', ingredients: 'c', confirm: 'bur', now: 'bur', plan: 'bur' };
  var DOTS = { import: 1, leaven: 1, card: 1, home: 2, confirm: 3 };
  var BAR = { leaven: 'bar.leaven', suggest: 'bar.suggest', import: 'bar.import', ai: 'bar.ai', card: 'bar.card', review: 'bar.review', lit: 'bar.lit', recipes: 'bar.recipes', home: 'bar.when', advanced: 'bar.custom', confirm: 'bar.confirm', plan: 'tab.plan', ingredients: 'tab.ing' };
  var THEME_COLOR = { y: '#F4C24B', c: '#FBF3E1', bur: '#5E1420' };

  function setChrome(v) {
    if (!v) return;
    $('#topTitle').textContent = v === 'now' ? rname(currentRecipe()) : (BAR[v] ? t(BAR[v]) : '');
    var n = DOTS[v];
    $('#dots').hidden = !n;
    $('#dots').querySelectorAll('i').forEach(function (d, i) { d.className = n && i === n - 1 ? 'on' : ''; });
    $('#btnBack').hidden = !HIST.length || COOK.indexOf(v) >= 0;
    $('#tabs').hidden = COOK.indexOf(v) < 0;
    document.querySelectorAll('#tabs button').forEach(function (b) { b.className = b.dataset.tab === v ? 'on' : ''; });
  }

  function show(v, opt) {
    opt = opt || {};
    if (COOK.indexOf(v) >= 0 || opt.reset) { HIST = []; pending.target = null; }
    else if (view && view !== v && !opt.back && view !== 'confirm') HIST.push(view);
    if (v !== 'now') clearInterval(tickTimer);
    view = v; S.view = v; save();
    document.body.className = 't-' + THEME[v];
    document.body.dataset.view = v;
    var tc = document.querySelector('meta[name="theme-color"]'); if (tc) tc.setAttribute('content', THEME_COLOR[THEME[v]]);
    VIEWS.forEach(function (n) { var e = $('#view-' + n); if (e) e.hidden = n !== v; });
    $('#top').hidden = false;
    var scr = $('#view-' + v); if (scr) scr.scrollTop = 0;
    closeSheet();
    setChrome(v);
    renderView(v);
  }
  function goBack() { var v = HIST.pop(); if (v) show(v, { back: true }); }

  // The bottom space of a screen follows the buttons and tabs that are visible, so there is no empty scrolling.
  function fitScreen() {
    var scr = document.querySelector('main.screen:not([hidden])');
    if (!scr) return;
    var top = window.innerHeight;
    [scr.querySelector('.cta-wrap'), $('#tabs')].forEach(function (e) {
      if (!e || e.hidden || getComputedStyle(e).display === 'none') return;
      var isCta = e.classList.contains('cta-wrap');
      var kids = [].filter.call(e.children, function (c) { return !c.hidden; });
      if (isCta && !kids.length) return;
      top = Math.min(top, (isCta ? kids[0] : e).getBoundingClientRect().top);
    });
    scr.style.paddingBottom = Math.max(24, window.innerHeight - top + 16) + 'px';
  }
  window.addEventListener('resize', fitScreen);

  function renderView(v) {
    renderViewInner(v);
    fitScreen();
  }
  function renderViewInner(v) {
    if (v === 'import') openImport();
    else if (v === 'welcome') paintPhotos();
    else if (v === 'suggest') renderSuggest();
    else if (v === 'leaven') renderLeavenChoice();
    else if (v === 'card') renderCard();
    else if (v === 'review') renderReview();
    else if (v === 'lit') renderLit();
    else if (v === 'recipes') renderRecipes();
    else if (v === 'home') renderHome();
    else if (v === 'advanced') renderAdvanced();
    else if (v === 'confirm') renderConfirm();
    else if (v === 'now') renderNow();
    else if (v === 'plan') { renderPlan(); }
    else if (v === 'ingredients') renderIngredients();
  }

  // ---------- plan ----------
  function compute(done, avoid, target, searchHours, nowAt) {
    if (!BUILT) return { ok: false, steps: [], avvisi: [] };
    var res = Planner.plan({
      steps: currentSteps(), blocks: BUILT.blocks,
      target: target != null ? target : S.target, tempC: S.tempC,
      quiet: avoid ? S.quiet : null,
      now: nowAt || Date.now(), done: done, searchHours: searchHours
    });
    return pinStart(res, done);
  }
  // The step picked as current starts exactly when it was picked, not on the next quarter hour:
  // it and everything after it move by the difference, and so does the ready time.
  function pinStart(res, done) {
    var pin = S.pin;
    if (!res.ok || !pin || done[pin.id] != null) return res;
    var p = res.steps.filter(function (s) { return s.id === pin.id && !s.fatto; })[0];
    if (!p || p.inizio == null) return res;
    var old = p.inizio, d = pin.at - old;
    res.avvisi = (res.avvisi || []).filter(function (x) { return x.codice !== 'target-spostato'; });
    if (!d) return res;
    res.steps.forEach(function (s) {
      if (s.fatto) return;
      if (s.inizio != null && s.inizio >= old) {
        s.inizio += d; if (s.fine != null) s.fine += d;
        if (s.dalle != null) s.dalle += d; if (s.entro != null) s.entro += d;
      } else if (s.fine != null && s.fine >= old) { s.fine += d; if (s.durataMin != null) s.durataMin = Math.round((s.fine - s.inizio) / MIN); }
    });
    (res.blocks || []).forEach(function (b) {
      if (b.inizio != null && b.inizio >= old) b.inizio += d;
      if (b.fine != null && b.fine >= old) b.fine += d;
    });
    res.target += d;
    // the ready time follows the picked step, so a 'moved' notice against the old request means nothing
    res.avvisi = (res.avvisi || []).filter(function (x) { return x.codice !== 'target-spostato'; });
    res.spostamentoMin = 0; res.targetRichiesto = res.target;
    return res;
  }
  function recompute() { PLAN = compute(S.done, S.avoidNight); return PLAN; }
  // the steps you can act on now: one per block for a recipe in blocks, otherwise the first not done
  function activeSteps() {
    if (!PLAN || !PLAN.ok) return [];
    if (BUILT && BUILT.blocks) return Flow.activeSteps(PLAN, BUILT.blocks, S.done);
    var first = PLAN.steps.filter(function (s) { return !s.fatto; })[0];
    return first ? [first] : [];
  }
  function activeStep() { return activeSteps()[0] || null; }
  function isActiveStep(id) { return activeSteps().some(function (s) { return s.id === id; }); }

  var lastDone = 0;
  function redrawCook() { if (view === 'now') renderNow(); else if (view === 'plan') renderPlan(); }
  // Starting the picked step now cannot keep the nights free: look for the first later time, within a day,
  // from which the plan does skip the night steps.
  function suggestLater(next, id) {
    var pin = S.pin, base = Date.now(), found = null;
    for (var k = 1; k <= 48 && !found; k++) {
      var T = base + k * 30 * MIN, n2 = Object.assign({}, next);
      stampBefore(n2, id, T); S.pin = null;
      var r = compute(n2, true, null, undefined, T);
      var p = r.ok ? r.steps.filter(function (s) { return s.id === id && !s.fatto; })[0] : null;
      if (p && p.inizio != null) found = { done: n2, at: p.inizio, res: r };
    }
    S.pin = pin;
    return found;
  }
  // The step before the picked one, left waiting until the later start, may stay out too long: say what to do.
  function waitHint(id, at) {
    var steps = currentSteps(), prev = null;
    if (BUILT && BUILT.blocks) {
      var x = Blocks.stepIndex(BUILT.blocks)[id];
      var blk = x && BUILT.blocks.filter(function (b) { return b.id === x.block; })[0];
      if (blk && x.i > 0) prev = blk.steps[x.i - 1];
    } else steps.forEach(function (s, i) { if (s.id === id && i > 0) prev = steps[i - 1]; });
    if (!prev) return null;
    var r = Planner.range(prev, S.tempC), total = r.tgt * MIN + (at - Date.now());
    if (total <= r.hi * MIN) return null;
    return { name: prev.nome, h: Math.round(total / (60 * MIN)), max: Math.round(r.hi / 60), out: at - 60 * MIN };
  }
  function hintText(h) { return t('cur.fridge', { name: L(h.name), h: h.h, max: h.max, t: hhmm(h.out) }); }
  function applyDone(next, id) {
    var res = compute(next, S.avoidNight);
    // a step picked as current can bring the ready time forward by days: look for the closest ready time that works
    if (!res.ok) res = compute(next, S.avoidNight, null, 24 * 14);
    var nightOff = false;
    // no way to keep the nights free from this step on: the step still starts now, the night rule is dropped
    if (!res.ok && S.avoidNight && id) {
      var later = suggestLater(next, id);
      var hint = later ? waitHint(id, later.at) : null;
      if (later && confirm(t('cur.later', { day: dayMid(later.at), t: hhmm(later.at) }) + (hint ? ' ' + hintText(hint) : ''))) {
        next = later.done; S.pin = { id: id, at: later.at, hint: hint };
        res = compute(next, true, null, 24 * 14);
      }
    }
    if (!res.ok && S.avoidNight) {
      res = compute(next, false);
      if (!res.ok) res = compute(next, false, null, 24 * 14);
      nightOff = res.ok;
    }
    if (!res.ok) { toast(t('toast.impossible')); return false; }
    S.done = next;
    if (nightOff) { S.avoidNight = false; toast(t('toast.nightOff')); }
    if (res.target !== S.target && !nightOff) { toast(t('toast.moved', { day: dayMid(res.target), t: hhmm(res.target) })); S.target = res.target; }
    save(); recompute(); dayIdx = null; redrawCook();
    return true;
  }
  function markDone(id) {
    if (Date.now() - lastDone < 600) return;
    lastDone = Date.now();
    var next = Object.assign({}, S.done);
    next[id] = Date.now();
    applyDone(next);
  }

  // The step picked as the current one starts now. The step before it (and the last step of each block
  // that feeds it) counts as finished a usual duration ago, so the plan is worked out again from the
  // present time and the ready time moves if it has to.
  function stampBefore(next, id, at) {
    var now = at || Date.now(), steps = currentSteps(), byId = {}, prev = [];
    S.pin = { id: id, at: now };
    steps.forEach(function (s) { byId[s.id] = s; });
    if (BUILT && BUILT.blocks) {
      var at = Blocks.stepIndex(BUILT.blocks)[id];
      if (!at) return;
      var blk = BUILT.blocks.filter(function (b) { return b.id === at.block; })[0];
      if (blk && at.i > 0) prev.push(blk.steps[at.i - 1].id);
      Blocks.feeders(BUILT.blocks, id).forEach(function (bid) {
        var b = BUILT.blocks.filter(function (x) { return x.id === bid; })[0];
        var last = b && b.steps[b.steps.length - 1];
        if (last) prev.push(last.id);
      });
    } else {
      steps.forEach(function (s, i) { if (s.id === id && i > 0) prev.push(steps[i - 1].id); });
    }
    prev.forEach(function (pid) {
      if (next[pid] != null && byId[pid]) {
        // usual duration ago, but not so long ago that the next quarter hour is already past its maximum
        var rg = Planner.range(byId[pid], S.tempC), grid = 15 * MIN, g = Math.ceil(now / grid) * grid;
        next[pid] = now - Math.round(Math.max(0, Math.min(rg.tgt * MIN, rg.hi * MIN - (g - now))));
      }
    });
  }

  // a step before the current one: go back to it (it and the later ones are not done any more)
  function unmarkDone(id) {
    if (BUILT && BUILT.blocks) {
      var back = Flow.restart(BUILT.blocks, S.done, id);
      stampBefore(back, id);
      applyDone(back, id);
      return;
    }
    var steps = currentSteps(), idx = -1;
    steps.forEach(function (s, i) { if (s.id === id) idx = i; });
    var next = {};
    Object.keys(S.done).forEach(function (k) {
      var j = -1; steps.forEach(function (s, i) { if (s.id === k) j = i; });
      if (j < idx) next[k] = S.done[k];
    });
    stampBefore(next, id);
    applyDone(next, id);
  }

  // make any step the current one: the steps before it count as done
  function setCurrent(id) {
    if (BUILT && BUILT.blocks) {
      if (isActiveStep(id)) return;
      if (S.done[id] != null) { unmarkDone(id); return; }
      var r = Flow.setCurrent(BUILT.blocks, S.done, id, Date.now());
      if (!r.count) return;
      if (!confirm(t('cur.confirm', { n: r.count }))) return;
      stampBefore(r.done, id);
      applyDone(r.done, id);
      return;
    }
    var steps = currentSteps(), idx = -1;
    steps.forEach(function (s, i) { if (s.id === id) idx = i; });
    var a = activeStep(), ai = steps.length;
    if (a) steps.forEach(function (s, i) { if (s.id === a.id) ai = i; });
    if (idx < 0 || idx === ai) return;
    if (idx < ai) { unmarkDone(id); return; }
    if (!confirm(t('cur.confirm', { n: idx - ai }))) return;
    var next = Object.assign({}, S.done);
    for (var k = ai; k < idx; k++) next[steps[k].id] = Date.now();
    stampBefore(next, id);
    applyDone(next, id);
  }

  // ---------- recipe import ----------
  var RV = null;       // the recipe being checked
  var ROWS = [
    { phase: 'autolyse', optional: true }, { phase: 'mix' }, { phase: 'fold', optional: true, fold: true },
    { phase: 'bulk' }, { phase: 'preshape', optional: true }, { phase: 'chill', optional: true }, { phase: 'proof', optional: true },
    { phase: 'preheat' }, { phase: 'bake', bake: true }, { phase: 'cool' }
  ];

  function showMsgs(box, errors, warnings) {
    box.innerHTML = '';
    (errors || []).forEach(function (e) { box.appendChild(txt('p', 'msg err', t('err.' + e.code, { d: e.detail || '' }))); });
    (warnings || []).forEach(function (w) { box.appendChild(txt('p', 'msg warn', t('warn.' + w.code, { d: w.detail || '' }))); });
    if ((errors || []).length && box.scrollIntoView) box.scrollIntoView({ block: 'nearest' });
  }

  // the main button reads what is pasted, or goes on with the selected recipe when nothing is pasted
  function paintReadButton() {
    $('#readText').textContent = t(currentRecipe() && !$('#recipeText').value.trim() ? 'card.continue' : 'imp.read');
  }

  // A recipe made of several parts (panettone and the like) would become the plain bread plan: offer the AI helper.
  var AI_CTX = null;
  function offerParts(recipe, text, warnings) {
    var name = recipe && recipe.name && typeof recipe.name === 'object' ? (recipe.name.en || recipe.name.it || '') : String((recipe && recipe.name) || '');
    if (!RecipeImport.looksMultiPart(name, text)) return false;
    var box = $('#importMsg'); box.innerHTML = '';
    var card = el('div', 'notice');
    card.appendChild(txt('b', '', t('mp.title')));
    card.appendChild(txt('p', '', t('mp.text')));
    var go = txt('button', 'btn', t('mp.ai')); go.type = 'button';
    go.addEventListener('click', function () { AI_CTX = { text: text }; openAi(); });
    var asis = txt('button', 'btn txt', t('mp.asis')); asis.type = 'button';
    asis.addEventListener('click', function () { box.innerHTML = ''; openReview(recipe, warnings); });
    card.appendChild(go); card.appendChild(asis); box.appendChild(card);
    if (box.scrollIntoView) box.scrollIntoView({ block: 'center' });
    return true;
  }
  function openAi() {
    $('#aiMsg').innerHTML = '';
    $('#aiIncluded').hidden = !AI_CTX;
    show('ai');
  }

  function paintFollow() { $('#followSub').textContent = t(S.followLit !== false ? 'imp.followSub' : 'imp.followOff'); }
  function openImport() {
    $('#importMsg').innerHTML = '';
    $('#followLit').checked = S.followLit !== false; paintFollow();
    var r = currentRecipe();
    $('#impTitle').textContent = t(r ? 'st.titleHave' : 'st.titleNone');
    $('#impSub').textContent = t(r ? 'st.subHave' : 'st.subNone');
    $('#pasteLabel').textContent = t(r ? 'imp.pasteNew' : 'imp.paste');
    $('#lastBox').hidden = !r;
    if (r) {
      $('#lastName').textContent = rname(r);
      $('#lastSub').textContent = t('card.grams', { g: Calc.formatG(Calc.totalWeight(r.ingredients)) });
      $('#lastOthers').hidden = S.recipes.length < 2;
    }
    paintReadButton();
    paintPhotos();
  }

  function readLink(url) {
    var box = $('#importMsg'), relay = window.SOURDOUGH_RELAY;
    if (!relay) { showMsgs(box, [{ code: 'no-relay' }], []); return; }
    box.innerHTML = ''; box.appendChild(txt('p', 'msg', t('recipe.reading')));
    $('#readText').disabled = true;
    var ctl = new AbortController(), timer = setTimeout(function () { ctl.abort(); }, 25000);
    fetch(relay + (relay.indexOf('?') < 0 ? '?' : '&') + 'url=' + encodeURIComponent(url), { signal: ctl.signal })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        var res = RecipeImport.fromPage(data);
        if (res.errors && res.errors.length) { showMsgs(box, res.errors, []); return; }
        if (view !== 'import') return;   // the user already left this screen
        box.innerHTML = '';
        if (S.followLit !== false && openLit(data.source === 'jsonld' ? { name: data.name, ingredients: data.ingredients || [], steps: data.instructions || [] } : { text: data.text || '' })) return;
        var pageText = data.source === 'jsonld' ? [data.name || '', (data.ingredients || []).join('\n'), (data.instructions || []).join('\n')].join('\n') : (data.text || '');
        AI_CTX = null;
        if (offerParts(res.recipe, pageText, res.warnings)) return;
        openReview(res.recipe, res.warnings);
      })
      .catch(function () { showMsgs(box, [{ code: 'link-failed' }], []); })
      .then(function () { clearTimeout(timer); $('#readText').disabled = false; });
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text);
    return new Promise(function (ok, no) {
      var ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy') ? ok() : no(); } catch (e) { no(e); } ta.remove();
    });
  }

  function openReview(recipe, warnings) {
    var rec = JSON.parse(JSON.stringify(recipe));
    var rows = ROWS.map(function (def) {
      var st = rec.steps.filter(function (x) { return x.phase === def.phase; })[0];
      var d = RecipeImport.DEF[def.phase];
      var row = { phase: def.phase, optional: !!def.optional, fold: !!def.fold, bake: !!def.bake, on: !!st, present: !!st, touched: false };
      if (def.fold) { row.count = st ? st.count : 3; row.every = st ? st.everyMin : 30; row.est = !st || !!st.est; }
      else {
        row.min = st && st.minMin ? st.minMin : (def.bake ? d[1] : d[0]);
        row.max = st && st.maxMin ? st.maxMin : d[2];
        row.est = !st || !st.minMin;
        if (def.bake) row.tempC = (st && st.tempC) || (rec.bake && rec.bake.tempC) || '';
      }
      return row;
    });
    RV = { id: rec.id || null, name: rec.name || '', ing: rec.ingredients, rows: rows, warnings: warnings || [] };
    show('review');
  }

  function numInput(value, on) {
    var i = document.createElement('input'); i.type = 'number'; i.min = 0; i.step = 'any'; i.inputMode = 'decimal';
    i.value = value === '' || value == null ? '' : value; i.addEventListener('input', function () { on(i.value === '' ? 0 : +i.value); });
    return i;
  }

  function renderReview() {
    if (!RV) { show(currentRecipe() ? 'card' : 'import', { reset: true }); return; }
    var name = $('#rvName'); name.value = RV.name; name.oninput = function () { RV.name = name.value; };
    var box = $('#rvIng'); box.innerHTML = '';
    RV.ing.forEach(function (it, i) {
      var row = document.createElement('div'); row.className = 'rrow';
      var nm = document.createElement('input'); nm.type = 'text'; nm.value = it.name; nm.className = 'rname'; nm.addEventListener('input', function () { it.name = nm.value; });
      var g = numInput(it.g, function (v) { it.g = v; });
      var ty = document.createElement('select');
      ['flour', 'water', 'starter', 'yeast', 'salt', 'other'].forEach(function (k) { var o = document.createElement('option'); o.value = k; o.textContent = t('ty.' + k); if (k === it.type) o.selected = true; ty.appendChild(o); });
      ty.addEventListener('change', function () { it.type = ty.value; });
      var del = txt('button', 'x', '×'); del.type = 'button'; del.setAttribute('aria-label', 'Remove');
      del.addEventListener('click', function () { RV.ing.splice(i, 1); renderReview(); });
      row.appendChild(nm); row.appendChild(g); row.appendChild(ty); row.appendChild(del);
      box.appendChild(row);
    });
    var sb = $('#rvSteps'); sb.innerHTML = '';
    RV.rows.forEach(function (row) {
      var div = document.createElement('div'); div.className = 'rrow steprow';
      var head = document.createElement('label'); head.className = 'rlabel';
      if (row.optional) {
        var cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = row.on;
        cb.addEventListener('change', function () { row.on = cb.checked; row.touched = true; renderReview(); });
        head.appendChild(cb);
      }
      head.appendChild(document.createTextNode(' ' + t('ph.' + row.phase)));
      if (row.est && !(row.optional && !row.on)) head.appendChild(txt('i', 'est', t('review.estimated')));
      div.appendChild(head);
      if (!row.optional || row.on) {
        if (row.fold) {
          div.appendChild(numInput(row.count, function (v) { row.count = Math.max(1, Math.round(v)); row.touched = true; }));
          div.appendChild(txt('span', 'u', t('review.times')));
          div.appendChild(numInput(row.every, function (v) { row.every = v; row.touched = true; }));
          div.appendChild(txt('span', 'u', t('review.min')));
        } else if (row.bake) {
          div.appendChild(numInput(row.min, function (v) { row.min = v; row.max = v; row.touched = true; }));
          div.appendChild(txt('span', 'u', t('review.min')));
          div.appendChild(numInput(row.tempC, function (v) { row.tempC = v; row.touched = true; }));
          div.appendChild(txt('span', 'u', '°C'));
        } else {
          div.appendChild(numInput(row.min, function (v) { row.min = v; if (row.max < v) row.max = v; row.touched = true; }));
          div.appendChild(txt('span', 'u', '–'));
          div.appendChild(numInput(row.max, function (v) { row.max = v; row.touched = true; }));
          div.appendChild(txt('span', 'u', t('review.min')));
        }
      }
      sb.appendChild(div);
    });
    showMsgs($('#rvMsg'), [], RV.warnings);
  }

  function saveReview() {
    var ing = RV.ing.filter(function (i) { return i.name || i.g > 0; });
    var sum = function (type) { return ing.reduce(function (a, i) { return a + (i.type === type ? i.g : 0); }, 0); };
    var errors = [];
    if (!(sum('flour') > 0)) errors.push({ code: 'need-flour' });
    if (!(sum('starter') > 0) && !(sum('yeast') > 0)) errors.push({ code: 'need-starter' });
    if (errors.length) { showMsgs($('#rvMsg'), errors, RV.warnings); return; }
    var steps = [], bake = { tempC: null, minutes: null };
    RV.rows.forEach(function (row) {
      var include = row.optional ? row.on : (row.present || row.touched);
      if (!include) return;
      if (row.fold) steps.push({ phase: 'fold', count: row.count, everyMin: row.every });
      else if (row.bake) { steps.push({ phase: 'bake', minMin: row.min, maxMin: row.min, tempC: row.tempC || undefined }); bake = { tempC: row.tempC || null, minutes: row.min }; }
      else steps.push({ phase: row.phase, minMin: row.min, maxMin: Math.max(row.min, row.max) });
    });
    var rec = { id: RV.id || 'r' + Date.now().toString(36), name: (RV.name || '').trim() || t('recipe.untitled'), ingredients: ing, steps: steps, bake: bake, savedAt: Date.now() };
    S.recipes = [rec].concat(S.recipes.filter(function (r) { return r.id !== rec.id; })).slice(0, 5);
    useRecipe(rec.id);
    RV = null;
    afterPick({ reset: true });
  }

  // ---------- follow the recipe as written ----------
  var LIT = null;
  // the app speaks the language of the recipe it was given
  function guessLang(tx) {
    var w = ' ' + String(tx).toLowerCase().replace(/[^a-zàèéìòù]+/g, ' ') + ' ';
    function n(list) { return list.reduce(function (c, x) { return c + (w.split(' ' + x + ' ').length - 1); }, 0); }
    var it = n(['di', 'il', 'la', 'con', 'per', 'una', 'del', 'della', 'che', 'in', 'poi', 'lasciate', 'unite', 'aggiungete', 'mescolate']);
    var en = n(['the', 'and', 'with', 'for', 'of', 'until', 'then', 'add', 'mix', 'let', 'to']);
    return it > en * 1.3 ? 'it' : en > it * 1.3 ? 'en' : null;
  }
  function openLit(input) {
    var d = Literal.build(input);
    if (!d.steps.length || !d.items.length) return false;
    var lg = guessLang((input.text || '') + ' ' + (input.steps || []).join(' '));
    if (lg && lg !== S.lang) { S.lang = lg; I18n.set(lg); save(); applyLang(); }
    LIT = d; show('lit');
    return true;
  }
  function renderLit() {
    if (!LIT) { show(currentRecipe() ? 'card' : 'import', { reset: true }); return; }
    var name = $('#litName'); name.value = LIT.name || ''; name.oninput = function () { LIT.name = name.value; };
    $('#litIng').textContent = t('lit.ing', { n: LIT.items.length });
    var box = $('#litSteps'); box.innerHTML = '';
    LIT.steps.forEach(function (s, i) {
      var row = el_('div', 'litrow'), head = el_('div', 'lh');
      head.appendChild(txt('span', 'ln', String(i + 1)));
      var nm = document.createElement('input'); nm.type = 'text'; nm.value = s.name; nm.addEventListener('input', function () { s.name = nm.value; });
      head.appendChild(nm);
      var del = txt('button', 'x', '×'); del.type = 'button'; del.setAttribute('aria-label', 'Remove');
      del.addEventListener('click', function () {
        var gone = LIT.steps.splice(i, 1)[0], keep = LIT.steps[Math.max(0, i - 1)];
        if (keep && gone && gone.items) keep.items = (keep.items || []).concat(gone.items);   // its ingredients are not lost
        renderLit();
      });
      head.appendChild(del); row.appendChild(head);
      var w = el_('div', 'lw'); w.appendChild(txt('span', '', t('lit.wait')));
      w.appendChild(numInput(s.target, function (v) {
        v = Math.max(1, Math.round(v)); var r = v / Math.max(1, s.target);
        s.min = Math.max(1, Math.round(s.min * r)); s.max = Math.max(v, Math.round(s.max * r)); s.target = v; s.written = true;
      }));
      w.appendChild(txt('span', 'soft', t('lit.min') + (s.written ? '' : ' · ' + t('lit.est'))));
      row.appendChild(w);
      var tx = txt('p', 'lt', s.text); tx.hidden = true;
      var tg = txt('button', 'textlink inline', t('lit.show')); tg.type = 'button';
      tg.addEventListener('click', function () { tx.hidden = !tx.hidden; tg.textContent = t(tx.hidden ? 'lit.show' : 'lit.hide'); });
      row.appendChild(tg); row.appendChild(tx);
      box.appendChild(row);
    });
    var dr = $('#litDropped'); dr.innerHTML = '';
    if (LIT.dropped && LIT.dropped.length) {
      dr.appendChild(txt('p', 'msg warn', t('lit.dropped')));
      LIT.dropped.forEach(function (x) { dr.appendChild(txt('p', 'lt', x)); });
    }
    $('#litMsg').innerHTML = '';
    fitScreen();
  }
  function saveLit() {
    if (!LIT) return;
    if (!LIT.steps.length) { $('#litMsg').innerHTML = ''; $('#litMsg').appendChild(txt('p', 'msg err', t('lit.none'))); return; }
    LIT.name = (LIT.name || '').trim() || t('recipe.untitled');
    var sr = Staged.toRecipe(Literal.toStaged(LIT));
    if (!sr.recipe) { showMsgs($('#litMsg'), (sr.errors || []).map(function (e) { return { code: e.code, detail: e.detail }; }), []); return; }
    var rec = sr.recipe; rec.id = 'lit' + Date.now().toString(36); rec.savedAt = Date.now();
    S.recipes = [rec].concat(S.recipes).slice(0, 5); useRecipe(rec.id);
    LIT = null; afterPick({ reset: true });
  }

  // after a recipe is chosen the app asks which leaven the user has (when the recipe has one to adapt)
  var LV = { choice: 'starter' };
  function afterPick(opt) { show(origKind(currentRecipe()) ? 'leaven' : 'card', opt); }
  function pickRecipe(id, opt) { if (id !== S.recipeId) useRecipe(id); afterPick(opt); }
  function renderLeavenChoice() {
    var r = currentRecipe(), kind = origKind(r);
    if (!r || !kind) { show(r ? 'card' : 'import', { reset: true }); return; }
    LV.choice = S.leaven || S.leavenPref || 'starter';
    function paint() {
      [['starter', '#lvStarter', '#lvStarterTag'], ['yeast', '#lvYeast', '#lvYeastTag']].forEach(function (o) {
        $(o[1]).className = 'opt' + (LV.choice === o[0] ? ' on' : '');
        $(o[1]).setAttribute('aria-checked', String(LV.choice === o[0]));
        $(o[2]).hidden = kind !== o[0];
      });
    }
    LV.paint = paint; paint();
  }
  function suggestRecipe(id) {
    var rid = 'cat-' + id, lang = I18n.get(), entry = Catalog.find(id);
    if (!entry) return;
    var rec = S.recipes.filter(function (r) { return r.id === rid; })[0];
    if (!rec && entry.staged) {
      rec = Staged.toRecipe(entry.staged).recipe; rec.id = rid; rec.savedAt = Date.now();
      S.recipes = [rec].concat(S.recipes).slice(0, 5);
    }
    if (!rec) {
      var parsed = RecipeImport.parseText(Catalog.text(id, lang)).recipe;
      rec = { id: rid, name: entry.name[lang] || entry.name.en, ingredients: parsed.ingredients, steps: parsed.steps, bake: parsed.bake, savedAt: Date.now() };
      S.recipes = [rec].concat(S.recipes).slice(0, 5);
    }
    useRecipe(rid);
    afterPick();
  }
  function renderSuggest() {
    var box = $('#suggestList'); box.innerHTML = '';
    Catalog.LIST.forEach(function (r) {
      var row = el('button', 'row'); row.type = 'button';
      var span = el('span'); span.appendChild(txt('b', '', r.name[I18n.get()] || r.name.en)); span.appendChild(txt('small', '', r.desc[I18n.get()] || r.desc.en));
      row.appendChild(span);
      row.insertAdjacentHTML('beforeend', '<svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>');
      row.addEventListener('click', function () { suggestRecipe(r.id); });
      box.appendChild(row);
    });
  }

  // a new recipe is in use: the plan being followed no longer applies
  function useRecipe(id) {
    S.recipeId = id; S.loafG = null; S.done = {}; S.leaven = null; S.started = false; S.avoidNight = false; S.nowMode = false;
    save(); build(); recompute();
  }

  // ---------- recipe card and leaven switch ----------
  function renderLeaven(box) {
    var r = currentRecipe(), kind = origKind(r);
    box.innerHTML = '';
    if (!kind) return;
    box.appendChild(txt('div', 'label', t('card.leaven')));
    var seg = el('div', 'seg');
    (kind === 'yeast' ? ['yeast', 'starter'] : ['starter', 'yeast']).forEach(function (m) {
      var b = txt('button', m === leavenMode() ? 'on' : '', t(m === 'yeast' ? 'card.yeast' : 'card.starter')); b.type = 'button';
      b.addEventListener('click', function () {
        if (m === leavenMode()) return;
        if (S.started && Object.keys(S.done).length && !confirm(t('plan.resetConfirm'))) return;
        S.leaven = m; S.done = {}; save(); build(); recompute();
        renderView(view);
      });
      seg.appendChild(b);
    });
    box.appendChild(seg);
    var b = BUILT;
    if (CONV && CONV.converted && b) {
      var sg = b.ingredients.reduce(function (a, i) { return a + (i.type === 'starter' ? i.g : 0); }, 0);
      var yg = b.ingredients.reduce(function (a, i) { return a + (i.type === 'yeast' ? i.g : 0); }, 0);
      box.appendChild(txt('p', 'hint', kind === 'yeast'
        ? t('conv.toStarter', { s: Calc.formatG(sg), y: Calc.formatG(CONV.info.yeastG * b.scale), f: CONV.info.factor })
        : t('conv.toYeast', { y: Calc.formatG(yg), s: Calc.formatG(CONV.info.starterG * b.scale), f: CONV.info.factor })));
    } else if (CONV) {
      box.appendChild(txt('p', 'hint', t('conv.skipped')));
    }
  }

  function doughRows(b) {
    var pc = Calc.bakersPercent(b.ingredients), frag = document.createDocumentFragment();
    b.ingredients.forEach(function (i, k) {
      var row = el('div', 'row');
      row.appendChild(txt('span', '', i.name));
      var v = el('span', 'v nw'); v.appendChild(txt('b', '', Calc.formatG(i.g))); v.appendChild(document.createTextNode('  ' + Math.round(pc.byIndex[k]) + ' %'));
      row.appendChild(v); frag.appendChild(row);
    });
    return frag;
  }

  // the dough: one list, or one card per block for a recipe in blocks
  function appendDough(box, b, label) {
    if (!b.blocks) {
      var card = el('div', 'card'); card.appendChild(doughRows(b));
      if (label) box.appendChild(txt('div', 'label', t('ing.dough')));
      box.appendChild(card);
      return;
    }
    var running = S.started && PLAN && PLAN.ok && PLAN.blocks;
    b.blocks.forEach(function (st) {
      box.appendChild(txt('div', 'label', L(st.name)));
      var card = el('div', 'card');
      st.items.forEach(function (i) {
        var row = el('div', 'row');
        row.appendChild(txt('span', '', itemName(i)));
        row.appendChild(txt('span', 'v', i.text ? L(i.text) : Calc.formatG(i.g)));
        card.appendChild(row);
      });
      box.appendChild(card);
      var bits = [st.steps.length === 1 ? t('blk.step') : t('blk.steps', { n: st.steps.length })];
      var need = (st.needs || [])[0];
      if (need) {
        var to = b.blocks.filter(function (x) { return x.id === need.block; })[0];
        var ts = to && to.steps.filter(function (x) { return x.id === need.step; })[0];
        if (ts) bits.push(L(ts.nome) === L(to.name) ? t('blk.usedIn1', { step: L(ts.nome) }) : t('blk.usedIn', { step: L(ts.nome), block: L(to.name) }));
      }
      var state = running ? PLAN.blocks.filter(function (x) { return x.id === st.id; })[0] : null;
      if (state) bits.push(t('blk.' + state.stato));
      box.appendChild(txt('p', 'hint', bits.join(' · ')));
    });
  }

  function renderCard() {
    var r = currentRecipe(), b = BUILT;
    if (!r || !b) { show('import', { reset: true }); return; }
    $('#cardTitle').textContent = rname(r);
    $('#cardSub').textContent = t('card.grams', { g: Calc.formatG(b.loafG) });
    renderLeaven($('#cardLeaven'));
    var list = $('#cardList'); list.innerHTML = ''; appendDough(list, b, true);
    $('#cardEdit').hidden = isStaged(r);
    paintPhotos();
  }

  function renderRecipes() {
    var box = $('#recipeList'); box.innerHTML = '';
    S.recipes.forEach(function (rec) {
      var row = el('div', 'row withx');
      var pick = el('button', 'pick'); pick.type = 'button';
      pick.appendChild(txt('span', 'nm', rname(rec)));
      pick.appendChild(txt('span', 'v', rec.id === S.recipeId ? '✓' : ''));
      pick.addEventListener('click', function () {
        if (rec.id === S.recipeId && S.started) { goBack(); return; }
        pickRecipe(rec.id);
      });
      var del = txt('button', 'del', '×'); del.type = 'button'; del.setAttribute('aria-label', t('rec.delete'));
      del.addEventListener('click', function () { deleteRecipe(rec.id); });
      row.appendChild(pick); row.appendChild(del);
      box.appendChild(row);
    });
  }

  // take a recipe off the list (an old copy, a test); if it is the one in use, nothing is in use any more
  function deleteRecipe(id) {
    if (!confirm(t('rec.deleteConfirm'))) return;
    S.recipes = S.recipes.filter(function (r) { return r.id !== id; });
    if (S.recipeId === id) { S.recipeId = null; S.started = false; S.done = {}; S.loafG = null; S.leaven = null; S.avoidNight = false; S.nowMode = false; }
    save(); build(); recompute();
    if (!S.recipes.length) { show('import', { reset: true }); return; }
    renderRecipes();
  }

  // ---------- step 2: when ----------
  var whenMode = 'pick', fromId = null;
  function nextDow(dow, h, m) {
    var d = new Date(); d.setHours(h, m, 0, 0);
    var add = (dow - d.getDay() + 7) % 7;
    if (add === 0 && d.getTime() <= Date.now()) add = 7;
    d.setDate(d.getDate() + add);
    return d.getTime();
  }
  function nextQuarter() { var g = 15 * MIN; return Math.ceil(Date.now() / g) * g; }
  function earliestNow(quiet) {
    return Planner.earliest({ steps: currentSteps(), blocks: BUILT.blocks, tempC: S.tempC, quiet: quiet || null, start: nextQuarter() });
  }
  function renderHome() {
    if (!currentRecipe()) { show('import', { reset: true }); return; }
    if (!S.target) S.target = defaultTarget();
    if (pending.target == null || pending.target <= Date.now()) pending.target = S.target > Date.now() ? S.target : defaultTarget();   // never offer a time in the past
    $('#target').value = toLocalInput(pending.target);
    $('#target').min = toLocalInput(Date.now());
    $('#recipeName').textContent = rname(currentRecipe());
    $('#whenMsg').innerHTML = '';
    $('#optNow').className = 'opt' + (whenMode === 'now' ? ' on' : '');
    $('#optPick').className = 'opt' + (whenMode === 'pick' ? ' on' : '');
    $('#optNow').setAttribute('aria-checked', String(whenMode === 'now'));
    $('#optPick').setAttribute('aria-checked', String(whenMode === 'pick'));
    $('#pickBox').hidden = whenMode !== 'pick';
    $('#optFrom').className = 'opt' + (whenMode === 'from' ? ' on' : '');
    $('#optFrom').setAttribute('aria-checked', String(whenMode === 'from'));
    $('#fromBox').hidden = whenMode !== 'from';
    var fs = $('#fromStep'); fs.innerHTML = '';
    currentSteps().forEach(function (s, i) {
      var o = document.createElement('option'); o.value = s.id; var bl = blockLabel(s);
      o.textContent = (i + 1) + '. ' + L(s.nome) + (bl ? ' (' + bl + ')' : '');
      fs.appendChild(o);
    });
    if (fromId && currentSteps().some(function (s) { return s.id === fromId; })) fs.value = fromId; else fromId = fs.value;
    var res = earliestNow();
    $('#nowText').textContent = res.ok ? t('when.nowText', { day: dayMid(res.target), t: hhmm(res.target) }) : t('notice.none');
    var box = $('#quickDates'); box.innerHTML = '';
    [[6, 13, 0], [0, 13, 0], [0, 19, 0]].forEach(function (q) {
      var ms = nextDow(q[0], q[1], q[2]);
      var b = txt('button', 'chip', cap(new Date(ms).toLocaleDateString(I18n.locale(), { weekday: 'short' })) + ' ' + pad(q[1]) + ':' + pad(q[2])); b.type = 'button';
      b.addEventListener('click', function () { pending.target = ms; $('#target').value = toLocalInput(ms); });
      box.appendChild(b);
    });
    paintPhotos();
  }
  // Starting from a given step: everything before it counts as done, the step starts now.
  function fromDone(id) {
    var now = Date.now(), steps = currentSteps(), next = {};
    if (BUILT.blocks) next = Flow.setCurrent(BUILT.blocks, {}, id, now).done || {};
    else for (var i = 0; i < steps.length && steps[i].id !== id; i++) next[steps[i].id] = now;
    stampBefore(next, id);
    return next;
  }
  function planFrom(id, avoid) {
    var done = fromDone(id), lo = 0, rest = currentSteps().filter(function (s) { return done[s.id] == null; });
    rest.forEach(function (s) { lo += Planner.range(s, S.tempC).lo * MIN; });
    var seed = Math.ceil((Date.now() + lo) / (15 * MIN)) * 15 * MIN;
    var res = compute(done, avoid, seed);
    if (!res.ok) res = compute(done, avoid, seed, 24 * 14);
    return res;
  }
  function continueFromHome() {
    if (!BUILT) return;
    var target, nowMode;
    if (whenMode === 'from') {
      fromId = $('#fromStep').value;
      var pf = planFrom(fromId, false);
      if (!pf.ok) { $('#whenMsg').innerHTML = ''; $('#whenMsg').appendChild(txt('p', 'msg err', t('when.fromNo'))); return; }
      CF = { target: pf.target, nowMode: false, fromId: fromId, done: {}, ideal: pf, avoid: null, mode: 'ideal' };
      show('confirm');
      return;
    }
    if (whenMode === 'now') {
      var res = earliestNow();
      if (!res.ok) { $('#whenMsg').innerHTML = ''; $('#whenMsg').appendChild(txt('p', 'msg err', t('notice.none'))); return; }
      target = res.target; nowMode = true;
    } else {
      var v = $('#target').value;
      if (!v) { showMsgs($('#whenMsg'), [{ code: 'no-date' }], []); return; }
      target = new Date(v).getTime(); nowMode = false;
      if (!(target > Date.now())) { showMsgs($('#whenMsg'), [{ code: 'past' }], []); return; }
    }
    CF = { target: target, nowMode: nowMode, done: {}, ideal: compute({}, false, target), avoid: null, mode: 'ideal' };
    show('confirm');
  }

  // ---------- customize ----------
  function renderAdvanced() {
    var b = BUILT; if (!b) { show('import', { reset: true }); return; }
    var r = currentRecipe();
    var asWritten = Math.round(Calc.totalWeight((CONV && CONV.converted ? CONV.recipe : r).ingredients));
    var sizes = [[null, t('cu.asWritten')], [Math.round(asWritten * 0.75 / 50) * 50, t('cu.smaller')], [Math.round(asWritten * 1.25 / 50) * 50, t('cu.bigger')]];
    var sb = $('#sizes'); sb.innerHTML = '';
    sizes.forEach(function (s) {
      var c = txt('button', 'chip' + ((S.loafG || null) === s[0] ? ' on' : ''), s[1] + (s[0] ? ' · ' + s[0] + ' g' : ' · ' + asWritten + ' g')); c.type = 'button';
      c.addEventListener('click', function () { S.loafG = s[0]; S.done = {}; save(); build(); recompute(); renderAdvanced(); });
      sb.appendChild(c);
    });
    var ks = $('#kitchenSeg'); ks.innerHTML = '';
    var temps = [18, 22, 26], nearest = temps.reduce(function (a, k) { return Math.abs(S.tempC - k) < Math.abs(S.tempC - a) ? k : a; }, 22);
    [[18, 'cu.cool'], [22, 'cu.normal'], [26, 'cu.warm']].forEach(function (k) {
      var on = k[0] === nearest;
      var bt = el('button', on ? 'on' : '', t(k[1]) + '<small>' + k[0] + ' °C</small>'); bt.type = 'button';
      bt.addEventListener('click', function () { S.tempC = k[0]; save(); recompute(); renderAdvanced(); });
      ks.appendChild(bt);
    });
    $('#feedsBox').hidden = !(b.starterG > 0);
    var fs = $('#feedsSeg'); fs.innerHTML = '';
    [['uno11-uno12', 'cu.feedsClassic', 'cu.feedsClassicSub'], ['singolo', 'cu.feedsQuick', 'cu.feedsQuickSub']].forEach(function (f) {
      var on = f[0] === 'singolo' ? S.preset === 'singolo' : S.preset !== 'singolo';
      var bt = el('button', on ? 'on' : '', t(f[1]) + '<small>' + t(f[2]) + '</small>'); bt.type = 'button';
      bt.addEventListener('click', function () { S.preset = f[0]; S.done = {}; save(); build(); recompute(); renderAdvanced(); });
      fs.appendChild(bt);
    });
    $('#quietOn').checked = S.quietOn;
    $('#quietStart').value = S.quiet.start; $('#quietEnd').value = S.quiet.end;
    $('#quietRow').hidden = !S.quietOn;
    $('#nightWindow').textContent = t('cu.nightWindow', { a: S.quiet.start, b: S.quiet.end });
  }

  // ---------- step 3: confirm ----------
  function renderConfirm() {
    if (!CF) { show(currentRecipe() ? 'home' : 'import', { reset: true }); return; }
    var plan = CF.mode === 'avoid' ? CF.avoid : CF.ideal, notes = $('#cfNotes'), btns = $('#cfButtons');
    notes.innerHTML = ''; btns.innerHTML = ''; $('#cfLanes').innerHTML = '';
    paintPhotos();
    function button(cls, label, fn) { var b = txt('button', 'btn' + (cls ? ' ' + cls : ''), label); b.type = 'button'; b.addEventListener('click', fn); btns.appendChild(b); }
    if (!plan.ok) {
      $('#cfReady').textContent = '–'; $('#cfStarts').textContent = '';
      notes.appendChild(txt('p', 'notice', t('notice.none')));
      button('', t('review.back'), goBack);
      return;
    }
    $('#cfKicker').textContent = t('cf.readyName', { name: rname(currentRecipe()) });
    var sm = Flow.summary(plan, { quiet: S.quiet });
    var todo = plan.steps.filter(function (s) { return !s.fatto; }).length;
    $('#cfReady').textContent = dayBrief(plan.target) + ', ' + hhmm(plan.target);
    $('#cfStarts').textContent = t('cf.starts', { day: dayMid(sm.firstAt), t: hhmm(sm.firstAt), n: todo });
    renderLanes(plan);
    var night = S.quietOn ? sm.nightSteps : [];
    plan.avvisi.forEach(function (a) {
      if (a.codice === 'target-spostato') notes.appendChild(txt('p', 'notice', t('notice.moved', { day: dayMid(plan.target), t: hhmm(plan.target), d: dur(Math.abs(a.spostamentoMin)), dir: t(a.spostamentoMin > 0 ? 'notice.later' : 'notice.earlier') })));
    });
    if (CF.mode === 'avoid') {
      var same = Math.abs(CF.avoid.target - CF.ideal.target) < MIN;
      notes.appendChild(txt('p', 'okcard', same ? t('cf.nightFreeSame') : t('cf.nightFreeMoved', { day: dayMid(plan.target), t: hhmm(plan.target) })));
      button('', t('cf.start'), startPlan);
      button('txt', t('cf.original'), function () { CF.mode = 'ideal'; renderConfirm(); });
      return;
    }
    if (night.length) {
      var card = el('div', 'nightcard');
      card.appendChild(el('div', 'h', MOON)); card.firstChild.appendChild(document.createTextNode(night.length === 1 ? t('cf.nightOne') : t('cf.nightMany', { n: night.length })));
      var pills = el('div', 'pills');
      night.forEach(function (n) { var s = el('span'); s.appendChild(txt('b', '', hhmm(n.at))); s.appendChild(document.createTextNode('  ' + L(n.name))); pills.appendChild(s); });
      card.appendChild(pills); notes.appendChild(card);
      button('', t('cf.go'), startPlan);
      button('sec', t('cf.avoid'), function () {
        var target = CF.target;
        if (CF.fromId) {
          var fv = planFrom(CF.fromId, true);
          if (!fv.ok) { toast(t('cf.noAvoid'), 6000); return; }
          CF.avoid = fv; CF.mode = 'avoid'; renderConfirm(); return;
        }
        if (CF.nowMode) {   // starting now cannot dodge the night: look for the best moment to start instead
          var er = earliestNow(S.quiet);
          if (!er.ok) { toast(t('cf.noAvoid'), 6000); return; }
          target = er.target;
        }
        var av = compute({}, true, target);
        if (!av.ok) { toast(t('cf.noAvoid'), 6000); return; }
        CF.avoid = av; CF.mode = 'avoid'; renderConfirm();
      });
    } else {
      button('', t('cf.start'), startPlan);
    }
  }

  // one row per block on a shared time axis, the night window shaded
  function renderLanes(plan) {
    var box = $('#cfLanes');
    if (!plan.ok || !plan.blocks || plan.blocks.length < 2 || !BUILT || !BUILT.blocks) return;
    var rows = plan.blocks.filter(function (r) { return r.inizio != null; }).sort(function (a, b) { return a.inizio - b.inizio; });
    if (rows.length < 2) return;
    var t0 = Math.min.apply(null, rows.map(function (r) { return r.inizio; }));
    var t1 = Math.max.apply(null, rows.map(function (r) { return r.fine; })), span = Math.max(t1 - t0, 1);
    var night = S.quietOn ? Planner.blockedIntervals(t0, t1, S.quiet) : [];
    var wrap = el('div', 'lanes'); wrap.appendChild(txt('div', 'h', t('cf.lanes')));
    rows.forEach(function (r) {
      var blk = BUILT.blocks.filter(function (x) { return x.id === r.id; })[0];
      var lane = el('div', 'lane'), track = el('div', 'track'), top = el('div', 'top');
      top.appendChild(txt('span', 'nm', blk ? L(blk.name) : r.id));
      top.appendChild(txt('span', 'when', dayShort(r.inizio) + ' ' + hhmm(r.inizio) + ' → ' + dayShort(r.fine) + ' ' + hhmm(r.fine)));
      lane.appendChild(top);
      night.forEach(function (iv) {
        var a = Math.max(iv[0], t0), b = Math.min(iv[1], t1);
        if (b <= a) return;
        var d = el('div', 'night'); d.style.left = ((a - t0) / span * 100) + '%'; d.style.width = ((b - a) / span * 100) + '%'; track.appendChild(d);
      });
      var bar = el('div', 'bar'); bar.style.left = ((r.inizio - t0) / span * 100) + '%'; bar.style.width = (((r.fine - r.inizio) / span) * 100) + '%';
      track.appendChild(bar); lane.appendChild(track); wrap.appendChild(lane);
    });
    if (night.length) wrap.appendChild(txt('p', 'key', t('cf.laneNight')));
    box.appendChild(wrap);
  }

  function startPlan() {
    if (!CF) return;
    var plan = CF.mode === 'avoid' ? CF.avoid : CF.ideal;
    if (!plan.ok) return;
    var done = CF.fromId ? fromDone(CF.fromId) : {};
    var prev = { target: S.target, done: S.done, avoidNight: S.avoidNight, nowMode: S.nowMode, started: S.started };
    S.avoidNight = CF.mode === 'avoid'; S.target = plan.target; S.done = done; S.nowMode = CF.nowMode; S.started = true;
    recompute();
    if (!PLAN.ok) {
      Object.assign(S, prev); recompute(); save();
      toast(t('toast.impossible')); return;
    }
    if (CF.fromId) S.target = PLAN.target;
    else if (Math.abs(PLAN.target - plan.target) >= MIN) { S.target = PLAN.target; toast(t('toast.moved', { day: dayMid(PLAN.target), t: hhmm(PLAN.target) })); }
    CF = null; dayIdx = null; pending.target = null;
    save(); show('now');
  }

  function resetPlan() {
    S.done = {}; S.started = false; S.avoidNight = false; S.nowMode = false; dayIdx = null; pending.target = null;
    save(); recompute(); closeSheet(); show('import', { reset: true });
  }

  // ---------- "now" screen: the current step, with the other steps a swipe away ----------
  var NOW = { idx: 0, active: -1, steps: [], group: false };

  function stepTimes(s, active) {
    var now = Date.now(), r = { eyebrow: '', day: '', time: '', sub: '' };
    if (s.fatto) { r.eyebrow = t('chip.done'); r.day = dayLabel(s.inizio); r.time = hhmm(s.inizio); return r; }
    if (!active) {
      r.eyebrow = t('now.preview'); r.day = dayLabel(s.inizio); r.time = hhmm(s.inizio);
      r.sub = now < s.inizio ? t('now.inTime', { d: dur(Math.max(1, Math.round((s.inizio - now) / MIN))) }) : '';
      return r;
    }
    var due = now >= s.inizio;
    r.eyebrow = due ? t('now.due') : t('now.name');
    if (!due) { r.day = dayLabel(s.inizio); r.time = hhmm(s.inizio); r.sub = t('now.inTime', { d: dur(Math.max(1, Math.round((s.inizio - now) / MIN))) }); }
    else if (s.entro > s.inizio) { r.day = t('now.latestBy'); r.time = hhmm(s.entro); r.sub = now > s.entro ? t('now.late') : ''; }
    else { r.day = t('now.right'); r.time = hhmm(s.inizio); r.sub = now <= s.inizio + 15 * MIN ? '' : t('now.late'); }
    return r;
  }

  var HOW_OPEN = {};   // which steps have their instructions open: the screen is redrawn from time to time
  function fillSlide(el, s, i, n, active) {
    el.innerHTML = '';
    var tm = stepTimes(s, active);
    var card = el.appendChild(el_('div', 'mcard'));
    var ph = card.appendChild(el_('div', 'photo in')); ph.style.backgroundImage = photoUrl(STEP_IMG[s.foto] || 'mood_00', s.foto === 'pane' || s.foto === 'cottura' ? recipePhotoKey(currentRecipe()) : null);
    var bl = blockLabel(s);
    card.appendChild(txt('div', 'k', tm.eyebrow + ' · ' + (bl ? bl : t('now.stepOf', { i: i + 1, n: n }))));
    card.appendChild(txt('div', 'name', L(s.nome)));
    var when = card.appendChild(el_('div', 'when'));
    when.appendChild(txt('span', 'day', tm.day)); when.appendChild(txt('span', 'time', tm.time));
    if (tm.sub) card.appendChild(txt('p', 'line', tm.sub));
    if (s.fatto) return;
    if (S.pin && S.pin.id === s.id && S.pin.hint) el.appendChild(txt('p', 'notice', hintText(S.pin.hint)));
    var need = needList(s);
    if (need.length) {
      el.appendChild(txt('div', 'label', t('now.needLabel')));
      var chips = el.appendChild(el_('div', 'chips'));
      need.forEach(function (x) { chips.appendChild(txt('span', 'chip', x)); });
    }
    var how = el.appendChild(el_('div', 'card'));
    var btn = how.appendChild(el_('button', 'row')); btn.type = 'button';
    btn.appendChild(txt('span', '', t('now.howto')));
    btn.insertAdjacentHTML('beforeend', '<svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>');
    var body = how.appendChild(el_('div', 'howbody')); body.hidden = !HOW_OPEN[s.id];
    body.appendChild(txt('p', '', L(s.istruzioni)));
    noteLines(s).forEach(function (x) { body.appendChild(txt('p', 'signal', x)); });
    if (L(s.segnale)) body.appendChild(txt('p', 'signal', L(s.segnale)));
    btn.addEventListener('click', function () { body.hidden = !body.hidden; HOW_OPEN[s.id] = !body.hidden; });
  }
  function el_(tag, cls) { var e = document.createElement(tag); if (cls) e.className = cls; return e; }

  // the name of the block a step belongs to ('' for a recipe without blocks)
  function blockLabel(s) {
    if (!s || !s.block || !BUILT || !BUILT.blocks) return '';
    var b = BUILT.blocks.filter(function (x) { return x.id === s.block; })[0];
    return b ? L(b.name) : '';
  }

  // Several blocks have a step to do at the same time: one slide with a card per block, each with its own Done.
  // The slides before and after it are the other steps, a swipe away, as for a recipe without blocks.
  function fillGroup(box, act) {
    box.innerHTML = '';
    act.forEach(function (s) {
      var card = box.appendChild(el_('div', 'slide-par'));
      fillSlide(card, s, PLAN.steps.indexOf(s), PLAN.steps.length, true);
      if (Date.now() >= s.inizio) {
        var b = txt('button', 'btn', t('now.done') + ' · ' + blockLabel(s)); b.type = 'button';
        b.addEventListener('click', function () { markDone(s.id); });
        box.appendChild(b);
      }
    });
  }

  // Where you are in the plan: "Now / Coming up / Done", the step number, and a strip with one segment per step.
  function paintPos() {
    var box = $('#nowPos'), steps = PLAN && PLAN.ok ? PLAN.steps : [], s = NOW.steps && NOW.steps[NOW.idx];
    if (!steps.length || !s) { box.hidden = true; return; }
    var act = activeSteps(), actIds = {}, viewIds = {};
    act.forEach(function (x) { actIds[x.id] = true; });
    var inView = NOW.group && NOW.idx === NOW.active ? act : [s];
    inView.forEach(function (x) { viewIds[x.id] = true; });
    var nums = inView.map(function (x) { return steps.indexOf(x) + 1; });
    var tag = NOW.idx === NOW.active ? t('now.tagNow') : NOW.idx > NOW.active ? t('now.tagNext') : t('now.tagDone');
    var label = nums.length > 1 ? t('now.posMany', { i: nums.join(' + '), n: steps.length }) : t('now.pos', { i: nums[0], n: steps.length });
    box.hidden = false; box.innerHTML = '';
    var line = el_('div', 'line'); line.appendChild(txt('b', '', tag));
    line.appendChild(document.createTextNode(' · ' + label + (nums.length > 1 ? ' · ' + t('now.parallel') : '')));
    var bar = el_('div', 'bar');
    steps.forEach(function (x) {
      bar.appendChild(el_('i', (x.fatto || S.done[x.id] != null ? 'd ' : '') + (actIds[x.id] ? 'a ' : '') + (viewIds[x.id] ? 'v' : '')));
    });
    box.appendChild(line); box.appendChild(bar);
  }

  function nowButtons() {
    paintPos();
    setTimeout(fitScreen, 0);
    var a = activeStep(), onActive = NOW.idx === NOW.active;
    $('#nowDone').hidden = NOW.group || !(a && onActive && Date.now() >= a.inizio);
    $('#nowSet').hidden = !a || onActive;
    $('#nowSet').textContent = t(NOW.idx > NOW.active ? 'cur.setShort' : 'cur.restartShort');
    $('#nowBack').hidden = !a || onActive;
  }

  function renderNow() { renderNowInner(); fitScreen(); }
  function renderNowInner() {
    clearInterval(tickTimer);
    var car = $('#nowCarousel'), empty = $('#nowEmpty'), done = $('#nowDone');
    car.innerHTML = '';
    var act = PLAN && PLAN.ok ? activeSteps() : [];
    var a = act[0] || null;
    if (!a) {
      car.hidden = true; empty.hidden = false; $('#nowPos').hidden = true;
      $('#nowEmptyText').textContent = PLAN && PLAN.ok ? t('now.finished') : t('notice.none');
      $('#nowBack').hidden = true; $('#nowSet').hidden = true;
      done.hidden = !(PLAN && PLAN.ok); done.textContent = t('now.again'); done.dataset.mode = 'again';
      return;
    }
    car.hidden = false; empty.hidden = true;
    done.textContent = t('now.done'); done.dataset.mode = '';
    var group = !!(BUILT && BUILT.blocks && act.length > 1);
    var steps = PLAN.steps, n = steps.length, slides = [], stepOf = [], activeIdx = -1, key = act.map(function (x) { return x.id; }).join(',');
    var actIds = {}; act.forEach(function (x) { actIds[x.id] = true; });
    steps.forEach(function (s, i) {
      var sl = el_('div', 'slide');
      if (group && actIds[s.id]) {
        if (activeIdx >= 0) return;   // the group slide already holds every active step
        sl.className = 'slide group'; fillGroup(sl, act); activeIdx = slides.length;
      } else {
        fillSlide(sl, s, i, n, s === a);
        if (s === a) activeIdx = slides.length;
      }
      car.appendChild(sl); slides.push(sl); stepOf.push(s);
    });
    NOW.active = activeIdx; NOW.idx = activeIdx; NOW.steps = stepOf; NOW.group = group;
    slides[activeIdx].classList.add('cur');
    car.scrollLeft = slides[activeIdx].offsetLeft - car.offsetLeft - parseFloat(getComputedStyle(car).paddingLeft || 0);
    var raf = 0;
    car.onscroll = function () {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(function () {
        var step = slides[0].offsetWidth + 12, idx = Math.max(0, Math.min(slides.length - 1, Math.round(car.scrollLeft / step)));
        if (idx !== NOW.idx) { NOW.idx = idx; nowButtons(); }
      });
    };
    nowButtons();
    tickTimer = setInterval(function () {
      var now = activeSteps();
      if (!now.length || now.map(function (x) { return x.id; }).join(',') !== key) { renderNow(); return; }
      if (group) fillGroup(slides[activeIdx], now); else fillSlide(slides[activeIdx], a, steps.indexOf(a), n, true);
      nowButtons();
    }, 15000);
  }

  // ---------- plan screen ----------
  function notices() {
    var box = $('#notices');
    box.innerHTML = '';
    if (!PLAN.ok) { box.appendChild(txt('p', 'notice', t('notice.none'))); return; }
    PLAN.avvisi.forEach(function (a) {
      if (a.codice === 'target-spostato') {
        box.appendChild(txt('p', 'notice', t('notice.moved', { day: dayMid(PLAN.target), t: hhmm(PLAN.target), d: dur(Math.abs(a.spostamentoMin)),
                                                      dir: t(a.spostamentoMin > 0 ? 'notice.later' : 'notice.earlier') })));
      } else if (a.codice === 'passo-oltre-massimo') {
        box.appendChild(txt('p', 'notice', t('notice.over')));
      }
    });
  }

  function renderPlan() {
    if (!PLAN) recompute();
    notices();
    var list = $('#timeline'), tabs = $('#dayTabs');
    list.innerHTML = ''; tabs.innerHTML = '';
    if (!PLAN.ok) { $('#planSub').textContent = ''; return; }
    $('#icsHelp').hidden = !IOS; $('#icsHelp').textContent = t('plan.calendarHelpIos');
    var first = activeStep();
    $('#planSub').textContent = first ? t('plan.starts', { day: dayMid(first.inizio), t: hhmm(first.inizio) }) : t('plan.allDone');

    var days = [], byKey = {};
    PLAN.steps.forEach(function (s, i) {
      if (s.inizio == null) return;
      var k = dayKey(s.inizio);
      if (!byKey[k]) { byKey[k] = { key: k, at: s.inizio, items: [] }; days.push(byKey[k]); }
      byKey[k].items.push({ s: s, i: i });
    });
    if (dayIdx == null || dayIdx >= days.length) {
      var act = first ? dayKey(first.inizio) : null, found = 0;
      days.forEach(function (d, n) { if (d.key === act) found = n; });
      dayIdx = found;
    }
    days.forEach(function (d, n) {
      var b = txt('button', n === dayIdx ? 'on' : '', dayShort(d.at)); b.type = 'button'; b.setAttribute('role', 'tab');
      b.addEventListener('click', function () { dayIdx = n; renderPlan(); });
      tabs.appendChild(b);
    });

    var day = days[dayIdx], prev = null;
    if (S.avoidNight && dayIdx > 0) {
      var before = days[dayIdx - 1].items[days[dayIdx - 1].items.length - 1].s;
      if (Planner.blockedIntervals(before.inizio, day.items[0].s.inizio, S.quiet).some(function (iv) { return iv[0] >= before.inizio && iv[1] <= day.items[0].s.inizio; })) list.appendChild(nightRow());
    }
    day.items.forEach(function (it) {
      if (prev && S.avoidNight) {
        var b = Planner.blockedIntervals(prev.inizio, it.s.inizio, S.quiet).filter(function (iv) { return iv[0] >= prev.inizio && iv[1] <= it.s.inizio; });
        if (b.length) list.appendChild(nightRow());
      }
      list.appendChild(stepItem(it.s, it.i));
      prev = it.s;
    });
  }

  function nightRow() { return txt('li', 'night-row', '☾  ' + t('plan.nightRest', { a: S.quiet.start, b: S.quiet.end })); }

  function stepItem(s) {
    var li = document.createElement('li');
    var isNight = S.quietOn && !s.fatto && Flow.isNight(s.inizio, S.quiet);
    li.className = 'step' + (s.fatto ? ' done' : '') + (isNight ? ' night' : '');
    var head = document.createElement('button');
    head.type = 'button'; head.setAttribute('aria-expanded', 'false');
    head.appendChild(el('span', 'dot'));
    var time = document.createElement('time'); time.textContent = hhmm(s.inizio);
    head.appendChild(time);
    head.appendChild(txt('span', 'name', L(s.nome)));
    var meta = document.createElement('span'); meta.className = 'meta';
    var blab = blockLabel(s);
    if (s.fatto) meta.textContent = (blab ? blab + ' · ' : '') + t('chip.done');
    else {
      var bits = [s.entro > s.inizio ? t('chip.by', { t: hhmm(s.entro) }) : t('chip.exact'), t('chip.then', { d: dur(s.durataMin) })];
      if (isNight) bits.push(t('plan.night'));
      if (s.allungato) bits.push(t('chip.long'));
      if (s.accorciato) bits.push(t('chip.short'));
      if (s.stimato) bits.push(t('chip.est'));
      if (blab) bits.unshift(blab);
      meta.textContent = bits.join(' · ');
    }
    head.appendChild(meta);

    var detail = document.createElement('div');
    detail.className = 'detail'; detail.hidden = true;
    if (!s.fatto) {
      var need = needText(s);
      if (need) detail.appendChild(txt('p', 'grams', need));
      detail.appendChild(txt('p', '', L(s.istruzioni)));
      detail.appendChild(txt('p', 'signal', L(s.segnale)));
      var isActive = isActiveStep(s.id);
      var done = txt('button', '', isActive ? t('act.done') : t('cur.set')); done.type = 'button';
      done.addEventListener('click', function () { if (isActive) markDone(s.id); else setCurrent(s.id); });
      detail.appendChild(done);
    } else {
      var undo = txt('button', 'secondary', t('cur.restart')); undo.type = 'button';
      undo.addEventListener('click', function () { unmarkDone(s.id); });
      detail.appendChild(undo);
    }
    head.addEventListener('click', function () {
      var open = detail.hidden;
      detail.hidden = !open;
      head.setAttribute('aria-expanded', String(open));
    });
    li.appendChild(head); li.appendChild(detail);
    return li;
  }

  // ---------- ingredients ----------
  function renderIngredients() {
    var r = currentRecipe(), b = BUILT, body = $('#ingBody');
    body.innerHTML = '';
    if (!r || !b) return;
    $('#ingTitle').textContent = rname(r);
    $('#ingSub').textContent = t('card.grams', { g: Calc.formatG(b.loafG) });
    renderLeaven($('#ingLeaven'));
    appendDough(body, b, true);
    var feeds = b.steps.filter(function (x) { return x.id.indexOf('rinfresco') === 0; });
    if (feeds.length) {
      body.appendChild(txt('div', 'label', t('ing.feeds')));
      var fc = el('div', 'card');
      feeds.forEach(function (f) {
        var row = el('div', 'row'); row.appendChild(txt('span', '', L(f.nome))); row.appendChild(txt('span', 'v', gramsText(f))); fc.appendChild(row);
      });
      body.appendChild(fc);
      if (b.feeds.scaledUp) body.appendChild(txt('p', 'hint', t('ing.scaledUp')));
    }
    if (isStaged(r)) return;
    var w = waterC();
    body.appendChild(txt('p', 'hint', t('ing.water', { c: w.c, d: S.ddt })));
    if (w.warning) body.appendChild(txt('p', 'hint', t(w.warning === 'hot' ? 'ing.waterHot' : 'ing.waterCold')));
  }

  // ---------- calendar export ----------
  function exportCalendar() {
    if (!PLAN || !PLAN.ok) return;
    var events = [], uid = Date.now().toString(36);
    PLAN.steps.forEach(function (s, i) {
      if (s.fatto || s.inizio == null) return;
      var lines = [L(s.istruzioni)];
      var need = needText(s);
      if (need) lines.unshift(need);
      if (s.entro > s.inizio) lines.push(t('ics.latest', { t: hhmm(s.entro) }));
      lines.push(L(s.segnale));
      events.push({ uid: uid + '-' + i + '@sourdough', start: s.inizio, end: s.inizio + 15 * MIN, summary: L(s.nome),
                    description: lines.join('\n'), alarms: [10, 0] });
    });
    events.push({ uid: uid + '-ready@sourdough', start: PLAN.target, end: PLAN.target + 30 * MIN, summary: t('ics.ready'),
                  description: '', alarms: [0] });
    var blob = new Blob([Ics.build(events, { name: 'Sourdough' })], { type: 'text/calendar;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'sourdough-plan.ics';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
    toast(t(IOS ? 'toast.calendarIos' : 'toast.calendar'));
  }

  // ---------- menu sheet ----------
  function openSheet() { $('#scrim').hidden = false; $('#sheet').hidden = false; }
  function closeSheet() { $('#scrim').hidden = true; $('#sheet').hidden = true; }
  function sheetRow(label, fn, cls) {
    var r = el('button', 'row' + (cls ? ' ' + cls : '')); r.type = 'button';
    r.appendChild(txt('span', '', label));
    if (fn) r.addEventListener('click', fn);
    return r;
  }
  function confirmLoss() { return !(S.started && Object.keys(S.done).length) || confirm(t('plan.resetConfirm')); }
  function openMenu() {
    var body = $('#sheetBody'); body.innerHTML = '';
    body.appendChild(sheetRow(t('menu.recipe'), function () { if (!confirmLoss()) return; closeSheet(); show('recipes'); }));
    if (currentRecipe()) body.appendChild(sheetRow(t('menu.time'), function () { if (!confirmLoss()) return; closeSheet(); show('home'); }));
    if (S.started && PLAN && PLAN.ok) body.appendChild(sheetRow(t('plan.calendar'), function () { closeSheet(); exportCalendar(); }));
    var lang = el('div', 'row'); lang.appendChild(txt('span', '', t('menu.language')));
    var seg = el('div', 'seg'); seg.style.width = '140px';
    ['it', 'en'].forEach(function (l) {
      var b = txt('button', S.lang === l ? 'on' : '', l.toUpperCase()); b.type = 'button';
      b.addEventListener('click', function () { S.lang = l; I18n.set(l); save(); applyLang(); openMenu(); });
      seg.appendChild(b);
    });
    lang.appendChild(seg); body.appendChild(lang);
    body.appendChild(sheetRow(t('menu.help'), openHelp));
    if (S.started) body.appendChild(sheetRow(t('menu.reset'), function () {
      if (Object.keys(S.done).length && !confirm(t('plan.resetConfirm'))) return;
      resetPlan();
    }, 'danger'));
    openSheet();
  }
  function openHelp() {
    var body = $('#sheetBody'); body.innerHTML = '';
    body.appendChild(txt('h2', '', t('intro.title')));
    body.appendChild(txt('p', '', t('intro.lead')));
    ['intro.p1', 'intro.p2', 'intro.p3'].forEach(function (k) { body.appendChild(txt('p', 'soft', t(k))); });
    var close = txt('button', 'btn', t('menu.close')); close.type = 'button'; close.style.marginTop = '12px'; close.addEventListener('click', closeSheet);
    body.appendChild(close);
  }

  // ---------- events ----------
  function bind() {
    $('#btnBack').addEventListener('click', goBack);
    $('#btnMenu').addEventListener('click', openMenu);
    $('#scrim').addEventListener('click', closeSheet);
    document.querySelectorAll('#tabs button').forEach(function (b) { b.addEventListener('click', function () { show(b.dataset.tab); }); });

    $('#readText').addEventListener('click', function () {
      var text = $('#recipeText').value.trim();
      AI_CTX = null;
      if (!text && currentRecipe()) { afterPick(); return; }   // nothing pasted: go on with the selected recipe
      if (!text) { showMsgs($('#importMsg'), [{ code: 'no-text' }], []); return; }
      if (/^https?:\/\/\S+$/i.test(text)) { readLink(text); return; }
      if (S.followLit !== false && openLit({ text: text })) return;
      var r = RecipeImport.parseText(text);
      if (!r.recipe.ingredients.length) { showMsgs($('#importMsg'), [{ code: 'no-ingredients' }], []); return; }
      if (offerParts(r.recipe, text, r.warnings)) return;
      openReview(r.recipe, r.warnings);
    });
    $('#recipeText').addEventListener('input', paintReadButton);
    $('#followLit').checked = S.followLit !== false;
    $('#followLit').addEventListener('change', function (e) { S.followLit = e.target.checked; save(); paintFollow(); });
    $('#litSave').addEventListener('click', saveLit);
    $('#litBack').addEventListener('click', function () { LIT = null; goBack(); });
    $('#lastBtn').addEventListener('click', function () { afterPick(); });
    $('#welGo').addEventListener('click', function () { S.welcomed = true; save(); show('import', { reset: true }); });
    $('#suggestBtn').addEventListener('click', function () { show('suggest'); });
    [['#lvStarter', 'starter'], ['#lvYeast', 'yeast']].forEach(function (o) {
      $(o[0]).addEventListener('click', function () { LV.choice = o[1]; if (LV.paint) LV.paint(); });
      $(o[0]).addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && e.target === $(o[0])) { e.preventDefault(); LV.choice = o[1]; if (LV.paint) LV.paint(); } });
    });
    $('#lvGo').addEventListener('click', function () {
      S.leaven = LV.choice; S.leavenPref = LV.choice; save(); build(); recompute(); show('card');
    });
    $('#lastOthers').addEventListener('click', function () { show('recipes'); });
    $('#aiLink').addEventListener('click', function () { AI_CTX = null; openAi(); });
    $('#copyPrompt').addEventListener('click', function () {
      var full = RecipeImport.promptFor(I18n.get()) + '\n\n' + Staged.promptFor(I18n.get()) + (AI_CTX ? '\n\n' + t('mp.recipeHead') + '\n' + AI_CTX.text : '');
      copyText(full).then(function () { toast(t('recipe.copied')); }, function () { $('#recipeJson').value = full; });
    });
    $('#readJson').addEventListener('click', function () {
      var raw = $('#recipeJson').value, obj = null;
      try { obj = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)); } catch (e) { obj = null; }
      if (obj && (Array.isArray(obj.blocks) || Array.isArray(obj.stages))) {
        var sr = Staged.toRecipe(obj);
        if (!sr.recipe) { showMsgs($('#aiMsg'), sr.errors.map(function (e) { return { code: e.code, detail: e.detail }; }), []); return; }
        var rec = sr.recipe; rec.id = 'ai' + Date.now().toString(36); rec.savedAt = Date.now();
        if (!rec.name) rec.name = t('recipe.untitled');
        S.recipes = [rec].concat(S.recipes).slice(0, 5); useRecipe(rec.id); afterPick({ reset: true });
        return;
      }
      var r = RecipeImport.fromJson($('#recipeJson').value);
      if (r.errors && r.errors.length) { showMsgs($('#aiMsg'), r.errors, []); return; }
      openReview(r.recipe, r.warnings);
    });

    $('#cardContinue').addEventListener('click', function () { show('home'); });
    $('#cardEdit').addEventListener('click', function () { var r = currentRecipe(); if (r) openReview(r, []); });
    $('#cardOther').addEventListener('click', function () { show('recipes'); });
    $('#rvAdd').addEventListener('click', function () { if (RV) { RV.ing.push({ name: '', g: 0, type: 'other' }); renderReview(); } });
    $('#rvSave').addEventListener('click', saveReview);
    $('#rvBack').addEventListener('click', goBack);
    $('#recNew').addEventListener('click', function () { show('import'); });

    function pick(mode) { whenMode = mode; renderHome(); }
    $('#optNow').addEventListener('click', function () { pick('now'); });
    $('#optPick').addEventListener('click', function (e) { if (whenMode !== 'pick') pick('pick'); });
    $('#optFrom').addEventListener('click', function (e) { if (whenMode !== 'from') pick('from'); });
    $('#fromStep').addEventListener('change', function (e) { fromId = e.target.value; });
    [['#optNow', 'now'], ['#optPick', 'pick'], ['#optFrom', 'from']].forEach(function (o) {
      $(o[0]).addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && e.target === $(o[0])) { e.preventDefault(); pick(o[1]); } });
    });
    $('#target').addEventListener('change', function (e) { if (e.target.value) pending.target = new Date(e.target.value).getTime(); });
    $('#changeRecipe').addEventListener('click', function () { show('recipes'); });
    $('#goCustom').addEventListener('click', function () { show('advanced'); });
    $('#homeContinue').addEventListener('click', continueFromHome);

    $('#advDone').addEventListener('click', goBack);
    $('#quietOn').addEventListener('change', function (e) { S.quietOn = e.target.checked; $('#quietRow').hidden = !S.quietOn; save(); });
    $('#quietStart').addEventListener('change', function (e) { if (e.target.value) { S.quiet.start = e.target.value; save(); $('#nightWindow').textContent = t('cu.nightWindow', { a: S.quiet.start, b: S.quiet.end }); } });
    $('#quietEnd').addEventListener('change', function (e) { if (e.target.value) { S.quiet.end = e.target.value; save(); $('#nightWindow').textContent = t('cu.nightWindow', { a: S.quiet.start, b: S.quiet.end }); } });

    $('#nowDone').addEventListener('click', function () {
      if ($('#nowDone').dataset.mode === 'again') { resetPlan(); return; }
      var a = activeStep(); if (a) markDone(a.id);
    });
    $('#nowSet').addEventListener('click', function () {
      var s = NOW.steps && NOW.steps[NOW.idx];
      if (s) setCurrent(s.id);
    });
    $('#nowBack').addEventListener('click', function () {
      var sl = $('#nowCarousel').children[NOW.active];
      if (sl) sl.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    });
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && PLAN && PLAN.ok && S.started) { recompute(); if (view === 'plan') renderPlan(); if (view === 'now') renderNow(); }
    });
  }

  // ---------- start ----------
  bind();
  paintPhotos();
  if (!S.target) S.target = defaultTarget();
  build();
  recompute();
  var planOk = !!(PLAN && PLAN.ok);
  applyLang();
  show(Flow.startView(S, planOk), { reset: true });   // a running plan opens on Now; any old saved screen name is ignored
  if (IOS && !window.navigator.standalone && !S.iosHint) { S.iosHint = true; save(); toast(t('install.text'), 9000); }
})();
