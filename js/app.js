/* =========================================================================
   FitScheduler — application

   No framework. The pattern is intentionally tiny:

     - state          single object, persisted to localStorage
     - render()       picks the active step's renderer, replaces #root.innerHTML
     - dispatch()     delegated click handler reads data-action attributes
     - input listeners attached after render to update state as the user types

   Re-render happens after navigation, after toggle-style state changes, and
   manually when a step needs to redraw a section (e.g., switching 1RM mode).
   Number/text inputs do NOT trigger re-render — they update state silently
   so focus is preserved while typing.
   ========================================================================= */

(function () {
  var $root    = document.getElementById('root');
  var $overlay = document.getElementById('overlay');

  /* ---------- State ---------- */

  var STORAGE_KEY = 'fitscheduler:session:v1';

  var INITIAL_STATE = {
    name: '',
    weightKg: 0,
    heightCm: 0,
    goalId: null,
    availableMinutes: 45,
    primaryMuscleId: null,
    secondaryMuscleIds: [],
    selectedExerciseIds: [],
    oneRMs: {},
  };

  var state = loadState();
  var step = 'welcome';

  // Working data for the in-session screens (not persisted).
  var session = {
    plan: null,
    cursor: { exerciseIndex: 0, setIndex: 0 },
    completedSets: {},
    showPlan: true,
    startedAt: null,
    result: null,    // populated when finished, used by Summary
  };

  // Per-step UI state that doesn't belong in `state`.
  var ui = {
    oneRMMode: {},   // { [exerciseId]: 'direct' | 'estimate' }
    estInputs: {},   // { [exerciseId]: { w, r } }
  };

  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return Object.assign({}, INITIAL_STATE);
      return Object.assign({}, INITIAL_STATE, JSON.parse(raw));
    } catch (e) { return Object.assign({}, INITIAL_STATE); }
  }

  function saveState() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* noop */ }
  }

  function update(patch, opts) {
    Object.assign(state, patch);
    saveState();
    if (!opts || opts.rerender !== false) render();
  }

  /* ---------- Step navigation ---------- */

  var STEPS = ['welcome', 'profile', 'goal', 'time', 'muscle', 'exercise', 'oneRM', 'session', 'summary'];
  var PROGRESS_STEPS = ['profile', 'goal', 'time', 'muscle', 'exercise', 'oneRM'];

  function goTo(name) {
    step = name;
    window.scrollTo({ top: 0, behavior: 'instant' });
    render();
  }

  function nextStep() {
    var i = STEPS.indexOf(step);
    if (i >= 0 && i < STEPS.length - 1) goTo(STEPS[i + 1]);
  }

  function prevStep() {
    var i = STEPS.indexOf(step);
    if (i > 0) goTo(STEPS[i - 1]);
  }

  function restart() {
    state = Object.assign({}, INITIAL_STATE);
    saveState();
    session = { plan: null, cursor: { exerciseIndex: 0, setIndex: 0 }, completedSets: {}, showPlan: true, startedAt: null, result: null };
    ui = { oneRMMode: {}, estInputs: {} };
    goTo('welcome');
  }

  /* ---------- Action dispatcher (event delegation) ----------
     Click any element with data-action="X" and we route to ACTIONS[X].
     Optional data-arg passes a single string argument.
     For multi-arg, parse JSON via data-args.
  --------------------------------------------------------------------- */

  var ACTIONS = {
    next:    nextStep,
    back:    prevStep,
    restart: restart,
    'goto-welcome': function () { goTo('welcome'); },

    'set-goal':   function (id) { update({ goalId: id }); },
    'set-time':   function (m)  { update({ availableMinutes: Number(m) }); },

    'set-primary-muscle': function (id) {
      update({ primaryMuscleId: id, secondaryMuscleIds: [] });
    },
    'toggle-secondary-muscle': function (id) {
      var s = state.secondaryMuscleIds || [];
      var next = s.indexOf(id) >= 0
        ? s.filter(function (x) { return x !== id; })
        : s.length >= 2 ? s : s.concat([id]);
      update({ secondaryMuscleIds: next });
    },

    'toggle-exercise': function (id) {
      var s = state.selectedExerciseIds || [];
      var next = s.indexOf(id) >= 0
        ? s.filter(function (x) { return x !== id; })
        : s.concat([id]);
      update({ selectedExerciseIds: next });
    },

    'set-1rm-mode': function (id, mode) {
      ui.oneRMMode[id] = mode;
      render();
    },
    'apply-estimate': function (id) {
      var ins = ui.estInputs[id];
      if (!ins || !ins.w || !ins.r) return;
      var est = FS.estimate1RM(Number(ins.w), Number(ins.r));
      var oneRMs = Object.assign({}, state.oneRMs || {}, {});
      oneRMs[id] = est;
      update({ oneRMs: oneRMs });
    },

    'start-session':   function () { session.showPlan = false; render(); },
    'show-plan':       function () { session.showPlan = true; render(); },
    'complete-set':    completeSet,
    'skip-set':        skipSet,
    'rest-add':        restAdd15,
    'rest-toggle':     restTogglePause,
    'rest-skip':       function () { restEnd(true); },
    'rest-cancel':     function () { restEnd(false); },

    'launch-session': function () {
      // Build the plan, init session state, jump to the session screen.
      var goal = FS.getGoalById(state.goalId);
      var exs = (state.selectedExerciseIds || []).map(FS.getExerciseById).filter(Boolean);
      session.plan = FS.buildPlan({
        exercises: exs,
        goal: goal,
        availableMinutes: state.availableMinutes,
        oneRMs: state.oneRMs || {},
      });
      session.cursor = { exerciseIndex: 0, setIndex: 0 };
      session.completedSets = {};
      session.showPlan = true;
      session.startedAt = Date.now();
      session.result = null;
      goTo('session');
    },
  };

  $root.addEventListener('click', function (e) {
    var el = e.target.closest('[data-action]');
    if (!el) return;
    e.preventDefault();
    var name = el.dataset.action;
    var arg  = el.dataset.arg;
    var args = el.dataset.args ? JSON.parse(el.dataset.args) : null;
    var fn = ACTIONS[name];
    if (!fn) return;
    if (args) fn.apply(null, args);
    else if (arg !== undefined) fn(arg);
    else fn();
  });

  // Overlay needs the same dispatcher (rest timer buttons live there).
  $overlay.addEventListener('click', function (e) {
    var el = e.target.closest('[data-action]');
    if (!el) return;
    e.preventDefault();
    var name = el.dataset.action;
    var fn = ACTIONS[name];
    if (fn) fn();
  });

  /* ---------- Renderers (one per step) ---------- */

  function render() {
    $root.innerHTML = STEP_RENDERERS[step] ? STEP_RENDERERS[step]() : STEP_RENDERERS.welcome();
    // Bind any after-render listeners (inputs, sliders, etc.)
    if (AFTER_RENDER[step]) AFTER_RENDER[step]();
    // Ensure the wake lock state matches the current screen.
    setWakeLockActive(step === 'session' && !session.showPlan);
  }

  /* ---------- Shared bits ---------- */

  function progressDots() {
    var idx = PROGRESS_STEPS.indexOf(step);
    var total = PROGRESS_STEPS.length;
    if (idx < 0) return '';
    var html = '<div class="progress-dots" aria-label="Étape ' + (idx + 1) + ' sur ' + total + '">';
    for (var i = 0; i < total; i++) {
      var cls = 'dot' + (i < idx ? ' done' : '') + (i === idx ? ' active' : '');
      html += '<div class="' + cls + '"></div>';
    }
    return html + '</div>';
  }

  function stars(value) {
    var max = 5;
    var html = '<span class="stars" aria-label="' + value + ' sur ' + max + '">';
    for (var i = 0; i < max; i++) {
      html += '<span class="' + (i < value ? 's-on' : 's-off') + '">★</span>';
    }
    return html + '</span>';
  }

  function btn(opts) {
    // opts: { variant, size, action, arg, args, block, disabled, label }
    var variant = opts.variant || 'primary';
    var size = opts.size || 'md';
    var styles = {
      base: 'display:inline-flex;align-items:center;justify-content:center;gap:8px;font-family:Manrope,sans-serif;font-weight:700;letter-spacing:0.02em;border-radius:999px;cursor:pointer;border:1px solid transparent;transition:background 160ms,color 160ms,border-color 160ms,transform 120ms;text-decoration:none;-webkit-tap-highlight-color:transparent;user-select:none;',
      lg: 'padding:16px 22px;font-size:1.05rem;min-height:54px;',
      md: 'padding:12px 18px;font-size:0.95rem;min-height:44px;',
      sm: 'padding:8px 14px;font-size:0.85rem;min-height:36px;',
      primary:   'background:var(--accent);color:#0e0e0c;border-color:var(--accent);',
      secondary: 'background:var(--bg-elev);color:var(--text);border-color:var(--border);',
      ghost:     'background:transparent;color:var(--text-muted);border-color:transparent;',
      danger:    'background:transparent;color:var(--bad);border-color:var(--border);',
      block:     'width:100%;',
      disabled:  'opacity:0.45;cursor:not-allowed;',
    };
    var style = styles.base + styles[size] + styles[variant];
    if (opts.block) style += styles.block;
    if (opts.disabled) style += styles.disabled;

    var attrs = 'type="button" style="' + style + '"';
    if (opts.action) attrs += ' data-action="' + FS.esc(opts.action) + '"';
    if (opts.arg !== undefined) attrs += ' data-arg="' + FS.esc(opts.arg) + '"';
    if (opts.args) attrs += ' data-args=\'' + JSON.stringify(opts.args) + "'";
    if (opts.disabled) attrs += ' disabled';
    return '<button ' + attrs + '>' + opts.label + '</button>';
  }

  /* ---------- Welcome ---------- */

  STEP_RENDERERS = {};
  AFTER_RENDER = {};

  STEP_RENDERERS.welcome = function () {
    return '' +
      '<div class="app-shell slide-up">' +
        '<div style="flex:1;display:flex;flex-direction:column;justify-content:center;gap:28px;padding-top:10vh">' +
          '<div>' +
            '<div class="step-eyebrow">le scheduler de tes séances</div>' +
            '<h1 style="font-size:clamp(3rem,14vw,5.5rem);margin-top:10px">' +
              'FIT<br><span style="color:var(--accent)">SCHEDULER</span>' +
            '</h1>' +
            '<p style="margin-top:18px;color:var(--text-muted);font-size:1.05rem;line-height:1.45;max-width:30ch">' +
              "Entre le temps que tu as. On bâtit la séance qui maximise ton stimulus dans ce budget. Simple, adapté, sans triche." +
            '</p>' +
          '</div>' +
          '<div style="display:flex;flex-direction:column;gap:10px;margin-top:12px">' +
            feature('Programme adapté à TON temps') +
            feature('Charges calculées sur ton 1RM') +
            feature('Séries, reps, repos optimisés') +
          '</div>' +
        '</div>' +
        '<div class="cta-bar">' +
          btn({ size: 'lg', block: true, action: 'next', label: 'Commencer →' }) +
        '</div>' +
      '</div>';
  };

  function feature(label) {
    return '<div style="display:flex;align-items:center;gap:12px">' +
      '<svg width="20" height="20" viewBox="0 0 20 20" fill="none">' +
        '<circle cx="10" cy="10" r="9" stroke="var(--accent)" stroke-width="1.5"/>' +
        '<path d="M5.5 10.5 L8.5 13 L14.5 7" stroke="var(--accent)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>' +
      '</svg>' +
      '<span style="font-size:0.95rem;color:var(--text)">' + FS.esc(label) + '</span>' +
    '</div>';
  }

  /* ---------- Profile ---------- */

  STEP_RENDERERS.profile = function () {
    var canNext = state.weightKg > 20 && state.heightCm > 100;
    return '' +
      '<div class="app-shell fade-in">' +
        progressDots() +
        '<div class="step-header">' +
          '<div class="step-eyebrow">01 · Profil</div>' +
          '<h2 class="step-title">Quelques chiffres sur toi</h2>' +
          '<p class="step-desc">Ton poids et ta taille nous servent à calibrer les charges et l\'intensité.</p>' +
        '</div>' +
        '<div class="col gap-lg">' +
          fieldLabel('Ton poids corporel') +
          '<div class="input-row">' +
            '<input id="i-weight" class="number-input" type="number" inputmode="decimal" min="20" max="250" placeholder="72" value="' + (state.weightKg || '') + '"/>' +
            '<span class="input-unit">kg</span>' +
          '</div>' +
          fieldLabel('Ta taille') +
          '<div class="input-row">' +
            '<input id="i-height" class="number-input" type="number" inputmode="numeric" min="100" max="230" placeholder="178" value="' + (state.heightCm || '') + '"/>' +
            '<span class="input-unit">cm</span>' +
          '</div>' +
          fieldLabel('Ton prénom (facultatif)') +
          '<input id="i-name" class="input" type="text" maxlength="24" placeholder="Alex" value="' + FS.esc(state.name || '') + '" style="font-family:var(--font-body)"/>' +
          '<div id="bmi-block">' + bmiBlockHTML() + '</div>' +
        '</div>' +
        '<div class="cta-bar">' +
          btn({ variant: 'secondary', size: 'lg', action: 'back', label: '←' }) +
          btn({ size: 'lg', block: true, disabled: !canNext, action: 'next', label: 'Suivant →' }) +
        '</div>' +
      '</div>';
  };

  AFTER_RENDER.profile = function () {
    var w = document.getElementById('i-weight');
    var h = document.getElementById('i-height');
    var n = document.getElementById('i-name');
    var bmi = document.getElementById('bmi-block');

    function refreshCTA() {
      var canNext = state.weightKg > 20 && state.heightCm > 100;
      // Re-render only the CTA button to keep input focus.
      var bar = document.querySelector('.cta-bar');
      if (!bar) return;
      bar.innerHTML =
        btn({ variant: 'secondary', size: 'lg', action: 'back', label: '←' }) +
        btn({ size: 'lg', block: true, disabled: !canNext, action: 'next', label: 'Suivant →' });
    }

    w.addEventListener('input', function () {
      state.weightKg = Number(w.value) || 0;
      saveState();
      bmi.innerHTML = bmiBlockHTML();
      refreshCTA();
    });
    h.addEventListener('input', function () {
      state.heightCm = Number(h.value) || 0;
      saveState();
      bmi.innerHTML = bmiBlockHTML();
      refreshCTA();
    });
    n.addEventListener('input', function () {
      state.name = n.value;
      saveState();
    });
  };

  function fieldLabel(label) {
    return '<span style="font-family:var(--font-mono);font-size:0.78rem;color:var(--text-muted);letter-spacing:0.12em;text-transform:uppercase">' + FS.esc(label) + '</span>';
  }

  function bmiBlockHTML() {
    var v = FS.bmi(state.weightKg, state.heightCm);
    if (!v) return '';
    var cat = FS.bmiCategory(v);
    return '<div class="card card-tight" style="display:flex;justify-content:space-between;align-items:center">' +
      '<div>' +
        '<div class="step-eyebrow" style="color:var(--text-dim)">IMC</div>' +
        '<div style="font-size:1.4rem;font-family:var(--font-mono);font-weight:700">' + v.toFixed(1) + '</div>' +
      '</div>' +
      (cat ? '<span class="tag ' + (cat.tone === 'ok' ? 'accent' : '') + '">' + FS.esc(cat.label) + '</span>' : '') +
    '</div>';
  }

  /* ---------- Goal ---------- */

  STEP_RENDERERS.goal = function () {
    var html = '<div class="app-shell fade-in">' + progressDots() +
      '<div class="step-header">' +
        '<div class="step-eyebrow">02 · Objectif</div>' +
        '<h2 class="step-title">Quel est ton focus ?</h2>' +
        '<p class="step-desc">Il conditionne ton rep range, ton intensité et tes temps de repos.</p>' +
      '</div>' +
      '<div style="display:grid;gap:10px">';

    FS.GOALS.forEach(function (g) {
      var sel = state.goalId === g.id;
      html += '<button data-action="set-goal" data-arg="' + g.id + '" style="' +
        'text-align:left;background:' + (sel ? 'rgba(204,255,0,0.08)' : 'var(--bg-card)') +
        ';border:1px solid ' + (sel ? 'var(--accent)' : 'var(--border)') +
        ';border-radius:var(--radius-lg);padding:16px;color:var(--text);cursor:pointer;display:flex;align-items:center;gap:16px;transition:all 160ms var(--ease-out)">' +
        '<div style="font-size:2rem;line-height:1">' + g.emoji + '</div>' +
        '<div style="flex:1">' +
          '<div style="font-family:var(--font-display);font-size:1.6rem;letter-spacing:0.02em">' + FS.esc(g.label) + '</div>' +
          '<div style="color:var(--text-muted);font-size:0.88rem">' + FS.esc(g.tagline) + '</div>' +
          '<div style="display:flex;gap:6px;margin-top:8px">' +
            '<span class="tag">' + g.reps + ' reps</span>' +
            '<span class="tag">' + g.intensityPct + '% 1RM</span>' +
            '<span class="tag">' + g.restSec + 's repos</span>' +
          '</div>' +
        '</div>' +
        (sel ? '<svg width="22" height="22" viewBox="0 0 22 22"><circle cx="11" cy="11" r="10" fill="var(--accent)"/><path d="M6 11.5 L9.5 14.5 L16 8" stroke="#0e0e0c" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>' : '') +
      '</button>';
    });

    html += '</div><div class="cta-bar">' +
      btn({ variant: 'secondary', size: 'lg', action: 'back', label: '←' }) +
      btn({ size: 'lg', block: true, disabled: !state.goalId, action: 'next', label: 'Suivant →' }) +
      '</div></div>';
    return html;
  };

  /* ---------- Time budget ---------- */

  var TIME_PRESETS = [15, 20, 30, 45, 60, 75, 90, 120];

  STEP_RENDERERS.time = function () {
    var canNext = state.availableMinutes >= 10;
    var html = '<div class="app-shell fade-in">' + progressDots() +
      '<div class="step-header">' +
        '<div class="step-eyebrow">03 · Budget temps</div>' +
        '<h2 class="step-title">Combien de temps devant toi ?</h2>' +
        '<p class="step-desc">C\'est la contrainte autour de laquelle on construit tout le reste.</p>' +
      '</div>' +
      '<div style="text-align:center;padding:20px 0">' +
        '<div class="num-huge" id="time-display">' + (state.availableMinutes || '—') +
          '<span style="font-size:1.2rem;color:var(--text-muted);margin-left:6px">min</span>' +
        '</div>' +
      '</div>' +
      '<div>' +
        '<div class="step-eyebrow" style="color:var(--text-muted);margin-bottom:10px">Choix rapide</div>' +
        '<div class="chips">';
    TIME_PRESETS.forEach(function (p) {
      var sel = state.availableMinutes === p;
      html += '<button class="chip ' + (sel ? 'selected' : '') + '" data-action="set-time" data-arg="' + p + '">' + p + ' min</button>';
    });
    html += '</div></div>' +
      '<div>' +
        '<div class="step-eyebrow" style="color:var(--text-muted);margin-bottom:10px">Ou curseur</div>' +
        '<input id="i-slider" type="range" min="10" max="150" step="5" value="' + (state.availableMinutes || 45) + '" style="width:100%;accent-color:var(--accent);height:30px"/>' +
        '<div class="row-between" style="font-family:var(--font-mono);font-size:0.8rem;color:var(--text-dim)"><span>10</span><span>80</span><span>150</span></div>' +
      '</div>' +
      '<div class="card card-tight" style="background:rgba(204,255,0,0.05);border-color:var(--accent-dim)">' +
        '<div class="step-eyebrow" style="color:var(--accent)">💡 Comment c\'est utilisé</div>' +
        '<p style="font-size:0.9rem;color:var(--text-muted);margin-top:6px">Un algo de scheduling distribue tes séries entre tes exercices en gardant les repos proches de l\'optimum. Moins de temps = moins de séries, exercices les moins prioritaires retirés si besoin.</p>' +
      '</div>' +
      '<div class="cta-bar">' +
        btn({ variant: 'secondary', size: 'lg', action: 'back', label: '←' }) +
        btn({ size: 'lg', block: true, disabled: !canNext, action: 'next', label: 'Suivant →' }) +
      '</div></div>';
    return html;
  };

  AFTER_RENDER.time = function () {
    var slider = document.getElementById('i-slider');
    var disp = document.getElementById('time-display');
    if (!slider) return;
    slider.addEventListener('input', function () {
      var v = Number(slider.value);
      state.availableMinutes = v;
      saveState();
      disp.innerHTML = v + '<span style="font-size:1.2rem;color:var(--text-muted);margin-left:6px">min</span>';
      // Update chip selected state without full re-render.
      document.querySelectorAll('.chip').forEach(function (c) {
        var preset = Number(c.textContent);
        c.classList.toggle('selected', preset === v);
      });
    });
  };

  /* ---------- Muscle selector ---------- */

  STEP_RENDERERS.muscle = function () {
    var primary = state.primaryMuscleId;
    var secondaries = state.secondaryMuscleIds || [];
    var canNext = !!primary;

    var html = '<div class="app-shell fade-in">' + progressDots() +
      '<div class="step-header">' +
        '<div class="step-eyebrow">04 · Muscles</div>' +
        '<h2 class="step-title">Quoi travailler aujourd\'hui ?</h2>' +
        '<p class="step-desc">Choisis ton muscle principal. Ensuite, on te propose ses meilleurs compléments avec des étoiles.</p>' +
      '</div>' +
      '<section>' +
        '<div class="step-eyebrow" style="color:var(--text-muted);margin-bottom:10px">Muscle principal</div>' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(100px,1fr));gap:8px">';

    FS.MUSCLE_GROUPS.forEach(function (m) {
      var sel = primary === m.id;
      html += '<button data-action="set-primary-muscle" data-arg="' + m.id + '" style="' +
        'background:' + (sel ? 'var(--accent)' : 'var(--bg-card)') +
        ';color:' + (sel ? '#0e0e0c' : 'var(--text)') +
        ';border:1px solid ' + (sel ? 'var(--accent)' : 'var(--border)') +
        ';border-radius:var(--radius-md);padding:16px 8px;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:4px;transition:all 140ms var(--ease-out)">' +
        '<span style="font-size:1.5rem">' + m.emoji + '</span>' +
        '<span style="font-family:var(--font-mono);font-size:0.75rem;font-weight:600;text-transform:uppercase;letter-spacing:0.05em">' + FS.esc(m.short) + '</span>' +
      '</button>';
    });
    html += '</div></section>';

    if (primary) {
      html += '<section class="slide-up">' +
        '<div class="row-between" style="margin-bottom:10px">' +
          '<div class="step-eyebrow" style="color:var(--text-muted)">Complémentaires (facultatif)</div>' +
          '<span class="tag accent">Max 2</span>' +
        '</div>' +
        '<div style="display:flex;flex-direction:column;gap:8px">';
      FS.getComplementsFor(primary).forEach(function (m) {
        var isSel = secondaries.indexOf(m.id) >= 0;
        var capped = !isSel && secondaries.length >= 2;
        html += '<button data-action="toggle-secondary-muscle" data-arg="' + m.id + '" ' + (capped ? 'disabled' : '') + ' style="' +
          'text-align:left;background:' + (isSel ? 'rgba(204,255,0,0.08)' : 'var(--bg-card)') +
          ';border:1px solid ' + (isSel ? 'var(--accent)' : 'var(--border)') +
          ';border-radius:var(--radius-md);padding:12px 14px;color:var(--text);cursor:' + (capped ? 'not-allowed' : 'pointer') +
          ';opacity:' + (capped ? '0.5' : '1') +
          ';display:flex;align-items:center;gap:12px;transition:all 140ms var(--ease-out)">' +
          '<span style="font-size:1.4rem">' + m.emoji + '</span>' +
          '<div style="flex:1">' +
            '<div style="font-family:var(--font-display);font-size:1.25rem;letter-spacing:0.02em">' + FS.esc(m.label) + '</div>' +
            '<div style="color:var(--text-dim);font-size:0.8rem">' + FS.esc(FS.PAIRING_REASONS[m.pairingScore]) + '</div>' +
          '</div>' +
          stars(m.pairingScore) +
        '</button>';
      });
      html += '</div></section>';
    }

    html += '<div class="cta-bar">' +
      btn({ variant: 'secondary', size: 'lg', action: 'back', label: '←' }) +
      btn({ size: 'lg', block: true, disabled: !canNext, action: 'next', label: 'Suivant →' }) +
      '</div></div>';
    return html;
  };

  /* ---------- Exercise selector ---------- */

  STEP_RENDERERS.exercise = function () {
    var muscles = [state.primaryMuscleId].concat(state.secondaryMuscleIds || []).filter(Boolean);
    var candidates = FS.getExercisesForMuscles(muscles);
    var selected = state.selectedExerciseIds || [];

    var html = '<div class="app-shell fade-in">' + progressDots() +
      '<div class="step-header">' +
        '<div class="step-eyebrow">05 · Exercices</div>' +
        '<h2 class="step-title">Choisis tes armes</h2>' +
        '<p class="step-desc">Sélectionne ce que tu veux dans ta séance. L\'algo adaptera le volume à ton temps.</p>' +
      '</div>' +
      '<div style="display:flex;flex-direction:column;gap:20px">';

    muscles.forEach(function (mid) {
      var muscle = FS.MUSCLE_GROUPS.find(function (m) { return m.id === mid; });
      if (!muscle) return;
      var items = candidates.filter(function (ex) { return ex.primary === mid; });
      if (!items.length) return;

      html += '<section>' +
        '<div class="row" style="margin-bottom:10px">' +
          '<span style="font-size:1.2rem">' + muscle.emoji + '</span>' +
          '<div class="step-eyebrow" style="color:var(--text)">' + FS.esc(muscle.label) + '</div>' +
          '<div style="flex:1;height:1px;background:var(--border)"></div>' +
        '</div>' +
        '<div style="display:grid;gap:8px">';

      items.forEach(function (ex) {
        var isSel = selected.indexOf(ex.id) >= 0;
        html += '<button data-action="toggle-exercise" data-arg="' + ex.id + '" style="' +
          'text-align:left;background:' + (isSel ? 'rgba(204,255,0,0.08)' : 'var(--bg-card)') +
          ';border:1px solid ' + (isSel ? 'var(--accent)' : 'var(--border)') +
          ';border-radius:var(--radius-md);padding:12px;cursor:pointer;display:flex;align-items:center;gap:12px;color:var(--text);transition:all 140ms var(--ease-out)">' +
          '<div style="background:var(--bg-elev);border-radius:var(--radius-sm);width:64px;height:80px;display:flex;align-items:center;justify-content:center;flex-shrink:0">' +
            FS.renderAnimation(ex.pattern, 60) +
          '</div>' +
          '<div style="flex:1">' +
            '<div style="font-family:var(--font-display);font-size:1.15rem;letter-spacing:0.02em">' + FS.esc(ex.name) + '</div>' +
            '<div style="display:flex;gap:6px;margin-top:4px;flex-wrap:wrap">' +
              '<span class="tag">' + FS.esc(ex.equipment) + '</span>' +
              (ex.isCompound ? '<span class="tag accent">polyarticulaire</span>' : '') +
            '</div>' +
          '</div>' +
          '<div style="width:24px;height:24px;flex-shrink:0;border-radius:50%;background:' +
            (isSel ? 'var(--accent)' : 'transparent') + ';border:2px solid ' +
            (isSel ? 'var(--accent)' : 'var(--border-strong)') +
            ';display:flex;align-items:center;justify-content:center">' +
            (isSel ? '<svg width="14" height="14" viewBox="0 0 14 14"><path d="M3 7.5 L6 10 L11 4.5" stroke="#0e0e0c" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>' : '') +
          '</div>' +
        '</button>';
      });
      html += '</div></section>';
    });

    html += '</div><div class="cta-bar">' +
      btn({ variant: 'secondary', size: 'lg', action: 'back', label: '←' }) +
      btn({ size: 'lg', block: true, disabled: selected.length < 1, action: 'next', label: selected.length > 0 ? 'Continuer · ' + selected.length : 'Sélectionne au moins 1' }) +
      '</div></div>';
    return html;
  };

  /* ---------- 1RM input ---------- */

  STEP_RENDERERS.oneRM = function () {
    var ids = state.selectedExerciseIds || [];
    var exercises = ids.map(FS.getExerciseById).filter(Boolean);

    var html = '<div class="app-shell fade-in">' + progressDots() +
      '<div class="step-header">' +
        '<div class="step-eyebrow">06 · Tes charges</div>' +
        '<h2 class="step-title">Ton max par exercice</h2>' +
        '<p class="step-desc">Entre ton 1RM si tu le connais, sinon un (poids × reps) récent — on estime le reste.</p>' +
      '</div>' +
      '<div style="display:flex;flex-direction:column;gap:12px">';

    exercises.forEach(function (ex) {
      var oneRM = (state.oneRMs || {})[ex.id] || 0;
      var mode  = ui.oneRMMode[ex.id] || 'direct';
      var isBW  = ex.equipment === 'bodyweight';

      html += '<div class="card">' +
        '<div class="row-between" style="margin-bottom:10px">' +
          '<div style="font-family:var(--font-display);font-size:1.3rem;letter-spacing:0.02em">' + FS.esc(ex.name) + '</div>' +
          (oneRM > 0 ? '<span class="tag accent">1RM ≈ ' + oneRM + ' kg</span>' : '') +
        '</div>' +
        (isBW ? '<div style="color:var(--text-muted);font-size:0.88rem;margin-bottom:10px">Poids du corps — tu peux laisser vide, ou entrer un poids additionnel (lest).</div>' : '') +
        '<div style="display:flex;gap:6px;margin-bottom:10px">' +
          modePill('direct',   mode === 'direct',   ex.id, 'Je connais mon 1RM') +
          modePill('estimate', mode === 'estimate', ex.id, 'Estimer (P × reps)') +
        '</div>';

      if (mode === 'direct') {
        html += '<div class="input-row">' +
          '<input data-onerm-id="' + ex.id + '" class="number-input onerm-direct" type="number" inputmode="decimal" min="0" max="500" step="0.5" placeholder="' + (isBW ? 'Poids additionnel' : 'Ex: 100') + '" value="' + (oneRM || '') + '"/>' +
          '<span class="input-unit">kg</span>' +
        '</div>';
      } else {
        var ins = ui.estInputs[ex.id] || {};
        html += '<div style="display:flex;flex-direction:column;gap:10px">' +
          '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">' +
            '<div class="input-row">' +
              '<input data-est-id="' + ex.id + '" data-est-field="w" class="number-input est-input" type="number" inputmode="decimal" placeholder="Poids" value="' + (ins.w || '') + '"/>' +
              '<span class="input-unit">kg</span>' +
            '</div>' +
            '<div class="input-row">' +
              '<input data-est-id="' + ex.id + '" data-est-field="r" class="number-input est-input" type="number" inputmode="numeric" min="1" max="12" placeholder="Reps" value="' + (ins.r || '') + '"/>' +
              '<span class="input-unit">×</span>' +
            '</div>' +
          '</div>' +
          '<div id="est-display-' + ex.id + '" class="row-between" style="font-family:var(--font-mono);font-size:0.88rem;color:var(--text-muted);min-height:20px">' +
            estDisplayHTML(ex.id) +
          '</div>' +
          btn({ variant: 'secondary', size: 'sm', action: 'apply-estimate', arg: ex.id, label: 'Utiliser cette estimation' }) +
        '</div>';
      }

      html += '</div>';
    });

    html += '</div><div class="cta-bar">' +
      btn({ variant: 'secondary', size: 'lg', action: 'back', label: '←' }) +
      btn({ size: 'lg', block: true, action: 'launch-session', label: 'Générer la séance →' }) +
      '</div></div>';
    return html;
  };

  function modePill(modeId, active, exId, label) {
    var args = JSON.stringify([exId, modeId]).replace(/'/g, '&#39;');
    return '<button data-action="set-1rm-mode" data-args=\'' + args + "' style=\"" +
      'flex:1;padding:8px 10px;background:' + (active ? 'var(--accent)' : 'var(--bg-elev)') +
      ';color:' + (active ? '#0e0e0c' : 'var(--text-muted)') +
      ';border:1px solid ' + (active ? 'var(--accent)' : 'var(--border)') +
      ';border-radius:var(--radius-full);font-size:0.82rem;font-family:var(--font-mono);font-weight:' + (active ? '700' : '500') +
      ';cursor:pointer;letter-spacing:0.04em">' + FS.esc(label) + '</button>';
  }

  function estDisplayHTML(exId) {
    var ins = ui.estInputs[exId] || {};
    if (!ins.w || !ins.r) return '';
    var est = FS.estimate1RM(Number(ins.w), Number(ins.r));
    return '<span>→ 1RM estimé</span><span style="color:var(--accent);font-weight:700">' + est + ' kg</span>';
  }

  AFTER_RENDER.oneRM = function () {
    document.querySelectorAll('.onerm-direct').forEach(function (input) {
      input.addEventListener('input', function () {
        var id = input.dataset.onermId;
        var oneRMs = Object.assign({}, state.oneRMs || {});
        oneRMs[id] = Number(input.value) || 0;
        update({ oneRMs: oneRMs }, { rerender: false });
        saveState();
        // Update the tag without re-render to avoid losing focus.
        var card = input.closest('.card');
        var existing = card.querySelector('.tag.accent');
        var v = oneRMs[id];
        if (v > 0) {
          if (existing) existing.textContent = '1RM ≈ ' + v + ' kg';
          else {
            var headerRow = card.querySelector('.row-between');
            var tag = document.createElement('span');
            tag.className = 'tag accent';
            tag.textContent = '1RM ≈ ' + v + ' kg';
            headerRow.appendChild(tag);
          }
        } else if (existing) {
          existing.remove();
        }
      });
    });

    document.querySelectorAll('.est-input').forEach(function (input) {
      input.addEventListener('input', function () {
        var id = input.dataset.estId;
        var f = input.dataset.estField;
        ui.estInputs[id] = ui.estInputs[id] || {};
        ui.estInputs[id][f] = input.value;
        var disp = document.getElementById('est-display-' + id);
        if (disp) disp.innerHTML = estDisplayHTML(id);
      });
    });
  };

  /* ---------- Workout session ---------- */

  STEP_RENDERERS.session = function () {
    if (!session.plan) return STEP_RENDERERS.welcome();
    var plan = session.plan;
    var goal = FS.getGoalById(state.goalId);

    if (session.showPlan) {
      var totalSets = plan.items.reduce(function (s, it) { return s + it.sets; }, 0);
      var html = '<div class="app-shell fade-in">' +
        '<div class="step-header">' +
          '<div class="step-eyebrow">07 · Ta séance</div>' +
          '<h2 class="step-title">Prêt·e' + (state.name ? ', ' + FS.esc(state.name) : '') + ' ?</h2>' +
          '<p class="step-desc">Voici la séance que l\'algo a construite pour toi.</p>' +
        '</div>' +
        '<div class="card" style="background:linear-gradient(135deg, rgba(204,255,0,0.1), transparent)">' +
          '<div class="row-between" style="margin-bottom:12px">' +
            '<div>' +
              '<div class="step-eyebrow" style="color:var(--accent)">Durée estimée</div>' +
              '<div class="num-big" style="margin-top:4px">' + FS.formatDuration(plan.totalSec) + '</div>' +
            '</div>' +
            '<div style="text-align:right">' +
              '<div class="step-eyebrow" style="color:var(--text-dim)">Objectif</div>' +
              '<div style="font-family:var(--font-display);font-size:1.25rem;color:var(--text)">' + FS.esc(goal.label) + '</div>' +
            '</div>' +
          '</div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
            '<span class="tag">' + plan.items.length + ' exercices</span>' +
            '<span class="tag">' + totalSets + ' séries</span>' +
            '<span class="tag">' + goal.reps + ' reps/série</span>' +
            '<span class="tag accent">' + goal.intensityPct + '% 1RM</span>' +
          '</div>' +
        '</div>';

      if (plan.warning) {
        html += '<div class="card card-tight" style="background:rgba(255,154,60,0.06);border-color:var(--warn)">' +
          '<div class="step-eyebrow" style="color:var(--warn)">⚠ Attention</div>' +
          '<p style="font-size:0.9rem;color:var(--text-muted);margin-top:4px">' + FS.esc(plan.warning) + '</p>' +
        '</div>';
      }

      html += '<div style="display:flex;flex-direction:column;gap:8px">';
      plan.items.forEach(function (item, i) {
        html += '<div class="card card-tight" style="display:flex;align-items:center;gap:12px">' +
          '<div style="width:32px;height:32px;border-radius:50%;background:var(--bg-elev);display:flex;align-items:center;justify-content:center;font-family:var(--font-mono);font-weight:700;color:var(--accent);flex-shrink:0">' + (i + 1) + '</div>' +
          '<div style="flex:1">' +
            '<div style="font-family:var(--font-display);font-size:1.15rem;letter-spacing:0.02em">' + FS.esc(item.exercise.name) + '</div>' +
            '<div class="mono" style="font-size:0.85rem;color:var(--text-muted);margin-top:2px">' +
              item.sets + ' × ' + item.reps + (item.weight != null ? ' · ' + item.weight + ' kg' : '') +
            '</div>' +
          '</div>' +
        '</div>';
      });
      html += '</div>' +
        '<div class="cta-bar">' +
          btn({ variant: 'secondary', size: 'lg', action: 'back', label: '←' }) +
          btn({ size: 'lg', block: true, action: 'start-session', label: 'Lancer la séance' }) +
        '</div></div>';
      return html;
    }

    // ---- In-session view ----
    var current = plan.items[session.cursor.exerciseIndex];
    if (!current) return '';
    var done = session.completedSets[current.exercise.id] || 0;

    var pHtml = '<div class="app-shell fade-in">' +
      '<div class="row-between">' +
        '<button data-action="show-plan" style="background:transparent;border:none;color:var(--text-muted);font-family:var(--font-mono);font-size:0.8rem;cursor:pointer">← Plan</button>' +
        '<div style="font-family:var(--font-mono);font-size:0.8rem;color:var(--text-dim)">' +
          (session.cursor.exerciseIndex + 1) + '/' + plan.items.length +
        '</div>' +
      '</div>' +
      '<div style="text-align:center;margin-top:10px">' +
        '<div class="step-eyebrow" style="color:var(--accent)">Exercice ' + (session.cursor.exerciseIndex + 1) + '</div>' +
        '<h2 style="margin-top:6px">' + FS.esc(current.exercise.name) + '</h2>' +
      '</div>' +
      '<div style="background:var(--bg-card);border-radius:var(--radius-lg);padding:24px;display:flex;align-items:center;justify-content:center;border:1px solid var(--border)">' +
        FS.renderAnimation(current.exercise.pattern, 200) +
      '</div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px">' +
        statCell('Série', (session.cursor.setIndex + 1) + '/' + current.sets) +
        statCell(current.exercise.isStatic ? 'Secondes' : 'Reps', current.reps) +
        statCell('Charge', current.weight != null ? current.weight + ' kg' : 'PDC', true) +
      '</div>' +
      '<div class="card card-tight">' +
        '<div class="step-eyebrow" style="color:var(--text-muted);margin-bottom:6px">Progression</div>' +
        '<div style="display:flex;gap:6px">';
    for (var i = 0; i < current.sets; i++) {
      var bg = i < done ? 'var(--accent)' :
               i === session.cursor.setIndex ? 'var(--accent-dim)' :
               'var(--border)';
      pHtml += '<div style="flex:1;height:10px;border-radius:4px;background:' + bg + ';transition:background 200ms"></div>';
    }
    pHtml += '</div>' +
        '<div class="row-between mono" style="font-size:0.78rem;color:var(--text-muted);margin-top:6px">' +
          '<span>Repos cible : ' + current.restSec + 's</span>' +
          '<span>' + goal.rir + ' RIR</span>' +
        '</div>' +
      '</div>' +
      '<div class="cta-bar">' +
        btn({ variant: 'secondary', size: 'lg', action: 'skip-set', label: 'Sauter' }) +
        btn({ size: 'lg', block: true, action: 'complete-set', label: 'Série faite ✓' }) +
      '</div>' +
    '</div>';
    return pHtml;
  };

  function statCell(label, value, accent) {
    return '<div class="card card-tight" style="text-align:center">' +
      '<div class="step-eyebrow" style="color:var(--text-muted);margin-bottom:4px">' + FS.esc(label) + '</div>' +
      '<div class="mono" style="font-size:1.4rem;font-weight:700;color:' + (accent ? 'var(--accent)' : 'var(--text)') + '">' + FS.esc(value) + '</div>' +
    '</div>';
  }

  function completeSet() {
    var current = session.plan.items[session.cursor.exerciseIndex];
    if (!current) return;
    var exId = current.exercise.id;
    session.completedSets[exId] = (session.completedSets[exId] || 0) + 1;

    var isLastEx = session.cursor.exerciseIndex >= session.plan.items.length - 1;
    var isLastSet = session.cursor.setIndex >= current.sets - 1;

    if (!isLastSet || !isLastEx) {
      startRest(current.restSec, isLastSet ? 'Transition' : 'Récupération');
    } else {
      finishWorkout();
    }
  }

  function skipSet() { advanceCursor(); }

  function advanceCursor() {
    var current = session.plan.items[session.cursor.exerciseIndex];
    if (!current) return;
    var isLastEx = session.cursor.exerciseIndex >= session.plan.items.length - 1;
    var isLastSet = session.cursor.setIndex >= current.sets - 1;
    if (!isLastSet) {
      session.cursor.setIndex += 1;
      render();
    } else if (!isLastEx) {
      session.cursor.exerciseIndex += 1;
      session.cursor.setIndex = 0;
      render();
    } else {
      finishWorkout();
    }
  }

  function finishWorkout() {
    session.result = {
      plan: session.plan,
      completedSets: session.completedSets,
      elapsedSec: Math.round((Date.now() - (session.startedAt || Date.now())) / 1000),
    };
    goTo('summary');
  }

  /* ---------- Rest timer (overlay) ---------- */

  var rest = {
    active: false, total: 0, remaining: 0, paused: false, intervalId: null, label: '',
  };

  function startRest(seconds, label) {
    rest.active = true;
    rest.total = seconds;
    rest.remaining = seconds;
    rest.paused = false;
    rest.label = label || 'Récupération';
    renderOverlay();
    if (rest.intervalId) clearInterval(rest.intervalId);
    rest.intervalId = setInterval(function () {
      if (rest.paused) return;
      rest.remaining -= 1;
      if (rest.remaining <= 0) {
        playBeep();
        vibrate([120, 60, 120]);
        restEnd(true);
        return;
      }
      // Update only the dynamic bits in the overlay.
      var t = document.getElementById('rest-time');
      var ring = document.getElementById('rest-ring');
      if (t) t.textContent = formatMMSS(rest.remaining);
      if (ring) {
        var R = 120;
        var C = 2 * Math.PI * R;
        var dash = C * ((rest.total - rest.remaining) / Math.max(1, rest.total));
        ring.setAttribute('stroke-dasharray', dash + ' ' + (C - dash));
      }
    }, 1000);
  }

  function restAdd15() {
    if (!rest.active) return;
    rest.total = Math.max(rest.total, rest.remaining) + 15;
    rest.remaining += 15;
    var t = document.getElementById('rest-time');
    if (t) t.textContent = formatMMSS(rest.remaining);
  }

  function restTogglePause() {
    rest.paused = !rest.paused;
    var pauseBtn = document.getElementById('rest-pause-btn');
    if (pauseBtn) pauseBtn.textContent = rest.paused ? '▶ Reprendre' : '⏸ Pause';
  }

  function restEnd(advanceAfter) {
    rest.active = false;
    if (rest.intervalId) { clearInterval(rest.intervalId); rest.intervalId = null; }
    $overlay.innerHTML = '';
    if (advanceAfter) advanceCursor();
  }

  function renderOverlay() {
    if (!rest.active) { $overlay.innerHTML = ''; return; }
    var R = 120;
    var C = 2 * Math.PI * R;
    var dash = C * ((rest.total - rest.remaining) / Math.max(1, rest.total));
    $overlay.innerHTML = '' +
      '<div role="dialog" aria-label="Minuteur de récupération" style="position:fixed;inset:0;z-index:100;background:rgba(14,14,12,0.92);backdrop-filter:blur(10px);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:40px 20px;gap:28px">' +
        '<div style="text-align:center"><div style="font-family:var(--font-mono);color:var(--accent);letter-spacing:0.18em;font-size:0.8rem;text-transform:uppercase">' + FS.esc(rest.label) + '</div></div>' +
        '<svg width="300" height="300" viewBox="0 0 300 300" style="overflow:visible">' +
          '<circle cx="150" cy="150" r="' + R + '" fill="none" stroke="var(--border)" stroke-width="8"/>' +
          '<circle id="rest-ring" cx="150" cy="150" r="' + R + '" fill="none" stroke="var(--accent)" stroke-width="10" stroke-linecap="round" stroke-dasharray="' + dash + ' ' + (C - dash) + '" transform="rotate(-90 150 150)" style="transition:stroke-dasharray 1s linear;filter:drop-shadow(0 0 10px var(--accent-glow))"/>' +
          '<text id="rest-time" x="150" y="150" text-anchor="middle" dominant-baseline="central" font-family="var(--font-display)" font-size="84" fill="var(--text)">' + formatMMSS(rest.remaining) + '</text>' +
        '</svg>' +
        '<div style="display:flex;gap:10px">' +
          '<button id="rest-pause-btn" data-action="rest-toggle" style="padding:12px 18px;background:var(--bg-elev);color:var(--text);border:1px solid var(--border);border-radius:999px;font-weight:700;cursor:pointer">⏸ Pause</button>' +
          '<button data-action="rest-add" style="padding:12px 18px;background:var(--bg-elev);color:var(--text);border:1px solid var(--border);border-radius:999px;font-weight:700;cursor:pointer">+ 15 s</button>' +
        '</div>' +
        '<div style="display:flex;gap:10px">' +
          '<button data-action="rest-cancel" style="padding:12px 18px;background:transparent;color:var(--text-muted);border:none;cursor:pointer">Annuler</button>' +
          '<button data-action="rest-skip" style="padding:12px 18px;background:var(--accent);color:#0e0e0c;border:1px solid var(--accent);border-radius:999px;font-weight:700;cursor:pointer">Passer le repos</button>' +
        '</div>' +
      '</div>';
  }

  function formatMMSS(s) {
    var m = Math.floor(s / 60), x = s % 60;
    return m + ':' + (x < 10 ? '0' + x : x);
  }

  function playBeep() {
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      var ctx = new AC();
      var o = ctx.createOscillator();
      var g = ctx.createGain();
      o.frequency.value = 880; o.type = 'sine'; g.gain.value = 0.001;
      o.connect(g).connect(ctx.destination);
      o.start();
      g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.4);
      o.stop(ctx.currentTime + 0.45);
      setTimeout(function () { ctx.close(); }, 800);
    } catch (e) { /* silent */ }
  }

  function vibrate(pattern) { try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (e) {} }

  /* ---------- Wake lock ---------- */

  var wakeLockSentinel = null;
  function setWakeLockActive(active) {
    if (active) {
      if (wakeLockSentinel) return;
      try {
        if ('wakeLock' in navigator) {
          navigator.wakeLock.request('screen').then(function (s) {
            wakeLockSentinel = s;
            s.addEventListener('release', function () { wakeLockSentinel = null; });
          }).catch(function () {});
        }
      } catch (e) { /* unsupported */ }
    } else if (wakeLockSentinel) {
      wakeLockSentinel.release().catch(function () {});
      wakeLockSentinel = null;
    }
  }

  /* ---------- Summary ---------- */

  STEP_RENDERERS.summary = function () {
    var result = session.result;
    if (!result) return STEP_RENDERERS.welcome();
    var plan = result.plan;
    var goal = FS.getGoalById(state.goalId);
    var plannedSets = plan.items.reduce(function (s, it) { return s + it.sets; }, 0);
    var doneSets = plan.items.reduce(function (s, it) { return s + (result.completedSets[it.exercise.id] || 0); }, 0);
    var pct = plannedSets > 0 ? Math.round((doneSets / plannedSets) * 100) : 0;
    var tonnage = plan.items.reduce(function (sum, it) {
      var d = result.completedSets[it.exercise.id] || 0;
      if (!it.weight) return sum;
      return sum + d * it.reps * it.weight;
    }, 0);

    var msg;
    var greet = state.name ? ', ' + FS.esc(state.name) : '';
    if (pct >= 100)      msg = { title: 'Complète.',      body: 'Toutes les séries validées' + greet + '. Clean job — retour attendu à la prochaine.' };
    else if (pct >= 80)  msg = { title: 'Solide.',         body: 'Plus de 80% du plan réalisé' + greet + '. Le reste, on garde pour la prochaine.' };
    else if (pct >= 50)  msg = { title: 'Bon taf.',        body: 'Tu as fait ton job' + greet + '. Pas de séance zéro. On continue.' };
    else                 msg = { title: "C'est un début.", body: 'Une mini-séance' + greet + ", c'est mieux qu'aucune. Routine > intensité ponctuelle." };

    var html = '<div class="app-shell slide-up">' +
      '<div style="text-align:center;padding-top:6vh">' +
        '<div class="step-eyebrow" style="color:var(--accent)">Terminé</div>' +
        '<h1 style="font-size:clamp(2.6rem,10vw,4rem);margin-top:8px">' + FS.esc(msg.title) + '</h1>' +
        '<p style="color:var(--text-muted);margin:10px auto 0;font-size:1rem;max-width:32ch">' + msg.body + '</p>' +
      '</div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">' +
        bigStat('Temps', FS.formatDuration(result.elapsedSec)) +
        bigStat('Séries', doneSets + '/' + plannedSets) +
        bigStat('Tonnage', Math.round(tonnage).toLocaleString('fr-FR') + ' kg') +
        bigStat('Complétion', pct + '%', true) +
      '</div>' +
      '<div class="card">' +
        '<div class="step-eyebrow" style="margin-bottom:10px">Détail par exercice</div>' +
        '<div style="display:flex;flex-direction:column;gap:10px">';

    plan.items.forEach(function (it) {
      var d = result.completedSets[it.exercise.id] || 0;
      html += '<div class="row-between">' +
        '<div>' +
          '<div style="font-family:var(--font-display);font-size:1.05rem">' + FS.esc(it.exercise.name) + '</div>' +
          '<div class="mono" style="font-size:0.78rem;color:var(--text-muted)">' +
            d + '/' + it.sets + ' séries · ' + it.reps + ' reps' + (it.weight ? ' · ' + it.weight + ' kg' : '') +
          '</div>' +
        '</div>' +
        '<span class="tag ' + (d === it.sets ? 'accent' : '') + '">' + (d === it.sets ? '✓' : d + '/' + it.sets) + '</span>' +
      '</div>';
    });

    var advice = goal.id === 'strength'
      ? 'Force = récup neurale longue. Laisse 48-72h avant de retoucher ces mouvements lourds.'
      : goal.id === 'hypertrophy'
      ? 'Hypertrophie = protéines + sommeil. Vise 1.6-2g/kg de protéines et 7-9h.'
      : goal.id === 'cutting'
      ? 'Sèche = déficit contrôlé. Garde les protéines hautes pour préserver le muscle.'
      : 'Endurance = récup active. Un peu de cardio léger aide à évacuer les déchets métaboliques.';

    html += '</div></div>' +
      '<div class="card card-tight" style="background:rgba(204,255,0,0.05);border-color:var(--accent-dim)">' +
        '<div class="step-eyebrow" style="color:var(--accent)">💡 Conseil récupération</div>' +
        '<p style="font-size:0.9rem;color:var(--text-muted);margin-top:6px">' + FS.esc(advice) + '</p>' +
      '</div>' +
      '<div class="cta-bar">' +
        btn({ size: 'lg', block: true, action: 'restart', label: 'Nouvelle séance' }) +
      '</div></div>';

    return html;
  };

  function bigStat(label, value, accent) {
    return '<div class="card card-tight" style="text-align:center">' +
      '<div class="step-eyebrow" style="color:var(--text-muted);margin-bottom:4px">' + FS.esc(label) + '</div>' +
      '<div class="mono" style="font-size:1.4rem;font-weight:700;color:' + (accent ? 'var(--accent)' : 'var(--text)') + '">' + FS.esc(value) + '</div>' +
    '</div>';
  }

  /* ---------- Boot ---------- */

  render();
})();
