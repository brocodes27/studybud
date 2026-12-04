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
import {
  AnimatePresence,
  CelebrationParticles,
  CountingNumber,
  DisclosurePanel,
  GlidingHighlightSurface,
  OnboardingFormSteps,
  PopCheck,
  PressableChoice,
  SlidingNumber,
  StaggerGroup,
  StaggerItem,
  StatusButton,
  SwapText,
  motion,
  spring,
  transition as auiTransition,
  blur as auiBlur,
  useShake,
} from "./animateUiMotion";
import "./onboarding-shared.css";

interface PlacementQuizStudioProps {
  quiz: PlacementQuiz;
  /* eslint-disable no-unused-vars */
  onSubmit: (answers: QuizAnswerInput[]) => Promise<QuizEvaluationResult>;
  onComplete: (result: QuizEvaluationResult) => void;
  /* eslint-enable no-unused-vars */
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
  const [{ index, direction }, setStepState] = useState<{
    index: number;
    direction: 1 | -1;
  }>({ index: 0, direction: 1 });
  const [answers, setAnswers] = useState<Record<string, QuizAnswerInput>>({});
  const [result, setResult] = useState<QuizEvaluationResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showBreakdown, setShowBreakdown] = useState(false);

  const [cardScope, shakeCard] = useShake<HTMLDivElement>();

  const questions = quiz.questions;
  const current = questions[index];
  const currentAnswer = current ? answers[current.id] : undefined;

  useEffect(() => {
    setStepState({ index: 0, direction: 1 });
    setAnswers({});
    setResult(null);
    setError("");
  }, [quiz.id]);

  const setQuestionIndex = (nextIndex: number) => {
    setStepState((prev) => ({
      index: nextIndex,
      direction: nextIndex >= prev.index ? 1 : -1,
    }));
  };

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
      setQuestionIndex(index + 1);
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
      shakeCard();
      return;
    }
    if (index < questions.length - 1) {
      setQuestionIndex(index + 1);
    } else {
      void finishQuiz();
    }
  };

  if (result) {
    const tierInfo = TIER_METADATA[result.calibratedTier];
    return (
      <motion.div
        className="quiz-calibration-result"
        initial={{ opacity: 0, filter: auiBlur.panel, y: 10 }}
        animate={{
          opacity: 1,
          filter: "blur(0px)",
          y: 0,
          transition: auiTransition.panelIn,
        }}
      >
        <div className="calibration-hero">
          <div className="aui-celebration-anchor">
            <CelebrationParticles />
            <CalibrationArcSvg
              masteryScore={result.scorePct}
              recommendedTier={result.calibratedTier}
            />
          </div>
          <div className="calibration-summary">
            <span className="editorial-note">Calibrated starting level</span>
            <h3>{tierInfo.shortLabel}</h3>
            <p>
              <CountingNumber value={result.correctCount} /> of {result.questionCount} calibrated
              checks verified (<CountingNumber value={result.scorePct} suffix="%" />).{" "}
              {tierInfo.summary}
            </p>
          </div>
        </div>

        <div className="calibration-columns">
          <div className="calibration-col">
            <h4>Verified strengths</h4>
            {result.strengths.length ? (
              <StaggerGroup className="calibration-chips">
                {result.strengths.map((s) => (
                  <StaggerItem key={s}>
                    <span className="calib-chip is-strength">
                      <AnimatedCheckSvg size={13} />
                      <span>{s}</span>
                    </span>
                  </StaggerItem>
                ))}
              </StaggerGroup>
            ) : (
              <p className="calib-empty">
                We’ll start from clear concrete building blocks so every step locks in.
              </p>
            )}
          </div>

          <div className="calibration-col">
            <h4>Targeted next gaps</h4>
            {result.gaps.length ? (
              <StaggerGroup className="calibration-chips">
                {result.gaps.map((g) => (
                  <StaggerItem key={g}>
                    <span className="calib-chip is-gap">{g}</span>
                  </StaggerItem>
                ))}
              </StaggerGroup>
            ) : (
              <p className="calib-empty">
                No immediate gaps found—Curve will skip elementary review and unlock deeper work.
              </p>
            )}
          </div>
        </div>

        <div className="calibration-breakdown-toggle">
          <PressableChoice
            type="button"
            surface="button"
            className="onboarding-ghost-btn"
            onClick={() => setShowBreakdown((v) => !v)}
            aria-expanded={showBreakdown}
          >
            <SwapText
              text={
                showBreakdown ? "Hide question review" : "Inspect question explanations"
              }
            />
            <motion.span
              aria-hidden="true"
              style={{ display: "inline-block" }}
              animate={{ rotate: showBreakdown ? 180 : 0 }}
              transition={auiTransition.disclosure}
            >
              ▾
            </motion.span>
          </PressableChoice>
        </div>

        <DisclosurePanel open={showBreakdown}>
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
                    {item.correct
                      ? "Verified"
                      : item.skipped
                        ? "Marked target"
                        : "Needs review"}
                  </span>
                </div>
                <p>{item.explanation}</p>
              </div>
            ))}
          </div>
        </DisclosurePanel>

        <div className="quiz-footer-actions">
          <StatusButton
            className="onboarding-primary-btn"
            busy={submitting}
            shine
            label={
              submitting ? "Tailoring your path…" : "Apply calibration & open path →"
            }
            onClick={() => onComplete(result)}
          />
        </div>
      </motion.div>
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

  const isGuess = currentAnswer?.confidence === "guess";

  return (
    <div className="placement-quiz-studio">
      <QuizCircuitSvg
        currentIndex={index}
        totalQuestions={questions.length}
        answeredStates={answeredStates}
        activeConfidence={isGuess ? 2 : currentAnswer ? 4 : 3}
      />

      <div className="quiz-progress-header">
        <div className="quiz-concept-meta">
          <span className="quiz-step-pill">
            Check <SlidingNumber value={index + 1} /> of {questions.length}
          </span>
          <span className="quiz-concept-tag">
            <SwapText text={current.concept} />
          </span>
        </div>
        <div
          className="quiz-difficulty-meter"
          aria-label={`Difficulty level ${current.difficulty} of 5`}
        >
          {[1, 2, 3, 4, 5].map((lvl) => {
            const lit = lvl <= current.difficulty;
            return (
              <motion.span
                key={lvl}
                className={`diff-bar ${lit ? "is-lit" : ""}`}
                animate={{ scaleY: lit ? 1 : 0.72, opacity: lit ? 1 : 0.45 }}
                transition={spring.pop}
              />
            );
          })}
          <small>L{current.difficulty}</small>
        </div>
      </div>

      <OnboardingFormSteps stepKey={current.id} direction={direction}>
        <div ref={cardScope} className="quiz-question-card">
          <h3 className="quiz-prompt" tabIndex={-1} data-step-focus="">
            {current.prompt}
          </h3>

          <div
            className="quiz-options-grid aui-highlight-group"
            role="radiogroup"
            aria-label={current.prompt}
          >
            {current.options.map((opt, optIdx) => {
              const selected =
                currentAnswer?.choice === optIdx && currentAnswer?.confidence !== "skip";
              return (
                <PressableChoice
                  key={`${current.id}:${optIdx}`}
                  type="button"
                  surface="card"
                  className={`quiz-option-btn aui-selectable-item ${selected ? "is-selected" : ""}`}
                  onClick={() => selectChoice(optIdx)}
                  role="radio"
                  aria-checked={selected}
                >
                  {selected && (
                    <GlidingHighlightSurface layoutId={`quiz-opt-${current.id}`} />
                  )}
                  <span className="quiz-option-row-inner aui-item-content">
                    <span className="quiz-option-letter">
                      {String.fromCharCode(65 + optIdx)}
                    </span>
                    <span className="quiz-option-text">{opt}</span>
                    <PopCheck visible={selected} className="quiz-option-check">
                      <AnimatedCheckSvg size={14} />
                    </PopCheck>
                  </span>
                </PressableChoice>
              );
            })}
          </div>

          <div className="quiz-confidence-row">
            <div
              className="confidence-toggle aui-highlight-group"
              role="group"
              aria-label="Answer confidence"
            >
              <button
                type="button"
                className={`aui-selectable-item ${!isGuess ? "is-active" : ""}`}
                onClick={() => toggleConfidence("sure")}
              >
                {!isGuess && (
                  <GlidingHighlightSurface
                    layoutId="quiz-confidence-pill"
                    className="aui-gliding-pill"
                  />
                )}
                <span className="aui-item-content">Solid answer</span>
              </button>
              <button
                type="button"
                className={`aui-selectable-item ${isGuess ? "is-active" : ""}`}
                onClick={() => toggleConfidence("guess")}
              >
                {isGuess && (
                  <GlidingHighlightSurface
                    layoutId="quiz-confidence-pill"
                    className="aui-gliding-pill"
                  />
                )}
                <span className="aui-item-content">Educated guess</span>
              </button>
            </div>

            <PressableChoice
              type="button"
              surface="button"
              className="quiz-skip-question-btn"
              onClick={skipCurrentQuestion}
              disabled={busy}
            >
              Not sure yet — mark as learning target
            </PressableChoice>
          </div>
        </div>
      </OnboardingFormSteps>

      <AnimatePresence initial={false}>
        {error && (
          <motion.p
            key={error}
            className="onboarding-inline-error"
            role="alert"
            initial={{ opacity: 0, y: 6, filter: auiBlur.icon }}
            animate={{
              opacity: 1,
              y: 0,
              filter: "blur(0px)",
              transition: auiTransition.reveal,
            }}
            exit={{ opacity: 0, transition: auiTransition.fade }}
          >
            {error}
          </motion.p>
        )}
      </AnimatePresence>

      <div className="quiz-footer-actions">
        <div className="quiz-secondary-links">
          {index > 0 && (
            <PressableChoice
              type="button"
              surface="button"
              className="onboarding-ghost-btn"
              onClick={() => setQuestionIndex(Math.max(0, index - 1))}
              disabled={busy}
            >
              ← Previous
            </PressableChoice>
          )}
          {onDeferLater && (
            <PressableChoice
              type="button"
              surface="button"
              className="onboarding-ghost-btn"
              onClick={onDeferLater}
              disabled={busy}
            >
              Finish later
            </PressableChoice>
          )}
          {canSkipFresh && onSkipFresh && (
            <PressableChoice
              type="button"
              surface="button"
              className="onboarding-ghost-btn"
              onClick={onSkipFresh}
              disabled={busy}
            >
              Skip quiz (starting fresh)
            </PressableChoice>
          )}
        </div>

        <StatusButton
          className="onboarding-primary-btn"
          disabled={submitting}
          busy={busy}
          shine
          label={
            busy
              ? "Calibrating…"
              : index === questions.length - 1
                ? "See my calibration →"
                : "Next check →"
          }
          onClick={handleNext}
        />
      </div>
    </div>
  );
}
