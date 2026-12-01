import { useEffect, useState } from "react";
import { TIER_METADATA } from "../../../supabase/functions/_shared/auto-adapt";
import type {
  PlacementQuiz,
  QuizAnswerInput,
  QuizEvaluationResult,
} from "../../../supabase/functions/_shared/learner-onboarding";
import {
  AnimatedCheckSvg,
  CalibrationArcSvg,
  QuizCircuitSvg,
} from "./OnboardingIllustrations";
import "./onboarding-shared.css";

interface PlacementQuizStudioProps {
  quiz: PlacementQuiz;
  onSubmit: (_answers: QuizAnswerInput[]) => Promise<QuizEvaluationResult>;
  onComplete: (_result: QuizEvaluationResult) => void;
  onDeferLater?: () => void;
  canSkipFresh?: boolean;
  onSkipFresh?: () => void;
  submitting?: boolean;
}

export function PlacementQuizStudio({
  quiz,
  onSubmit,
  onComplete,
  onDeferLater,
  canSkipFresh = false,
  onSkipFresh,
  submitting = false,
}: PlacementQuizStudioProps) {
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, QuizAnswerInput>>({});
  const [result, setResult] = useState<QuizEvaluationResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showBreakdown, setShowBreakdown] = useState(false);

  const questions = quiz.questions;
  const current = questions[index];
  const currentAnswer = current ? answers[current.id] : undefined;

  useEffect(() => {
    setIndex(0);
    setAnswers({});
    setResult(null);
    setError("");
  }, [quiz.id]);

  const selectChoice = (choice: number) => {
    if (!current || busy) return;
    setError("");
    setAnswers((prev) => ({
      ...prev,
      [current.id]: {
        questionId: current.id,
        choice,
        confidence: prev[current.id]?.confidence === "guess" ? "guess" : "sure",
      },
    }));
  };

  const toggleConfidence = (confidence: "sure" | "guess") => {
    if (!current || busy) return;
    setAnswers((prev) => ({
      ...prev,
      [current.id]: {
        questionId: current.id,
        choice: prev[current.id]?.choice ?? null,
        confidence,
      },
    }));
  };

  const skipCurrentQuestion = () => {
    if (!current || busy) return;
    setError("");
    const nextAnswers: Record<string, QuizAnswerInput> = {
      ...answers,
      [current.id]: {
        questionId: current.id,
        choice: null,
        confidence: "skip",
      },
    };
    setAnswers(nextAnswers);
    if (index < questions.length - 1) {
      setIndex(index + 1);
    } else {
      void finishQuiz(nextAnswers);
    }
  };

  const finishQuiz = async (answerMap = answers) => {
    setBusy(true);
    setError("");
    try {
      const payload: QuizAnswerInput[] = questions.map(
        (q) =>
          answerMap[q.id] ?? {
            questionId: q.id,
            choice: null,
            confidence: "skip",
          },
      );
      const evaluated = await onSubmit(payload);
      setResult(evaluated);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not grade quiz. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  const handleNext = () => {
    if (!current || busy) return;
    if (!currentAnswer) {
      setError("Pick an option or mark “Not sure yet” so Curve maps your edge cleanly.");
      return;
    }
    if (index < questions.length - 1) {
      setIndex(index + 1);
    } else {
      void finishQuiz();
    }
  };

  if (result) {
    const tierInfo = TIER_METADATA[result.calibratedTier];
    return (
      <div className="quiz-calibration-result curve-fade-enter">
        <div className="calibration-hero">
          <CalibrationArcSvg
            masteryScore={result.scorePct}
            recommendedTier={result.calibratedTier}
          />
          <div className="calibration-summary">
            <span className="editorial-note">Calibrated starting level</span>
            <h3>{tierInfo.shortLabel}</h3>
            <p>
              {result.correctCount} of {result.questionCount} calibrated checks verified.{" "}
              {tierInfo.summary}
            </p>
          </div>
        </div>

        <div className="calibration-columns">
          <div className="calibration-col">
            <h4>Verified strengths</h4>
            {result.strengths.length ? (
              <div className="calibration-chips">
                {result.strengths.map((s) => (
                  <span key={s} className="calib-chip is-strength">
                    <AnimatedCheckSvg size={13} />
                    <span>{s}</span>
                  </span>
                ))}
              </div>
            ) : (
              <p className="calib-empty">
                We’ll start from clear concrete building blocks so every step locks in.
              </p>
            )}
          </div>

          <div className="calibration-col">
            <h4>Targeted next gaps</h4>
            {result.gaps.length ? (
              <div className="calibration-chips">
                {result.gaps.map((g) => (
                  <span key={g} className="calib-chip is-gap">
                    {g}
                  </span>
                ))}
              </div>
            ) : (
              <p className="calib-empty">
                No immediate gaps found—Curve will skip elementary review and unlock deeper work.
              </p>
            )}
          </div>
        </div>

        <div className="calibration-breakdown-toggle">
          <button
            type="button"
            className="onboarding-ghost-btn"
            onClick={() => setShowBreakdown((v) => !v)}
            aria-expanded={showBreakdown}
          >
            <span>{showBreakdown ? "Hide question review" : "Inspect question explanations"}</span>
            <span aria-hidden="true">{showBreakdown ? "▴" : "▾"}</span>
          </button>
        </div>

        {showBreakdown && (
          <div className="calibration-breakdown-list">
            {result.breakdown.map((item, idx) => (
              <div
                key={item.questionId}
                className={`breakdown-item ${item.correct ? "is-correct" : "is-missed"}`}
              >
                <div className="breakdown-top">
                  <strong>
                    Q{idx + 1} · {item.concept}
                  </strong>
                  <span>
                    {item.correct ? "Verified" : item.skipped ? "Marked target" : "Needs review"}
                  </span>
                </div>
                <p>{item.explanation}</p>
              </div>
            ))}
          </div>
        )}

        <div className="quiz-footer-actions">
          <button
            type="button"
            className="onboarding-primary-btn"
            disabled={submitting}
            onClick={() => onComplete(result)}
          >
            {submitting ? "Tailoring your path…" : "Apply calibration & open path →"}
          </button>
        </div>
      </div>
    );
  }

  if (!current) return null;

  const answeredStates: ("pending" | "answered" | "uncertain")[] = questions.map((q) => {
    const a = answers[q.id];
    if (!a) return "pending";
    if (a.confidence === "skip" || a.confidence === "guess" || a.choice === null) {
      return "uncertain";
    }
    return "answered";
  });

  return (
    <div className="placement-quiz-studio">
      <QuizCircuitSvg
        currentIndex={index}
        totalQuestions={questions.length}
        answeredStates={answeredStates}
        activeConfidence={
          currentAnswer?.confidence === "guess" ? 2 : currentAnswer ? 4 : 3
        }
      />

      <div className="quiz-progress-header">
        <div className="quiz-concept-meta">
          <span className="quiz-step-pill">
            Check {index + 1} of {questions.length}
          </span>
          <span className="quiz-concept-tag">{current.concept}</span>
        </div>
        <div
          className="quiz-difficulty-meter"
          aria-label={`Difficulty level ${current.difficulty} of 5`}
        >
          {[1, 2, 3, 4, 5].map((lvl) => (
            <span
              key={lvl}
              className={`diff-bar ${lvl <= current.difficulty ? "is-lit" : ""}`}
            />
          ))}
          <small>L{current.difficulty}</small>
        </div>
      </div>

      <div key={current.id} className="quiz-question-card curve-fade-enter">
        <h3 className="quiz-prompt">{current.prompt}</h3>

        <div className="quiz-options-grid" role="radiogroup" aria-label={current.prompt}>
          {current.options.map((opt, optIdx) => {
            const selected =
              currentAnswer?.choice === optIdx && currentAnswer?.confidence !== "skip";
            return (
              <button
                key={`${current.id}:${optIdx}`}
                type="button"
                className={`quiz-option-btn ${selected ? "is-selected" : ""}`}
                onClick={() => selectChoice(optIdx)}
                role="radio"
                aria-checked={selected}
              >
                <span className="quiz-option-letter">
                  {String.fromCharCode(65 + optIdx)}
                </span>
                <span className="quiz-option-text">{opt}</span>
                {selected && (
                  <span className="quiz-option-check">
                    <AnimatedCheckSvg size={14} />
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="quiz-confidence-row">
          <div className="confidence-toggle" role="group" aria-label="Answer confidence">
            <button
              type="button"
              className={currentAnswer?.confidence !== "guess" ? "is-active" : ""}
              onClick={() => toggleConfidence("sure")}
            >
              Solid answer
            </button>
            <button
              type="button"
              className={currentAnswer?.confidence === "guess" ? "is-active" : ""}
              onClick={() => toggleConfidence("guess")}
            >
              Educated guess
            </button>
          </div>

          <button
            type="button"
            className="quiz-skip-question-btn"
            onClick={skipCurrentQuestion}
            disabled={busy}
          >
            Not sure yet — mark as learning target
          </button>
        </div>
      </div>

      {error && (
        <p className="onboarding-inline-error" role="alert">
          {error}
        </p>
      )}

      <div className="quiz-footer-actions">
        <div className="quiz-secondary-links">
          {index > 0 && (
            <button
              type="button"
              className="onboarding-ghost-btn"
              onClick={() => setIndex((i) => Math.max(0, i - 1))}
              disabled={busy}
            >
              ← Previous
            </button>
          )}
          {onDeferLater && (
            <button
              type="button"
              className="onboarding-ghost-btn"
              onClick={onDeferLater}
              disabled={busy}
            >
              Finish later
            </button>
          )}
          {canSkipFresh && onSkipFresh && (
            <button
              type="button"
              className="onboarding-ghost-btn"
              onClick={onSkipFresh}
              disabled={busy}
            >
              Skip quiz (starting fresh)
            </button>
          )}
        </div>

        <button
          type="button"
          className="onboarding-primary-btn"
          disabled={busy || submitting}
          onClick={handleNext}
        >
          {busy
            ? "Calibrating…"
            : index === questions.length - 1
              ? "See my calibration →"
              : "Next check →"}
        </button>
      </div>
    </div>
  );
}
