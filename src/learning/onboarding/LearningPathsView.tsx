import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Check,
  Clock,
  Compass,
  Loader2,
  Lock,
  Play,
  Plus,
  Sparkles,
  Target,
  Unlock,
} from "lucide-react";
import { TIER_METADATA, type MasteryTier } from "../../../supabase/functions/_shared/auto-adapt";
import {
  findNextUpLesson,
  type LearningPathDocument,
  type LearningPathModule,
  type PlacementQuiz,
  type QuizAnswerInput,
  type QuizEvaluationResult,
  type StructuredLessonNode,
} from "../../../supabase/functions/_shared/learner-onboarding";
import {
  createAdditionalPath,
  markPathLessonProgress,
  requestPlacementQuiz,
  submitPlacementQuiz,
  type LearnerWorkspaceState,
} from "./onboardingApi";
import { PlacementQuizStudio } from "./PlacementQuizStudio";
import "./learning-paths.css";

interface LearningPathsViewProps {
  userId?: string | null;
  learnerState: LearnerWorkspaceState;
  selectedPathId?: string;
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
  up_next: "Up Next",
  in_progress: "In Progress",
  completed: "Completed",
  locked_quiz_required: "Calibration Quiz Required",
  locked: "Upcoming",
};

export function LearningPathsView({
  userId,
  learnerState,
  selectedPathId,
  onStateChange,
  onStartLesson,
  onOpenChat,
}: LearningPathsViewProps) {
  const [activeId, setActiveId] = useState<string>(
    selectedPathId || learnerState.paths[0]?.id || "",
  );
  const [creatingOpen, setCreatingOpen] = useState(false);
  const [newSubject, setNewSubject] = useState("");
  const [newOutcome, setNewOutcome] = useState("");
  const [creatingBusy, setCreatingBusy] = useState(false);

  const [quizOpen, setQuizOpen] = useState(false);
  const [quizLoading, setQuizLoading] = useState(false);
  const [quiz, setQuiz] = useState<PlacementQuiz | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (selectedPathId) {
      setActiveId(selectedPathId);
    } else if (!learnerState.paths.some((p) => p.id === activeId)) {
      setActiveId(learnerState.paths[0]?.id || "");
    }
  }, [selectedPathId, learnerState.paths, activeId]);

  const activePath =
    learnerState.paths.find((p) => p.id === activeId) || learnerState.paths[0] || null;
  const quizPending =
    activePath?.quizStatus === "pending_mandatory" ||
    learnerState.profile?.quizStatus === "pending_mandatory";

  async function handleCreatePath(event: FormEvent) {
    event.preventDefault();
    if (!newSubject.trim() || creatingBusy) return;
    setCreatingBusy(true);
    setError("");
    try {
      const next = await createAdditionalPath(userId, newSubject.trim(), newOutcome.trim());
      onStateChange(next);
      if (next.paths[0]) setActiveId(next.paths[0].id);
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
    if (!learnerState.profile) return;
    setQuizLoading(true);
    setError("");
    try {
      const targetProfile = {
        ...learnerState.profile,
        ...(activePath
          ? {
              primarySubject: activePath.subjectLabel,
              desiredOutcome: activePath.desiredOutcome,
            }
          : {}),
      };
      const generated = await requestPlacementQuiz(userId, targetProfile);
      setQuiz(generated);
      setQuizOpen(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load calibration quiz.");
    } finally {
      setQuizLoading(false);
    }
  }

  async function handleQuizSubmit(answers: QuizAnswerInput[]): Promise<QuizEvaluationResult> {
    if (!quiz || !learnerState.profile) throw new Error("Calibration quiz unavailable.");
    const res = await submitPlacementQuiz(userId, {
      profile: {
        ...learnerState.profile,
        ...(activePath ? { primarySubject: activePath.subjectLabel } : {}),
      },
      quiz,
      answers,
      pathId: activePath?.id,
    });
    onStateChange(res.state);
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

  if (!activePath) {
    return (
      <section className="paths-empty-state">
        <div className="paths-empty-card">
          <Compass size={32} />
          <span className="paths-kicker">PERSONALIZED LEARNING PATHS</span>
          <h1>Build your intelligent learning path</h1>
          <p>
            Tell Curve your interests, current knowledge, and learning goals—take an optional or
            calibration quiz—and get a structured, level-adapting curriculum.
          </p>
          <div className="paths-empty-actions">
            <Link to="/onboarding" className="paths-primary-btn">
              Start intelligent onboarding <ArrowRight size={16} />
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
  const pctDone = allLessons.length ? Math.round((doneCount / allLessons.length) * 100) : 0;
  const nextUp = findNextUpLesson(activePath);
  const tierMeta = TIER_METADATA[activePath.currentTier as MasteryTier] || TIER_METADATA[2];

  return (
    <section className="learning-paths-view" aria-label="Personalized learning paths">
      <div className="paths-header-row">
        <div>
          <span className="paths-kicker">
            <Sparkles size={13} /> PERSONALIZED PATH · {tierMeta.shortLabel}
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
            <Plus size={15} /> New skill path
          </button>
          <Link to="/onboarding" className="paths-secondary-btn">
            Edit profile & preferences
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
              onClick={() => setActiveId(path.id)}
            >
              <span>{path.subjectLabel}</span>
              <small>L{path.currentTier}</small>
            </button>
          ))}
        </div>
      )}

      <AnimatePresence>
        {creatingOpen && (
          <motion.form
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="new-path-drawer"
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
              <button type="submit" className="paths-primary-btn" disabled={creatingBusy}>
                {creatingBusy ? (
                  <>
                    <Loader2 size={15} className="spin" /> Generating…
                  </>
                ) : (
                  <>
                    Generate path <ArrowRight size={15} />
                  </>
                )}
              </button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {error && (
        <p className="paths-error" role="alert">
          {error}
        </p>
      )}

      {/* Mandatory Calibration Quiz Banner when deferred */}
      {quizPending && !quizOpen && (
        <motion.div
          className="quiz-pending-banner"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <div className="quiz-pending-copy">
            <AlertCircle size={20} />
            <div>
              <strong>Complete your mandatory 2-minute calibration quiz</strong>
              <p>
                Lesson 1 is unlocked to preview now. Finishing the calibration quiz unlocks Modules
                1–3, skips fundamentals you already proved, and activates precision Auto-Adapt.
              </p>
            </div>
          </div>
          <button
            type="button"
            className="paths-primary-btn"
            disabled={quizLoading}
            onClick={() => void openCalibrationQuiz()}
          >
            {quizLoading ? (
              <>
                <Loader2 size={15} className="spin" /> Loading quiz…
              </>
            ) : (
              <>
                Start calibration quiz <ArrowRight size={15} />
              </>
            )}
          </button>
        </motion.div>
      )}

      {/* Inline Calibration Quiz Drawer */}
      <AnimatePresence>
        {quizOpen && quiz && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className="paths-quiz-modal-card"
          >
            <div className="paths-quiz-head">
              <div>
                <span className="paths-kicker">
                  <Target size={13} /> KNOWLEDGE CALIBRATION
                </span>
                <h2>Calibrate {activePath.subjectLabel}</h2>
              </div>
              <button
                type="button"
                className="paths-secondary-btn"
                onClick={() => setQuizOpen(false)}
              >
                Close
              </button>
            </div>
            <PlacementQuizStudio
              quiz={quiz}
              onSubmit={handleQuizSubmit}
              onComplete={() => setQuizOpen(false)}
              onDeferLater={() => setQuizOpen(false)}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Progress Telemetry & Quick Recalibrate */}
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
            {quizLoading ? "Preparing quiz…" : "Re-calibrate level with quiz"}
          </button>
        )}
        {nextUp && (
          <button
            type="button"
            className="paths-primary-btn compact"
            onClick={() => onStartLesson(nextUp.lesson, activePath, nextUp.module)}
          >
            <Play size={14} /> Continue: {nextUp.lesson.title}
          </button>
        )}
      </div>

      {/* Curved Roadmap Modules & Structured Lessons */}
      <div className="paths-modules-timeline">
        {activePath.modules.map((mod) => (
          <div key={mod.id} className="path-module-block">
            <div className="path-module-header">
              <div className="module-badge">Module {mod.order}</div>
              <div>
                <h2>{mod.title}</h2>
                <p>{mod.theme}</p>
              </div>
              <span className="module-target-pill">Target L{mod.targetTier}</span>
            </div>

            <div className="path-lessons-rail">
              {mod.lessons.map((lesson) => {
                const blockedByQuiz = lesson.status === "locked_quiz_required";
                const locked = lesson.status === "locked" || blockedByQuiz;
                return (
                  <motion.article
                    key={lesson.id}
                    layout
                    className={`path-lesson-card status-${lesson.status}`}
                  >
                    <div className="lesson-card-top">
                      <span className={`lesson-status-pill status-${lesson.status}`}>
                        {lesson.status === "completed" || lesson.status === "mastered_skipped" ? (
                          <Check size={12} />
                        ) : blockedByQuiz ? (
                          <Lock size={12} />
                        ) : (
                          <Sparkles size={12} />
                        )}
                        {STATUS_LABELS[lesson.status]}
                      </span>
                      <div className="lesson-meta-pills">
                        <span>L{lesson.difficultyTier}</span>
                        <span>
                          <Clock size={12} /> {lesson.estimatedMinutes}m
                        </span>
                        <span className="studio-tag">{lesson.studioHint}</span>
                      </div>
                    </div>

                    <h3>{lesson.title}</h3>
                    <p className="lesson-card-summary">{lesson.summary}</p>

                    <ul className="lesson-objectives">
                      {lesson.objectives.map((obj) => (
                        <li key={obj}>
                          <BookOpen size={12} />
                          <span>{obj}</span>
                        </li>
                      ))}
                    </ul>

                    <div className="lesson-analogy-hook">
                      <small>Tailored hook:</small> {lesson.analogyHook}
                    </div>

                    <div className="lesson-card-actions">
                      {blockedByQuiz ? (
                        <button
                          type="button"
                          className="paths-secondary-btn"
                          onClick={() => void openCalibrationQuiz()}
                        >
                          <Unlock size={14} /> Complete quiz to unlock
                        </button>
                      ) : (
                        <button
                          type="button"
                          className={
                            lesson.status === "up_next" || lesson.status === "in_progress"
                              ? "paths-primary-btn compact"
                              : "paths-secondary-btn"
                          }
                          onClick={() => onStartLesson(lesson, activePath, mod)}
                        >
                          <Play size={14} />
                          {lesson.status === "completed"
                            ? "Revisit lesson"
                            : lesson.status === "mastered_skipped"
                              ? "Review anyway"
                              : lesson.status === "in_progress"
                                ? "Generate fresh take"
                                : locked
                                  ? "Jump ahead"
                                  : "Start structured lesson"}
                        </button>
                      )}

                      {lesson.linkedChatId && (
                        <button
                          type="button"
                          className="paths-ghost-btn"
                          onClick={() => onOpenChat(lesson.linkedChatId!)}
                        >
                          Open saved lesson <ArrowRight size={13} />
                        </button>
                      )}

                      {!blockedByQuiz && (
                        <button
                          type="button"
                          className="paths-ghost-btn"
                          onClick={() => void toggleLessonComplete(lesson)}
                        >
                          {lesson.status === "completed" ? "Mark incomplete" : "Mark done"}
                        </button>
                      )}
                    </div>
                  </motion.article>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
