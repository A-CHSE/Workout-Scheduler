# FitScheduler — version HTML pure

Même app, mais sans React, sans Vite, sans build step. Tu télécharges les fichiers, tu ouvres `index.html`, c'est tout.

## Structure

```
fitscheduler-html/
├── index.html              ← le point d'entrée
├── styles/
│   ├── global.css          ← design tokens, layout
│   └── animations.css      ← keyframes des animations d'exercices
└── js/
    ├── data.js             ← muscles, exercices, objectifs
    ├── utils.js            ← 1RM, scheduler, IMC
    ├── animations.js       ← SVGs des exercices (15 patterns)
    └── app.js              ← wizard, état, rendu, timer
```

Vanilla JS pur (pas d'ES modules, pas de framework). Tout est attaché à un namespace global `FS` pour rester propre.

## Ouvrir sur ton téléphone

### Option 1 — directement depuis les fichiers (le plus simple)

1. Transfère le dossier `fitscheduler-html/` sur ton téléphone (AirDrop, Google Drive, câble USB, email à toi-même…).
2. Ouvre l'app **Fichiers** (iOS) ou un explorateur (Android).
3. Tape sur `index.html` → ça s'ouvre dans ton navigateur.

**Note iOS Safari** : le double-tap sur un `.html` peut rester bloqué. Solution sûre : ouvre Safari, tape dans la barre d'URL `file:///private/var/mobile/...` ou utilise l'app **Documents by Readdle** qui ouvre les fichiers locaux nativement.

**Sur Android** : Chrome ouvre `file://` sans souci.

### Option 2 — petit serveur local (recommandé si tu veux le garder sous la main)

Si tu as Python ou Node installés sur ton téléphone (Termux, iSH, Pythonista) :

```bash
cd fitscheduler-html
python3 -m http.server 8000
# Ou: npx serve .
```

Puis ouvre `http://localhost:8000` dans ton navigateur mobile.

### Option 3 — héberge gratuitement sur GitHub Pages

1. Crée un dépôt GitHub, pousse ces fichiers.
2. Settings → Pages → Source : `Deploy from a branch` → `main` → `/ (root)`.
3. URL : `https://<toi>.github.io/<repo>/`. Ouvre depuis ton téléphone.

### Option 4 — installer comme une app (PWA-like sur iOS)

Une fois ouverte dans Safari, tape **Partager → Sur l'écran d'accueil**. Tu auras une icône qui lance l'app en plein écran, sans barre d'URL. Idem sur Android avec Chrome (menu → Ajouter à l'écran d'accueil).

## Particularités techniques

- **Aucun build** : pas de bundler, pas de transpileur. Tu modifies un fichier, tu rafraîchis.
- **Pas d'ES modules** : `<script>` classiques pour que `file://` marche aussi sur mobile (les modules sont bloqués en local par Chrome iOS et Safari).
- **localStorage** : ta progression est sauvegardée localement dans le navigateur.
- **Wake Lock API** : l'écran reste allumé pendant la séance (Android Chrome, iOS 16.4+).
- **Vibration API** : petit feedback haptique en fin de repos (Android uniquement).
- **Audio** : un bip court via WebAudio à la fin du repos (pas de fichier audio à charger).

## Étendre

Les fichiers sont organisés exactement comme dans la version React :

- **Ajouter un exercice** : ouvre `js/data.js`, ajoute un objet dans `FS.EXERCISES`. Champs requis : `id`, `name`, `primary` (muscle), `pattern` (animation), `tempoSecPerRep`, `setupSec`, `priority` (1–5). Si tu réutilises un `pattern` existant, c'est bon. Sinon, ajoute le SVG dans `js/animations.js` et les keyframes dans `styles/animations.css`.
- **Tuner l'algo** : `js/utils.js`, fonction `FS.buildPlan` et constantes (`WARMUP_SEC`, `MAX_SETS_PER_EX`, formule `stimulusGainPerSec`).
- **Modifier le design** : `styles/global.css`, section `:root` pour les CSS variables (couleurs, typo, radii).

## Compatibilité

| Navigateur          | Marche ? | Notes |
|---------------------|----------|-------|
| Chrome desktop      | ✅       | Tout     |
| Safari desktop      | ✅       | Tout     |
| Chrome Android      | ✅       | Tout (file:// + http) |
| Safari iOS 16.4+    | ✅       | Wake Lock OK |
| Firefox             | ✅       | Pas de Wake Lock (sans impact) |

## Différences vs la version React

Aucune côté UX. C'est strictement la même app — même algorithme, mêmes données, mêmes écrans, même look. La seule différence c'est l'absence de `npm install` et de build : ouvre, c'est prêt.
