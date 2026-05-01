/* =========================================================================
   FitScheduler — utility layer
   1RM estimation, the time-budget scheduler, and small helpers.
   ========================================================================= */

window.FS = window.FS || {};

/* ---------- 1RM helpers (Epley + Brzycki + Lombardi averaged) ---------- */

FS.epley = function (w, r) {
  if (r <= 1) return w;
  return w * (1 + r / 30);
};

FS.brzycki = function (w, r) {
  if (r <= 1) return w;
  if (r >= 37) return w;
  return (w * 36) / (37 - r);
};

FS.lombardi = function (w, r) {
  if (r <= 1) return w;
  return w * Math.pow(r, 0.1);
};

FS.estimate1RM = function (weight, reps) {
  if (!weight || weight <= 0) return 0;
  if (!reps || reps <= 0) return 0;
  var r = Math.min(reps, 12);
  var avg = (FS.epley(weight, r) + FS.brzycki(weight, r) + FS.lombardi(weight, r)) / 3;
  return Math.round(avg * 2) / 2;
};

FS.loadAtIntensity = function (oneRM, pct) {
  if (!oneRM || oneRM <= 0) return 0;
  return Math.round((oneRM * pct / 100) * 2) / 2;
};

FS.loadForReps = function (oneRM, reps) {
  if (!oneRM || oneRM <= 0) return 0;
  return Math.round((oneRM / (1 + reps / 30)) * 2) / 2;
};

/* ---------- Body metrics ---------- */

FS.bmi = function (kg, cm) {
  if (!kg || !cm) return null;
  var m = cm / 100;
  return kg / (m * m);
};

FS.bmiCategory = function (v) {
  if (v == null) return null;
  if (v < 18.5) return { label: 'Poids insuffisant', tone: 'warn' };
  if (v < 25)   return { label: 'Poids normal',      tone: 'ok' };
  if (v < 30)   return { label: 'Surpoids',          tone: 'warn' };
  return                { label: 'Obésité',          tone: 'bad' };
};

/* ---------- Scheduler ----------------------------------------------------
   Three-phase greedy:
     1. Feasibility seed: 1 set each at restTarget; drop low-priority exercises
        until the plan fits the time budget.
     2. Set growth: iteratively add sets to whichever exercise has the best
        stimulus-per-second ratio that still fits.
     3. (Rest relaxation — extension point.)

   Stimulus score:
       gain(i) = priority × (compound ? 1.3 : 1.0) × (1 / current_sets)
       cost(i) = reps × tempo + setup + rest
       ratio   = gain / cost
   --------------------------------------------------------------------- */

FS.WARMUP_SEC      = 300;
FS.COOLDOWN_SEC    = 120;
FS.TRANSITION_SEC  = 90;
FS.MAX_SETS_PER_EX = 5;

function setWorkSec(ex, reps) {
  if (ex.isStatic) return reps + ex.setupSec;
  return reps * ex.tempoSecPerRep + ex.setupSec;
}

function exerciseTotalSec(ex, sets, reps, rest) {
  return sets * setWorkSec(ex, reps) + Math.max(0, sets - 1) * rest;
}

function planTotalSec(plan) {
  if (plan.length === 0) return FS.WARMUP_SEC + FS.COOLDOWN_SEC;
  var exTime = plan.reduce(function (s, p) {
    return s + exerciseTotalSec(p.exercise, p.sets, p.reps, p.restSec);
  }, 0);
  return FS.WARMUP_SEC + FS.COOLDOWN_SEC + exTime + (plan.length - 1) * FS.TRANSITION_SEC;
}

function stimulusGainPerSec(item, restSec) {
  var base = item.exercise.priority * (item.exercise.isCompound ? 1.3 : 1.0);
  var diminishing = 1 / item.sets;
  var gain = base * diminishing;
  var cost = setWorkSec(item.exercise, item.reps) + restSec;
  return gain / cost;
}

FS.buildPlan = function (opts) {
  var T = Math.max(1, opts.availableMinutes) * 60;
  var goal = opts.goal;
  var oneRMs = opts.oneRMs || {};

  // Order by priority desc, compounds first.
  var ordered = opts.exercises.slice().sort(function (a, b) {
    if (b.priority !== a.priority) return b.priority - a.priority;
    if (a.isCompound !== b.isCompound) return a.isCompound ? -1 : 1;
    return 0;
  });

  var reps = goal.reps;
  var restTarget = goal.restSec;
  var restMin = goal.restSecMin;

  // ---- Phase 1: feasibility seed ----
  var working = ordered.map(function (ex) {
    return { exercise: ex, sets: 1, reps: reps, restSec: restTarget };
  });

  while (working.length > 0 && planTotalSec(working) > T) {
    working.sort(function (a, b) {
      if (a.exercise.priority !== b.exercise.priority)
        return a.exercise.priority - b.exercise.priority;
      return (a.exercise.isCompound ? 1 : 0) - (b.exercise.isCompound ? 1 : 0);
    });
    working.shift();
  }

  var warning = null;
  if (working.length === 0) {
    warning = 'Temps très court — une seule mini-série tiendra.';
    working = [{
      exercise: ordered[0],
      sets: 1,
      reps: Math.max(3, Math.round(reps * 0.7)),
      restSec: restMin,
    }];
  } else if (working.length < ordered.length) {
    var dropped = ordered.filter(function (ex) {
      return !working.some(function (w) { return w.exercise.id === ex.id; });
    });
    warning = 'Temps limité — ' + dropped.length + ' exercice(s) retiré(s) : ' +
              dropped.map(function (d) { return d.shortName; }).join(', ');
  }

  // Restore the priority-desc order for the UI.
  working.sort(function (a, b) {
    var ai = ordered.findIndex(function (e) { return e.id === a.exercise.id; });
    var bi = ordered.findIndex(function (e) { return e.id === b.exercise.id; });
    return ai - bi;
  });

  // ---- Phase 2: set growth ----
  function stalled() {
    var budget = T - planTotalSec(working);
    if (budget <= 0) return true;
    return !working.some(function (item) {
      if (item.sets >= FS.MAX_SETS_PER_EX) return false;
      if (item.sets >= goal.setsTarget + 1) return false;
      var addCost = setWorkSec(item.exercise, item.reps) + item.restSec;
      return addCost <= budget;
    });
  }

  var safety = 200;
  while (!stalled() && safety-- > 0) {
    var budget = T - planTotalSec(working);
    var ranked = working
      .filter(function (item) {
        if (item.sets >= FS.MAX_SETS_PER_EX) return false;
        if (item.sets >= goal.setsTarget + 1) return false;
        var addCost = setWorkSec(item.exercise, item.reps) + item.restSec;
        return addCost <= budget;
      })
      .map(function (item) {
        return { item: item, score: stimulusGainPerSec(item, item.restSec) };
      })
      .sort(function (a, b) { return b.score - a.score; });

    if (ranked.length === 0) break;
    ranked[0].item.sets += 1;
  }

  // ---- Finalize: compute working weights ----
  var items = working.map(function (item) {
    var oneRM = oneRMs[item.exercise.id] || 0;
    var weight = oneRM > 0 ? FS.loadAtIntensity(oneRM, goal.intensityPct) : null;
    return {
      exercise: item.exercise,
      sets: item.sets,
      reps: item.reps,
      restSec: item.restSec,
      weight: weight,
      oneRM: oneRM,
      intensityPct: goal.intensityPct,
    };
  });

  return {
    items: items,
    totalSec: planTotalSec(working),
    warmupSec: FS.WARMUP_SEC,
    cooldownSec: FS.COOLDOWN_SEC,
    transitionSec: FS.TRANSITION_SEC,
    warning: warning,
    budgetSec: T,
  };
};

FS.formatDuration = function (sec) {
  var s = Math.max(0, Math.round(sec));
  var h = Math.floor(s / 3600);
  var m = Math.floor((s % 3600) / 60);
  var x = s % 60;
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  if (h > 0) return h + ':' + pad(m) + ':' + pad(x);
  return m + ':' + pad(x);
};

FS.totalTonnage = function (plan) {
  return plan.items.reduce(function (sum, it) {
    if (!it.weight) return sum;
    return sum + it.sets * it.reps * it.weight;
  }, 0);
};

/* ---------- Tiny HTML helpers ---------- */

// Escape user-supplied strings to safely interpolate inside template literals.
FS.esc = function (s) {
  if (s == null) return '';
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
};

// Build a class string from a {className: bool} map.
FS.cx = function (obj) {
  var out = [];
  for (var k in obj) if (obj[k]) out.push(k);
  return out.join(' ');
};
