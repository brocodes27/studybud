# Guided study and proactive assistance

Implemented locally on 2026-10-29 from [the accepted change list](curve-openduet-change-list.md).

## Delivered

- Today presents one next action with a plain-language reason and estimated duration. First use leads to material/scope setup; returning students resume saved work. Rest/exam days and explicitly finished work have stopping states. A completed diagnostic continues its saved revision plan; it does not count as finishing that plan.
- Scope, recent independent results and exam proximity drive a shared selector used by the daily brief and background preparation. Assisted answers do not count as independent success. Completion time determines the newest evidence, including resumed older checks. The separate enrollment-based stage engine remains accessible through its existing routes; its identifiers and progress are not guessed or silently merged with material sessions.
- The brief separates needs-attention, can-wait and unavailable context. Research provides direct study actions plus read/hide controls. Topic-level suppression lasts fourteen days across job identities. Latest relevant coverage replaces historical failure notices.
- Source-backed explanations lead to practice. Completed practice offers an independent check; recorded gaps lead back to explanation. Existing assessments retain their diagnostic and recovery requirements, with explanation emphasized for low-scoring topics. Setup forms keep their saved scope and expose an upload action when material is missing.
- Tasks display saved preparation, missing student input, working jobs, failures, ready work and resolved work. Foreground failures retain their original action for retry in the owner's action records. Long foreground turns are retained by the Edge runtime, renew their request lease, and cannot write workspace state after losing ownership. Task queries filter unresolved work types before their bounded result limit.
- Memory exposes its supporting quote/date and preference/observation confidence, with Correct and Forget controls. Corrections preserve the observation type. An unambiguous explicit focus span can adjust study blocks while independent checks remain uninterrupted; ambiguous or negated numeric statements do not become pacing limits.
- One configurable routine per student supports lecture preparation, weekly recall or gap review, selected weekdays, local time, timezone and pause. It prepares cited learning aids and next actions. Claims use local calendar days and existing atomic leases/retry limits. A manual retry can bypass routine hours while respecting pause. Stale attempts cannot overwrite a changed schedule. Empty successful runs remain quiet and do not displace saved unread briefs.
- Action start/completion/failure and saved-session outcomes use existing analytics. Event metadata records action names and result counts, without copying source text, reports or chat.

## Validation

- `npm run test:learning`: 200 tests pass, including decision/journey regressions, settings draft preservation, owner/lease safeguards, checkpoint exit, worker duplicate suppression and stale-worker fencing.
- Every other package test entry point passed. The `tsx` CLI could not create its local IPC socket in the sandbox, so those entries were run with the equivalent `node --import tsx` invocation. The existing scripts themselves were preserved.
- `python3 -m unittest discover -s manim_engine -p 'test_meta_client.py'`: four tests pass.
- `npm run build`: production build passes.
- Scoped ESLint: no errors. Existing hook/style warnings remain. Whole-project TypeScript reports existing errors in unrelated files; no diagnostics in the changed application modules.
- The scheduling migration was executed in an isolated in-memory PostgreSQL runtime (PGlite 0.5.13). Checks cover claim idempotency, retries/caps, pause, weekday filtering, legacy timezone fallback, manual retry outside routine hours, and service-only execution grants. The optional reproducible check is `tests/guided-study-routines.mjs`; set `PGLITE_MODULE` to an installed PGlite module to run it. No project dependency was added.
- Independent source review identified and corrected flow, retention, retry and ownership issues. The local Codex CLI review could not run because its configured model and a fallback model were rejected by the account; independent code/security review was used instead.
- Browser checks at desktop and 390 × 844 used invented data in `/tests/guided-study.html`. Verified material/scope handoff, explanation → practice → saved outcome, rest state, memory correction, invalid timezone recovery and routine pause. Unit/fixture checks also cover interrupted progress, completed work, hidden suggestions and research failure. Screenshots: [desktop](research-evidence/curve-guided-desktop.png), [mobile](research-evidence/curve-guided-mobile.png).

## Production deployment — 29 October 2026

Published to [www.curveapp.tech](https://www.curveapp.tech) from clean source commit `3880e35d3318db3aade9a178a10ae6f2fd6bdb7b`. Vercel deployment `dpl_X3dov2REC8kTp46Q266N9TzJGzUY` completed its production build and domain alias. The deployment source excluded unrelated untracked folders.

Applied `supabase/migrations/20261029132324_guided_study_routines.sql` to project `yjdcshkqgzcubniinwoc`. The filename matches the version recorded by Supabase. Deployed `workspace-agent` v22, `workspace-research` v8, and `workspace-voice-session` v19, preserving their authentication settings and reusing existing secrets.

Live checks: production HTTP 200; entry → Curve → workspace asset chain points to the new build; guided action, memory, routine and analytics markers are present. All three function endpoints return HTTP 401 without authentication. SQL checks confirm the new JSONB column, invoker function, service-only claim grants, claim fencing and active research scheduler. Security advisors report no new findings and no workspace findings relative to the pre-release baseline. Recorded evidence is in [curve-guided-release.json](research-evidence/curve-guided-release.json).

A real signed-in study session, live provider generation and a newly configured routine have not been exercised. The browser preview uses the production components and decision helpers with fixture action handlers; it does not establish live-account behavior. A first-time-user study is still needed to establish whether people can complete the flow without explanation.

Research artifact reads and unresolved-action reads remain bounded to 100 nonempty deliveries and 200 eligible action records respectively. Existing owned artifacts remain stored in workspace state, and no enrollment-stage history is rewritten.
