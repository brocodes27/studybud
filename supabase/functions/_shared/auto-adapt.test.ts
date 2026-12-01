import assert from "node:assert/strict";
import { test } from "node:test";
import {
  analyzePromptAndAdapt,
  applyManualAutoAdaptUpdate,
  applyQuizToAutoAdapt,
  buildAutoAdaptLessonContext,
  defaultAutoAdaptProfile,
  inferSubjectFromPrompt,
  recordLessonCheckAnswers,
  seedAutoAdaptFromOnboarding,
  tierFromScore,
} from "./auto-adapt.ts";

test("tierFromScore applies hysteresis buffer to prevent boundary flickering", () => {
  assert.equal(tierFromScore(24), 1);
  assert.equal(tierFromScore(25), 2);
  // Previous tier 2 stays 2 inside +/-3 buffer around 25..44
  assert.equal(tierFromScore(22, 2), 2);
  assert.equal(tierFromScore(21, 2), 1);
  assert.equal(tierFromScore(47, 2), 2);
  assert.equal(tierFromScore(48, 2), 3);
  assert.equal(tierFromScore(85), 5);
  assert.equal(tierFromScore(82, 5), 5);
  assert.equal(tierFromScore(81, 5), 4);
});

test("seedAutoAdaptFromOnboarding initializes tiers per proficiency and protects high-confidence earned state", () => {
  const fresh = seedAutoAdaptFromOnboarding({
    primarySubject: "Mathematics",
    skills: ["Mathematics", "Physics"],
    proficiency: "fresh",
  });
  assert.equal(fresh.subjects.mathematics.tier, 1);
  assert.equal(fresh.subjects.mathematics.scaffolding, "high");
  assert.equal(fresh.subjects.physics.tier, 1);

  const quizzed = applyQuizToAutoAdapt(fresh, {
    subject: "Mathematics",
    scorePct: 78,
    calibratedTier: 4,
    questionCount: 5,
    correctCount: 4,
  });
  assert.equal(quizzed.profile.subjects.mathematics.tier, 4);
  assert.ok(quizzed.profile.subjects.mathematics.confidence >= 0.75);

  // Re-seeding onboarding as 'foundations' must not erase high-confidence calibrated math tier.
  const reseeded = seedAutoAdaptFromOnboarding(
    {
      primarySubject: "Mathematics",
      skills: ["Mathematics"],
      proficiency: "foundations",
    },
    quizzed.profile,
  );
  assert.equal(reseeded.subjects.mathematics.tier, 4);
});

test("recordLessonCheckAnswers tracks streaks, avoids duplicate credit, and raises scaffolding on consecutive misses", () => {
  const base = seedAutoAdaptFromOnboarding({
    primarySubject: "Computer Science",
    proficiency: "foundations",
  });
  const beats = [
    { id: "b1", question: { answer: 1 } },
    { id: "b2", question: { answer: 0 } },
    { id: "b3", question: { answer: 2 } },
    { id: "b4", question: { answer: 3 } },
  ];

  // Get first 3 right -> level up
  const firstPass = recordLessonCheckAnswers(base, {
    subject: "computer-science",
    subjectLabel: "Computer Science",
    lessonDifficulty: 3,
    previousAnswers: {},
    nextAnswers: { b1: 1, b2: 0, b3: 2 },
    beats,
  });
  assert.equal(firstPass.profile.subjects["computer-science"].checksCorrect, 3);
  assert.ok(firstPass.profile.subjects["computer-science"].score > base.subjects["computer-science"].score);
  assert.ok(firstPass.profile.subjects["computer-science"].tier >= 3);

  // Saving the exact same answers again is idempotent (0 extra score).
  const repeat = recordLessonCheckAnswers(firstPass.profile, {
    subject: "computer-science",
    previousAnswers: { b1: 1, b2: 0, b3: 2 },
    nextAnswers: { b1: 1, b2: 0, b3: 2 },
    beats,
  });
  assert.equal(repeat.event, null);
  assert.equal(
    repeat.profile.subjects["computer-science"].score,
    firstPass.profile.subjects["computer-science"].score,
  );

  // Miss 2 new checks -> scaffolding shifts to high
  const b5 = [{ id: "b5", question: { answer: 0 } }, { id: "b6", question: { answer: 0 } }];
  const misses = recordLessonCheckAnswers(firstPass.profile, {
    subject: "computer-science",
    previousAnswers: {},
    nextAnswers: { b5: 1, b6: 2 },
    beats: b5,
  });
  assert.equal(misses.profile.subjects["computer-science"].scaffolding, "high");
  assert.equal(misses.profile.subjects["computer-science"].misses, 2);
});

test("analyzePromptAndAdapt and manual toggle update adaptation cleanly", () => {
  const start = seedAutoAdaptFromOnboarding({
    primarySubject: "Physics",
    proficiency: "intermediate",
  });
  const simpler = analyzePromptAndAdapt(start, {
    subject: "physics",
    prompt: "I'm confused, explain this simpler step by step",
  });
  assert.equal(simpler.profile.subjects.physics.scaffolding, "high");
  assert.ok(simpler.event);

  const deeper = analyzePromptAndAdapt(start, {
    subject: "physics",
    prompt: "Go deeper into formal proof and edge cases",
  });
  assert.equal(deeper.profile.subjects.physics.scaffolding, "minimal");

  const paused = applyManualAutoAdaptUpdate(deeper.profile, { enabled: false });
  assert.equal(paused.enabled, false);
  assert.equal(
    buildAutoAdaptLessonContext({ primarySubject: "Physics", interests: ["Games"] }, paused, "Physics"),
    null,
  );

  const manualL5 = applyManualAutoAdaptUpdate(defaultAutoAdaptProfile(), {
    enabled: true,
    subject: "Physics",
    overrideTier: 5,
  });
  assert.equal(manualL5.subjects.physics.tier, 5);
  const ctx = buildAutoAdaptLessonContext(
    { primarySubject: "Physics", interests: ["Space & Nature"] },
    manualL5,
    "Projectile physics",
  );
  assert.equal(ctx?.tier, 5);
  assert.deepEqual(ctx?.interests, ["Space & Nature"]);
  assert.equal(inferSubjectFromPrompt("Music: B minor chords").key, "music");
});
