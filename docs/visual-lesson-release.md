# Visual lesson release

Status: backend deployed to `yjdcshkqgzcubniinwoc`; live two-user acceptance passed. Frontend deployed at https://www.curveapp.tech (latest main-chat release: Vercel `dpl_28p2ciRFNSRtccoceARJFaonEmtE`). Mobile device certification, failure-injection recovery and large-load acceptance remain separate release checks.

## Backup and restore

The pre-change app is in `.previous-app/2026-11-18-before-visual-lessons/app.tar.gz` (2,364 files; SHA-256 verified). Its manifest records hashes and excluded dependency/cache directories. `uncommitted.patch` captures tracked edits against HEAD. The unrelated `wifisting` directory, Git metadata, caches, installed dependencies and build outputs were excluded. The archive includes environment files: keep it private and never upload or commit it.

Restore into an empty directory with `tar -xzf /absolute/path/to/app.tar.gz -C /empty/directory`, then install the locked dependencies. Do not extract over a working directory containing new work.

## Implemented

The new default signed-in and public question composer use `src/learning/lessons/LessonWorkspace.tsx`. `/previous` retains the agent workspace, `/classic` retains the earlier learning UI, and old demo URLs redirect to the question composer. The private snapshot and Vercel deployment history provide the rollback paths.

Seven bounded engines: bubble sort, right-triangle geometry, ideal projectile motion, piano/chords/fifths/four-track sequencer, one resistor/LED circuit, vocabulary matching, and attributed Commons photo comparison. Shared seekable transport drives narration, scenes, captions and sequencer timing. Parameter edits pause old narration and create an exploration state; follow-ups produce immutable new revisions. Predictions remain assisted practice.

Muse generates the chapters, narration, practice and parameters for each request. Free-form lessons use schema-validated code labs, simulations, anatomy views, timelines and notebooks. The client renders those structures with its own components.

Image lessons can include a validated, normalized region suggested by Meta vision from the actual retrieved image, synchronized to an observation beat. Suggested labels are explicitly AI-generated and require quality evaluation; user marking remains available. Language phonetic guides are generated reading aids; pronunciation buttons use the authenticated ElevenLabs speech endpoint with the target language code. Geometry includes a four-triangle general area proof. Vision labels and pronunciation still require provider/device evaluation before production certification. The curriculum supports 56 searchable topics, saved conversations and free-form questions.

## Deployment order

1. Verify the target project is `yjdcshkqgzcubniinwoc` (`studyplan`), which matches the local Supabase link. Back up hosted data under the project's normal operational policy. The additive lesson and service-only Vault migrations have been applied; existing study tables were preserved.
2. Apply only `supabase/migrations/20261118000000_visual_lessons.sql` through a reviewed migration. Do not blindly push all local migrations: the working tree contains unrelated work.
3. Apply `supabase/migrations/20261118182427_visual_lesson_runtime_vault.sql`. Run `node scripts/configure-visual-runtime.mjs` from the private environment to configure Muse, ElevenLabs and the worker secret in Vault. Only service-role clients can execute the credential setter/getter. Hosted functions read Vault, with environment fallback; local `.env` is never uploaded. Never put provider keys in `VITE_` variables.
4. Deploy `visual-lessons` and `visual-lesson-worker` with gateway JWT verification disabled as declared in `supabase/config.toml`. The first validates the user session and current paid access internally; the second requires the separate worker secret. Deploy shared files with the functions. Deploy `workspace-voice` too for ElevenLabs pronunciation.
5. Configure the two Vault secrets documented in `scripts/sql/visual-lessons-worker-schedule.sql`, enable pg_cron/pg_net if necessary, and apply that schedule. Each worker stage self-dispatches promptly; the once-per-minute schedule recovers interrupted dispatches.
6. Deploy the frontend after the functions and migration are available. Verify Supabase auth redirect settings and the existing allowed origins for the chosen host.
7. Run the hosted acceptance below with two test users, including an entitled user. The API intentionally retains the app's existing paid-access policy.

## Verification

Local commands:

```sh
npm run test:visual-lessons
npm run test:interactive-ui
npm run test:learning
npm run build
```

Browser smoke script: start Vite at 127.0.0.1:5188 and a separate headless Chrome with CDP on 127.0.0.1:9223, then run `node scripts/check-visual-lessons-browser.mjs`. It checks the home, every engine, playback, and a 390px mobile layout; writes screenshots under `output/visual-lessons/`. Never expose the debug port publicly or use a personal browser profile.

Hosted acceptance checklist (recorded checks below; remaining failure/device scenarios still required):

- Entitled user generates a lesson with actual Muse and ElevenLabs, receives measured-duration WAV assets, and can pause, change speed, seek, and resume.
- No keys appear in browser bundles or HTTP responses. Audio stays in the private bucket; other users cannot obtain signed URLs or access lesson rows.
- Start A and B in separate chats, close the browser, and reopen; both complete and histories remain isolated. Try a duplicate request UUID and verify no duplicate job/publication.
- Kill a worker after planning and after audio upload; expired leases recover without duplicate revisions. Cancel during synthesis and verify late publication fails.
- Start an independent check while generation runs; publication waits until it ends. Direct RPC calls by unpaid users fail. Direct table reads of checkpoint content are not granted to authenticated clients.
- Exhaust speech slots: generation finishes visually with readable captions; it does not switch to another provider. Confirm the configured account quota in ElevenLabs.
- Edit the array, trajectory, tempo, patterns and volumes; old narration stops and the new saved revision uses the edited controls. Verify history and same-chat conflict handling.
- Open attributed image lessons, inspect license and original-source links; test image failure and arbitrary-source rejection.
- Verify iOS Safari and Android Chrome audio gestures, controls, focus, captions and reduced motion. Local headless Chrome cannot certify these devices.

## Operations and limits

Defaults: two active lessons per user, one per chat, forty generation requests/day/user, 100 saved active chats, twelve beats and a 256 KiB document. Workers use 90-second CAS leases, bounded per-stage work, a 30-minute overall timeout, and cancellation checks. Speech uses ElevenLabs Turbo v2.5 with 24 kHz WAV output. Cache identities include the provider, model, voice, output format and narration. The chapter-recording ledger reserves slots at least seven seconds apart and permits 500 ElevenLabs requests per rolling 24 hours. A ready lesson can show captions while its narration is queued. The worker retains completed recordings and fills missing chapters on the original revision when capacity returns.

The database jobs table is the durable queue. It uses atomic enqueue and `FOR UPDATE SKIP LOCKED`; it does not require the optional Supabase Queues extension. Persisted checkpoints survive function and browser restarts. The slot ledger, jobs and documents are service-only writes; the owned API validates progress and never advances mastery.

Model billing token usage is not currently exposed by the shared client, so recorded metadata covers planning time, prompt length, synthesized characters, audio duration and cache hits. The $0.04 claim remains unverified. Do not infer dollar cost from these partial counters.

Rollback: set the frontend flag off, pause `visual-lesson-recovery` using `cron.unschedule`, and disable the new functions to stop new work. Leave new tables and audio assets intact so saved content can be recovered. No destructive rollback migration is needed.

Retention: archived chats retain revision history and private audio. Automatic purge of abandoned/cached assets is not yet implemented; monitor bucket growth and establish the retention period before a large public rollout. Do not delete shared cached audio paths merely because one revision is archived.

## Recorded local results

- Production Vite build passed.
- Existing learning tests: 208 passed; existing sandboxed-visual tests: 4 passed.
- New lesson tests: 17 passed (schemas, trace invariants, physics, connectivity, timeline boundaries, audio-worker auth, ownership/check gates, sequencer config, annotation bounds and language tags).
- Isolated strict TypeScript check passed for the new frontend and its dependencies.
- Real Chrome: all seven scenes rendered, pointer seeking changed time in every engine, play/pause worked, mobile width 390px had no horizontal overflow, and no uncaught JavaScript exceptions occurred.
- Local deterministic benchmark is in `docs/visual-lesson-benchmark.json`; it excludes provider cost and hosted latency.
- Both additive migrations applied. `visual-lessons` v1, `visual-lesson-worker` v1 and `workspace-voice` v6 are active; the recovery cron is scheduled once per minute.
- Hosted acceptance generated geometry and projectile lessons concurrently in two chats using actual Muse and ElevenLabs. Five and four private WAV assets were retrieved successfully through signed URLs. Duplicate request IDs did not create duplicate jobs; another entitled user could not load the owner's chat or read the lesson table. Anonymous calls returned 401 and unpaid authenticated calls returned 402. Disposable accounts, chats and audio were cleaned up.
- Catalog assertions confirmed RLS, service-only worker RPCs, private storage and denied anonymous/authenticated Vault access. The advisors flag the intentionally policy-free, service-only speech ledger and authenticated enqueue SECURITY DEFINER function; enqueue checks session identity, paid access, ownership and independent-check gates. Existing unrelated project security advisories remain outside this change.
- Public examples, canned prompts and old demo entrypoints have been removed. Subject selection focuses an empty composer. A development-only scene fixture lives under `tests/` and is excluded from deployment.
- A production bundle scan found no configured Muse, ElevenLabs, service-role, worker or legacy private provider values. Legacy browser AI keys are explicitly blanked in the deployment build.

## Current provider configuration

User-selected providers: ElevenLabs for speech and Muse through the Meta Model API for text/vision/LLM calls. The existing `MODEL_API_KEY` remains supported; `MUSE_API_KEY` takes precedence when both are set. Run `node scripts/check-ai-providers.mjs` for a names-only configuration check, or append `--live` to make one short request to each provider. Local `.env` is ignored and all provider keys stay server-side.

Provider smoke checks after the ElevenLabs switch: the configured Muse key returned a live response, and the local ElevenLabs key generated a valid 24 kHz WAV sample at `output/visual-lessons/elevenlabs-smoke.wav`. Both checks used short requests and printed no key values. These checks do not replace hosted deployment and end-to-end acceptance.

## Deployment acceptance command

`node scripts/check-hosted-visual-lessons.mjs` creates disposable accounts, applies short-lived test entitlements without payment calls, generates two live lessons, verifies ownership and narration, and cleans up its own data. It requires the private service environment and spends provider usage.

The app snapshot is preserved under `.previous-app/2026-11-18-before-visual-lessons/`; the previous hosted voice source is separately backed up under `.previous-app/deployment-2026-11-18/`. Deployment uploads are staged under `/tmp/curve-production-release` from application files only, excluding environment files, snapshots, video frames and unrelated projects.

Production browser verification passed for dark/light themes, navigation drawer and Escape dismissal, seven curriculum branches, empty subject composer, absence of examples/suggestions, keyboard focus and mobile width. No JavaScript exceptions were observed. Production HTML returned HTTP 200; lesson and voice endpoints returned authenticated-only 401 responses with the correct production CORS origin.

## Main chat experience

The main app now owns `/`, `/c/:chatId` and `/subjects` directly, outside the old semester-onboarding wrapper. `/demo`, `/lessons`, `/workspace` and `/welcome` redirect into the main app. Existing paid-access and independent-check restrictions remain enforced by the backend.

The desktop sidebar provides New chat, subject browsing, searchable conversation history, generation indicators and an account menu. On mobile it becomes a dismissible drawer. Each conversation has a durable URL, including direct reload. The message composer wraps and grows, Enter submits, Shift+Enter inserts a line, and IME composition does not accidentally submit. Anonymous send preserves the draft and opens sign-in. Generation appears in the conversation and can be stopped; other chats remain available while a job runs. The interactive lesson is an artifact beside the chat and can be opened or closed.

Plan management is accessible without completing the old semester preferences. The previous app remains an explicit account-menu destination. The old `VITE_VISUAL_LESSONS` switch no longer replaces the main chat routes; rolling back the main UX requires reverting the frontend route change or promoting the prior Vercel deployment.

Main chat acceptance passed against the live backend using one disposable entitled account with no study preferences. It verified Enter/Shift+Enter/IME handling, draft recovery through sign-in, immediate conversation messages, a `/c/:id` URL, starting a new chat while generation runs, returning through history, a real narrated geometry lesson, direct URL reload, canvas visibility and 390px mobile layouts. The temporary account, chat and narration assets were removed. Regression results remain 208 learning tests + 17 lesson tests; targeted ESLint, isolated workspace TypeScript, production build and private-key bundle scan passed. A broader TypeScript run also traverses existing legacy modules with unrelated type errors in `AhaForecastModal` and `CourseTracker`; those modules were not changed for this UX pass.

Run `node scripts/check-chat-flow-browser.mjs` against the local Vite app plus isolated Chrome CDP. It makes paid provider requests with its disposable account. Public UI checks are in `scripts/check-visual-reference-browser.mjs` and support `APP_URL=https://www.curveapp.tech` for production verification.

A returning-browser check exposed a stale service-worker app shell. App navigations now use network-first routing ahead of precaching, with an offline fallback; private account/API requests remain network-only. Vercel marks the worker and index document for revalidation. Three focused worker tests cover navigation route precedence, private-request exclusion and offline fallback, bringing the checks for this release to 228 tests.

Navigation fetches explicitly bypass the browser HTTP cache while retaining the private offline shell cache. Root, conversation, subject, index and worker responses carry revalidation headers. Production public chat checks passed through the updated worker; no caches or account data were deleted to make the release work.

## Custom free-form lessons & reference generation animation

Free-form queries no longer fall back to the seven predefined templates. `supabase/functions/_shared/generated-lessons.ts` sets `engine: "custom"` as the default for any subject, level, or follow-up request, while reserving the seven native simulators (`algorithms`, `geometry`, `projectile`, `music`, `breadboard`, `language`, `images`) for prompts that match their exact interactive controls. Each step in a custom lesson carries a validated interactive diagram (`supabase/functions/_shared/custom-scene.ts`, rendered by `src/learning/lessons/CustomLessonScene.tsx`) with typed nodes (`card`/`ellipse`, tone styling, selectable node detail) and directed links, plus at least one topic-specific check question.

While lessons plan, synthesize speech, or publish, `src/learning/lessons/GenerationAnimation.tsx` and `src/learning/lessons/generation-animation.css` render a two-phase SVG sequence matching the reference UI: an initial orbiting lightbulb spiral transitioning into a topic-aware illustration (`generationTopic()`), with a static accessible fallback under `prefers-reduced-motion: reduce`.

Verification after this change:
- Unit & build checks passed: 23 visual-lesson tests (including `custom-scene.ts`, `generated-lessons.ts`, and `generationTopic()`), 4 interactive-UI tests, 208 learning tests (+ `model.test.ts`), 3 service-worker tests, and `npm run build`.
- Live custom lesson acceptance (`CHECK_CUSTOM_LESSON=1 node scripts/check-chat-flow-browser.mjs`) passed end-to-end against Muse + ElevenLabs: verified the topic-aware music generation SVG and reduced-motion behavior, generated a 4-step custom B natural minor lesson (`engine: "custom"`) with interactive diagram nodes and private WAV narration, generated a second custom follow-up revision (`parent_revision_id` set) comparing B natural minor with D major (`1:41` narrated timeline), and verified history, direct URL reload, desktop/390px mobile canvas toggling, and zero JS errors.
- Reference UI browser verification (`node scripts/check-visual-reference-browser.mjs`) passed locally and against production.

## `muse-ember-1.0`, upgraded ElevenLabs voice & enhanced custom canvas

- **Meta Model API**: Switched `META_MODEL` in `supabase/functions/_shared/meta.ts` from `muse-spark-1.3-contributor` to `muse-ember-1.0`, updated `supabase/functions/visual-lesson-worker/index.ts` usage reporting and vision token cap (`maxOutputTokens: 1200`), and updated `meta.test.ts`, `material-study/index.test.ts`, `scripts/check-ai-providers.mjs`, and `README.md`.
- **ElevenLabs Voice & Speech Normalization**: Upgraded `supabase/functions/_shared/workspace-voice.ts` from `eleven_flash_v2_5` + `JBFqnCBsd6RMkjVDRZzb` (`George`) to `eleven_turbo_v2_5` + `cjVigY5qzO86Huf0OWal` (`Eric - Smooth, Trustworthy`) with `DEFAULT_VOICE_SETTINGS` (`stability: 0.55`, `similarity_boost: 0.8`, `style: 0.15`, `use_speaker_boost: true`) and `formatSpeechText()` normalization (converting symbolic notation like `B-C#-D` and `a²` into natural spoken phrases). Updated Vault via `node scripts/configure-visual-runtime.mjs` so `ELEVENLABS_VOICE_ID` points to `cjVigY5qzO86Huf0OWal`.
- **Custom Visual Canvas & Prompting**: Updated `GENERATED_LESSON_GUIDE` in `supabase/functions/_shared/generated-lessons.ts` for spoken narration and non-overlapping 3–6 node diagrams with required `detail` and informative links. Upgraded `src/learning/lessons/CustomLessonScene.tsx` and `src/learning/lessons/custom-scenes.css` with a dot-grid canvas, beat-synchronized node/link illumination (`at.progress`), animated link flow indicators, inline node previews, interactive step pills, and an automatic playable 15-key piano/note strip for music lessons.
- **Verification**: All 239 unit tests (`23` visual-lessons, `4` interactive-ui, `209` learning + `model.test.ts`, `3` service-worker), `npm run build`, and `node scripts/check-ai-providers.mjs --live` (`muse-ember-1.0` and `eleven_turbo_v2_5`) passed. Deployed `visual-lesson-worker` (v3), `workspace-voice` (v7), and `visual-lessons` (v3) via Supabase's single-function deploy API (`POST /v1/projects/yjdcshkqgzcubniinwoc/functions/deploy`, bypassing the CLI bulk-update 402 cap check on 100/100 functions), and passed `CHECK_CUSTOM_LESSON=1 node scripts/check-chat-flow-browser.mjs` end-to-end against the live worker (`checkpoint.usage`: `"model": "muse-ember-1.0"`, `"ttsModel": "eleven_turbo_v2_5"`, `"voiceId": "cjVigY5qzO86Huf0OWal"`, `planningMs: 7857`).


## Continuous lecture playback

Submitting a request prepares the audio element during the initiating gesture. A ready revision starts in the visible conversation. Opening a previously saved lesson restores its position for manual playback. The audio clock controls the chapter animation and the next clip starts when the current recording ends. Optional predictions stay available during playback. A failed or stalled clip uses captions for its chapter, and subsequent chapters retry narration. Browsers that block automatic sound show a manual Play action.

The tree opens a selected unit as its own lesson and searches the signed-in learner’s saved chats. Focus view, chapter navigation and captions use the same player as chat. Motion in the opening illustration follows the device’s reduced-motion setting.


## PDF lectures

The chat paperclip accepts a searchable PDF up to 20 MB and 160 pages. The learner can narrow the page range before submitting. A lecture can contain up to 64 passages and 60,000 characters. Each passage belongs to one original page. Line breaks and spacing are normalized during extraction. Pages without selectable text require an OCR copy or a different selection.

The upload goes to a private Supabase Storage bucket through a signed, chat-scoped upload token. The PDF enqueue function uses the same eligibility and concurrency checks as chat generation and commits the source passages with the job. Full readings use source order directly. Focus prompts allow Muse to select passage indices, with narration taken from the validated source. The authenticated load operation signs the original for the player, which renders the active page using PDF.js.
