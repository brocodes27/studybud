import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildFallbackLearningPath,
  buildFallbackPlacementQuiz,
  evaluatePlacementQuiz,
  parseLearningPathDocument,
  parseOnboardingProfile,
  recalibrateLearningPathWithQuiz,
  resolveQuizRequirement,
  secondaryTargetNeedingPlacement,
  updatePathLessonState,
} from "./learner-onboarding.ts";

test("resolveQuizRequirement enforces mandatory vs optional rules by proficiency", () => {
  const fresh = resolveQuizRequirement("fresh");
  assert.equal(fresh.mandatory, false);
  assert.equal(fresh.canSkip, true);

  for (const level of ["foundations", "intermediate", "advanced"] as const) {
    const req = resolveQuizRequirement(level);
    assert.equal(req.mandatory, true);
    assert.equal(req.canSkip, false);
    assert.equal(req.canDeferLater, true);
  }
});

test("parseOnboardingProfile blocks skipped_fresh for non-fresh learners and bounds untrusted inputs", () => {
  const coerced = parseOnboardingProfile({
    skills: ["Computer Science", "computer science", "Music"],
    primarySubject: "Computer Science",
    interests: ["Video Games"],
    proficiency: "intermediate",
    quizStatus: "skipped_fresh",
    desiredOutcome: "x".repeat(800),
  })!;
  assert.equal(coerced.quizStatus, "pending_mandatory");
  assert.deepEqual(coerced.skills, ["Computer Science", "Music"]);
  assert.equal(coerced.desiredOutcome.length, 500);

  const fresh = parseOnboardingProfile({
    skills: ["Guitar"],
    primarySubject: "Guitar",
    proficiency: "fresh",
    quizStatus: "skipped_fresh",
  })!;
  assert.equal(fresh.quizStatus, "skipped_fresh");
});

test("evaluatePlacementQuiz handles skips and guess weighting accurately", () => {
  const quiz = buildFallbackPlacementQuiz({
    primarySubject: "Mathematics & Calculus",
    proficiency: "intermediate",
  });
  assert.equal(quiz.questions.length, 5);

  const perfect = evaluatePlacementQuiz(
    quiz,
    quiz.questions.map((q) => ({ questionId: q.id, choice: q.answer, confidence: "sure" })),
  );
  assert.equal(perfect.scorePct, 100);
  assert.equal(perfect.calibratedTier, 5);
  assert.equal(perfect.gaps.length, 0);

  // Guessing every answer right reduces calibration weight to ~65%
  const lucky = evaluatePlacementQuiz(
    quiz,
    quiz.questions.map((q) => ({ questionId: q.id, choice: q.answer, confidence: "guess" })),
  );
  assert.equal(lucky.scorePct, 65);
  assert.equal(lucky.calibratedTier, 3);

  // Skipping all questions safely yields tier 1 with all concepts marked as gaps
  const skippedAll = evaluatePlacementQuiz(
    quiz,
    quiz.questions.map((q) => ({ questionId: q.id, choice: null, confidence: "skip" })),
  );
  assert.equal(skippedAll.scorePct, 0);
  assert.equal(skippedAll.calibratedTier, 1);
  assert.equal(skippedAll.gaps.length, 5);
});

test("deferred mandatory quiz builds provisional path with Lesson 1 open and recalibrates on completion", () => {
  const profile = parseOnboardingProfile({
    skills: ["Computer Science & AI"],
    primarySubject: "Computer Science & AI",
    interests: ["Video Games"],
    proficiency: "intermediate",
    quizStatus: "pending_mandatory",
    desiredOutcome: "Master algorithms and distributed pipelines",
  })!;

  const provisional = buildFallbackLearningPath(profile, "path-1");
  assert.equal(provisional.status, "provisional");
  assert.equal(provisional.modules[0].lessons[0].status, "up_next");
  assert.equal(provisional.modules[0].lessons[1].status, "locked_quiz_required");
  assert.equal(provisional.modules[1].lessons[0].status, "locked_quiz_required");

  const quiz = buildFallbackPlacementQuiz(profile);
  const quizResult = evaluatePlacementQuiz(
    quiz,
    quiz.questions.map((q, idx) => ({
      questionId: q.id,
      choice: idx < 4 ? q.answer : null,
      confidence: idx < 4 ? "sure" : "skip",
    })),
  );

  const calibrated = recalibrateLearningPathWithQuiz(provisional, quizResult);
  assert.equal(calibrated.status, "active");
  assert.equal(calibrated.quizStatus, "completed");
  assert.ok(!calibrated.modules.flatMap((m) => m.lessons).some((l) => l.status === "locked_quiz_required"));
  assert.ok(calibrated.modules.flatMap((m) => m.lessons).some((l) => l.status === "up_next"));

  const firstUpNext = calibrated.modules.flatMap((m) => m.lessons).find((l) => l.status === "up_next")!;
  const afterComplete = updatePathLessonState(calibrated, firstUpNext.id, {
    status: "completed",
    linkedChatId: "chat-1",
  });
  const nextFrontier = afterComplete.modules.flatMap((m) => m.lessons).find((l) => l.status === "up_next");
  assert.ok(nextFrontier);
  assert.notEqual(nextFrontier.id, firstUpNext.id);

  // parseLearningPathDocument validates malformed LLM outputs safely
  const parsed = parseLearningPathDocument({ invalid: true }, profile, "path-2");
  assert.equal(parsed.id, "path-2");
  assert.equal(parsed.modules.length, 3);
});

test("secondary lesson requests require their own placement even on legacy paths", () => {
  const profile = parseOnboardingProfile({
    primarySubject: "Geometry",
    skills: ["Geometry", "Music", "Rust"],
    quizStatus: "skipped_fresh",
  })!;
  const legacy = buildFallbackLearningPath({
    ...profile,
    primarySubject: "Music",
    quizStatus: "completed",
  });
  assert.equal(secondaryTargetNeedingPlacement("Teach me MUSIC theory", profile, [legacy]), "Music");
  assert.equal(secondaryTargetNeedingPlacement("Explain geometry", profile, []), undefined);
  assert.equal(secondaryTargetNeedingPlacement("Explain trust", profile, []), undefined);
  assert.equal(secondaryTargetNeedingPlacement("Teach me music", profile, [
    { ...legacy, placementCompletedAt: "2026-12-01T00:00:00Z" },
  ]), undefined);
});
