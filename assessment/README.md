# Gilly Tech assessment (Next.js + Firebase, free Spark plan)

Diagnostic assessment of scientific and deductive reasoning for Kenyan classrooms: learners take
tests on a phone (also offline), teachers manage classes, consent and results, and an admin manages
the item bank. Runs at no cost on Firebase's Spark plan with the site on Vercel.

**Deploying on Vercel:** import this repository as a new project and set **Root Directory** to
`assessment`. Framework preset: Next.js. Then add the environment variables listed below.

**The item-bank seed file is not in this repository** because it contains the answer keys and the
repository is public. Keep `gillytech_item_bank_seed.json` on your own computer and import it at `/admin`.

## What is in this folder

| Path | What it does |
| --- | --- |
| `firestore.rules` | Who can read and write what. Learners never see answer keys. |
| `firebase.json`, `firestore.indexes.json` | Config for deploying the rules with the Firebase CLI |
| `scripts/import-items.mjs` | Loads the seed file into Firestore (about 105 writes) |
| `scripts/set-role.mjs` | Makes an account an admin or teacher |
| `scripts/backup-firestore.mjs` | Saves the whole database to one JSON file |
| `lib/firebaseClient.ts` | Browser setup with offline cache, learner join |
| `lib/attemptClient.ts` | Start attempt, record an item, submit |
| `lib/firebaseAdmin.ts`, `lib/pin.ts`, `lib/scoring.ts` | Server helpers |
| `app/api/join/route.ts` | Learner joins a class with join code + PIN |
| `app/api/score/route.ts` | Scores a submitted attempt on the server |
| `app/join/page.tsx` | Learner page: join with class code + PIN, see open tests |
| `app/test/[assignmentId]/page.tsx` | Test player: intro, background questions, items, review, submit, result |
| `components/player/ItemView.tsx` | Shows an item: single choice, answer + reason, tap-to-place (drag) |
| `components/player/QuestionnaireView.tsx` | Shows a background question (choice, number, grid) |
| `components/player/player.module.css` | Player styles (phone first) |
| `lib/types.ts`, `lib/playerData.ts` | Document shapes; loading tests, items and earlier answers |
| `app/teacher/page.tsx` | Teacher sign-in / account creation, list of classes, create a class |
| `app/teacher/class/[classId]/page.tsx` | Class: add learners and print PIN cards, record consent, assign tests |
| `app/teacher/assignment/[assignmentId]/page.tsx` | Results: progress, scores, hardest items, score button, downloads |
| `components/teacher/StaffGate.tsx`, `teacher.module.css` | Teacher sign-in gate and styles |
| `lib/teacherData.ts` | Teacher reads and writes, PIN making, CSV downloads |
| `app/admin/page.tsx` | Admin: approve teacher access requests, staff list, import the item bank from the seed file |
| `lib/bankTransform.ts` | Seed file to Firestore documents (same as the command-line import) |
| `tests/rules.test.mjs` | 32 checks of the security rules (run with the emulator) |


## Spark plan limits that shaped the design

- **20,000 writes a day.** Process events are kept in memory and saved once per item,
  so one learner taking a 50-item test costs about 52 writes and a class of 40 about 2,100.
  About 9 classes of 40 can test on the same day.
- **50,000 reads a day.** Scoring one attempt reads about 100 documents.
  Teacher dashboards should refresh on a button or every few minutes, not with live listeners on every learner.
- **No Cloud Storage and no Cloud Functions on Spark.** Item pictures go in your Next.js
  `public/items/` folder (served free by Vercel), and server work runs in Vercel API routes.
- **No automatic backups.** Run `npm run backup` weekly during the pilot.

## Setup without the command line

Everything can be done in a browser: the Firebase console, GitHub's website and Vercel.
Follow the separate guide "Gilly Tech: set up Firebase and go live (browser only)".
In short: create the project and paste `firestore.rules` into the console's Rules tab; import this
repository into Vercel with Root Directory `assessment` and set the variables; make yourself admin by adding a
`users/<your UID>` document with `role: admin` in the console; import the seed file at `/admin`.
On Vercel, set Root Directory to `assessment`.
Teachers request access from `/teacher` and the admin approves them at `/admin`.

## Setup with the command line (alternative)

1. **Create the project.** At console.firebase.google.com, add a project. Stay on Spark; do not add a billing account.
2. **Create Firestore.** Build > Firestore Database > Create database, *Native mode*.
   Choose location **africa-south1 (Johannesburg)**, the closest to Kenya.
   The location cannot be changed later.
3. **Turn on sign-in methods.** Build > Authentication > Sign-in method: enable *Email/Password*
   (teachers, admin) and *Anonymous* (learners).
4. **Add a web app.** Project settings > Your apps > Web. Copy the config into Vercel environment variables:
   `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID`, `NEXT_PUBLIC_FIREBASE_APP_ID`.
5. **Create a service-account key.** Project settings > Service accounts > Generate new private key.
   Keep the file private and never commit it. In Vercel add `FIREBASE_PROJECT_ID`,
   `FIREBASE_CLIENT_EMAIL` and `FIREBASE_PRIVATE_KEY` from it.
6. **Install and deploy the rules.**
   ```
   npm install
   npm install -g firebase-tools
   firebase login
   firebase use --add            (pick your project)
   npm run deploy:rules
   ```
7. **Import the items.**
   ```
   export GOOGLE_APPLICATION_CREDENTIALS=/path/to/service-account.json
   mkdir data && copy your seed file to data/gillytech_item_bank_seed.json   (data/ is git-ignored)
   npm run import:dry            (check first, writes nothing)
   npm run import
   ```
8. **Make yourself admin.** Sign in once on the site with email and password, then:
   `node scripts/set-role.mjs you@example.com admin`
9. **Add pictures.** Save each item's picture as `public/items/<itemCode>.png` (for example `SR01.png`).

## Data model

| Collection | Holds | Who can read |
| --- | --- | --- |
| `users/{uid}` | role: admin or teacher | the user, admin |
| `tests/{SR,DR}` | blueprint, item order, max score | staff, learners who joined a class |
| `items/{code}` (+ `versions/{n}`) | stem, options, stimulus, tags; **no keys** | staff, learners who joined a class |
| `itemKeys/{code}` | answer keys, points, review notes | teachers, admin |
| `questionnaires/background` | background questions | staff, learners who joined a class |
| `classes/{id}` | teacher, join code | the teacher, admin, joined learners |
| `classes/{id}/learners/{pid}` | first name, PIN hash (only place names live) | the teacher, admin |
| `classes/{id}/consents/{pid}` | parental consent record | the teacher, admin |
| `learnerSessions/{uid}` | links an anonymous login to a learner (server-written) | that learner |
| `assignments/{id}` | test, class, teacherUid, open/close dates, time limit | the teacher, learners of that class |
| `attempts/{assignmentId_uid}` | start, submit, learner pid, teacherUid | the learner, the teacher, admin |
| `attempts/.../itemLogs/{code}` | answers, reasoning text, process events | the learner, the teacher, admin |
| `scores/{attemptId}` | total and per-item scores, teacherUid (server-written) | the learner, the teacher, admin |

`teacherUid` is copied onto assignments, attempts and scores because Firestore rules can only allow
a list query when they can check it from the query's own filters. Teacher pages always filter on it.

Learners join with the class join code and a personal PIN; `/api/join` refuses
learners with no consent record. Store PINs only as `pinHash(classId, pin)` from `lib/pin.ts`.

## Offline use

Firestore's browser cache keeps the test and queues answers while offline, then syncs when the
connection returns. If a learner submits offline, scoring waits; give teachers a
"Score submitted attempts" button that calls `/api/score` for submitted attempts without a score.

## How the test player works

- A learner opens `/join`, enters the class code and PIN, and sees the tests open for the class.
- `/test/<assignmentId>` shows a start screen, then (for the deductive test) the background questions,
  then one item per screen with Back and Next, a progress bar and an offline notice.
- Each screen's answers and events are saved once when the learner leaves it. Background answers are
  saved the same way (`itemLogs/BQ01` ...) and are never scored.
- Closing the browser and reopening resumes at the first unanswered screen.
- The review screen marks unanswered items in orange; the learner can jump back to any item, then submit.
- After submitting, the learner sees the total, or a note that it will be scored when back online.
- Drag-to-target items work by tapping a word and then a box, which works on phones; mouse
  drag-and-drop also works. Trial pictures are read from `public/items/<itemCode>_<n>.png`
  (for example `SR03_1.png` to `SR03_4.png`); item pictures from `public/items/<itemCode>.png`.
  If a picture is missing, its text description is shown instead.
- An optional time limit (`timeLimitMin` on the assignment) shows a countdown and submits at zero.

## How the teacher pages work

1. A teacher opens `/teacher`, creates an account with email and password, and tells the admin,
   who runs `node scripts/set-role.mjs <email> teacher`. After that, the teacher signs in.
2. **Create a class.** It gets a 6-character join code (no 0/O or 1/I/L, so it is easy to read off a board).
3. **Add learners**, one per line. Each gets a 4-digit PIN, shown once on printable PIN cards.
   Only a coded form of the PIN is stored; "New PIN" makes a replacement at any time.
4. **Record consent** for each learner: guardian name, how and when it was given, and whether
   results may be used for teaching and anonymised data for research. Learners without consent cannot join.
   "Withdraw" blocks joining and removes the learner from research downloads.
5. **Assign a test** with an opening and closing time and an optional time limit.
6. **Results** show who has not started, is in progress or has finished; each learner's score;
   the class average; and items from hardest to easiest. "Score submitted tests" scores any test
   that was submitted offline. Two downloads:
   - *Class results* (names, total and per-item scores) for the teacher's own use; keep private.
   - *Research data*: two CSV files without names (responses with correct/incorrect, and every
     process event with timings), only for learners whose parents agreed to research use.

Write and read cost on the Spark plan: adding 40 learners is 40 writes; opening a results page is
roughly one read per learner plus one per score; a research download reads about one document per
item per learner (about 2,000 for a class of 40 on a 50-item test).

## Still to build

- An admin page for the item bank (editing items, versions, tags) instead of the import script.
- Optional: teacher-to-admin activation request inside the app.

## Checks done

- TypeScript files type-check (`tsc --strict`), and the pages and API routes compile in a Next.js 15 production build.
- The item screens were rendered on phone (390 px) and laptop (1280 px) widths with real seed items,
  and placing a word in a drag-to-target box was tested by clicking through it.
- The teacher pages were rendered with sample data on laptop and phone widths (no sideways scrolling),
  including the consent form and PIN cards. Their Firestore calls have not been run against a real project yet.
- `next build` succeeds for the whole project (Next.js 15).
- The import dry run produces 2 tests, 50 items, 50 key documents and 1 questionnaire, and no item document contains a key.
- Scoring gives 23/23 (SR) and 36/36 (DR) for all-correct answers, 0 for blank or all-wrong answers.
- The rules tests in `tests/` have **not** been run yet (the emulator could not be downloaded where this was built).
  Run them once on your computer before the pilot:
  `npm install --save-dev firebase-tools @firebase/rules-unit-testing` then
  `npx firebase emulators:exec --only firestore "node tests/rules.test.mjs"`.
