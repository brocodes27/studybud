import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { normalizeSubjectKey, TIER_METADATA, type MasteryTier } from "../../../supabase/functions/_shared/auto-adapt";
import {
  findNextUpLesson,
  secondaryTargetNeedingPlacement,
  type LearningPathDocument,
  type LearningPathModule,
  type PlacementQuiz,
  type QuizAnswerInput,
  type QuizEvaluationResult,
  type StructuredLessonNode,
} from "../../../supabase/functions/_shared/learner-onboarding";
import {
  AnimatedCheckSvg,
  EmptyCompassSvg,
  PathTrajectorySvg,
} from "./OnboardingIllustrations";
import {
  createAdditionalPath,
  markPathLessonProgress,
  requestPlacementQuiz,
  submitPlacementQuiz,
  type LearnerWorkspaceState,
} from "./onboardingApi";
import { PlacementQuizStudio } from "./PlacementQuizStudio";
import "./onboarding-shared.css";
import "./learning-paths.css";

interface LearningPathsViewProps {
  userId?: string | null;
  learnerState: LearnerWorkspaceState;
  selectedPathId?: string;
  requestedSubject?: string | null;
  onStateChange: (_next: LearnerWorkspaceState) => void;
  onStartLesson: (
    _lesson: StructuredLessonNode,
    _path: LearningPathDocument,
    _module: LearningPathModule,
  ) => void;
  onOpenChat: (_chatId: string) => void;
}

const STATUS_LABELS: Record<StructuredLessonNode["status"], string> = {
  mastered_skipped: "Mastered · Optional review",
  up_next: "Up next",
  in_progress: "In progress",
  completed: "Completed",
  locked_quiz_required: "Calibration quiz due",
  locked: "Upcoming",
};

export function LearningPathsView({
  userId,
  learnerState,
  selectedPathId,
  requestedSubject,
  onStateChange,
  onStartLesson,
  onOpenChat,
}: LearningPathsViewProps) {
  const navigate = useNavigate();
  const requestedOutcome = useLocation().state?.placementOutcome as string | undefined;
  const [activeId, setActiveId] = useState<string>(
    selectedPathId || learnerState.paths[0]?.id || "",
  );
  const [selectedModuleIndex, setSelectedModuleIndex] = useState<number>(0);
  const [creatingOpen, setCreatingOpen] = useState(false);
  const [newSubject, setNewSubject] = useState("");
  const [newOutcome, setNewOutcome] = useState("");
  const [creatingBusy, setCreatingBusy] = useState(false);

  const [completedQuizPathId, setCompletedQuizPathId] = useState<string>();
  const [quizOpen, setQuizOpen] = useState(false);
  const [quizLoading, setQuizLoading] = useState(false);
  const [quiz, setQuiz] = useState<PlacementQuiz | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!learnerState.paths.some((p) => p.id === activeId)) {
      setActiveId(learnerState.paths[0]?.id || "");
    }
  }, [learnerState.paths, activeId]);

  const activePath =
    learnerState.paths.find((p) => p.id === activeId) ||
    learnerState.paths[0] ||
    null;
  const secondarySubject = requestedSubject && secondaryTargetNeedingPlacement(
    requestedSubject, learnerState.profile, learnerState.paths,
  );
  const activeNeedsPlacement = activePath && secondaryTargetNeedingPlacement(
    activePath.subjectLabel, learnerState.profile, learnerState.paths,
  );
  const quizPending = activePath?.quizStatus === "pending_mandatory" || Boolean(activeNeedsPlacement);
  const quizPath = secondarySubject
    ? learnerState.paths.find((path) => path.subject === normalizeSubjectKey(secondarySubject))
    : activePath;
  const quizSubject = secondarySubject || quizPath?.subjectLabel;
  const profile = learnerState.profile;
  const quizProfile = profile && quizSubject ? {
    ...profile,
    primarySubject: quizSubject,
    desiredOutcome: requestedOutcome || quizPath?.desiredOutcome || `Build mastery in ${quizSubject}`,
    ...(normalizeSubjectKey(quizSubject) !== normalizeSubjectKey(profile.primarySubject) ? {
      skills: [quizSubject],
      proficiency: "foundations" as const,
      existingKnowledge: [],
      existingNotes: "",
      quizStatus: "pending_mandatory" as const,
      quizResult: undefined,
    } : {}),
  } : profile;

  async function handleCreatePath(event: FormEvent) {
    event.preventDefault();
    if (!newSubject.trim() || creatingBusy) return;
    const secondary = secondaryTargetNeedingPlacement(newSubject.trim(), profile, learnerState.paths);
    if (secondary && normalizeSubjectKey(secondary) === normalizeSubjectKey(newSubject)) {
      navigate(`/paths?placement=${encodeURIComponent(secondary)}`, {
        state: { placementOutcome: newOutcome.trim() },
      });
      return;
    }
    setCreatingBusy(true);
    setError("");
    try {
      const next = await createAdditionalPath(
        userId,
        newSubject.trim(),
        newOutcome.trim(),
      );
      onStateChange(next);
      if (next.paths[0]) {
        setActiveId(next.paths[0].id);
        setSelectedModuleIndex(0);
      }
      setNewSubject("");
      setNewOutcome("");
      setCreatingOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not generate path.");
    } finally {
      setCreatingBusy(false);
    }
  }

  async function openCalibrationQuiz() {
    if (!quizProfile) return;
    setQuizLoading(true);
    setError("");
    try {
      const generated = await requestPlacementQuiz(userId, quizProfile);
      setQuiz(generated);
      setQuizOpen(true);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not load calibration quiz.",
      );
    } finally {
      setQuizLoading(false);
    }
  }

  async function handleQuizSubmit(
    answers: QuizAnswerInput[],
  ): Promise<QuizEvaluationResult> {
    if (!quiz || !quizProfile) throw new Error("Calibration quiz unavailable.");
    const res = await submitPlacementQuiz(userId, {
      profile: quizProfile,
      quiz,
      answers,
      pathId: quizPath?.id,
      secondaryPlacement: Boolean(secondarySubject || activeNeedsPlacement),
    });
    onStateChange(res.state);
    setCompletedQuizPathId(res.path.id);
    return res.quizResult;
  }

  async function toggleLessonComplete(lesson: StructuredLessonNode) {
    if (!activePath) return;
    const nextStatus = lesson.status === "completed" ? "up_next" : "completed";
    const nextState = await markPathLessonProgress(userId, {
      pathId: activePath.id,
      lessonId: lesson.id,
      status: nextStatus,
    });
    onStateChange(nextState);
  }

  function handleSelectTrajectoryModule(idx: number) {
    setSelectedModuleIndex(idx);
    const mod = activePath?.modules[idx];
    if (mod && typeof document !== "undefined") {
      const el = document.getElementById(`path-module-${mod.id}`);
      el?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  if (quizOpen || secondarySubject) {
    const closeQuiz = () => {
      if (completedQuizPathId) {
        setActiveId(completedQuizPathId);
        setSelectedModuleIndex(0);
        navigate(`/paths/${completedQuizPathId}`, { replace: true });
      } else if (secondarySubject) {
        navigate("/paths");
      }
      setQuizOpen(false);
    };
    return (
      <section className="learning-paths-view" aria-label="Placement quiz">
        <div className="paths-quiz-panel">
          <div className="paths-quiz-head">
            <h1>Placement for {quiz?.subjectLabel || quizSubject}</h1>
            <button type="button" className="paths-secondary-btn" onClick={closeQuiz}>Close</button>
          </div>
          {error && <p className="paths-error" role="alert">{error}</p>}
          {quizOpen && quiz ? (
            <PlacementQuizStudio
              quiz={quiz}
              onSubmit={handleQuizSubmit}
              onComplete={closeQuiz}
              onDeferLater={secondarySubject || activeNeedsPlacement ? undefined : closeQuiz}
            />
          ) : (
            <>
              <p>Take a short quiz to set your starting level before generating lessons.</p>
              <button type="button" className="paths-primary-btn" disabled={quizLoading}
                onClick={() => void openCalibrationQuiz()}>
                {quizLoading ? "Preparing quiz…" : "Start placement quiz"}
              </button>
            </>
          )}
        </div>
      </section>
    );
  }

  if (!activePath) {
    return (
      <section className="paths-empty-state">
        <div className="paths-empty-panel">
          <EmptyCompassSvg />
          <span className="paths-editorial-note">Personalized learning paths</span>
          <h1>Build your intelligent learning path</h1>
          <p>
            Share what you want to learn, the outside worlds that make intuitions click,
            and an optional placement check—Curve maps a curriculum tuned to your level.
          </p>
          <div className="paths-empty-actions">
            <Link to="/onboarding" className="paths-primary-btn">
              Start intelligent onboarding →
            </Link>
          </div>
        </div>
      </section>
    );
  }

  const allLessons = activePath.modules.flatMap((m) => m.lessons);
  const doneCount = allLessons.filter(
    (l) => l.status === "completed" || l.status === "mastered_skipped",
  ).length;
  const pctDone = allLessons.length
    ? Math.round((doneCount / allLessons.length) * 100)
    : 0;
  const nextUp = activeNeedsPlacement ? null : findNextUpLesson(activePath);
  const tierMeta =
    TIER_METADATA[activePath.currentTier as MasteryTier] || TIER_METADATA[2];

  return (
    <section
      className="learning-paths-view"
      aria-label="Personalized learning paths"
    >
      <div className="paths-header-row">
        <div>
          <span className="paths-editorial-note">
            Personalized path · {tierMeta.shortLabel}
          </span>
          <h1>{activePath.title}</h1>
          <p className="paths-summary">{activePath.summary}</p>
        </div>

        <div className="paths-header-actions">
          <button
            type="button"
            className="paths-secondary-btn"
            onClick={() => setCreatingOpen((v) => !v)}
          >
            + New skill path
          </button>
          <Link to="/onboarding" className="paths-secondary-btn">
            Edit profile
          </Link>
        </div>
      </div>

      {learnerState.paths.length > 1 && (
        <div className="paths-switcher" role="tablist" aria-label="Your learning paths">
          {learnerState.paths.map((path) => (
            <button
              key={path.id}
              type="button"
              role="tab"
              aria-selected={path.id === activePath.id}
              className={`path-tab ${path.id === activePath.id ? "is-selected" : ""}`}
              onClick={() => {
                setActiveId(path.id);
                setSelectedModuleIndex(0);
              }}
            >
              <span>{path.subjectLabel}</span>
              <small>L{path.currentTier}</small>
            </button>
          ))}
        </div>
      )}

      {creatingOpen && (
        <form
          className="new-path-drawer curve-fade-enter"
          onSubmit={(e) => void handleCreatePath(e)}
        >
          <div className="new-path-fields">
            <input
              type="text"
              required
              maxLength={120}
              value={newSubject}
              onChange={(e) => setNewSubject(e.target.value)}
              placeholder="Skill or subject (e.g., Linear Algebra, Guitar improvisation, Rust)…"
              aria-label="New path subject"
            />
            <input
              type="text"
              maxLength={300}
              value={newOutcome}
              onChange={(e) => setNewOutcome(e.target.value)}
              placeholder="Target outcome (optional)…"
              aria-label="Desired outcome"
            />
            <button
              type="submit"
              className="paths-primary-btn"
              disabled={creatingBusy}
            >
              {creatingBusy ? "Generating…" : "Generate path →"}
            </button>
          </div>
        </form>
      )}

      {error && (
        <p className="paths-error" role="alert">
          {error}
        </p>
      )}

      {quizPending && !quizOpen && (
        <div className="quiz-pending-banner curve-fade-enter">
          <div className="quiz-pending-copy">
            <strong>Complete your 2-minute placement calibration</strong>
            <p>
              {activeNeedsPlacement
                ? "Complete the quiz before generating lessons for this subject."
                : "Lesson 1 is available now. The quiz calibrates the remaining lessons to your level."}
            </p>
          </div>
          <button
            type="button"
            className="paths-primary-btn"
            disabled={quizLoading}
            onClick={() => void openCalibrationQuiz()}
          >
            {quizLoading ? "Preparing quiz…" : "Start calibration quiz →"}
          </button>
        </div>
      )}

      {/* Full-width SVG Trajectory Roadmap */}
      <div className="paths-trajectory-panel">
        <PathTrajectorySvg
          path={activePath}
          activeModuleIndex={selectedModuleIndex}
          onSelectModule={handleSelectTrajectoryModule}
        />
      </div>

      {/* Telemetry & Quick Actions */}
      <div className="paths-telemetry-bar">
        <div className="telemetry-stat">
          <strong>{pctDone}%</strong>
          <span>
            {doneCount} of {allLessons.length} lessons complete
          </span>
        </div>
        <div className="telemetry-bar-track">
          <div className="telemetry-bar-fill" style={{ width: `${pctDone}%` }} />
        </div>
        {!quizPending && !quizOpen && learnerState.profile && (
          <button
            type="button"
            className="recalibrate-link"
            disabled={quizLoading}
            onClick={() => void openCalibrationQuiz()}
          >
            {quizLoading ? "Preparing quiz…" : "Recalibrate with quiz"}
          </button>
        )}
        {nextUp && (
          <button
            type="button"
            className="paths-primary-btn compact"
            onClick={() => onStartLesson(nextUp.lesson, activePath, nextUp.module)}
          >
            Continue: {nextUp.lesson.title} →
          </button>
        )}
      </div>

      {/* Structured Modules & Hairline Lesson Rows */}
      <div className="paths-modules-timeline">
        {activePath.modules.map((mod, mIdx) => (
          <section
            key={mod.id}
            id={`path-module-${mod.id}`}
            className={`path-module-block ${selectedModuleIndex === mIdx ? "is-focused" : ""}`}
          >
            <div className="path-module-header">
              <div>
                <span className="module-index">Module {mod.order}</span>
                <h2>{mod.title}</h2>
                <p>{mod.theme}</p>
              </div>
              <span className="module-target-pill">Target L{mod.targetTier}</span>
            </div>

            <div className="path-lessons-list">
              {mod.lessons.map((lesson) => {
                const blockedByQuiz = Boolean(activeNeedsPlacement) || lesson.status === "locked_quiz_required";
                const locked = lesson.status === "locked" || blockedByQuiz;
                const isDone =
                  lesson.status === "completed" ||
                  lesson.status === "mastered_skipped";
                return (
                  <article
                    key={lesson.id}
                    className={`path-lesson-row status-${lesson.status}`}
                  >
                    <div className="lesson-row-top">
                      <span className={`lesson-status-tag status-${lesson.status}`}>
                        {isDone && <AnimatedCheckSvg size={13} />}
                        <span>{STATUS_LABELS[lesson.status]}</span>
                      </span>
                      <div className="lesson-meta-inline">
                        <span>L{lesson.difficultyTier}</span>
                        <span>·</span>
                        <span>{lesson.estimatedMinutes}m</span>
                        <span>·</span>
                        <span>{lesson.studioHint}</span>
                      </div>
                    </div>

                    <h3>{lesson.title}</h3>
                    <p className="lesson-row-summary">{lesson.summary}</p>

                    <ul className="lesson-objectives">
                      {lesson.objectives.map((obj) => (
                        <li key={obj}>{obj}</li>
                      ))}
                    </ul>

                    <p className="lesson-analogy-hook">
                      <em>Analogy hook:</em> {lesson.analogyHook}
                    </p>

                    <div className="lesson-row-actions">
                      {blockedByQuiz ? (
                        <button
                          type="button"
                          className="paths-secondary-btn"
                          onClick={() => void openCalibrationQuiz()}
                        >
                          Complete quiz to unlock
                        </button>
                      ) : (
                        <button
                          type="button"
                          className={
                            lesson.status === "up_next" ||
                            lesson.status === "in_progress"
                              ? "paths-primary-btn compact"
                              : "paths-secondary-btn"
                          }
                          onClick={() => onStartLesson(lesson, activePath, mod)}
                        >
                          {lesson.status === "completed"
                            ? "Revisit lesson"
                            : lesson.status === "mastered_skipped"
                              ? "Review anyway"
                              : lesson.status === "in_progress"
                                ? "Generate fresh take"
                                : locked
                                  ? "Jump ahead"
                                  : "Start lesson →"}
                        </button>
                      )}

                      {lesson.linkedChatId && (
                        <button
                          type="button"
                          className="paths-ghost-btn"
                          onClick={() => onOpenChat(lesson.linkedChatId!)}
                        >
                          Saved session →
                        </button>
                      )}

                      {!blockedByQuiz && (
                        <button
                          type="button"
                          className="paths-ghost-btn"
                          onClick={() => void toggleLessonComplete(lesson)}
                        >
                          {lesson.status === "completed"
                            ? "Mark incomplete"
                            : "Mark complete"}
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </section>
  );
}
