/* =========================================================================
   FitScheduler — data layer

   Everything below attaches to a single global namespace `FS` to avoid
   polluting `window`. Plain script (no ES modules) so the app works
   from file:// on mobile.
   ========================================================================= */

window.FS = window.FS || {};

/* ---------- Muscle groups ---------- */

FS.MUSCLE_GROUPS = [
  { id: 'chest',       label: 'Pectoraux',     emoji: '🎯', short: 'Pecs' },
  { id: 'back',        label: 'Dos',           emoji: '🔺', short: 'Dos' },
  { id: 'shoulders',   label: 'Épaules',       emoji: '🧭', short: 'Épaules' },
  { id: 'biceps',      label: 'Biceps',        emoji: '💪', short: 'Bi' },
  { id: 'triceps',     label: 'Triceps',       emoji: '🔱', short: 'Tri' },
  { id: 'quads',       label: 'Quadriceps',    emoji: '🦵', short: 'Quads' },
  { id: 'hamstrings',  label: 'Ischios',       emoji: '⛓️', short: 'Ischios' },
  { id: 'glutes',      label: 'Fessiers',      emoji: '🍑', short: 'Fessiers' },
  { id: 'calves',      label: 'Mollets',       emoji: '🐾', short: 'Mollets' },
  { id: 'abs',         label: 'Abdominaux',    emoji: '🧱', short: 'Abs' },
];

FS.PAIRING_REASONS = {
  5: 'Synergie idéale — même mouvement, mêmes articulations',
  4: 'Antagoniste parfait — recrutement équilibré',
  3: 'Bonne combinaison — fatigue indépendante',
  2: 'Combo possible — attention à la fatigue',
  1: 'Déconseillé sur une même séance',
};

const PAIRINGS = {
  chest:      { back: 4, shoulders: 3, biceps: 2, triceps: 5, quads: 3, hamstrings: 3, glutes: 3, calves: 3, abs: 3 },
  back:       { shoulders: 3, biceps: 5, triceps: 2, quads: 3, hamstrings: 3, glutes: 3, calves: 3, abs: 3 },
  shoulders:  { biceps: 3, triceps: 4, quads: 3, hamstrings: 3, glutes: 3, calves: 3, abs: 3 },
  biceps:     { triceps: 4, quads: 3, hamstrings: 3, glutes: 3, calves: 3, abs: 3 },
  triceps:    { quads: 3, hamstrings: 3, glutes: 3, calves: 3, abs: 3 },
  quads:      { hamstrings: 5, glutes: 5, calves: 4, abs: 3 },
  hamstrings: { glutes: 5, calves: 3, abs: 3 },
  glutes:     { calves: 3, abs: 3 },
  calves:     { abs: 3 },
  abs:        {},
};

FS.getPairing = function (a, b) {
  if (a === b) return null;
  if (PAIRINGS[a] && PAIRINGS[a][b] !== undefined) return PAIRINGS[a][b];
  if (PAIRINGS[b] && PAIRINGS[b][a] !== undefined) return PAIRINGS[b][a];
  return 3;
};

FS.getComplementsFor = function (primaryId) {
  return FS.MUSCLE_GROUPS
    .filter(function (m) { return m.id !== primaryId; })
    .map(function (m) {
      return Object.assign({}, m, { pairingScore: FS.getPairing(primaryId, m.id) });
    })
    .sort(function (a, b) { return b.pairingScore - a.pairingScore; });
};

/* ---------- Exercises ---------- */

FS.EXERCISES = [
  // Chest
  { id: 'bench-press',       name: 'Développé couché',           shortName: 'Bench',         primary: 'chest',      secondary: ['triceps','shoulders'], isCompound: true,  pattern: 'press-horizontal', equipment: 'barbell',    tempoSecPerRep: 3, setupSec: 20, priority: 5 },
  { id: 'incline-db-press',  name: 'Développé incliné haltères', shortName: 'Incliné DB',    primary: 'chest',      secondary: ['shoulders','triceps'], isCompound: true,  pattern: 'press-horizontal', equipment: 'dumbbell',   tempoSecPerRep: 3, setupSec: 15, priority: 4 },
  { id: 'pushup',            name: 'Pompes',                     shortName: 'Pompes',        primary: 'chest',      secondary: ['triceps','shoulders'], isCompound: true,  pattern: 'press-horizontal', equipment: 'bodyweight', tempoSecPerRep: 2, setupSec: 5,  priority: 3 },
  { id: 'cable-fly',         name: 'Écarté poulie',              shortName: 'Écarté',        primary: 'chest',      secondary: [],                      isCompound: false, pattern: 'fly',              equipment: 'cable',      tempoSecPerRep: 3, setupSec: 15, priority: 2 },

  // Back
  { id: 'deadlift',          name: 'Soulevé de terre',           shortName: 'Deadlift',      primary: 'back',       secondary: ['hamstrings','glutes'], isCompound: true,  pattern: 'hinge',            equipment: 'barbell',    tempoSecPerRep: 4, setupSec: 25, priority: 5 },
  { id: 'pullup',            name: 'Tractions',                  shortName: 'Tractions',     primary: 'back',       secondary: ['biceps'],              isCompound: true,  pattern: 'pull-vertical',    equipment: 'bodyweight', tempoSecPerRep: 3, setupSec: 10, priority: 5 },
  { id: 'barbell-row',       name: 'Rowing barre',               shortName: 'Rowing',        primary: 'back',       secondary: ['biceps'],              isCompound: true,  pattern: 'pull-horizontal',  equipment: 'barbell',    tempoSecPerRep: 3, setupSec: 20, priority: 4 },
  { id: 'lat-pulldown',      name: 'Tirage vertical',            shortName: 'Tirage vert.',  primary: 'back',       secondary: ['biceps'],              isCompound: true,  pattern: 'pull-vertical',    equipment: 'cable',      tempoSecPerRep: 3, setupSec: 15, priority: 3 },

  // Shoulders
  { id: 'ohp',               name: 'Développé militaire',        shortName: 'OHP',           primary: 'shoulders',  secondary: ['triceps'],             isCompound: true,  pattern: 'press-vertical',   equipment: 'barbell',    tempoSecPerRep: 3, setupSec: 20, priority: 5 },
  { id: 'lateral-raise',     name: 'Élévations latérales',       shortName: 'Latérales',     primary: 'shoulders',  secondary: [],                      isCompound: false, pattern: 'raise-lateral',    equipment: 'dumbbell',   tempoSecPerRep: 3, setupSec: 10, priority: 3 },
  { id: 'face-pull',         name: 'Face pull',                  shortName: 'Face pull',     primary: 'shoulders',  secondary: ['back'],                isCompound: false, pattern: 'pull-horizontal',  equipment: 'cable',      tempoSecPerRep: 3, setupSec: 10, priority: 2 },

  // Biceps
  { id: 'barbell-curl',      name: 'Curl barre',                 shortName: 'Curl',          primary: 'biceps',     secondary: [],                      isCompound: false, pattern: 'curl',             equipment: 'barbell',    tempoSecPerRep: 3, setupSec: 15, priority: 4 },
  { id: 'db-curl',           name: 'Curl haltères',              shortName: 'Curl DB',       primary: 'biceps',     secondary: [],                      isCompound: false, pattern: 'curl',             equipment: 'dumbbell',   tempoSecPerRep: 3, setupSec: 10, priority: 3 },
  { id: 'hammer-curl',       name: 'Curl marteau',               shortName: 'Hammer',        primary: 'biceps',     secondary: [],                      isCompound: false, pattern: 'curl',             equipment: 'dumbbell',   tempoSecPerRep: 3, setupSec: 10, priority: 2 },

  // Triceps
  { id: 'dips',              name: 'Dips',                       shortName: 'Dips',          primary: 'triceps',    secondary: ['chest','shoulders'],   isCompound: true,  pattern: 'press-vertical',   equipment: 'bodyweight', tempoSecPerRep: 3, setupSec: 10, priority: 4 },
  { id: 'tricep-pushdown',   name: 'Extension poulie',           shortName: 'Pushdown',      primary: 'triceps',    secondary: [],                      isCompound: false, pattern: 'extension',        equipment: 'cable',      tempoSecPerRep: 2, setupSec: 10, priority: 3 },
  { id: 'skullcrusher',      name: 'Barre au front',             shortName: 'Skullcrusher',  primary: 'triceps',    secondary: [],                      isCompound: false, pattern: 'extension',        equipment: 'barbell',    tempoSecPerRep: 3, setupSec: 15, priority: 3 },

  // Quads
  { id: 'squat',             name: 'Squat barre',                shortName: 'Squat',         primary: 'quads',      secondary: ['glutes','hamstrings'], isCompound: true,  pattern: 'squat',            equipment: 'barbell',    tempoSecPerRep: 4, setupSec: 25, priority: 5 },
  { id: 'leg-press',         name: 'Presse à cuisses',           shortName: 'Presse',        primary: 'quads',      secondary: ['glutes'],              isCompound: true,  pattern: 'squat',            equipment: 'machine',    tempoSecPerRep: 3, setupSec: 15, priority: 4 },
  { id: 'lunges',            name: 'Fentes',                     shortName: 'Fentes',        primary: 'quads',      secondary: ['glutes'],              isCompound: true,  pattern: 'squat',            equipment: 'dumbbell',   tempoSecPerRep: 3, setupSec: 10, priority: 3 },

  // Hamstrings
  { id: 'rdl',               name: 'Soulevé roumain',            shortName: 'RDL',           primary: 'hamstrings', secondary: ['glutes','back'],       isCompound: true,  pattern: 'hinge',            equipment: 'barbell',    tempoSecPerRep: 3, setupSec: 20, priority: 5 },
  { id: 'leg-curl',          name: 'Leg curl',                   shortName: 'Leg curl',      primary: 'hamstrings', secondary: [],                      isCompound: false, pattern: 'curl-leg',         equipment: 'machine',    tempoSecPerRep: 3, setupSec: 10, priority: 3 },

  // Glutes
  { id: 'hip-thrust',        name: 'Hip thrust',                 shortName: 'Hip thrust',    primary: 'glutes',     secondary: ['hamstrings'],          isCompound: true,  pattern: 'hinge',            equipment: 'barbell',    tempoSecPerRep: 3, setupSec: 25, priority: 5 },
  { id: 'bulgarian',         name: 'Fentes bulgares',            shortName: 'Bulgares',      primary: 'glutes',     secondary: ['quads'],               isCompound: true,  pattern: 'squat',            equipment: 'dumbbell',   tempoSecPerRep: 3, setupSec: 15, priority: 4 },

  // Calves
  { id: 'calf-raise',        name: 'Mollets debout',             shortName: 'Mollets',       primary: 'calves',     secondary: [],                      isCompound: false, pattern: 'raise-calf',       equipment: 'machine',    tempoSecPerRep: 2, setupSec: 10, priority: 3 },

  // Abs
  { id: 'plank',             name: 'Gainage (planche)',          shortName: 'Planche',       primary: 'abs',        secondary: [],                      isCompound: false, pattern: 'plank',            equipment: 'bodyweight', tempoSecPerRep: 1, setupSec: 5,  priority: 3, isStatic: true },
  { id: 'crunch',            name: 'Crunch',                     shortName: 'Crunch',        primary: 'abs',        secondary: [],                      isCompound: false, pattern: 'crunch',           equipment: 'bodyweight', tempoSecPerRep: 2, setupSec: 5,  priority: 2 },
  { id: 'hanging-leg-raise', name: 'Relevé de jambes suspendu',  shortName: 'Leg raise',     primary: 'abs',        secondary: [],                      isCompound: false, pattern: 'leg-raise',        equipment: 'bodyweight', tempoSecPerRep: 3, setupSec: 10, priority: 3 },
];

FS.getExerciseById = function (id) {
  for (var i = 0; i < FS.EXERCISES.length; i++) {
    if (FS.EXERCISES[i].id === id) return FS.EXERCISES[i];
  }
  return null;
};

FS.getExercisesForMuscles = function (muscleIds) {
  var set = {};
  muscleIds.forEach(function (id) { set[id] = true; });
  return FS.EXERCISES.filter(function (ex) {
    if (set[ex.primary]) return true;
    return ex.secondary.some(function (s) { return set[s]; });
  });
};

/* ---------- Goals ---------- */

FS.GOALS = [
  { id: 'cutting',     label: 'Sèche',          tagline: 'Définition, préservation musculaire', emoji: '🔥', reps: 12, repsRange: [10, 15], intensityPct: 65, restSec: 60,  restSecMin: 45,  setsTarget: 3, rir: 2 },
  { id: 'hypertrophy', label: 'Prise de masse', tagline: 'Volume musculaire, hypertrophie',     emoji: '💪', reps: 10, repsRange: [8, 12],  intensityPct: 75, restSec: 90,  restSecMin: 60,  setsTarget: 4, rir: 1 },
  { id: 'strength',    label: 'Force',          tagline: 'Force maximale, neural',              emoji: '⚡', reps: 5,  repsRange: [3, 6],   intensityPct: 87, restSec: 180, restSecMin: 150, setsTarget: 5, rir: 1 },
  { id: 'endurance',   label: 'Endurance',      tagline: 'Résistance musculaire',               emoji: '🏃', reps: 18, repsRange: [15, 25], intensityPct: 55, restSec: 45,  restSecMin: 30,  setsTarget: 3, rir: 2 },
];

FS.getGoalById = function (id) {
  for (var i = 0; i < FS.GOALS.length; i++) {
    if (FS.GOALS[i].id === id) return FS.GOALS[i];
  }
  return FS.GOALS[1];
};
