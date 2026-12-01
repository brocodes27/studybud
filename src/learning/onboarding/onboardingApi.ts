import { lessonRequest } from "../lessons/api";
import {
  analyzePromptAndAdapt,
  applyManualAutoAdaptUpdate,
  applyQuizToAutoAdapt,
  defaultAutoAdaptProfile,
  parseAutoAdaptProfile,
  normalizeSubjectKey,
  recordLessonCheckAnswers,
  seedAutoAdaptFromOnboarding,
  type AdaptationEvent,
  type AutoAdaptProfile,
  type MasteryTier,
} from "../../../supabase/functions/_shared/auto-adapt";
import {
  buildFallbackLearningPath,
  buildFallbackPlacementQuiz,
  evaluatePlacementQuiz,
  parseOnboardingProfile,
  recalibrateLearningPathWithQuiz,
  updatePathLessonState,
  type IntelligentOnboardingProfile,
  type LearningPathDocument,
  type LessonNodeStatus,
  type PlacementQuiz,
  type QuizAnswerInput,
  type QuizEvaluationResult,
} from "../../../supabase/functions/_shared/learner-onboarding";

export interface LearnerWorkspaceState {
  storageReady: boolean;
  profile: IntelligentOnboardingProfile | null;
  autoAdapt: AutoAdaptProfile;
  paths: LearningPathDocument[];
}

const STORAGE_PREFIX = "curve.intelligent-onboarding.v1:";

function storageKey(userId?: string | null): string {
  return `${STORAGE_PREFIX}${userId || "guest"}`;
}

export function readLocalLearnerState(userId?: string | null): LearnerWorkspaceState {
  try {
    const raw = localStorage.getItem(storageKey(userId));
    if (!raw) {
      return {
        storageReady: false,
        profile: null,
        autoAdapt: defaultAutoAdaptProfile(),
        paths: [],
      };
    }
    const parsed = JSON.parse(raw) as Partial<LearnerWorkspaceState>;
    const profile = parsed.profile ? parseOnboardingProfile(parsed.profile) : null;
    const autoAdapt = parsed.autoAdapt
      ? parseAutoAdaptProfile(parsed.autoAdapt)
      : defaultAutoAdaptProfile();
    const paths = Array.isArray(parsed.paths) ? parsed.paths : [];
    return {
      storageReady: Boolean(parsed.storageReady),
      profile,
      autoAdapt,
      paths,
    };
  } catch {
    return {
      storageReady: false,
      profile: null,
      autoAdapt: defaultAutoAdaptProfile(),
      paths: [],
    };
  }
}

export function writeLocalLearnerState(
  userId: string | null | undefined,
  state: LearnerWorkspaceState,
): void {
  try {
    localStorage.setItem(storageKey(userId), JSON.stringify(state));
  } catch {
    /* Storage quota or privacy mode can block local persistence. */
  }
}

function clearGuestState(): void {
  try {
    localStorage.removeItem(storageKey(null));
  } catch {
    /* Ignore storage errors. */
  }
}

function mergePathList(
  existing: LearningPathDocument[],
  incoming: LearningPathDocument,
): LearningPathDocument[] {
  const withoutSame = existing.filter((p) => p.id !== incoming.id && p.subject !== incoming.subject);
  return [incoming, ...withoutSame].slice(0, 12);
}

export async function loadLearnerState(
  userId?: string | null,
): Promise<LearnerWorkspaceState> {
  const local = readLocalLearnerState(userId);
  if (!userId) return local;

  try {
    const remote = await lessonRequest("onboarding_state");
    const remoteProfile = remote.profile ? parseOnboardingProfile(remote.profile) : null;
    const remotePaths = Array.isArray(remote.paths) ? (remote.paths as LearningPathDocument[]) : [];
    const remoteAdapt = remote.autoAdapt
      ? parseAutoAdaptProfile(remote.autoAdapt)
      : defaultAutoAdaptProfile();

    // Sync guest onboarding into a newly authenticated account if the server is empty.
    const guest = readLocalLearnerState(null);
    if (!remoteProfile && !local.profile && guest.profile?.completed) {
      const synced = await saveOnboardingAndBuildPath(
        userId,
        guest.profile,
        guest.paths[0]?.id,
      );
      if (synced.profile && guest.profile.quizResult) {
        synced.profile.quizResult = guest.profile.quizResult;
      }
      clearGuestState();
      return synced;
    }

    if (remote.storageReady && (remoteProfile || remotePaths.length)) {
      const next: LearnerWorkspaceState = {
        storageReady: true,
        profile: remoteProfile,
        autoAdapt: remoteAdapt,
        paths: remotePaths,
      };
      writeLocalLearnerState(userId, next);
      return next;
    }

    // If remote tables are not yet populated, keep any local state and sync once ready.
    if (remote.storageReady && local.profile?.completed) {
      return await saveOnboardingAndBuildPath(userId, local.profile, local.paths[0]?.id);
    }

    return {
      storageReady: Boolean(remote.storageReady),
      profile: remoteProfile ?? local.profile,
      autoAdapt:
        Object.keys(remoteAdapt.subjects).length > 0 ? remoteAdapt : local.autoAdapt,
      paths: remotePaths.length ? remotePaths : local.paths,
    };
  } catch {
    return local;
  }
}

export async function requestPlacementQuiz(
  userId: string | null | undefined,
  profile: IntelligentOnboardingProfile,
): Promise<PlacementQuiz> {
  if (userId) {
    try {
      const data = await lessonRequest("generate_quiz", { profile });
      if (data?.quiz?.questions?.length) return data.quiz as PlacementQuiz;
    } catch {
      /* Deterministic domain-calibrated fallback guarantees instant readiness. */
    }
  }
  return buildFallbackPlacementQuiz(profile);
}

export async function saveOnboardingAndBuildPath(
  userId: string | null | undefined,
  rawProfile: IntelligentOnboardingProfile,
  existingPathId?: string,
): Promise<LearnerWorkspaceState> {
  const local = readLocalLearnerState(userId);
  if (userId) {
    try {
      const data = await lessonRequest("save_onboarding", {
        profile: rawProfile,
        ...(existingPathId ? { pathId: existingPathId } : {}),
      });
      if (data?.profile && data?.path) {
        const next: LearnerWorkspaceState = {
          storageReady: Boolean(data.storageReady),
          profile: data.profile as IntelligentOnboardingProfile,
          autoAdapt: parseAutoAdaptProfile(data.autoAdapt),
          paths: mergePathList(local.paths, data.path as LearningPathDocument),
        };
        writeLocalLearnerState(userId, next);
        return next;
      }
    } catch {
      /* Fall through to deterministic local build so onboarding never stalls. */
    }
  }

  const autoAdapt = seedAutoAdaptFromOnboarding(
    {
      primarySubject: rawProfile.primarySubject,
      skills: rawProfile.skills,
      interests: rawProfile.interests,
      proficiency: rawProfile.proficiency,
      desiredOutcome: rawProfile.desiredOutcome,
      preferredModalities: rawProfile.preferredModalities,
      explanationOrder: rawProfile.explanationOrder,
      feedbackTone: rawProfile.feedbackTone,
      dailyMinutes: rawProfile.dailyMinutes,
    },
    local.autoAdapt,
  );
  const path = buildFallbackLearningPath(rawProfile, existingPathId);
  const next: LearnerWorkspaceState = {
    storageReady: local.storageReady,
    profile: rawProfile,
    autoAdapt,
    paths: mergePathList(local.paths, path),
  };
  writeLocalLearnerState(userId, next);
  return next;
}

export async function submitPlacementQuiz(
  userId: string | null | undefined,
  params: {
    profile: IntelligentOnboardingProfile;
    quiz: PlacementQuiz;
    answers: QuizAnswerInput[];
    pathId?: string;
    secondaryPlacement?: boolean;
  },
): Promise<{
  state: LearnerWorkspaceState;
  quizResult: QuizEvaluationResult;
  path: LearningPathDocument;
  adaptationEvent: AdaptationEvent | null;
}> {
  const local = readLocalLearnerState(userId);
  if (userId) {
    try {
      const data = await lessonRequest("submit_quiz", params);
      if (data?.profile && data?.quizResult && data?.path) {
        const next: LearnerWorkspaceState = {
          storageReady: Boolean(data.storageReady),
          profile: data.profile as IntelligentOnboardingProfile,
          autoAdapt: parseAutoAdaptProfile(data.autoAdapt),
          paths: mergePathList(local.paths, data.path as LearningPathDocument),
        };
        writeLocalLearnerState(userId, next);
        return {
          state: next,
          quizResult: data.quizResult as QuizEvaluationResult,
          path: data.path as LearningPathDocument,
          adaptationEvent: (data.adaptationEvent as AdaptationEvent) || null,
        };
      }
    } catch (error) {
      if (params.secondaryPlacement && local.storageReady) throw error;
      /* Local evaluation is available for guest and local-only profiles. */
    }
  }

  const quizResult = evaluatePlacementQuiz(params.quiz, params.answers);
  const updatedProfile: IntelligentOnboardingProfile = {
    ...params.profile,
    quizStatus: "completed",
    quizResult,
    updatedAt: quizResult.completedAt,
  };
  const scoped = local.profile && (params.secondaryPlacement || params.pathId)
    && normalizeSubjectKey(local.profile.primarySubject) !== quizResult.subject;
  const seeded = scoped ? local.autoAdapt : seedAutoAdaptFromOnboarding(updatedProfile, local.autoAdapt);
  const { profile: autoAdapt, event: adaptationEvent } = applyQuizToAutoAdapt(seeded, {
    subject: params.profile.primarySubject,
    scorePct: quizResult.scorePct,
    calibratedTier: quizResult.calibratedTier,
    questionCount: quizResult.questionCount,
    correctCount: quizResult.correctCount,
  });

  const existingPath =
    local.paths.find((p) => p.id === params.pathId && p.subject === quizResult.subject) ||
    local.paths.find((p) => p.subject === quizResult.subject);
  const path = {
    ...(existingPath
      ? recalibrateLearningPathWithQuiz(existingPath, quizResult)
      : buildFallbackLearningPath(updatedProfile)),
    placementCompletedAt: quizResult.completedAt,
  };

  const next: LearnerWorkspaceState = {
    storageReady: local.storageReady,
    profile: scoped ? local.profile : updatedProfile,
    autoAdapt,
    paths: mergePathList(local.paths, path),
  };
  writeLocalLearnerState(userId, next);
  return { state: next, quizResult, path, adaptationEvent };
}

export async function createAdditionalPath(
  userId: string | null | undefined,
  subject: string,
  desiredOutcome?: string,
): Promise<LearnerWorkspaceState> {
  const local = readLocalLearnerState(userId);
  if (userId) {
    try {
      const data = await lessonRequest("generate_path", { subject, desiredOutcome });
      if (data?.path) {
        const next: LearnerWorkspaceState = {
          ...local,
          storageReady: Boolean(data.storageReady),
          paths: mergePathList(local.paths, data.path as LearningPathDocument),
        };
        writeLocalLearnerState(userId, next);
        return next;
      }
    } catch {
      /* Fallback path below */
    }
  }
  const baseProfile =
    local.profile ||
    parseOnboardingProfile({
      primarySubject: subject,
      skills: [subject],
      desiredOutcome: desiredOutcome || `Master ${subject}`,
    })!;
  const scoped: IntelligentOnboardingProfile = {
    ...baseProfile,
    primarySubject: subject,
    skills: [subject, ...baseProfile.skills.filter((s) => s.toLowerCase() !== subject.toLowerCase())].slice(0, 6),
    desiredOutcome: desiredOutcome || `Build mastery in ${subject}`,
    quizStatus: baseProfile.proficiency === "fresh" ? "skipped_fresh" : "completed",
    quizResult: undefined,
  };
  const path = buildFallbackLearningPath(scoped);
  const next: LearnerWorkspaceState = {
    ...local,
    paths: mergePathList(local.paths, path),
  };
  writeLocalLearnerState(userId, next);
  return next;
}

export async function markPathLessonProgress(
  userId: string | null | undefined,
  params: {
    pathId: string;
    lessonId: string;
    status?: LessonNodeStatus;
    linkedChatId?: string;
    linkedRevisionId?: string;
  },
): Promise<LearnerWorkspaceState> {
  const local = readLocalLearnerState(userId);
  const target = local.paths.find((p) => p.id === params.pathId);
  const optimisticPath = target
    ? updatePathLessonState(target, params.lessonId, {
        status: params.status,
        linkedChatId: params.linkedChatId,
        linkedRevisionId: params.linkedRevisionId,
      })
    : null;

  if (optimisticPath) {
    const optimistic: LearnerWorkspaceState = {
      ...local,
      paths: local.paths.map((p) => (p.id === params.pathId ? optimisticPath : p)),
    };
    writeLocalLearnerState(userId, optimistic);
  }

  if (userId) {
    try {
      const data = await lessonRequest("update_path_lesson", params);
      if (data?.path) {
        const synced: LearnerWorkspaceState = {
          ...local,
          autoAdapt: data.autoAdapt ? parseAutoAdaptProfile(data.autoAdapt) : local.autoAdapt,
          paths: local.paths.map((p) =>
            p.id === params.pathId ? (data.path as LearningPathDocument) : p,
          ),
        };
        writeLocalLearnerState(userId, synced);
        return synced;
      }
    } catch {
      /* Keep optimistic local state if remote table is absent. */
    }
  }
  return readLocalLearnerState(userId);
}

export async function updateAutoAdaptSettings(
  userId: string | null | undefined,
  update: {
    enabled?: boolean;
    subject?: string;
    overrideTier?: MasteryTier;
    reset?: boolean;
  },
): Promise<LearnerWorkspaceState> {
  const local = readLocalLearnerState(userId);
  if (userId) {
    try {
      const data = await lessonRequest("update_auto_adapt", update);
      if (data?.autoAdapt) {
        const next: LearnerWorkspaceState = {
          ...local,
          storageReady: Boolean(data.storageReady),
          autoAdapt: parseAutoAdaptProfile(data.autoAdapt),
        };
        writeLocalLearnerState(userId, next);
        return next;
      }
    } catch {
      /* Fall back to local update. */
    }
  }
  const nextAutoAdapt = applyManualAutoAdaptUpdate(local.autoAdapt, update);
  const next: LearnerWorkspaceState = { ...local, autoAdapt: nextAutoAdapt };
  writeLocalLearnerState(userId, next);
  return next;
}

export function recordLocalProgressAdaptation(
  userId: string | null | undefined,
  params: {
    subject: string;
    subjectLabel?: string;
    lessonDifficulty?: MasteryTier;
    previousAnswers: Record<string, number>;
    nextAnswers: Record<string, number>;
    beats: { id: string; question?: { answer: number } }[];
  },
): { state: LearnerWorkspaceState; event: AdaptationEvent | null } {
  const local = readLocalLearnerState(userId);
  const res = recordLessonCheckAnswers(local.autoAdapt, params);
  if (JSON.stringify(res.profile) === JSON.stringify(local.autoAdapt)) {
    return { state: local, event: null };
  }
  const next: LearnerWorkspaceState = { ...local, autoAdapt: res.profile };
  writeLocalLearnerState(userId, next);
  return { state: next, event: res.event };
}

export function recordLocalPromptAdaptation(
  userId: string | null | undefined,
  params: {
    subject: string;
    subjectLabel?: string;
    prompt: string;
    isRevision?: boolean;
    exploredControls?: boolean;
  },
): { state: LearnerWorkspaceState; event: AdaptationEvent | null } {
  const local = readLocalLearnerState(userId);
  const res = analyzePromptAndAdapt(local.autoAdapt, params);
  if (!res.event) return { state: local, event: null };
  const next: LearnerWorkspaceState = { ...local, autoAdapt: res.profile };
  writeLocalLearnerState(userId, next);
  return { state: next, event: res.event };
}
