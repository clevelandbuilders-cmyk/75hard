# 75 HARD

Personal 75 Hard tracker for Dan & Carrie: workouts, water, reading, diet, progress photos and stats in one installable app.

**Open it:** https://clevelandbuilders-cmyk.github.io/75hard/app/
(The original April pages — `index.html`, `dashboard.html`, `75hard.html`, `recipes.html`, `groceries.html` — are unchanged and still work.)

## What's in the app (`/app`)

| Tab | What it does |
|---|---|
| **Today** | Day X of 75, the six tasks plus your extra stretches. Tasks check themselves off from what you log: a 45-minute session checks a workout, 128 oz fills the gallon, 10 pages checks reading. Weight, sleep, mood, energy, notes. Go back to earlier days to fix them. |
| **Train** | Your weekly plan (Dan's or Carrie's), guided: sets × reps × weight per exercise, "last time" numbers, rest timer, exercise timers, voice coach, screen stays awake. Freestyle timer for any activity, or log one after the fact. Guided morning / evening / yoga stretch routines. |
| **Fuel** | Macro targets and meal plan per person, 23 recipes with serving scaling and step timers, shared grocery list (add a recipe's ingredients in one tap). |
| **Progress** | 75-day board, streak, % perfect days, training minutes per week vs. goal, weight trend, which task you miss most, progress photos (first vs. latest), session history, past attempts. |
| **More** | People (add family members, start date, plan, targets, strict/flexible rules), coaching settings, Google Sheets sync, backup/restore, CSV export, import from the old app. |

### Rules handling
Strict mode (default) flags the first incomplete day and offers **Fix that day** or **Restart at Day 1**. Restarting keeps all history and records the attempt.

### Data
- Saved on the phone (localStorage); photos in IndexedDB and **never uploaded**.
- Every record has its own timestamp, so syncing merges instead of overwriting.
- Optional sync to your own Google Sheet: see [`backend/README.md`](backend/README.md). It produces readable **Daily Log** and **Workouts** tabs.
- First launch offers to bring in checklist, water, weights and workout minutes from the old pages on the same phone.

### Editing content
Workouts, stretches, recipes, groceries and meal plans are in [`app/data.js`](app/data.js).
After changing any file in `app/`, bump `CACHE` in `app/sw.js` so installed phones pick it up.

### Develop / test
No build step. `python3 -m http.server 8000` in the repo root, open http://localhost:8000/app/.
`node tools/bundle.mjs` writes `dist/75hard-preview.html`, a single-file copy of the app.
