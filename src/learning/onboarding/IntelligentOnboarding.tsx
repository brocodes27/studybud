import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Moon, Sun } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { CurveBrandMark } from "../../components/CurveBrandMark";
import {
  TIER_METADATA,
  type MasteryTier,
  type ProficiencyStage,
} from "../../../supabase/functions/_shared/auto-adapt";
import {
  CURATED_INTEREST_WORLDS,
  CURATED_SKILL_DOMAINS,
  EXPLANATION_ORDER_OPTIONS,
  FEEDBACK_TONE_OPTIONS,
  MODALITY_OPTIONS,
  OBJECTIVE_TYPES,
  PROFICIENCY_LEVELS,
  findNextUpLesson,
  parseOnboardingProfile,
  resolveQuizRequirement,
  type ExplanationOrder,
  type FeedbackTone,
  type IntelligentOnboardingProfile,
  type LearningModality,
  type LearningPathDocument,
  type ObjectiveType,
  type PlacementQuiz,
  type QuizAnswerInput,
  type QuizEvaluationResult,
} from "../../../supabase/functions/_shared/learner-onboarding";
import {
  AnimatedCheckSvg,
  OnboardingSceneSvg,
  PathTrajectorySvg,
  StepRailSvg,
  SubjectGlyphSvg,
} from "./OnboardingIllustrations";
import { PlacementQuizStudio } from "./PlacementQuizStudio";
import {
  loadLearnerState,
  requestPlacementQuiz,
  saveOnboardingAndBuildPath,
  submitPlacementQuiz,
} from "./onboardingApi";
import "./intelligent-onboarding.css";

const TIMELINE_OPTIONS: readonly {
  id: IntelligentOnboardingProfile["targetTimeline"];
  label: string;
}[] = [
  { id: "2-weeks", label: "2-week sprint" },
  { id: "1-month", label: "1-month focus" },
  { id: "semester", label: "Full semester" },
  { id: "self-paced", label: "Self-paced" },
];

const MINUTES_OPTIONS = [10, 20, 30, 45, 60] as const;

const STAGE_LABELS = [
  "Subjects",
  "Rhythm & analogies",
  "Background",
  "Outcomes",
  "Calibration",
  "Pathway",
];

export const PENDING_PATH_LAUNCH_KEY = "curve.pendingPathLessonLaunch.v1";

export function IntelligentOnboarding() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const startInQuiz = params.get("step") === "quiz";

  const [lightTheme, setLightTheme] = useState(false);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [stage, setStage] = useState(0);

  // Stage 0: Skills & Subjects
  const [skills, setSkills] = useState<string[]>(["Computer Science & AI"]);
  const [primarySubject, setPrimarySubject] = useState("Computer Science & AI");
  const [customSkill, setCustomSkill] = useState("");

  // Stage 1: Interests & Learning Preferences
  const [interests, setInterests] = useState<string[]>([
    "Video Games",
    "Everyday Machines",
  ]);
  const [customInterest, setCustomInterest] = useState("");
  const [preferredModalities, setPreferredModalities] = useState<LearningModality[]>([
    "simulation",
    "code-lab",
  ]);
  const [explanationOrder, setExplanationOrder] =
    useState<ExplanationOrder>("intuition");
  const [feedbackTone, setFeedbackTone] = useState<FeedbackTone>("encouraging");
  const [dailyMinutes, setDailyMinutes] = useState(20);

  // Stage 2: Proficiency & Existing Knowledge
  const [proficiency, setProficiency] = useState<ProficiencyStage>("foundations");
  const [existingKnowledge, setExistingKnowledge] = useState<string[]>([]);
  const [customConcept, setCustomConcept] = useState("");
  const [existingNotes, setExistingNotes] = useState("");

  // Stage 3: Learning Objectives & Desired Outcomes
  const [objectiveType, setObjectiveType] = useState<ObjectiveType>("build");
  const [desiredOutcome, setDesiredOutcome] = useState(
    "Build real projects without copying boilerplate",
  );
  const [targetTimeline, setTargetTimeline] =
    useState<IntelligentOnboardingProfile["targetTimeline"]>("1-month");

  // Stage 4 & 5: Placement Quiz & Synthesis
  const [quizActive, setQuizActive] = useState(false);
  const [quizLoading, setQuizLoading] = useState(false);
  const [quiz, setQuiz] = useState<PlacementQuiz | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [synthesizing, setSynthesizing] = useState(false);
  const [builtPath, setBuiltPath] = useState<LearningPathDocument | null>(null);
  const [builtTier, setBuiltTier] = useState<MasteryTier>(2);
  const [existingPathId, setExistingPathId] = useState<string | undefined>(undefined);
  const [selectedSynthModule, setSelectedSynthModule] = useState<number>(0);

  useEffect(() => {
    let cancelled = false;
    setLoadingInitial(true);
    void loadLearnerState(user?.id).then((state) => {
      if (cancelled) return;
      if (state.profile) {
        const p = state.profile;
        setSkills(p.skills);
        setPrimarySubject(p.primarySubject);
        setInterests(p.interests);
        setPreferredModalities(p.preferredModalities);
        setExplanationOrder(p.explanationOrder);
        setFeedbackTone(p.feedbackTone);
        setDailyMinutes(p.dailyMinutes);
        setProficiency(p.proficiency);
        setExistingKnowledge(p.existingKnowledge);
        setExistingNotes(p.existingNotes);
        setObjectiveType(p.objectiveType);
        setDesiredOutcome(p.desiredOutcome);
        setTargetTimeline(p.targetTimeline);
      }
      if (state.paths[0]) {
        setExistingPathId(state.paths[0].id);
      }
      setLoadingInitial(false);
      if (startInQuiz && state.profile) {
        setStage(4);
        void launchQuiz(state.profile);
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, startInQuiz]);

  const matchedDomain = useMemo(() => {
    const lower = primarySubject.toLowerCase();
    return (
      CURATED_SKILL_DOMAINS.find(
        (d) =>
          d.label.toLowerCase() === lower ||
          lower.includes(d.id.replace("-", " ")) ||
          (d.id === "computer-science" && /code|python|js|algo|ai/.test(lower)) ||
          (d.id === "mathematics" && /math|calc|alg|geom/.test(lower)) ||
          (d.id === "physics" && /phys|mech|kinem/.test(lower)) ||
          (d.id === "music" && /music|guitar|piano|chord/.test(lower)),
      ) || null
    );
  }, [primarySubject]);

  const activeDomainSpec = matchedDomain ?? CURATED_SKILL_DOMAINS[0];
  const quizReq = resolveQuizRequirement(proficiency);

  function buildDraftProfile(
    quizStatus: IntelligentOnboardingProfile["quizStatus"],
  ): IntelligentOnboardingProfile {
    const now = new Date().toISOString();
    return parseOnboardingProfile({
      version: 1,
      completed: true,
      skills,
      primarySubject,
      interests,
      preferredModalities,
      explanationOrder,
      feedbackTone,
      dailyMinutes,
      proficiency,
      existingKnowledge,
      existingNotes,
      objectiveType,
      desiredOutcome:
        desiredOutcome.trim() || `Build lasting mastery in ${primarySubject}`,
      targetTimeline,
      quizStatus,
      completedAt: now,
      updatedAt: now,
    })!;
  }

  function toggleSkill(label: string) {
    setError("");
    setSkills((prev) => {
      const exists = prev.some((s) => s.toLowerCase() === label.toLowerCase());
      if (exists) {
        if (prev.length === 1) return prev;
        const filtered = prev.filter((s) => s.toLowerCase() !== label.toLowerCase());
        if (primarySubject.toLowerCase() === label.toLowerCase()) {
          setPrimarySubject(filtered[0]);
        }
        return filtered;
      }
      if (prev.length >= 6) return prev;
      return [...prev, label];
    });
  }

  function addCustomSkill(event: FormEvent) {
    event.preventDefault();
    const clean = customSkill.trim().slice(0, 80);
    if (!clean) return;
    if (!skills.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      setSkills((prev) => [...prev.slice(0, 5), clean]);
    }
    setPrimarySubject(clean);
    setCustomSkill("");
    setError("");
  }

  function toggleInterest(label: string) {
    setInterests((prev) => {
      const exists = prev.some((i) => i.toLowerCase() === label.toLowerCase());
      if (exists) {
        return prev.length > 1
          ? prev.filter((i) => i.toLowerCase() !== label.toLowerCase())
          : prev;
      }
      return prev.length >= 6 ? prev : [...prev, label];
    });
  }

  function addCustomInterest(event: FormEvent) {
    event.preventDefault();
    const clean = customInterest.trim().slice(0, 60);
    if (!clean) return;
    if (!interests.some((i) => i.toLowerCase() === clean.toLowerCase())) {
      setInterests((prev) => [...prev.slice(0, 5), clean]);
    }
    setCustomInterest("");
  }

  function toggleModality(id: LearningModality) {
    setPreferredModalities((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((m) => m !== id) : prev;
      }
      return prev.length >= 4 ? prev : [...prev, id];
    });
  }

  function toggleKnowledgeConcept(concept: string) {
    setExistingKnowledge((prev) =>
      prev.includes(concept) ? prev.filter((c) => c !== concept) : [...prev, concept],
    );
  }

  function addCustomConcept(event: FormEvent) {
    event.preventDefault();
    const clean = customConcept.trim().slice(0, 80);
    if (!clean) return;
    if (!existingKnowledge.includes(clean)) {
      setExistingKnowledge((prev) => [...prev.slice(0, 11), clean]);
    }
    setCustomConcept("");
  }

  function goStage(next: number) {
    setError("");
    if (next > stage) {
      if (stage === 0 && (!skills.length || !primarySubject.trim())) {
        setError("Choose or add at least one skill or subject.");
        return;
      }
      if (stage === 3 && desiredOutcome.trim().length < 4) {
        setError("Add a brief learning goal or pick one of the outcome starters.");
        return;
      }
    }
    if (next < 4) setQuizActive(false);
    setStage(next);
  }

  async function launchQuiz(explicitProfile?: IntelligentOnboardingProfile) {
    setQuizLoading(true);
    setError("");
    try {
      const draft =
        explicitProfile ||
        buildDraftProfile(proficiency === "fresh" ? "not_started" : "pending_mandatory");
      const generated = await requestPlacementQuiz(user?.id, draft);
      setQuiz(generated);
      setQuizActive(true);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not prepare calibration quiz.",
      );
    } finally {
      setQuizLoading(false);
    }
  }

  async function finalizeWithoutQuiz(status: "skipped_fresh" | "pending_mandatory") {
    setSaving(true);
    setSynthesizing(true);
    setError("");
    try {
      const profile = buildDraftProfile(status);
      const saved = await saveOnboardingAndBuildPath(user?.id, profile, existingPathId);
      setBuiltPath(saved.paths[0] || null);
      const subjKey = saved.paths[0]?.subject;
      const tier =
        (subjKey && saved.autoAdapt.subjects[subjKey]?.tier) || saved.autoAdapt.globalTier;
      setBuiltTier(tier);
      setQuizActive(false);
      setSelectedSynthModule(0);
      setStage(5);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not generate your learning path.",
      );
    } finally {
      setSaving(false);
      setSynthesizing(false);
    }
  }

  async function handleQuizSubmit(
    answers: QuizAnswerInput[],
  ): Promise<QuizEvaluationResult> {
    if (!quiz) throw new Error("Quiz unavailable.");
    const profile = buildDraftProfile("pending_mandatory");
    const submitted = await submitPlacementQuiz(user?.id, {
      profile,
      quiz,
      answers,
      pathId: existingPathId,
    });
    setBuiltPath(submitted.path);
    setBuiltTier(submitted.quizResult.calibratedTier);
    return submitted.quizResult;
  }

  function launchFirstLesson() {
    if (!builtPath) {
      navigate("/paths");
      return;
    }
    const next = findNextUpLesson(builtPath);
    if (!next) {
      navigate("/paths");
      return;
    }
    try {
      sessionStorage.setItem(
        PENDING_PATH_LAUNCH_KEY,
        JSON.stringify({
          pathId: builtPath.id,
          lessonId: next.lesson.id,
          moduleTitle: next.module.title,
          lessonTitle: next.lesson.title,
          objectives: next.lesson.objectives,
          difficultyTier: next.lesson.difficultyTier,
          analogyHook: next.lesson.analogyHook,
          recommendedEngine: next.lesson.recommendedEngine,
          tailoredPrompt: next.lesson.tailoredPrompt,
        }),
      );
    } catch {
      /* Ignore storage block and continue via /paths if needed. */
    }
    if (!user) {
      try {
        sessionStorage.setItem("curve.chatDraft", next.lesson.tailoredPrompt);
      } catch {
        /* Ignore storage errors. */
      }
      navigate("/auth?next=/");
      return;
    }
    navigate("/");
  }

  const tierShort =
    stage === 5
      ? TIER_METADATA[builtTier].shortLabel
      : PROFICIENCY_LEVELS.find((p) => p.id === proficiency)?.label || "";

  return (
    <div className={`onboarding-shell ${lightTheme ? "reference-light" : ""}`}>
      <header className="onboarding-topbar">
        <Link to="/" className="onboarding-brand">
          <CurveBrandMark className="lesson-brand-mark" size={24} />
          <span>curve</span>
        </Link>

        <div className="onboarding-rail-wrap">
          <StepRailSvg
            currentStep={stage}
            totalSteps={6}
            labels={STAGE_LABELS}
            onSelectStep={(nextStep) => goStage(nextStep)}
          />
          <span className="onboarding-step-caption">
            {stage + 1}/6 · {STAGE_LABELS[stage]}
          </span>
        </div>

        <div className="onboarding-top-actions">
          <button
            type="button"
            className="onboarding-icon-btn"
            aria-label={lightTheme ? "Use dark theme" : "Use light theme"}
            onClick={() => setLightTheme((v) => !v)}
          >
            {lightTheme ? <Sun size={16} /> : <Moon size={16} />}
          </button>
          <Link to="/" className="onboarding-ghost-btn">
            Workspace
          </Link>
        </div>
      </header>

      <main className="onboarding-main">
        {loadingInitial ? (
          <div className="onboarding-loading" role="status">
            <span className="curve-spinner" aria-hidden="true" />
            <span>Preparing your notebook…</span>
          </div>
        ) : stage === 5 && builtPath ? (
          <section className="onboarding-synthesis-stage curve-fade-enter" aria-live="polite">
            <div className="synthesis-head">
              <div>
                <p className="editorial-meta">
                  Personalized learning path · Auto-Adapt {TIER_METADATA[builtTier].shortLabel}
                </p>
                <h1>{builtPath.title}</h1>
                <p className="stage-subtitle">{builtPath.summary}</p>
              </div>
              <div className="synthesis-meta-list">
                <span>
                  {builtPath.modules.length} modules ·{" "}
                  {builtPath.modules.reduce((n, m) => n + m.lessons.length, 0)} lessons
                </span>
                {builtPath.status === "provisional" && (
                  <span className="synth-provisional-note">
                    Provisional · quiz due before Lesson 2
                  </span>
                )}
              </div>
            </div>

            <div className="synthesis-trajectory-wrap">
              <PathTrajectorySvg
                path={builtPath}
                activeModuleIndex={selectedSynthModule}
                onSelectModule={(idx) => setSelectedSynthModule(idx)}
              />
            </div>

            <div className="synthesis-modules-grid">
              {builtPath.modules.map((mod, mIdx) => (
                <article
                  key={mod.id}
                  className={`synth-module-col ${selectedSynthModule === mIdx ? "is-highlighted" : ""}`}
                >
                  <div className="synth-module-head">
                    <span>Module {mod.order}</span>
                    <small>Target L{mod.targetTier}</small>
                  </div>
                  <h3>{mod.title}</h3>
                  <p>{mod.theme}</p>
                  <ul>
                    {mod.lessons.map((l) => (
                      <li key={l.id} className={`status-${l.status}`}>
                        <span className="dot" />
                        <span>{l.title}</span>
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>

            <div className="synthesis-actions">
              <button
                type="button"
                className="onboarding-primary-btn"
                onClick={launchFirstLesson}
              >
                Launch Lesson 1 now →
              </button>
              <button
                type="button"
                className="onboarding-secondary-btn"
                onClick={() => navigate("/paths")}
              >
                Open structured path
              </button>
            </div>
          </section>
        ) : (
          <div className="onboarding-split-layout">
            <aside className="onboarding-apparatus-col">
              <OnboardingSceneSvg
                step={stage}
                primarySubject={matchedDomain?.id ?? "custom"}
                customSubject={primarySubject}
                interests={interests}
                proficiency={proficiency}
                existingKnowledgeCount={existingKnowledge.length}
                preferredModalities={preferredModalities}
                explanationOrder={explanationOrder}
                feedbackTone={feedbackTone}
                dailyMinutes={dailyMinutes}
                objectiveType={objectiveType}
                targetTimeline={targetTimeline}
                quizActive={quizActive}
              />
              <div className="apparatus-caption-row">
                <em>{primarySubject}</em>
                <span>{tierShort}</span>
              </div>
            </aside>

            <section className="onboarding-controls-col" aria-live="polite">
              {stage === 0 && (
                <div key="stage-0" className="stage-content curve-fade-enter">
                  <h1>What do you want to master?</h1>
                  <p className="stage-subtitle">
                    Select up to six disciplines or type any topic. Mark your primary
                    focus so Curve anchors your opening pathway around it.
                  </p>

                  <div className="domain-grid">
                    {CURATED_SKILL_DOMAINS.map((domain) => {
                      const selected = skills.some(
                        (s) => s.toLowerCase() === domain.label.toLowerCase(),
                      );
                      const isPrimary =
                        primarySubject.toLowerCase() === domain.label.toLowerCase();
                      return (
                        <div
                          key={domain.id}
                          className={`domain-row ${selected ? "is-selected" : ""} ${isPrimary ? "is-primary" : ""}`}
                        >
                          <button
                            type="button"
                            className="domain-row-main"
                            onClick={() => {
                              toggleSkill(domain.label);
                              if (!selected) setPrimarySubject(domain.label);
                            }}
                          >
                            <span className="domain-glyph">
                              <SubjectGlyphSvg subjectId={domain.id} size={22} />
                            </span>
                            <span className="domain-text">
                              <strong>{domain.label}</strong>
                              <small>{domain.tagline}</small>
                            </span>
                            {selected && (
                              <span className="domain-selected-check">
                                <AnimatedCheckSvg size={14} />
                              </span>
                            )}
                          </button>

                          {selected && (
                            <button
                              type="button"
                              className={`primary-pin-btn ${isPrimary ? "is-lit" : ""}`}
                              onClick={() => setPrimarySubject(domain.label)}
                            >
                              {isPrimary ? "Primary" : "Make primary"}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <form className="inline-chip-form" onSubmit={addCustomSkill}>
                    <input
                      type="text"
                      value={customSkill}
                      maxLength={80}
                      onChange={(e) => setCustomSkill(e.target.value)}
                      placeholder="Add a custom subject (e.g., Rust ownership, Jazz harmony)…"
                      aria-label="Custom skill or subject"
                    />
                    <button type="submit" disabled={!customSkill.trim()}>
                      Add & prioritize
                    </button>
                  </form>

                  {skills.length > 0 && (
                    <div className="selected-skills-tray">
                      {skills.map((s) => {
                        const isPrimary =
                          s.toLowerCase() === primarySubject.toLowerCase();
                        return (
                          <span
                            key={s}
                            className={`skill-chip ${isPrimary ? "is-primary" : ""}`}
                          >
                            <button
                              type="button"
                              className="skill-chip-focus"
                              onClick={() => setPrimarySubject(s)}
                              title="Set as primary path"
                            >
                              {isPrimary ? "● " : ""}
                              {s}
                            </button>
                            {skills.length > 1 && (
                              <button
                                type="button"
                                className="skill-chip-remove"
                                aria-label={`Remove ${s}`}
                                onClick={() => toggleSkill(s)}
                              >
                                ×
                              </button>
                            )}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {stage === 1 && (
                <div key="stage-1" className="stage-content curve-fade-enter">
                  <h1>How does your mind click fastest?</h1>
                  <p className="stage-subtitle">
                    Curve weaves your outside interests into intuitions and selects the
                    interactive formats that feel most natural to you.
                  </p>

                  <div className="preference-section">
                    <label className="pref-label">
                      Worlds you enjoy (analogy lenses)
                    </label>
                    <div className="interest-chip-grid">
                      {CURATED_INTEREST_WORLDS.map((w) => {
                        const active = interests.some(
                          (i) => i.toLowerCase() === w.label.toLowerCase(),
                        );
                        return (
                          <button
                            key={w.id}
                            type="button"
                            className={`interest-pill ${active ? "is-selected" : ""}`}
                            onClick={() => toggleInterest(w.label)}
                          >
                            <strong>{w.label}</strong>
                            <small>{w.analogyExample}</small>
                          </button>
                        );
                      })}
                    </div>
                    <form className="inline-chip-form compact" onSubmit={addCustomInterest}>
                      <input
                        type="text"
                        value={customInterest}
                        maxLength={60}
                        onChange={(e) => setCustomInterest(e.target.value)}
                        placeholder="Add another lens (e.g., Cooking, Astronomy, Architecture)…"
                        aria-label="Custom interest"
                      />
                      <button type="submit" disabled={!customInterest.trim()}>
                        Add
                      </button>
                    </form>
                  </div>

                  <div className="preference-section">
                    <label className="pref-label">Preferred interactive formats</label>
                    <div className="modality-grid">
                      {MODALITY_OPTIONS.map((mod) => {
                        const active = preferredModalities.includes(mod.id);
                        return (
                          <button
                            key={mod.id}
                            type="button"
                            className={`modality-row ${active ? "is-selected" : ""}`}
                            onClick={() => toggleModality(mod.id)}
                          >
                            <span className="modality-check">
                              {active && <AnimatedCheckSvg size={13} />}
                            </span>
                            <span>
                              <strong>{mod.label}</strong>
                              <small>{mod.detail}</small>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="preference-split-row">
                    <div>
                      <label className="pref-label">Explanation sequence</label>
                      <div className="segmented-list">
                        {EXPLANATION_ORDER_OPTIONS.map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            className={explanationOrder === opt.id ? "is-selected" : ""}
                            onClick={() => setExplanationOrder(opt.id)}
                          >
                            <strong>{opt.label}</strong>
                            <small>{opt.detail}</small>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="pref-label">Feedback tone & pace</label>
                      <div className="segmented-list">
                        {FEEDBACK_TONE_OPTIONS.map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            className={feedbackTone === opt.id ? "is-selected" : ""}
                            onClick={() => setFeedbackTone(opt.id)}
                          >
                            <strong>{opt.label}</strong>
                            <small>{opt.detail}</small>
                          </button>
                        ))}
                      </div>

                      <div
                        className="minutes-row"
                        role="group"
                        aria-label="Daily study minutes"
                      >
                        <span>Session pace</span>
                        <div className="minutes-pills">
                          {MINUTES_OPTIONS.map((mins) => (
                            <button
                              key={mins}
                              type="button"
                              className={dailyMinutes === mins ? "is-selected" : ""}
                              onClick={() => setDailyMinutes(mins)}
                            >
                              {mins}m
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {stage === 2 && (
                <div key="stage-2" className="stage-content curve-fade-enter">
                  <h1>Where are you starting in {primarySubject}?</h1>
                  <p className="stage-subtitle">
                    Honest placement keeps Curve from repeating fundamentals you already
                    command or jumping past crucial prerequisites.
                  </p>

                  <div className="proficiency-list">
                    {PROFICIENCY_LEVELS.map((lvl) => {
                      const selected = proficiency === lvl.id;
                      return (
                        <button
                          key={lvl.id}
                          type="button"
                          className={`proficiency-row ${selected ? "is-selected" : ""}`}
                          onClick={() => setProficiency(lvl.id)}
                        >
                          <div className="prof-row-top">
                            <strong>{lvl.label}</strong>
                            <span
                              className={`prof-rule-note ${lvl.id === "fresh" ? "is-optional" : "is-mandatory"}`}
                            >
                              {lvl.badge}
                            </span>
                          </div>
                          <p>{lvl.detail}</p>
                          <small className="prof-quiz-rule">{lvl.quizRule}</small>
                        </button>
                      );
                    })}
                  </div>

                  {proficiency !== "fresh" && (
                    <div className="existing-knowledge-section">
                      <label className="pref-label">
                        Concepts you already handle comfortably in {primarySubject}
                      </label>
                      <div className="concept-chip-row">
                        {activeDomainSpec.concepts.map((c) => {
                          const active = existingKnowledge.includes(c);
                          return (
                            <button
                              key={c}
                              type="button"
                              className={`concept-pill ${active ? "is-selected" : ""}`}
                              onClick={() => toggleKnowledgeConcept(c)}
                            >
                              {active && <AnimatedCheckSvg size={12} />}
                              <span>{c}</span>
                            </button>
                          );
                        })}
                        {existingKnowledge
                          .filter((c) => !activeDomainSpec.concepts.includes(c))
                          .map((c) => (
                            <button
                              key={c}
                              type="button"
                              className="concept-pill is-selected"
                              onClick={() => toggleKnowledgeConcept(c)}
                            >
                              <AnimatedCheckSvg size={12} />
                              <span>{c}</span>
                            </button>
                          ))}
                      </div>
                      <form className="inline-chip-form compact" onSubmit={addCustomConcept}>
                        <input
                          type="text"
                          value={customConcept}
                          maxLength={80}
                          onChange={(e) => setCustomConcept(e.target.value)}
                          placeholder="Add a specific topic you already know…"
                        />
                        <button type="submit" disabled={!customConcept.trim()}>
                          Add
                        </button>
                      </form>
                      <textarea
                        rows={2}
                        maxLength={500}
                        value={existingNotes}
                        onChange={(e) => setExistingNotes(e.target.value)}
                        placeholder="Optional context: courses taken, projects built, or gaps you've noticed…"
                        aria-label="Additional background context"
                        className="onboarding-textarea"
                      />
                    </div>
                  )}
                </div>
              )}

              {stage === 3 && (
                <div key="stage-3" className="stage-content curve-fade-enter">
                  <h1>What does success look like?</h1>
                  <p className="stage-subtitle">
                    Name your goal so every interactive simulation, derivation, and review
                    pulls toward work you actually care about.
                  </p>

                  <div className="objective-grid">
                    {OBJECTIVE_TYPES.map((obj) => {
                      const active = objectiveType === obj.id;
                      return (
                        <button
                          key={obj.id}
                          type="button"
                          className={`objective-row ${active ? "is-selected" : ""}`}
                          onClick={() => {
                            setObjectiveType(obj.id);
                            setDesiredOutcome(obj.starters[0]);
                          }}
                        >
                          <strong>{obj.label}</strong>
                          <small>{obj.detail}</small>
                        </button>
                      );
                    })}
                  </div>

                  <div className="outcome-starters">
                    <span className="pref-label">Outcome templates</span>
                    <div className="starter-chip-row">
                      {OBJECTIVE_TYPES.find((o) => o.id === objectiveType)?.starters.map(
                        (starter) => (
                          <button
                            key={starter}
                            type="button"
                            className={desiredOutcome === starter ? "is-selected" : ""}
                            onClick={() => setDesiredOutcome(starter)}
                          >
                            {starter}
                          </button>
                        ),
                      )}
                    </div>
                  </div>

                  <label className="pref-label" htmlFor="desired-outcome-input">
                    Your desired outcome in your own words
                  </label>
                  <textarea
                    id="desired-outcome-input"
                    rows={3}
                    maxLength={500}
                    value={desiredOutcome}
                    onChange={(e) => {
                      setDesiredOutcome(e.target.value);
                      setError("");
                    }}
                    placeholder={`e.g. Master ${primarySubject} deeply enough to design systems from scratch…`}
                    className="onboarding-textarea"
                  />

                  <div className="timeline-row">
                    <span className="pref-label">Target horizon</span>
                    <div className="timeline-pills">
                      {TIMELINE_OPTIONS.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          className={targetTimeline === t.id ? "is-selected" : ""}
                          onClick={() => setTargetTimeline(t.id)}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {stage === 4 && (
                <div key="stage-4" className="stage-content curve-fade-enter">
                  {quizActive && quiz ? (
                    <>
                      <h1>Calibrating your {primarySubject} level</h1>
                      <p className="stage-subtitle">
                        Answer candidly—or mark “Not sure yet” where a concept feels fuzzy.
                        Auto-Adapt uses this calibration from your first lesson.
                      </p>
                      <PlacementQuizStudio
                        quiz={quiz}
                        onSubmit={handleQuizSubmit}
                        onComplete={() => {
                          setQuizActive(false);
                          setSelectedSynthModule(0);
                          setStage(5);
                        }}
                        onDeferLater={() => void finalizeWithoutQuiz("pending_mandatory")}
                        canSkipFresh={quizReq.canSkip}
                        onSkipFresh={() => void finalizeWithoutQuiz("skipped_fresh")}
                        submitting={saving}
                      />
                    </>
                  ) : (
                    <>
                      <h1>
                        {quizReq.mandatory
                          ? `Quick calibration check for ${primarySubject}`
                          : "Verify now—or open your foundations path"}
                      </h1>
                      <p className="stage-subtitle">{quizReq.reason}</p>

                      <dl className="calibration-spec-list">
                        <div>
                          <dt>Scope</dt>
                          <dd>5 progressive checks spanning intuition through L5 nuance (~2 min)</dd>
                        </div>
                        <div>
                          <dt>Auto-Adapt seed</dt>
                          <dd>Skips material you already prove and highlights exact learning targets</dd>
                        </div>
                        <div>
                          <dt>Timing</dt>
                          <dd>
                            {quizReq.mandatory
                              ? "Start now, or preview Lesson 1 first and finish calibration before Module 2."
                              : "Optional when starting fresh—your L1 foundations track unlocks immediately."}
                          </dd>
                        </div>
                      </dl>

                      <div className="quiz-gate-cta-stack">
                        {quizReq.mandatory ? (
                          <>
                            <button
                              type="button"
                              className="onboarding-primary-btn"
                              disabled={quizLoading || saving}
                              onClick={() => void launchQuiz()}
                            >
                              {quizLoading
                                ? "Generating calibration checks…"
                                : "Start 2-minute calibration quiz →"}
                            </button>
                            <button
                              type="button"
                              className="onboarding-secondary-btn"
                              disabled={quizLoading || saving}
                              onClick={() => void finalizeWithoutQuiz("pending_mandatory")}
                            >
                              {synthesizing
                                ? "Building provisional path…"
                                : "Start quiz later (preview Lesson 1 first)"}
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              className="onboarding-primary-btn"
                              disabled={saving || quizLoading}
                              onClick={() => void finalizeWithoutQuiz("skipped_fresh")}
                            >
                              {synthesizing
                                ? "Building your foundations path…"
                                : "Skip quiz & build foundations path →"}
                            </button>
                            <button
                              type="button"
                              className="onboarding-secondary-btn"
                              disabled={saving || quizLoading}
                              onClick={() => void launchQuiz()}
                            >
                              {quizLoading
                                ? "Generating optional check…"
                                : "Try a 5-question check anyway"}
                            </button>
                          </>
                        )}
                      </div>
                    </>
                  )}
                </div>
              )}

              {error && (
                <p className="onboarding-inline-error" role="alert">
                  {error}
                </p>
              )}

              {stage < 4 && (
                <footer className="onboarding-stage-footer">
                  <button
                    type="button"
                    className="onboarding-ghost-btn"
                    disabled={stage === 0}
                    onClick={() => goStage(stage - 1)}
                  >
                    ← Back
                  </button>

                  <button
                    type="button"
                    className="onboarding-primary-btn"
                    onClick={() => goStage(stage + 1)}
                  >
                    {stage === 3 ? "Continue to Calibration →" : "Continue →"}
                  </button>
                </footer>
              )}

              {stage === 4 && !quizActive && (
                <footer className="onboarding-stage-footer">
                  <button
                    type="button"
                    className="onboarding-ghost-btn"
                    disabled={saving || quizLoading}
                    onClick={() => goStage(3)}
                  >
                    ← Back
                  </button>
                </footer>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}

export default IntelligentOnboarding;
