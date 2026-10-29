# Curve change list: guided study and proactive assistance

Date: 2026-10-29
Status: Implemented, verified and deployed on 2026-10-29. A live signed-in journey and first-time-user study remain outstanding. See [implementation and validation](curve-guided-study-implementation.md).

## Governing product requirement

**The student should be taken through Curve's ideal flow without having to learn it.**

Curve owns sequencing, navigation, context and recovery. The student supplies material, makes meaningful choices and studies. They should not need to understand PERIR-O terminology, discover features, write the right prompts or coordinate tabs to get the intended learning outcome. Explain the immediate action and its reason in plain language; reveal method details when useful or requested.

This requirement governs every item below, rather than becoming an onboarding tutorial layered over the existing interface.

## 1. Guided journey — first priority

- [x] First visit: add material or state a study goal → review extracted scope → provide only missing essential context → see a proposed first session → begin.
- [x] Returning visit: show one primary next action with a short reason and duration. Prefer resuming interrupted work when it still fits the student's current goal and schedule.
- [x] Carry saved course, topic, exam, time budget and progress through each transition. Ask again only when context is missing, conflicting or has changed.
- [x] Once scope is agreed, take the student into the appropriate learning activity using the existing source and assessment rules. Do not force a diagnostic or a rigid six-stage sequence when saved evidence supports another step.
- [x] At each natural completion boundary, show the actual outcome and an explicit next action: continue, revisit a gap, schedule retrieval, or finish for today. The student should never have to infer the next tool or tab.
- [x] Open the relevant activity as part of the student's chosen action. Background arrivals must preserve active sessions, independent checks and unsaved input.
- [x] Reveal controls and explanations when relevant. Keep alternate topics, plan adjustments, skip, back and save-and-exit available without competing with the primary action.
- [x] Use short choice buttons for genuine decisions; do not require typed commands or repeated confirmations of already authorized steps.
- [x] Failures explain what is missing and offer a concrete recovery action while preserving progress. End planned work with a clear stopping point rather than an endless chain of suggestions.

Acceptance criteria:

- A first-time student can reach and finish a useful session without a tour, help article or special prompt.
- Every normal journey state has an obvious next action or an explicit finished/waiting state; no transition ends at an unexplained dashboard or empty composer.
- Refreshing or returning restores saved progress and offers the appropriate continuation without repeating intake.
- Recommendations explain why this action now, using saved evidence. Independent-check restrictions and source-grounding remain enforced.
- Verify the complete first-use, return, interruption, missing-source, failed-generation and completion journeys on desktop and mobile. Measure completion, abandonment and unnecessary navigation; validate with first-time users rather than treating scripted tests as proof of usability.

## 2. Evidence-based daily study brief

- [x] Combine today's plan, exam scope, learning stage, independent results and available time into one actionable brief.
- [x] Separate what needs attention, what can wait and what could not be checked. Give each recommendation a reason and a direct start/resume action.
- [x] Keep the brief consistent with the guided journey and avoid duplicate daily presentations across tabs/devices. Use the student's local day.

## 3. Research findings that launch learning

- [x] Convert relevant research into a proposed source-backed learning action with Start and Hide controls.
- [x] Rank research targets using current exam scope, deadlines, learning stage and recent performance, extending the existing accuracy-based selector.
- [x] Suppress duplicate/open suggestions, respect dismissals and refresh suggestions when evidence changes. Stay quiet when there is nothing useful to add.
- [x] Keep background discovery within explicitly allowed read capabilities; foreground study starts from the student's accepted action.

## 4. Persistent task inbox and continuation

- [x] Track longer work as Working, Needs input, Ready for review, Failed and Resolved.
- [x] Preserve the task's context, output and exact outstanding decision. Answering a pending question resumes that task without restarting intake.
- [x] Make retries recoverable and distinguish actual saved outcomes from generated claims of completion. Keep resolved work accessible without cluttering today's flow.

## 5. Inspectable learning memory

- [x] Show what Curve remembers, the supporting statement/date and whether it is a stated preference or tentative/repeated observation.
- [x] Offer Correct and Forget controls over the existing evidence-backed memory model.
- [x] Explain relevant adaptations briefly, allowing current instructions to override older observations.

## 6. Configurable study routines

- [x] Offer useful presets such as lecture preparation, weekly mixed retrieval and pre-exam gap review; allow students to adjust or pause them.
- [x] Extend existing scheduled research with timezone-aware schedules, durable claims, bounded retries, cancellation and visible outcomes.
- [x] Prevent duplicate effects and stale catch-up floods. Notifications should reflect meaningful ready work or required input.

## 7. Decision and journey evaluations

- [x] Run the actual recommendation logic against labeled student scenarios: imminent exams, unencoded topics, resolved weaknesses, interrupted sessions, rest days and unavailable sources.
- [x] Check correct next action/stage, scope, truthful reasoning, repeated nudges, preserved progress and independent-check integrity.
- [x] Add complete journey checks for item 1, including recovery and stopping states. Track whether accepted recommendations result in useful completed study, alongside recommendation accuracy.

## Existing foundations and implementation boundaries

Curve already has daily focus, scheduled research, cited artifacts, session resume, AG-UI events, action idempotency and evidence-backed learning memory. Extend these rather than introducing competing workflows.

Entry points: `src/learning/agent/AgentWorkspace.tsx`, `DashboardHome.tsx`, `dailyFocus.ts`, `ResearchArrival.tsx`, `contracts.ts`; `supabase/functions/_shared/workspace.ts`, `workspace-research.ts`, `learning-memory.ts`; and `supabase/functions/workspace-research/index.ts`.

The material-based workspace and enrollment-based stage engine currently remain distinct systems. A consistent journey needs an explicit mapping of their topic identity and progress; do not imply that changing navigation unifies their state. See [existing flow boundaries](app-flow-implementation.md) and [learning workflows](agent-learning-workflows.md).

Suggested delivery order: guided journey and daily brief → research-to-session actions → task inbox → visible memory → flexible routines. Add the relevant evaluations with each change.

## Reference and evidence limits

The OpenDuet comparison used static source at commit `677e0fcd148d80b99dd788c6d6f9c1c9f40a72db`. No OpenDuet runtime or new Curve usability study was performed. Item 1 is the user's product requirement; the acceptance criteria and Curve adaptations are proposed design choices.

Relevant OpenDuet sources:

- [Structured morning brief](https://github.com/CopilotKit/OpenDuet/blob/677e0fcd148d80b99dd788c6d6f9c1c9f40a72db/openbot/server/src/openduet/brief.ts)
- [Proactive suggestions](https://github.com/CopilotKit/OpenDuet/blob/677e0fcd148d80b99dd788c6d6f9c1c9f40a72db/openbot/server/src/proactive/engine.ts)
- [Task lifecycle](https://github.com/CopilotKit/OpenDuet/blob/677e0fcd148d80b99dd788c6d6f9c1c9f40a72db/openbot/server/src/openduet/task-store.ts)
- [Memory provenance](https://github.com/CopilotKit/OpenDuet/blob/677e0fcd148d80b99dd788c6d6f9c1c9f40a72db/openbot/server/src/memory/types.ts)
- [Routine scheduling and recovery](https://github.com/CopilotKit/OpenDuet/blob/677e0fcd148d80b99dd788c6d6f9c1c9f40a72db/openbot/server/src/routines/sweep.ts)
- [Production-function evaluation](https://github.com/CopilotKit/OpenDuet/blob/677e0fcd148d80b99dd788c6d6f9c1c9f40a72db/evals/triage/README.md)

Adopt contracts and behavior within Curve's current stack. Copying substantial MIT-licensed OpenDuet code requires preserving its copyright/license notice; full OpenDuet platform adoption is not part of this proposal.
