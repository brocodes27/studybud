# Synchronized visual lessons — implementation plan

Date: 2026-11-18. Status: local implementation available; see `docs/visual-lesson-release.md` for verified behavior, bounded coverage, remaining hosted acceptance, and deployment requirements. Roadmap checkboxes are not a claim of completed production acceptance.

## 1. Product direction and scope

Extend Curve's existing learning workspace into a narrated, interactive lesson player. A student asks a question, receives a short lesson with a seekable timeline, hears narration while the canvas demonstrates each idea, answers prediction questions, and changes the example through chat or controls.

The central artifact is a **versioned lesson document**. It describes a supported engine, validated inputs, instructional beats, narration, visual cues, and questions. The model chooses content and parameters; application code computes and renders the simulation. A fixed player runs every engine.

This plan uses the user's feature breakdown of [the reference video](https://www.youtube.com/watch?v=f7LwMTOHblo). The video itself could not be fetched, so its implementation and stated $0.04 cost have not been independently verified. JSON-driven engines are the proposed architecture, not a claim about the video's private implementation.

Assumptions:

- This is a feature inside the existing ElevenFolks / Curve web app, using its current React, Vite, TypeScript, Tailwind, Supabase, Meta model, and hosted speech stack.
- The first audience remains students using the learning workspace. Existing source grounding, diagnostic eligibility, and independent-check restrictions still apply.
- Desktop uses a conversation sidebar, large canvas, and bottom player. Mobile stacks these views with a persistent compact player.
- First release: algorithms, geometry, and projectile motion, with the complete narration / seek / follow-up / background generation loop.
- Expansion: language, retrieved images, music, and breadboards. All seven engines are in the roadmap; they do not all need to precede the first release.
- Estimates assume one experienced engineer, continued use of existing infrastructure, and focused scope. Budget 6–8 engineering weeks for the first release and roughly 12–18 weeks for the seven bounded engines. Re-estimate after the first complete slice.

First demo: “Explain bubble sort with [5, 1, 4, 2, 8].” Curve narrates comparisons, animates swaps, highlights the corresponding Python line, pauses for a prediction, and accepts “try a nearly sorted array.” The student can scrub backward and get exactly the same earlier state.

## 2. What exists and what must change

Current source is authoritative where older product documents differ, particularly for voice providers and the active workspace.

| Capability | Current implementation | Planned change |
| --- | --- | --- |
| Learning shell | `src/curve/CurveApp.tsx` loads `src/learning/agent/AgentWorkspace.tsx` | Mount a lesson workspace within this shell |
| Explanation artifacts | `src/learning/agent/contracts.ts`, `supabase/functions/_shared/workspace-contracts.ts` | Add a small `visual_lesson` reference; load the full document separately |
| Generated visuals | `InteractiveAnswer.tsx`, `_shared/interactive-ui.ts`; generated HTML/CSS/JS in a sandboxed iframe | Add native, typed engines for this feature; existing saved visuals remain readable |
| Grounded explanation | `_shared/workspace.ts`, `explain`; material lookup, research fallback, citation validation | Reuse source retrieval and validation before compiling lesson beats |
| AI calls | `_shared/meta.ts`, including `callMetaJSON` | Ask for bounded lesson JSON, then validate and compile it |
| Voice | `agent/useVoice.ts`, `speechText.ts`, `workspace-voice`, `_shared/workspace-voice.ts` | Reuse synthesis and splitting; add persisted audio and seekable lesson transport |
| Saved conversation | `curve_workspace_threads`, messages and actions | Keep the one main workspace per student; introduce child lesson chats |
| Background work | Existing workspace actions and research worker patterns | Add durable, resumable lesson jobs with per-phase progress |
| Questions and mastery | Existing practice / checkpoint sessions and learning memory | Mark lesson predictions as assisted practice; preserve independent assessment gates |

Important constraint: `curve_workspace_threads.user_id` is unique and existing loaders, research scheduling, leases, and checkpoint state assume a singleton workspace. Adding a second row to that table is not a safe way to implement a chat sidebar. Lesson chats should be children of that workspace, with separate histories and jobs.

There are already uncommitted changes in the working tree, including `src/learning/Workspace.tsx`. Implementation must reconcile integration edits with that work.

## 3. Architecture

```mermaid
flowchart TD
    A[Prompt or curriculum node] --> B[Authenticated lesson request]
    B --> C[Eligibility, source scope, ownership, budget]
    C --> D[Persist job and queue message]
    D --> E[Resumable worker]
    E --> F[Route engine and prepare grounded content]
    F --> G[Generate bounded lesson JSON]
    G --> H[Validate and compile engine trace]
    H --> I[Synthesize and cache narration segments]
    I --> J[Publish immutable lesson revision]
    J --> K[Shared lesson player]
    K --> L[One playback clock]
    L --> M[Narration and captions]
    L --> N[Engine state and visual cues]
    K --> O[Predictions and parameter controls]
    O --> P[Validated local edit or follow-up job]
    P --> H
```

Use React and SVG for the initial engines, KaTeX for mathematical labels, and native media / Web Audio APIs for playback. These fit the installed stack. Keep engine computation in pure TypeScript and load each engine on demand. Do not add a scene-graph framework, video-rendering service, or general-purpose workflow platform to ship this feature.

Supabase Queues supplies durable messages; a short Edge Function invocation processes a bounded stage and persists its checkpoint. Trigger the consumer immediately after enqueueing, with Supabase Cron as recovery for unconsumed or expired messages. Queue consumption remains server-only. Supabase documents this [consumer pattern](https://supabase.com/docs/guides/queues/consuming-messages-with-edge-functions).

`waitUntil` alone is not the durability mechanism. Hosted Edge Functions have finite wall-clock and CPU limits, so synthesis and compilation must fit bounded stages and resume from persisted work. See [Edge Function limits](https://supabase.com/docs/guides/functions/limits).

## 4. Lesson contract and engine boundary

Put the shared schema in `supabase/functions/_shared/visual-lessons.ts`; import its pure types and validation into the frontend following existing shared-contract conventions. Use the installed Zod dependency. Separate a model-authored draft from the compiled playback document.

Illustrative compiled document; IDs and measured audio durations below are examples:

```json
{
  "schemaVersion": 1,
  "id": "lesson-revision-id",
  "chatId": "lesson-chat-id",
  "parentRevisionId": null,
  "title": "Bubble sort: compare, swap, repeat",
  "engine": "algorithms",
  "engineVersion": 1,
  "config": { "algorithm": "bubble-sort", "values": [5, 1, 4, 2, 8] },
  "trace": [
    { "id": "event-1", "type": "compare", "indices": [0, 1], "codeLine": 4 },
    { "id": "event-2", "type": "swap", "indices": [0, 1], "codeLine": 5 }
  ],
  "beats": [
    {
      "id": "beat-1",
      "caption": "Compare the first two values.",
      "narration": "Five is greater than one, so these values need to swap.",
      "visualDurationMs": 4200,
      "audio": [
        { "assetId": "audio-1", "durationMs": 4200 }
      ],
      "cues": [
        { "at": 0, "eventId": "event-1" },
        { "at": 0.7, "eventId": "event-2", "transitionMs": 350 }
      ],
      "sourceIds": ["source-1"],
      "questionId": null
    }
  ],
  "sources": [
    { "id": "source-1", "materialId": "material-id", "page": 3, "quote": "Verified source excerpt goes here." }
  ]
}
```

The example shows the first two trace events only; the compiler produces the complete supported algorithm trace. Production IDs use the repository's UUID validation.

Rules:

- Drafts contain supported engine inputs, narration, and references to canonical trace events. The compiler computes the actual trace, counters, equations, and simulation results; it rejects narration that contradicts those results where machine checking is possible.
- Allow a discriminated set of engine actions, never arbitrary JavaScript, Python, executable formulas, DOM selectors, or external scripts.
- Use stable object IDs and canonical engine event IDs. Reject missing targets, non-finite values, invalid indices, invalid coordinates, and unknown engine versions.
- Initial limits: 12 instructional beats, 20 array values, 200 algorithm events, and a 256 KiB compiled document. These are calibration defaults, not requirements to generate that much content.
- A beat may summarize many algorithm events. Unnarrated intermediate events can be expanded in the step inspector; narration need not name every comparison in a long trace.
- Cues use normalized positions within measured beat audio, or `visualDurationMs` for a visual-only beat. Resolve their absolute times only after the chosen transport duration is known. Never use guessed speech durations as the final audio clock.
- Beat boundaries provide reliable semantic synchronization. Word-level alignment is a later upgrade and must use actual alignment data if added.
- A mixed-topic lesson initially selects one main engine. Other topics become subsequent lessons; a universal mixed-engine scene format is deferred until real lessons require it.
- Unsupported topics receive a grounded text explanation and supported-topic suggestions. Routing to an engine that cannot explain the prompt is a failure.

Each engine implements the same small interface:

```ts
interface LessonEngine<Config, Scene, Event> {
  validateConfig(input: unknown): Config;
  compile(config: Config): Event[];
  stateAt(config: Config, events: Event[], timeMs: number): Scene;
}
```

The actual typed interface also receives the compiled cue schedule. React renders the returned scene; validation and simulation never depend on DOM state.

## 5. Playback, synchronization, and interaction

### One authoritative transport

- Initial transport uses seekable narration segments through a managed `HTMLAudioElement`. Read `currentTime` while playing and derive lesson time as the segment's start offset plus its media time. Setting `currentTime` performs a seek, as documented by [MDN](https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/currentTime).
- Use `requestAnimationFrame` only to sample the clock and paint. Timers and CSS transitions do not advance the lesson state independently.
- At any time, reconstruct the scene from initial configuration plus all applicable deterministic events, including interpolation within an active transition. With at most 200 events, replay is sufficient; add snapshots only after profiling.
- Pause freezes narration, animated transitions, and simulation time. Buffering freezes the lesson too. Speed changes affect narration and visuals together.
- Scrubbing pauses playback, seeks to the appropriate segment, renders the matching scene, and resumes only if the user was previously playing. Do not replay chat requests, answers, sounds, analytics writes, or mastery updates while reconstructing state.
- Without audio, use a monotonic visual transport and explicit beat durations. If audio later becomes available, switch clocks at a beat boundary rather than jumping mid-beat.
- On a hidden browser tab or a lesson-chat switch, pause active playback. Generation continues on the server. Resume after returning requires a user action; never autoplay another chat's voice.
- Release media nodes, microphone streams, object URLs, and animation frames on teardown. Require the browser's initial user gesture for audio.

For the later music sequencer, add a Web Audio transport backend that schedules both narration buffers and musical events against one `AudioContext` time origin. Reconstruct scheduled sources after seeks; do not run an independent beat timer beside narration. MDN describes [audio sequencing and scheduling](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API/Advanced_techniques).

### Prediction questions

Pause at a question boundary. Display an answerable control, reveal feedback after submission, and allow retry or skip. Skipping and scrubbing past a question remain navigation actions, not successful answers. Narrated lesson questions are assisted practice and cannot advance a closed-book mastery gate by themselves.

### Follow-up prompts and direct controls

1. Pause and capture revision ID, beat ID, time, selected object IDs, validated controls, and current engine state hash.
2. Send only that compact context, relevant sources, and recent lesson-chat messages.
3. A validated parameter change can recompute the engine locally; freeze the old narrated revision while exploring. Show a clear “Exploring your changes” state, because old narration may no longer describe the modified example.
4. “Explain this version” or a chat follow-up creates a new immutable revision with fresh narration for changed beats. A structural change recompiles affected downstream events too.
5. Retain prior revisions for back navigation. Compare-and-set the active revision so a slow job cannot overwrite a newer edit. Conflicting same-chat edits remain available as branches instead of silently winning.

The server rechecks independent-check restrictions when starting generation and when publishing it. If a check begins during generation, keep the result unavailable until that check ends. A separate lesson endpoint must not become a way around existing tutoring restrictions.

## 6. Generation, narration, and cost

Job stages: `queued → grounding → planning → validating → synthesizing → ready`, with `failed` and `cancelled` terminal outcomes. During synthesis, show the validated first scene and transcript as a job preview. The first release publishes a complete playback document once its audio manifest is finalized, or publishes an explicitly visual-only document if synthesis fails. Job previews are not saved lesson revisions.

Validate the entire instructional outline and simulation trace before showing that preview. If measurement later justifies progressive narration, add a separately versioned audio manifest and an explicit playable-prefix contract; do not mutate an already published lesson document to append new timings. Progressive audio is not required for the first release.

Worker requirements:

- Atomically reserve a job and persist a lease, attempt count, stage checkpoint, cancellation flag, and next eligible run time.
- Enqueue transactionally with job creation, or use an outbox/dispatcher so an enqueue failure cannot strand a job. Queue messages reference job IDs and do not contain source documents.
- Treat delivery as repeatable: deduplicate publication, messages, and persisted audio. Do not infer exactly-once side effects from a queue visibility window. A crash after a provider response but before persistence can still cause duplicate provider billing; account for it.
- Use deterministic audio storage keys and cache metadata keyed by user scope, normalized narration, provider/model, voice, language, speed, and output format. Do not share student-derived audio across users.
- Renew a lease only while its owner is active. Expired leases can be recovered; late workers must fail publication checks.
- Limit active generation to two chats per student initially; serialize revisions within one chat. Apply organization-wide speech concurrency and rate limits in addition to per-user limits.
- Retry a transient model/planning failure at most twice; stop on invalid requests or educational validation failures. Speech quota exhaustion becomes an explicit visual-only / retry-later state, with no automatic paid fallback and no automatic quota-retry loop.

Provider decision updated by the user: ElevenLabs TTS (`eleven_flash_v2_5`) with `wav_24000` output, using server-side `ELEVENLABS_API_KEY` and optional `ELEVENLABS_VOICE_ID`. The application bounds requests to 2,000 Unicode characters and stores measured WAV durations. See [ElevenLabs TTS](https://elevenlabs.io/docs/api-reference/text-to-speech/convert).

Muse remains the LLM provider through Meta's API, using `MUSE_API_KEY` or the existing `MODEL_API_KEY`. The earlier Groq Free-only policy is superseded by the user's ElevenLabs selection. The existing lesson ledger remains a conservative application rate and spending cap; it must not be described as an ElevenLabs provider quota.

The $0.04 figure is an **unverified target per newly generated lesson**, not an estimate established by this plan. Track:

```text
cost per completed lesson =
  routing/planning input and output tokens
  + repair and retry tokens
  + synthesized audio units, including discarded attempts
  + image search/vision requests where used
  + marginal worker, storage, and egress costs
```

Record model and price-table version, actual token/audio usage, latency, retries, and cache hits. Report cold generation separately from cached playback and short follow-up edits. Cached playback and local sliders should make zero model or TTS calls. Start with 60–120-second lessons and a bounded JSON response, then measure a representative prompt set before quoting unit economics publicly.

## 7. Persistence and API

Use additive migrations. Proposed new records:

| Table | Fields and purpose |
| --- | --- |
| `curve_visual_chats` | `id`, `user_id`, `workspace_thread_id`, `title`, `active_revision_id`, timestamps, archive state |
| `curve_visual_messages` | `id`, `chat_id`, role, content, `request_id`, optional revision/job reference; unique `(chat_id, request_id, role)` |
| `curve_visual_lessons` | One row per immutable revision: `id`, stable `lesson_group_id`, `chat_id`, `parent_revision_id`, document JSON, source fingerprint, schema/engine versions, creation time |
| `curve_visual_jobs` | `id`, `chat_id`, owner, idempotency key, base revision, status/stage, bounded draft/checkpoint JSON, lease token/expiry, attempts, usage, error, `next_run_at`, timestamps |
| `curve_visual_progress` | Owner + revision primary key, playback position, visited beats, prediction attempts/assisted status, updated time; no mastery gate writes |

Keep audio metadata and stable Storage object paths in the lesson manifest; issue short-lived signed URLs on authorized reads, never store expiring URLs as the durable asset reference. Later image manifests retain original source, license/attribution, dimensions, and normalized annotations. Define retention and cleanup for cancelled jobs, abandoned audio, and deleted chats.

Enable RLS, explicit grants, and ownership policies on every exposed table. Server-write lesson documents and jobs. Authenticated users may read their own rows; route progress writes through validation. Private Storage paths include the user ID and require ownership checks. New tables now require explicit Data API grants independently of RLS; see [Supabase's change notice](https://supabase.com/changelog/45329-breaking-change-tables-not-exposed-to-data-and-graphql-api-automatically).

Add an authenticated `visual-lessons` Edge Function with repository-style POST operations:

| Operation | Input | Result |
| --- | --- | --- |
| `list` | Optional chat cursor | Owned chats and job summaries |
| `create_chat` | `requestId`, optional title | Chat ID |
| `generate` | `requestId`, chat ID, prompt, optional material/topic or curriculum node | `202` + job ID |
| `load` | Chat ID, optional revision ID | Messages, revision manifest, signed assets, progress, jobs |
| `revise` | `requestId`, chat ID, base revision, beat/time, bounded control state, prompt | `202` + job ID |
| `save_progress` | `requestId`, revision ID, position, explicit prediction attempt | Validated saved progress |
| `cancel` | Job ID | Persisted cancellation request |

Check ownership through the chat relation for every operation; never trust a client-provided user ID. Repeated request IDs return the prior result. Reject an invalid base revision with a conflict response. Poll owned job summaries while any job is active and refresh on focus; Supabase Realtime is an optional later optimization, not a correctness dependency.

Worker publication updates the revision and chat's active pointer transactionally. It must not rewrite a stale copy of the singleton workspace JSON or steal focus from the student's current lesson. The main workspace stores only lightweight lesson artifact references.

## 8. Engine scope and correctness

| Engine | Bounded first implementation | Deterministic checks / limitations |
| --- | --- | --- |
| Algorithms | Bubble sort, then insertion sort and binary search; bars, comparisons, swaps, counters, fixed Python templates, prediction gates | Trace generated from inputs; verify sorted result, item preservation, comparison counts and template line mapping. State complexity precisely: optimized bubble sort has a linear best case and quadratic worst case. No arbitrary Python execution. |
| Geometry | Right triangles, side lengths, squares on each side, area comparison, algebraic steps; area-rearrangement proof as a separate template | Enforce right-triangle constraints and derived areas. Distinguish a numerical illustration from a general proof; a picture of three squares alone is not a proof. |
| Projectile motion | Initial speed and angle, gravity, trajectory, velocity components, range/time readouts, compare two launches | First model: flat ground, no drag, SI units, `g=9.81`. Compute `x=v*cos(theta)*t`, `y=v*sin(theta)*t-g*t*t/2`, `vx=v*cos(theta)`, `vy=v*sin(theta)-g*t`. Clamp at ground impact. Label assumptions. |
| Language | Vocabulary cards, stress/syllable guidance, reviewed phonetic hints, matching quiz, separate pronunciation replay | Validate answer mapping and language tags. Pronunciation uses ElevenLabs with an explicit target language code; unsupported languages must show a clear error. Validate voice/content quality for enabled languages. |
| Retrieved images | Licensed real images, source captions, chronological gallery, narrated boxes and labels | Store image dimensions; use `[0,1]` annotation coordinates and transform with contain/letterboxing. Validate bounds. Boxes need trusted annotations or an explicitly evaluated vision step; text-only guessing is insufficient. |
| Music | Staff notation, interactive piano, whole/half steps, circle of fifths, four-track sequencer: piano chords, kick, snare, hi-hat; BPM and per-track volume | Canonical MIDI note/time data, correct enharmonic spelling, validated patterns and gains. Local synthesis/owned samples; narration ducking; one audio transport. Full DAW recording, plugins, and audio export are later work. |
| Breadboard | Fixed board with A–E and F–J groups per numbered row, explicit rail topology, wires, resistor, LED polarity, supply; coordinate placement | Build a connectivity graph from actual hole topology; validate placements such as E12 and D13–D17. Solve a bounded DC resistor/LED model with labeled approximations. Wider circuit simulation is later work; component placement alone is not an electrical simulator. |

Use an approved licensed-image source and preserve attribution. Image-provider selection and multilingual pronunciation support are expansion decisions; they do not block the first three engines.

## 9. UX and curriculum

- Sidebar: new lesson, saved chats, per-chat generation / failure badges. Switching chat saves position, pauses playback, and loads that chat's history and active revision.
- Main canvas: engine controls, visual labels, expand/reset, and contextual selection where relevant. Reset returns to the current revision's original inputs; it does not delete chat history.
- Bottom transport: play/pause, seek slider, previous/next beat, speed, sound toggle, and readable captions. Provide keyboard and touch controls.
- Topic-aware loader: a lightweight icon selected from router output, followed by real generation stages. Do not display invented percentage completion.
- Curriculum: a curated prerequisite graph for Computer Science, Math (Pre-Algebra, Geometry, Trigonometry, Calculus, Statistics), Physics, Music, Electronics, and Languages. Ship a small accurate seed set, not a generated syllabus universe.
- Every active curriculum node maps to a supported engine/template and prompt. Show planned nodes as coming later. Offer a keyboard-accessible outline beside the visual tree.
- Reuse existing knowledge-component identities when applicable. “Viewed” means lesson progress; “mastered” requires existing assessed evidence.
- Follow `docs/design.md` and current workspace styles. New screens support loading, empty, audio-unavailable, unsupported-topic, failed-generation, stale-revision, and offline/reconnect states.
- Respect reduced motion, visible focus, contrast, screen-reader descriptions, and a transcript/step list. Every lesson remains understandable with sound off.

## 10. Build roadmap

All paths below are proposed unless identified as existing in section 2. Mark a task complete only after its acceptance evidence exists.

### Phase 0 — Contracts and feasibility

Session prompt: “Implement the visual-lesson contracts and validate the current speech/queue constraints. Keep changes additive.”

- [ ] **TASK-001** — Establish the feature boundary and representative prompt fixtures.
  Files: `supabase/functions/_shared/visual-lessons.ts`, `tests/fixtures/visual-lessons/`
  Notes: Define draft/compiled schemas, bounds, unsupported handling, engine versions, three STEM examples, and invalid payloads. Confirm integration points against current source.
- [ ] **TASK-002** — Run a narration feasibility spike and establish measurement.
  Files: `scripts/benchmark-visual-lessons.ts`, `docs/visual-lesson-benchmark.md`
  Notes: Mock timing/quota behavior first; use an authorized configured account for a bounded live sample. Record actual org quota, first-audio latency, segment count, duration, synthesis quality, and usage. No paid provider fallback. This gates performance/cost claims.

Exit: validated contract and a documented decision on achievable voice behavior under the configured quota.

### Phase 1 — A deterministic algorithm lesson

Session prompt: “Build a local bubble-sort lesson that pauses, steps, and seeks deterministically from a static lesson document.”

- [ ] **TASK-003** — Implement canonical algorithm traces and code-line mapping.
  Files: `src/learning/lessons/engines/algorithms.ts`, `src/learning/lessons/engines/algorithms.test.ts`
  Notes: Handle duplicates, already sorted and reversed arrays; compute counters. Keep compiler logic reusable by the server without browser imports.
- [ ] **TASK-004** — Build the transport and deterministic state reconstruction.
  Files: `src/learning/lessons/transport.ts`, `src/learning/lessons/timeline.ts`, `src/learning/lessons/timeline.test.ts`
  Notes: Start with a visual clock and audio-ready interface. Seek and replay produce identical states; navigation triggers no side effects.
- [ ] **TASK-005** — Build the shared player and algorithm renderer.
  Files: `src/learning/lessons/LessonPlayer.tsx`, `src/learning/lessons/engines/AlgorithmScene.tsx`, `src/learning/lessons/lessons.css`, `tests/visual-lesson-player.tsx`, `tests/visual-lesson-player.html`
  Notes: Bars, Python highlighting, counters, transcript, accessible controls, responsive canvas, and a browser fixture. Demonstrate the complete user-facing loop with a static document.

Exit: the bubble-sort fixture can play, pause, step, and scrub backward without corrupting state.

### Phase 2 — Saved lessons, voice, and background chats

Session prompt: “Add owned lesson chats, durable generation, cached narration, and synchronized playback; switching chat must not cancel generation.”

- [ ] **TASK-006** — Add lesson persistence, ownership policies, queue setup, and private assets.
  Files: `supabase/migrations/<timestamp>_visual_lessons.sql`, `tests/visual-lessons-access.sql`
  Notes: Add the five tables, explicit grants, RLS, indexes, transactional enqueue, cancellation, worker leases, and cleanup rules. Keep singleton workspace semantics intact.
- [ ] **TASK-007** — Add the authenticated API and bounded generation worker.
  Files: `supabase/functions/visual-lessons/index.ts`, `supabase/functions/visual-lesson-worker/index.ts`, `supabase/functions/_shared/visual-lesson-jobs.ts`, `supabase/config.toml`
  Notes: Ownership, idempotency, per-chat ordering, per-user and provider limits, immediate dispatch and scheduled recovery. Do not depend on the browser remaining open.
- [ ] **TASK-008** — Implement source-grounded lesson generation and compilation.
  Files: `supabase/functions/_shared/visual-lesson-compiler.ts`, `supabase/functions/_shared/visual-lessons.test.ts`, `supabase/functions/_shared/workspace.ts`
  Notes: Reuse current retrieval/citations and Meta client. Model drafts reference compiler-owned events. Preserve source insufficiency and independent-check restrictions at enqueue and publication.
- [ ] **TASK-009** — Persist speech segments and connect the audio clock.
  Files: `supabase/functions/_shared/visual-lesson-audio.ts`, `src/learning/agent/speechText.ts`, `src/learning/lessons/transport.ts`, `src/learning/lessons/transport.test.ts`
  Notes: Share the pure splitter where needed; cache scoped audio; measure duration; handle rate limits, buffering, seeks and teardown. Separate lesson playback from the microphone conversation loop.
- [ ] **TASK-010** — Mount lesson chats in the existing workspace.
  Files: `src/learning/lessons/api.ts`, `src/learning/lessons/LessonWorkspace.tsx`, `src/learning/lessons/LessonSidebar.tsx`, `src/learning/agent/AgentWorkspace.tsx`, `src/learning/agent/contracts.ts`, `supabase/functions/_shared/workspace-contracts.ts`
  Notes: Store lightweight artifact references, show background job state, restore saved position, and prevent late jobs from stealing active-chat focus. Keep older explanation artifacts supported.

Exit: generate lesson A, start lesson B, return to A after refresh, and play synchronized narration from saved state.

### Phase 3 — Questions and follow-up edits

Session prompt: “Add prediction pauses, direct parameter exploration, and immutable follow-up revisions without affecting independent mastery evidence.”

- [ ] **TASK-011** — Add prediction gates and persisted assisted attempts.
  Files: `src/learning/lessons/PredictionGate.tsx`, `src/learning/lessons/progress.ts`, `src/learning/lessons/progress.test.ts`, `supabase/functions/visual-lessons/index.ts`
  Notes: Submit/retry/skip are explicit. Scrubbing cannot submit an answer or generate an assessment success.
- [ ] **TASK-012** — Add local exploration and compact follow-up context.
  Files: `src/learning/lessons/revisions.ts`, `src/learning/lessons/revisions.test.ts`, `src/learning/lessons/LessonWorkspace.tsx`, `supabase/functions/_shared/visual-lesson-compiler.ts`
  Notes: Changed inputs suspend old narration. Persist a new revision for “explain this version”; reuse unchanged assets, detect stale bases, and preserve prior versions.
- [ ] **TASK-013** — Verify concurrency and independent-check protection.
  Files: `supabase/functions/visual-lessons/index.test.ts`, `supabase/functions/visual-lesson-worker/index.test.ts`, `tests/visual-lessons-access.sql`
  Notes: Exercise retry after partial writes, duplicate delivery, cancellation during synthesis, two chats, same-chat conflicting edits, cross-user access, and a check starting before publication.

Exit: “try a nearly sorted array” produces a new narrated version; the old version is still available and all counters match its inputs.

### Phase 4 — Geometry and projectile motion

Session prompt: “Implement two more engines against the existing lesson contract and player. Keep calculations deterministic and label model assumptions.”

- [ ] **TASK-014** — Add geometry templates and area/equation validation.
  Files: `src/learning/lessons/engines/geometry.ts`, `src/learning/lessons/engines/GeometryScene.tsx`, `src/learning/lessons/engines/geometry.test.ts`
  Notes: Start with the 3–4–5 example, then a validated area-rearrangement proof template. Preserve readable labels when resizing and seeking.
- [ ] **TASK-015** — Add projectile simulation and angle comparison.
  Files: `src/learning/lessons/engines/projectile.ts`, `src/learning/lessons/engines/ProjectileScene.tsx`, `src/learning/lessons/engines/projectile.test.ts`
  Notes: Use radians internally, SI units and time-derived positions; verify apex, impact and velocity components. Compare 20 m/s at 30° and 15° under identical assumptions.
- [ ] **TASK-016** — Expand engine routing and grounded examples.
  Files: `supabase/functions/_shared/visual-lesson-compiler.ts`, `tests/fixtures/visual-lessons/`, `tests/visual-lesson-player.tsx`
  Notes: Each engine gets a valid prompt, boundary case, unsupported prompt, narrated fixture, and follow-up edit. Update the prompt's engine capability list from the same registry used for validation.

Exit: all three engines use the same transport, persistence, questions and follow-up behavior.

### Phase 5 — Curriculum and first release

Session prompt: “Connect a curated curriculum and finish loading, accessibility, recovery, and measured release checks for the first three engines.”

- [ ] **TASK-017** — Add curriculum nodes and accessible tree navigation.
  Files: `src/learning/lessons/curriculum.ts`, `src/learning/lessons/CurriculumTree.tsx`, `src/learning/lessons/CurriculumOutline.tsx`
  Notes: Match existing knowledge-component IDs where available; route live nodes to engine-supported lessons, label future nodes, and separate viewed progress from assessed mastery.
- [ ] **TASK-018** — Finish loading, mobile, visual-only, and recovery states.
  Files: `src/learning/lessons/LessonWorkspace.tsx`, `src/learning/lessons/LessonPlayer.tsx`, `src/learning/lessons/lessons.css`
  Notes: Topic loaders reflect actual state. Verify touch seeking, captions, focus, reduced motion, quota failure, refresh and browser audio unlock on iOS Safari and Android Chrome.
- [ ] **TASK-019** — Add release measurements, feature flag, and rollback instructions.
  Files: `package.json`, `src/lib/featureFlags.ts`, `scripts/benchmark-visual-lessons.ts`, `docs/visual-lesson-release.md`
  Notes: Add the focused test command, run the existing learning/interactive suites and build, capture cost/latency evidence, and document disabling the feature without deleting saved lessons.

Exit: first-release acceptance criteria below pass for algorithms, geometry and physics. This is the 6–8 week milestone, subject to the voice feasibility gate.

### Phase 6 — Language and annotated image lessons

Session prompt: “Extend the player with reviewed vocabulary exercises and licensed, accurately annotated images while preserving the shared timeline.”

- [ ] **TASK-020** — Add language cards and matching exercises.
  Files: `src/learning/lessons/engines/language.ts`, `src/learning/lessons/engines/LanguageScene.tsx`, `src/learning/lessons/engines/language.test.ts`
  Notes: Start with a reviewed language/voice pair. Validate pronunciation support before enabling its playback; keep matching exercises usable without it.
- [ ] **TASK-021** — Add licensed image retrieval and verified annotation metadata.
  Files: `supabase/functions/_shared/visual-lesson-images.ts`, `src/learning/lessons/engines/images.ts`, `src/learning/lessons/engines/ImageScene.tsx`, `src/learning/lessons/engines/images.test.ts`
  Notes: Choose a licensed provider, retain attribution and chronology evidence, verify annotation quality, and test normalized boxes across aspect ratios. Apply the image fetcher's existing network validation or equivalent bounds.
- [ ] **TASK-022** — Extend sources, narration and curriculum coverage.
  Files: `supabase/functions/_shared/visual-lessons.ts`, `supabase/functions/_shared/visual-lesson-compiler.ts`, `src/learning/lessons/curriculum.ts`, `tests/fixtures/visual-lessons/`
  Notes: Include an image history lesson and a word-matching lesson; benchmark extra image/vision and pronunciation costs separately.

Exit: narration highlights the correct real image region, and vocabulary lessons complete a usable matching exercise.

### Phase 7 — Music and breadboard lab

Session prompt: “Implement the bounded music sequencer and breadboard model on the shared player, with verified musical timing and circuit connectivity.”

- [ ] **TASK-023** — Add music theory scenes and canonical note data.
  Files: `src/learning/lessons/engines/music.ts`, `src/learning/lessons/engines/MusicScene.tsx`, `src/learning/lessons/engines/music.test.ts`
  Notes: Piano intervals, staff notation, circle of fifths, note spelling and chord inputs. Evaluate a notation dependency only if simple native SVG cannot meet the required notation scope.
- [ ] **TASK-024** — Add the four-track sequencer and shared Web Audio transport.
  Files: `src/learning/lessons/musicTransport.ts`, `src/learning/lessons/StepSequencer.tsx`, `src/learning/lessons/musicTransport.test.ts`
  Notes: Chords, kick, snare, hi-hat; tempo, mute and gain; local sound generation, narration ducking, deterministic scheduling, and cancellation/rebuild after seeks. Chat edits update typed patterns.
- [ ] **TASK-025** — Add breadboard topology and bounded DC simulation.
  Files: `src/learning/lessons/engines/breadboard.ts`, `src/learning/lessons/engines/BreadboardScene.tsx`, `src/learning/lessons/engines/breadboard.test.ts`
  Notes: Validate exact hole coordinates, gap and rail layout, same-net connectivity, LED polarity, resistor placement and current approximation. Include a wrong-wiring example and an explanatory state.
- [ ] **TASK-026** — Complete seven-engine integration and regression evidence.
  Files: `supabase/functions/_shared/visual-lesson-compiler.ts`, `src/learning/lessons/curriculum.ts`, `tests/fixtures/visual-lessons/`, `docs/visual-lesson-release.md`
  Notes: Every engine must demonstrate narration, reverse seeking, one interaction, one follow-up edit, saved progress, and an unsupported/failure case. Re-benchmark cost and supported scope before wider rollout.

Exit: the user's seven domain demos work within the explicit engine boundaries above.

## 11. Acceptance and verification

First-release requirements:

- A supported prompt produces a validated lesson with narration or an explicit visual-only state, grounded sources, and at least one useful interaction.
- Playing forward to time T and seeking directly to T produce the same engine state. Repeat across boundaries, transitions, pause/resume and speed changes.
- Target visible cue onset within 150 ms of its compiled media cue on tested devices. This measures execution timing, not unimplemented word-level alignment.
- Benchmark end-to-end time to validated preview and to complete narrated playback, including queue delay, for cold and cached 60–120-second lessons. Set release latency thresholds from the Phase 0 evidence; a Free-tier quota wait must remain visible rather than being excluded from the measurements.
- A lesson can be generated in one chat while another chat is active, and completed jobs survive a full browser refresh or closed tab.
- Follow-ups preserve the base revision, avoid stale overwrites, and never describe changed values using stale narration.
- Invalid documents, failed audio, provider quota exhaustion and unavailable sources leave a readable explanation or actionable recovery state.
- Another signed-in user cannot read a chat, job, document, progress row or private asset belonging to the first user.
- Independent checks remain protected through both old and new endpoints. Prediction completion never grants independent mastery credit.
- No model/TTS requests occur on replay, seek, ordinary pause/resume, or local parameter exploration.

Use pure tests for traces, physics, state replay, validation and revision conflicts; worker tests for failure recovery and idempotency; SQL/API tests for ownership; and browser fixtures for audio unlock, controls, synchronization and mobile layout. Test queues after a simulated worker crash rather than only mocking a successful invocation.

Implementation verification commands:

```sh
npm run test:visual-lessons
npm run test:interactive-ui
npm run test:learning
npm run build
```

`test:visual-lessons` is a proposed command added by TASK-019. The other commands already exist. Database access and queue recovery tests additionally require the local Supabase stack; live voice timing and billing assertions require a bounded provider-backed check. No application tests were run for this planning-only document.

## 12. Decisions to revisit after the first slice

- Can the current ElevenLabs account quota and application speech cap support the intended beta size and narration latency? If not, present measured tradeoffs before any billing/provider change.
- Which licensed image source and annotation evaluation set meet the image lessons' needs?
- Which target language and supported pronunciation voice should ship first?
- Is beat-level synchronization sufficient in user testing, or is word-level alignment worth the additional dependency and cost?
- Should general-topic lessons become available before syllabus onboarding? Default here is the current learning workspace eligibility; changing that is a separate product decision.

Start implementation with TASK-001 through TASK-005. The first meaningful milestone is a fully seekable, deterministic bubble-sort lesson; the next adds generated narration and saved background chats.
