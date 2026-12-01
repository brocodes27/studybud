import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Check,
  ChevronDown,
  HelpCircle,
  Loader2,
  ShieldCheck,
  Sparkles,
  Target,
} from "lucide-react";
import { TIER_METADATA } from "../../../supabase/functions/_shared/auto-adapt";
import type {
  PlacementQuiz,
  QuizAnswerInput,
  QuizEvaluationResult,
} from "../../../supabase/functions/_shared/learner-onboarding";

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
      setError("Pick an option or mark “Not sure yet” so Curve maps your edge accurately.");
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
    const circumference = 2 * Math.PI * 36;
    const strokeOffset = circumference * (1 - result.scorePct / 100);

    return (
      <motion.div
        className="quiz-calibration-result"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: "easeOut" }}
      >
        <div className="calibration-hero">
          <div className="calibration-ring" aria-label={`Calibration score ${result.scorePct}%`}>
            <svg viewBox="0 0 88 88" width="88" height="88" aria-hidden="true">
              <circle
                cx="44"
                cy="44"
                r="36"
                fill="none"
                stroke="var(--line)"
                strokeWidth="6"
              />
              <motion.circle
                cx="44"
                cy="44"
                r="36"
                fill="none"
                stroke="var(--mint)"
                strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray={circumference}
                initial={{ strokeDashoffset: circumference }}
                animate={{ strokeDashoffset: strokeOffset }}
                transition={{ duration: 0.9, ease: "easeOut" }}
                transform="rotate(-90 44 44)"
              />
            </svg>
            <span>{result.scorePct}%</span>
          </div>
          <div className="calibration-summary">
            <span className="calibration-kicker">
              <Sparkles size={14} /> CALIBRATED STARTING LEVEL
            </span>
            <h3>{tierInfo.shortLabel}</h3>
            <p>
              {result.correctCount} of {result.questionCount} calibrated checks verified.{" "}
              {tierInfo.summary}
            </p>
          </div>
        </div>

        <div className="calibration-columns">
          <div className="calibration-card">
            <h4>
              <ShieldCheck size={15} /> Verified strengths
            </h4>
            {result.strengths.length ? (
              <div className="calibration-chips">
                {result.strengths.map((s) => (
                  <span key={s} className="calib-chip is-strength">
                    <Check size={12} /> {s}
                  </span>
                ))}
              </div>
            ) : (
              <p className="calib-empty">
                We’ll start from clear concrete building blocks so every step locks in.
              </p>
            )}
          </div>

          <div className="calibration-card">
            <h4>
              <Target size={15} /> Targeted next gaps
            </h4>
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
                Zero immediate gaps! Curve will skip elementary review and unlock deeper synthesis.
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
            <ChevronDown
              size={15}
              style={{
                transform: showBreakdown ? "rotate(180deg)" : "none",
                transition: "transform 0.2s ease",
              }}
            />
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
            {submitting ? (
              <>
                <Loader2 size={16} className="spin" /> Tailoring your path…
              </>
            ) : (
              <>
                Apply calibration & open my path <ArrowRight size={16} />
              </>
            )}
          </button>
        </div>
      </motion.div>
    );
  }

  if (!current) return null;

  return (
    <div className="placement-quiz-studio">
      <div className="quiz-progress-header">
        <div className="quiz-concept-meta">
          <span className="quiz-step-pill">
            Check {index + 1} of {questions.length}
          </span>
          <span className="quiz-concept-tag">{current.concept}</span>
        </div>
        <div className="quiz-difficulty-meter" aria-label={`Difficulty level ${current.difficulty} of 5`}>
          {[1, 2, 3, 4, 5].map((lvl) => (
            <span
              key={lvl}
              className={`diff-bar ${lvl <= current.difficulty ? "is-lit" : ""}`}
            />
          ))}
          <small>L{current.difficulty}</small>
        </div>
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={current.id}
          initial={{ opacity: 0, x: 18 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -18 }}
          transition={{ duration: 0.22, ease: "easeOut" }}
          className="quiz-question-card"
        >
          <h3 className="quiz-prompt">{current.prompt}</h3>

          <div className="quiz-options-grid" role="radiogroup" aria-label={current.prompt}>
            {current.options.map((opt, optIdx) => {
              const selected =
                currentAnswer?.choice === optIdx && currentAnswer?.confidence !== "skip";
              return (
                <motion.button
                  key={`${current.id}:${optIdx}`}
                  type="button"
                  whileTap={{ scale: 0.99 }}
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
                      <Check size={14} />
                    </span>
                  )}
                </motion.button>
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
              <HelpCircle size={14} /> Not sure yet — mark as learning target
            </button>
          </div>
        </motion.div>
      </AnimatePresence>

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
              Previous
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
          {busy ? (
            <>
              <Loader2 size={16} className="spin" /> Calibrating…
            </>
          ) : index === questions.length - 1 ? (
            <>
              See my calibration <ArrowRight size={16} />
            </>
          ) : (
            <>
              Next check <ArrowRight size={16} />
            </>
          )}
        </button>
      </div>
    </div>
  );
}
