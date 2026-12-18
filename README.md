# Medico Planner – NEET PG 2027 (Angular + Flask PWA)

This is the *NEET PG 2027 Revision Planner* workbook turned into an installable app for iPad and iPhone. It covers the 125-day plan (16 Jan to 20 May 2027), the nightly progress log, 26 grand tests (correct / incorrect), the 19 × 4 subject tracker, an editable daily routine and the dashboard.

```
src/, public/, angular.json   Angular 21 + PrimeNG 21 (Aura) + Tailwind 4 (Sakai-NG stack), zoneless, signals, service worker
backend/                      Flask + SQLAlchemy API (app.py, models.py, excel_export.py)
  data/plan.json              The plan, extracted from the workbook (days, study blocks, GTs, subjects, routine)
  data/planner_template.xlsx  The original workbook, used for "Export to Excel"
api/index.py                  Vercel entry point for the Flask API
vercel.json                   Vercel build + routing (static Angular build, /api/* → Flask)
requirements.txt              Python dependencies
```

## What it does on iPad and iPhone

| | iPhone | iPad portrait | iPad landscape |
|---|---|---|---|
| Navigation | Bottom tab bar (Today, Plan, Tests, Progress, More) | Icon rail | Full sidebar |
| Today | Plan, then tonight's log | Same, wider | Plan and log side by side |
| Plan | Month grid, then a day list (tap opens the day) | Month grid with the selected day below | Grid with the day beside it |
| Grand tests | List, or marks editor with a Back link | List and editor side by side | Same |

- **Safe areas:** it respects the notch and home indicator, opens full screen from the Home Screen, and inputs use 16 px text so iOS doesn't zoom in.
- **Touch-friendly input:** number fields have large − / + steppers. Pickers use iOS's native wheel and date pickers.
- **Saves as she types:** every edit goes to the device first. When there is no connection, edits are queued and sent once she is back online. The tab bar and sidebar show how many changes are waiting.
- **Workbook formulas carried over:** day completion %, GT score (+4 / −1), accuracy, backlog, revision progress.
- **Excel export:** Settings → Export to Excel fills her data into the original workbook. Its charts, formulas and dropdowns stay intact.
- **Other:** JSON backup and restore, light/dark/automatic theme, and an optional passcode.

## Hosting on Vercel

Every push to `main` deploys automatically. Vercel builds the Angular app (`npm run build` → `dist/neetpg-planner/browser`), serves it from the CDN, and runs `backend/` as a Python function behind `/api/*`.

The project needs two things in its Vercel settings:

- **A Postgres database:** Storage → Create Database → Neon (free), connected to this project. That sets `DATABASE_URL`. Until it is connected, the API refuses to save anything, because Vercel's filesystem is temporary.
- **`APP_PASSCODE`:** the passcode the app asks for.

## Run it locally

```bash
npm install
npm run build                      # → dist/neetpg-planner/browser

python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python backend/app.py              # http://localhost:5000 (SQLite in backend/instance/)
```

For live reload, run `python backend/app.py` in one terminal and `npm start` in another, then open http://localhost:4200.

| Variable | Default | Purpose |
|---|---|---|
| `DATABASE_URL` | SQLite in `DATA_DIR` | Postgres URL (Neon on Vercel) |
| `APP_PASSCODE` | *(none)* | Require a passcode |
| `DATA_DIR` | `backend/instance` | Local SQLite folder |

## Install on the iPad / iPhone

1. Open the HTTPS address in **Safari**.
2. Tap **Share → Add to Home Screen → Add**.
3. Open it from the Home Screen icon. It runs full screen and keeps working offline.

## Home Screen & Lock Screen widgets (iPhone / iPad)

A home-screen web app can't add widgets on iOS, so the widgets run in the free **Scriptable** app and read `/api/widget`, a small summary behind the same passcode. There are six analytics widgets, one script each, in `widgets/scriptable/`:

| Script | Small | Medium | Large | Lock Screen |
|---|---|---|---|---|
| **PG Today** | Today's subject, blocks done | + days to 20 May, next GT, days behind | Blocks with ticks, 7-day strip, next test, accuracy | Today's blocks ring |
| **PG Scores** | Latest GT score, change, last 8 bars | Latest, average, best + all 26 test slots | Latest, average, best, accuracy, big chart, next test | Latest score ring |
| **PG Revisions** | % of the syllabus, R1–R4 columns | R1–R4 progress bars | Bars + the 19 subjects of the current revision | % revised ring |
| **PG MCQs** | Overall accuracy, accuracy by week | + attempted, this week | Accuracy and questions by week, today vs target | Accuracy ring |
| **PG Hours** | Hours in the last 7 days vs plan | + planned vs studied by week | Per day, in all, % of plan, weekly chart | 7-day hours ring |
| **PG Consistency** | Current streak, last 14 days | Streak + the whole 125-day map | Streak, best, done, behind + large 125-day map | Streak ring |

Setup on the iPad / iPhone:

1. Install **Scriptable** from the App Store.
2. For each widget you want: in Scriptable tap **+**, paste the whole file (e.g. `PG Scores.js`) and name it the same.
3. Run any one of them once (▶) and enter the planner passcode. It is stored in the iOS Keychain and shared by all six.
4. **Home Screen:** touch and hold → **Edit → Add Widget → Scriptable** → pick a size → tap the widget → **Script:** choose the one you want. Add as many as you like.
   **Lock Screen:** **Customize → Lock Screen** → add a Scriptable widget → tap it → **Script:** choose one.

Any of the scripts can show another view if you type `today`, `scores`, `revisions`, `mcq`, `hours` or `consistency` in the widget's **Parameter** field. The widgets refresh about every 20 minutes and just after midnight, keep today's last copy offline, and open the matching page of the planner when tapped.

The six files are generated from `widgets/scriptable/src/planner-widgets.js`: run `node scripts/build-widgets.mjs` after editing it.

## Updating the plan

If the workbook changes, re-extract the plan:
```bash
python3 scripts/extract.py backend/data/planner_template.xlsx backend/data/plan.json
```
(Copy the new workbook over `backend/data/planner_template.xlsx` first, so Excel export uses the new version too.)

## API

| Method | Path | |
|---|---|---|
| GET | `/api/plan` | Static plan |
| GET | `/api/widget?date=YYYY-MM-DD` | Summary for the widgets |
| GET | `/api/data` | All her logged data |
| PUT | `/api/progress/<YYYY-MM-DD>` | Day log (partial updates) |
| PUT | `/api/gts/<GT-01>` | Grand test result |
| PUT | `/api/subject-status` | `{subject, rev, status, completedOn}` |
| PUT | `/api/routine` | `{routine}`: her study / test / buffer day timings (`null` resets) |
| PUT | `/api/settings` | Marking scheme |
| GET | `/api/export.xlsx`, `/api/backup` · POST `/api/restore` | Files |

Every write is an idempotent PUT or DELETE, so the offline queue can safely resend them.

UI foundation: Sakai-NG by PrimeTek (MIT). See `LICENSE-sakai.md`.
