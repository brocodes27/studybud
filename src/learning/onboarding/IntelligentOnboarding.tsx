import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Clock,
  Compass,
  Cpu,
  Globe2,
  Layers,
  Loader2,
  Moon,
  Music2,
  Orbit,
  Palette,
  Plus,
  Sigma,
  Sparkles,
  Star,
  Sun,
  Target,
  TrendingUp,
  Zap,
} from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { CurveBrandMark } from "../../components/CurveBrandMark";
import { TIER_METADATA, type MasteryTier, type ProficiencyStage } from "../../../supabase/functions/_shared/auto-adapt";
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
import { OnboardingConstellation } from "./OnboardingConstellation";
import { PlacementQuizStudio } from "./PlacementQuizStudio";
import {
  loadLearnerState,
  requestPlacementQuiz,
  saveOnboardingAndBuildPath,
  submitPlacementQuiz,
} from "./onboardingApi";
import "./intelligent-onboarding.css";

const DOMAIN_ICONS: Record<string, JSX.Element> = {
  "computer-science": <Cpu size={18} />,
  mathematics: <Sigma size={18} />,
  physics: <Orbit size={18} />,
  music: <Music2 size={18} />,
  electronics: <Zap size={18} />,
  languages: <Globe2 size={18} />,
  "visual-design": <Palette size={18} />,
  "data-economics": <TrendingUp size={18} />,
};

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

export const PENDING_PATH_LAUNCH_KEY = "curve.pendingPathLessonLaunch.v1";

export function IntelligentOnboarding() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const startInQuiz = params.get("step") === "quiz";

  const [lightTheme, setLightTheme] = useState(false);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [stage, setStage] = useState(0); // 0..4 wizard stages, 5 synthesis reveal
  const [direction, setDirection] = useState(1);

  // Stage 0: Skills & Subjects
  const [skills, setSkills] = useState<string[]>(["Computer Science & AI"]);
  const [primarySubject, setPrimarySubject] = useState("Computer Science & AI");
  const [customSkill, setCustomSkill] = useState("");

  // Stage 1: Interests & Learning Preferences
  const [interests, setInterests] = useState<string[]>(["Video Games", "Everyday Machines"]);
  const [customInterest, setCustomInterest] = useState("");
  const [preferredModalities, setPreferredModalities] = useState<LearningModality[]>([
    "simulation",
    "code-lab",
  ]);
  const [explanationOrder, setExplanationOrder] = useState<ExplanationOrder>("intuition");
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

  // Stage 4: Placement Quiz & Synthesis
  const [quizActive, setQuizActive] = useState(false);
  const [quizLoading, setQuizLoading] = useState(false);
  const [quiz, setQuiz] = useState<PlacementQuiz | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [synthesizing, setSynthesizing] = useState(false);
  const [builtPath, setBuiltPath] = useState<LearningPathDocument | null>(null);
  const [builtTier, setBuiltTier] = useState<MasteryTier>(2);
  const [existingPathId, setExistingPathId] = useState<string | undefined>(undefined);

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

  const activeDomainSpec = useMemo(() => {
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
      ) || CURATED_SKILL_DOMAINS[0]
    );
  }, [primarySubject]);

  const quizReq = resolveQuizRequirement(proficiency);

  const understandingPct = useMemo(() => {
    let score = 15;
    if (skills.length) score += 17;
    if (interests.length && preferredModalities.length) score += 18;
    if (stage >= 2) score += 15;
    if (existingKnowledge.length || existingNotes.trim()) score += 5;
    if (stage >= 3 && desiredOutcome.trim().length > 6) score += 15;
    if (stage >= 4) score += 8;
    if (stage >= 5 || builtPath) score = 100;
    return Math.min(100, score);
  }, [
    skills.length,
    interests.length,
    preferredModalities.length,
    stage,
    existingKnowledge.length,
    existingNotes,
    desiredOutcome,
    builtPath,
  ]);

  function buildDraftProfile(quizStatus: IntelligentOnboardingProfile["quizStatus"]): IntelligentOnboardingProfile {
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
      desiredOutcome: desiredOutcome.trim() || `Build lasting mastery in ${primarySubject}`,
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
        return prev.length > 1 ? prev.filter((i) => i.toLowerCase() !== label.toLowerCase()) : prev;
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
    setDirection(next >= stage ? 1 : -1);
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
      setError(e instanceof Error ? e.message : "Could not prepare calibration quiz.");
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
      setDirection(1);
      setStage(5);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not generate your learning path.");
    } finally {
      setSaving(false);
      setSynthesizing(false);
    }
  }

  async function handleQuizSubmit(answers: QuizAnswerInput[]): Promise<QuizEvaluationResult> {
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
      /* Fallback to /paths if sessionStorage is blocked. */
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

  return (
    <MotionConfig reducedMotion="user">
      <div className={`onboarding-shell ${lightTheme ? "reference-light" : ""}`}>
        <div className="onboarding-ambient" aria-hidden="true">
          <div className="ambient-glow-mint" />
          <div className="ambient-glow-ochre" />
        </div>

        <header className="onboarding-topbar">
          <Link to="/" className="onboarding-brand">
            <CurveBrandMark className="lesson-brand-mark" size={28} />
            <span>curve</span>
            <small>intelligent setup</small>
          </Link>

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
              Back to workspace
            </Link>
          </div>
        </header>

        <main className="onboarding-main">
          {loadingInitial ? (
            <div className="onboarding-loading" role="status">
              <Loader2 size={24} className="spin" />
              <span>Preparing your personal observatory…</span>
            </div>
          ) : (
            <>
              <OnboardingConstellation
                stage={stage}
                understandingPct={understandingPct}
                primarySubject={primarySubject}
                tierLabel={
                  stage === 5
                    ? TIER_METADATA[builtTier].shortLabel
                    : PROFICIENCY_LEVELS.find((p) => p.id === proficiency)?.label
                }
              />

              <section className="onboarding-stage-card" aria-live="polite">
                <AnimatePresence mode="wait" custom={direction}>
                  {stage === 0 && (
                    <motion.div
                      key="stage-0"
                      initial={{ opacity: 0, x: direction * 24 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -direction * 24 }}
                      transition={{ duration: 0.28, ease: "easeOut" }}
                      className="stage-content"
                    >
                      <span className="stage-kicker">01 · SKILLS & SUBJECTS</span>
                      <h1>What do you want to master?</h1>
                      <p className="stage-subtitle">
                        Pick up to 6 subjects or type any specific skill. Click the star on your
                        top priority so Curve designs your first path around it.
                      </p>

                      <div className="domain-grid">
                        {CURATED_SKILL_DOMAINS.map((domain, idx) => {
                          const selected = skills.some(
                            (s) => s.toLowerCase() === domain.label.toLowerCase(),
                          );
                          const isPrimary =
                            primarySubject.toLowerCase() === domain.label.toLowerCase();
                          return (
                            <motion.div
                              key={domain.id}
                              initial={{ opacity: 0, y: 10 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{ delay: idx * 0.03, duration: 0.25 }}
                              className={`domain-card ${selected ? "is-selected" : ""} ${isPrimary ? "is-primary" : ""}`}
                            >
                              <button
                                type="button"
                                className="domain-card-body"
                                onClick={() => {
                                  toggleSkill(domain.label);
                                  if (!selected) setPrimarySubject(domain.label);
                                }}
                              >
                                <div className="domain-icon">
                                  {DOMAIN_ICONS[domain.id] || <BookOpen size={18} />}
                                </div>
                                <div className="domain-text">
                                  <strong>{domain.label}</strong>
                                  <span>{domain.tagline}</span>
                                </div>
                              </button>
                              {selected && (
                                <button
                                  type="button"
                                  className={`primary-star-btn ${isPrimary ? "is-lit" : ""}`}
                                  title={
                                    isPrimary ? "Primary focus" : "Set as primary focus"
                                  }
                                  onClick={() => setPrimarySubject(domain.label)}
                                >
                                  <Star size={13} fill={isPrimary ? "currentColor" : "none"} />
                                  <span>{isPrimary ? "Primary" : "Set primary"}</span>
                                </button>
                              )}
                            </motion.div>
                          );
                        })}
                      </div>

                      <form className="inline-chip-form" onSubmit={addCustomSkill}>
                        <input
                          type="text"
                          value={customSkill}
                          maxLength={80}
                          onChange={(e) => setCustomSkill(e.target.value)}
                          placeholder="Add any custom topic (e.g., Rust ownership, Jazz harmony, Organic synthesis)…"
                          aria-label="Custom skill or subject"
                        />
                        <button type="submit" disabled={!customSkill.trim()}>
                          <Plus size={15} /> Add & prioritize
                        </button>
                      </form>

                      {skills.length > 0 && (
                        <div className="selected-skills-tray">
                          {skills.map((s) => {
                            const isPrimary = s.toLowerCase() === primarySubject.toLowerCase();
                            return (
                              <span
                                key={s}
                                className={`skill-chip ${isPrimary ? "is-primary" : ""}`}
                              >
                                <button
                                  type="button"
                                  className="skill-chip-star"
                                  onClick={() => setPrimarySubject(s)}
                                  title="Set as primary path"
                                >
                                  <Star size={12} fill={isPrimary ? "currentColor" : "none"} />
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
                    </motion.div>
                  )}

                  {stage === 1 && (
                    <motion.div
                      key="stage-1"
                      initial={{ opacity: 0, x: direction * 24 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -direction * 24 }}
                      transition={{ duration: 0.28, ease: "easeOut" }}
                      className="stage-content"
                    >
                      <span className="stage-kicker">02 · INTERESTS & LEARNING RHYTHM</span>
                      <h1>How does your mind click fastest?</h1>
                      <p className="stage-subtitle">
                        Curve weaves your real-world interests into analogies and pairs every lesson
                        with interactive labs that fit the way you think.
                      </p>

                      <div className="preference-section">
                        <label className="pref-label">
                          Worlds you enjoy (used for intuitive analogies)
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
                            placeholder="Add another interest (e.g., Cooking, Astronomy, Formula 1)…"
                            aria-label="Custom interest"
                          />
                          <button type="submit" disabled={!customInterest.trim()}>
                            <Plus size={14} /> Add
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
                                className={`modality-card ${active ? "is-selected" : ""}`}
                                onClick={() => toggleModality(mod.id)}
                              >
                                <span className="modality-check">
                                  {active && <Check size={12} />}
                                </span>
                                <div>
                                  <strong>{mod.label}</strong>
                                  <small>{mod.detail}</small>
                                </div>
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
                          <label className="pref-label">Feedback tone & daily pace</label>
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

                          <div className="minutes-row" role="group" aria-label="Daily study minutes">
                            <Clock size={14} />
                            <span>Daily session:</span>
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
                    </motion.div>
                  )}

                  {stage === 2 && (
                    <motion.div
                      key="stage-2"
                      initial={{ opacity: 0, x: direction * 24 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -direction * 24 }}
                      transition={{ duration: 0.28, ease: "easeOut" }}
                      className="stage-content"
                    >
                      <span className="stage-kicker">03 · CURRENT PROFICIENCY & EXISTING KNOWLEDGE</span>
                      <h1>Where are you starting in {primarySubject}?</h1>
                      <p className="stage-subtitle">
                        Honest calibration ensures Curve never bores you with basics you already
                        know—or skips foundations you still need.
                      </p>

                      <div className="proficiency-grid">
                        {PROFICIENCY_LEVELS.map((lvl) => {
                          const selected = proficiency === lvl.id;
                          return (
                            <motion.button
                              key={lvl.id}
                              type="button"
                              whileTap={{ scale: 0.99 }}
                              className={`proficiency-card ${selected ? "is-selected" : ""}`}
                              onClick={() => setProficiency(lvl.id)}
                            >
                              <div className="prof-card-top">
                                <strong>{lvl.label}</strong>
                                <span
                                  className={`prof-badge ${lvl.id === "fresh" ? "is-optional" : "is-mandatory"}`}
                                >
                                  {lvl.badge}
                                </span>
                              </div>
                              <p>{lvl.detail}</p>
                              <small className="prof-quiz-rule">{lvl.quizRule}</small>
                            </motion.button>
                          );
                        })}
                      </div>

                      {proficiency !== "fresh" && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: "auto" }}
                          className="existing-knowledge-box"
                        >
                          <label className="pref-label">
                            Concepts you already feel comfortable with in {primarySubject}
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
                                  {active && <Check size={12} />} {c}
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
                                  <Check size={12} /> {c}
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
                              <Plus size={14} /> Add
                            </button>
                          </form>
                          <textarea
                            rows={2}
                            maxLength={500}
                            value={existingNotes}
                            onChange={(e) => setExistingNotes(e.target.value)}
                            placeholder="Optional context: courses taken, projects built, or specific gaps you've noticed…"
                            aria-label="Additional background context"
                            className="onboarding-textarea"
                          />
                        </motion.div>
                      )}
                    </motion.div>
                  )}

                  {stage === 3 && (
                    <motion.div
                      key="stage-3"
                      initial={{ opacity: 0, x: direction * 24 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -direction * 24 }}
                      transition={{ duration: 0.28, ease: "easeOut" }}
                      className="stage-content"
                    >
                      <span className="stage-kicker">04 · LEARNING OBJECTIVES & OUTCOMES</span>
                      <h1>What does success look like?</h1>
                      <p className="stage-subtitle">
                        Tell Curve your real objective so every module, simulation, and capstone
                        lesson pulls toward a tangible outcome.
                      </p>

                      <div className="objective-grid">
                        {OBJECTIVE_TYPES.map((obj) => {
                          const active = objectiveType === obj.id;
                          return (
                            <button
                              key={obj.id}
                              type="button"
                              className={`objective-card ${active ? "is-selected" : ""}`}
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
                        <span className="pref-label">Quick outcome templates</span>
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
                    </motion.div>
                  )}

                  {stage === 4 && (
                    <motion.div
                      key="stage-4"
                      initial={{ opacity: 0, x: direction * 24 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -direction * 24 }}
                      transition={{ duration: 0.28, ease: "easeOut" }}
                      className="stage-content"
                    >
                      <span className="stage-kicker">05 · KNOWLEDGE CALIBRATION QUIZ</span>
                      {quizActive && quiz ? (
                        <>
                          <h1>Calibrating your {primarySubject} level</h1>
                          <p className="stage-subtitle">
                            Answer honestly—or mark “Not sure yet” on any unfamiliar concept. Auto-Adapt
                            uses this baseline immediately.
                          </p>
                          <PlacementQuizStudio
                            quiz={quiz}
                            onSubmit={handleQuizSubmit}
                            onComplete={() => {
                              setQuizActive(false);
                              setDirection(1);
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
                              ? `Quick knowledge check for ${primarySubject}`
                              : "Ready to verify—or skip straight in"}
                          </h1>
                          <p className="stage-subtitle">{quizReq.reason}</p>

                          <div className="quiz-gate-panel">
                            <div className="quiz-gate-details">
                              <div className="gate-metric">
                                <Target size={18} />
                                <div>
                                  <strong>5 progressive checks</strong>
                                  <span>Spans L1 intuition through L5 edge cases (~2 minutes)</span>
                                </div>
                              </div>
                              <div className="gate-metric">
                                <Sparkles size={18} />
                                <div>
                                  <strong>Auto-Adapt seeding</strong>
                                  <span>
                                    Skips mastered material and highlights exact blind spots
                                  </span>
                                </div>
                              </div>
                              <div className="gate-metric">
                                <Layers size={18} />
                                <div>
                                  <strong>
                                    {quizReq.mandatory
                                      ? "Start now or defer once"
                                      : "Completely optional"}
                                  </strong>
                                  <span>
                                    {quizReq.mandatory
                                      ? "Deferring unlocks Lesson 1 immediately and prompts calibration before Unit 2."
                                      : "Starting fresh unlocks your full foundations path right away."}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="quiz-gate-cta-stack">
                              {quizReq.mandatory ? (
                                <>
                                  <button
                                    type="button"
                                    className="onboarding-primary-btn"
                                    disabled={quizLoading || saving}
                                    onClick={() => void launchQuiz()}
                                  >
                                    {quizLoading ? (
                                      <>
                                        <Loader2 size={16} className="spin" /> Generating tailored checks…
                                      </>
                                    ) : (
                                      <>
                                        Start 2-minute calibration quiz <ArrowRight size={16} />
                                      </>
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    className="onboarding-secondary-btn"
                                    disabled={quizLoading || saving}
                                    onClick={() => void finalizeWithoutQuiz("pending_mandatory")}
                                  >
                                    {synthesizing ? (
                                      <>
                                        <Loader2 size={16} className="spin" /> Building provisional path…
                                      </>
                                    ) : (
                                      "Start quiz later (preview Lesson 1 first)"
                                    )}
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
                                    {synthesizing ? (
                                      <>
                                        <Loader2 size={16} className="spin" /> Building your foundations path…
                                      </>
                                    ) : (
                                      <>
                                        Skip quiz & build my foundations path{" "}
                                        <ArrowRight size={16} />
                                      </>
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    className="onboarding-secondary-btn"
                                    disabled={saving || quizLoading}
                                    onClick={() => void launchQuiz()}
                                  >
                                    {quizLoading ? (
                                      <>
                                        <Loader2 size={16} className="spin" /> Generating optional check…
                                      </>
                                    ) : (
                                      "Try a 5-question check anyway"
                                    )}
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        </>
                      )}
                    </motion.div>
                  )}

                  {stage === 5 && builtPath && (
                    <motion.div
                      key="stage-5"
                      initial={{ opacity: 0, scale: 0.98 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ duration: 0.36, ease: "easeOut" }}
                      className="stage-content synthesis-reveal"
                    >
                      <span className="stage-kicker">
                        <Compass size={13} /> YOUR PERSONALIZED PATH IS READY
                      </span>
                      <h1>{builtPath.title}</h1>
                      <p className="stage-subtitle">{builtPath.summary}</p>

                      <div className="synthesis-badges">
                        <span className="synth-badge is-mint">
                          Auto-Adapt Active · {TIER_METADATA[builtTier].shortLabel}
                        </span>
                        <span className="synth-badge">
                          {builtPath.modules.length} modules ·{" "}
                          {builtPath.modules.reduce((n, m) => n + m.lessons.length, 0)} structured
                          lessons
                        </span>
                        {builtPath.status === "provisional" && (
                          <span className="synth-badge is-warn">
                            Provisional · Calibration quiz pending before Lesson 2
                          </span>
                        )}
                      </div>

                      <div className="synthesis-modules-grid">
                        {builtPath.modules.map((mod, mIdx) => (
                          <motion.div
                            key={mod.id}
                            initial={{ opacity: 0, y: 14 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: 0.08 * mIdx, duration: 0.3 }}
                            className="synth-module-card"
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
                          </motion.div>
                        ))}
                      </div>

                      <div className="synthesis-actions">
                        <button
                          type="button"
                          className="onboarding-primary-btn"
                          onClick={launchFirstLesson}
                        >
                          Launch Lesson 1 now <ArrowRight size={16} />
                        </button>
                        <button
                          type="button"
                          className="onboarding-secondary-btn"
                          onClick={() => navigate("/paths")}
                        >
                          Explore full learning path
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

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
                      <ArrowLeft size={15} /> Back
                    </button>

                    <button
                      type="button"
                      className="onboarding-primary-btn"
                      onClick={() => goStage(stage + 1)}
                    >
                      {stage === 3 ? "Continue to Calibration" : "Continue"}{" "}
                      <ArrowRight size={16} />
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
                      <ArrowLeft size={15} /> Back
                    </button>
                  </footer>
                )}
              </section>
            </>
          )}
        </main>
      </div>
    </MotionConfig>
  );
}

export default IntelligentOnboarding;
