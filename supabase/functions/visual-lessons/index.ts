import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import {
  authorize,
  threadFor,
  checkpointFor,
} from "../_shared/workspace-auth.ts";
import { visualRuntime } from "../_shared/visual-runtime.ts";
import { getCors } from "../_shared/cors.ts";
import { parseConfig, parseLesson } from "../_shared/visual-lessons.ts";

import { parsePdfSource, pdfPassages } from "../_shared/pdf-source.ts";
import { callMetaJSON } from "../_shared/meta.ts";
import {
  analyzePromptAndAdapt,
  applyManualAutoAdaptUpdate,
  applyQuizToAutoAdapt,
  clampTier,
  defaultAutoAdaptProfile,
  inferSubjectFromPrompt,
  normalizeSubjectKey,
  parseAutoAdaptProfile,
  recordLessonCheckAnswers,
  seedAutoAdaptFromOnboarding,
  type AutoAdaptProfile,
  type PathLessonBrief,
} from "../_shared/auto-adapt.ts";
import {
  LEARNING_PATH_SYSTEM_GUIDE,
  PLACEMENT_QUIZ_SYSTEM_GUIDE,
  buildFallbackLearningPath,
  buildFallbackPlacementQuiz,
  evaluatePlacementQuiz,
  parseLearningPathDocument,
  parseOnboardingProfile,
  parsePlacementQuiz,
  recalibrateLearningPathWithQuiz,
  updatePathLessonState,
  type IntelligentOnboardingProfile,
  type LearningPathDocument,
  type LessonNodeStatus,
  type PlacementQuiz,
  type QuizAnswerInput,
} from "../_shared/learner-onboarding.ts";

function parsePathLessonBrief(raw: unknown): PathLessonBrief | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const r = raw as Record<string, unknown>;
  const lessonTitle = typeof r.lessonTitle === "string" ? r.lessonTitle.trim().slice(0, 140) : undefined;
  const lessonId = typeof r.lessonId === "string" ? r.lessonId.trim().slice(0, 80) : undefined;
  const pathId = typeof r.pathId === "string" && ID.test(r.pathId) ? r.pathId : undefined;
  const moduleTitle = typeof r.moduleTitle === "string" ? r.moduleTitle.trim().slice(0, 120) : undefined;
  const analogyHook = typeof r.analogyHook === "string" ? r.analogyHook.trim().slice(0, 120) : undefined;
  const objectives = Array.isArray(r.objectives)
    ? r.objectives
        .filter((o): o is string => typeof o === "string" && !!o.trim())
        .map((o) => o.trim().slice(0, 160))
        .slice(0, 5)
    : undefined;
  const difficultyTier =
    typeof r.difficultyTier === "number" && Number.isFinite(r.difficultyTier)
      ? clampTier(r.difficultyTier)
      : undefined;
  if (!lessonTitle && !lessonId && !pathId) return undefined;
  return {
    ...(pathId ? { pathId } : {}),
    ...(lessonId ? { lessonId } : {}),
    ...(moduleTitle ? { moduleTitle } : {}),
    ...(lessonTitle ? { lessonTitle } : {}),
    ...(analogyHook ? { analogyHook } : {}),
    ...(objectives?.length ? { objectives } : {}),
    ...(difficultyTier ? { difficultyTier } : {}),
  };
}

function isMissingSchemaError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  return (
    err.code === "42P01" ||
    err.code === "PGRST205" ||
    /does not exist|schema cache/i.test(err.message || "")
  );
}

async function loadLearnerStateFromDb(
  admin: any,
  userId: string,
): Promise<{
  storageReady: boolean;
  profile: IntelligentOnboardingProfile | null;
  quizDraft: PlacementQuiz | null;
  autoAdapt: AutoAdaptProfile;
  paths: LearningPathDocument[];
}> {
  const [profileRes, pathsRes] = await Promise.all([
    admin
      .from("curve_learner_profiles")
      .select("onboarding,quiz_draft,auto_adapt")
      .eq("user_id", userId)
      .maybeSingle(),
    admin
      .from("curve_learning_paths")
      .select("id,subject,title,status,target_tier,current_tier,document,created_at,updated_at")
      .eq("user_id", userId)
      .neq("status", "archived")
      .order("updated_at", { ascending: false })
      .limit(12),
  ]);

  if (isMissingSchemaError(profileRes.error) || isMissingSchemaError(pathsRes.error)) {
    return {
      storageReady: false,
      profile: null,
      quizDraft: null,
      autoAdapt: defaultAutoAdaptProfile(),
      paths: [],
    };
  }
  check(profileRes.error);
  check(pathsRes.error);

  const profile = profileRes.data?.onboarding
    ? parseOnboardingProfile(profileRes.data.onboarding)
    : null;
  const autoAdapt = profileRes.data?.auto_adapt
    ? parseAutoAdaptProfile(profileRes.data.auto_adapt)
    : defaultAutoAdaptProfile();
  const quizDraft =
    profileRes.data?.quiz_draft && profile
      ? parsePlacementQuiz(profileRes.data.quiz_draft, profile)
      : null;

  const paths: LearningPathDocument[] = (pathsRes.data || [])
    .filter((row: any) => row?.document && typeof row.document === "object")
    .map((row: any) => ({
      ...(row.document as LearningPathDocument),
      id: row.id,
      status: row.status,
      targetTier: clampTier(Number(row.target_tier ?? row.document.targetTier ?? 4)),
      currentTier: clampTier(Number(row.current_tier ?? row.document.currentTier ?? 1)),
      updatedAt: row.updated_at || row.document.updatedAt,
    }));

  return {
    storageReady: true,
    profile,
    quizDraft,
    autoAdapt,
    paths,
  };
}

async function resolveMetaApiKey(admin: Parameters<typeof visualRuntime>[0]): Promise<string | undefined> {
  try {
    if (typeof visualRuntime === "function") {
      const rt = await visualRuntime(admin, (name) => Deno.env.get(name));
      return rt?.voice?.metaKey || Deno.env.get("MUSE_API_KEY") || Deno.env.get("MODEL_API_KEY");
    }
  } catch {
    /* Fall back to deterministic quiz/path synthesis when Vault is unavailable. */
  }
  return Deno.env.get("MUSE_API_KEY") || Deno.env.get("MODEL_API_KEY");
}

async function generateTailoredPath(
  admin: Parameters<typeof visualRuntime>[0],
  profile: IntelligentOnboardingProfile,
  existingPathId?: string,
): Promise<LearningPathDocument> {
  const pathId = existingPathId || crypto.randomUUID();
  const metaKey = await resolveMetaApiKey(admin);
  if (metaKey && typeof callMetaJSON === "function") {
    try {
      const rawPath = await callMetaJSON<Record<string, unknown>>(
        [
          { role: "system", content: LEARNING_PATH_SYSTEM_GUIDE },
          {
            role: "user",
            content: JSON.stringify({
              primarySubject: profile.primarySubject,
              skills: profile.skills,
              interests: profile.interests,
              preferredModalities: profile.preferredModalities,
              explanationOrder: profile.explanationOrder,
              feedbackTone: profile.feedbackTone,
              dailyMinutes: profile.dailyMinutes,
              proficiency: profile.proficiency,
              existingKnowledge: profile.existingKnowledge,
              existingNotes: profile.existingNotes,
              objectiveType: profile.objectiveType,
              desiredOutcome: profile.desiredOutcome,
              targetTimeline: profile.targetTimeline,
              quizStatus: profile.quizStatus,
              quizResult: profile.quizResult
                ? {
                    scorePct: profile.quizResult.scorePct,
                    calibratedTier: profile.quizResult.calibratedTier,
                    strengths: profile.quizResult.strengths,
                    gaps: profile.quizResult.gaps,
                  }
                : null,
            }),
          },
        ],
        {
          apiKey: metaKey,
          maxOutputTokens: 3600,
          reasoningEffort: "low",
          retryInvalidJSON: true,
          signal: AbortSignal.timeout(22000),
        },
      );
      return parseLearningPathDocument(rawPath, profile, pathId);
    } catch {
      /* Deterministic path fallback guarantees instant onboarding completion. */
    }
  }
  return buildFallbackLearningPath(profile, pathId);
}

async function syncLegacyStudyPreferences(
  admin: any,
  userId: string,
  profile: IntelligentOnboardingProfile,
) {
  try {
    const goal =
      profile.objectiveType === "exam"
        ? "exam"
        : profile.objectiveType === "build" || profile.objectiveType === "career"
          ? "routine"
          : "understand";
    const courses = (profile.skills.length ? profile.skills : [profile.primarySubject]).slice(0, 12);
    const allowedMinutes = [10, 20, 30, 45];
    const daily_minutes = allowedMinutes.reduce((best, curr) =>
      Math.abs(curr - profile.dailyMinutes) < Math.abs(best - profile.dailyMinutes) ? curr : best,
    );
    await admin.from("curve_study_preferences").upsert({
      user_id: userId,
      goal,
      courses,
      daily_minutes,
      completed: true,
    });
  } catch {
    /* Legacy study preferences sync is best-effort. */
  }
}

const ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function id(value: unknown) {
  if (typeof value !== "string" || !ID.test(value))
    throw new Error("Invalid reference.");
  return value;
}
function text(value: unknown, max: number) {
  if (typeof value !== "string" || !value.trim() || value.length > max)
    throw new Error("Please provide a valid request.");
  return value.trim();
}
function check(error: unknown) {
  if (error)
    throw new Error("Could not save or load this lesson. Please retry.");
}
async function wakeWorker(admin: Parameters<typeof visualRuntime>[0]) {
  const { workerSecret: key } = await visualRuntime(admin, (name) =>
    Deno.env.get(name),
  );
  if (!key) return;
  const work = fetch(
    `${Deno.env.get("SUPABASE_URL")}/functions/v1/visual-lesson-worker`,
    {
      method: "POST",
      headers: {
        "x-visual-worker-secret": key,
        "Content-Type": "application/json",
      },
      body: "{}",
      signal: AbortSignal.timeout(60000),
    },
  )
    .then((r) => {
      if (!r.ok)
        console.warn("Lesson worker dispatch deferred to scheduled recovery.");
    })
    .catch(() => undefined);
  EdgeRuntime.waitUntil(work);
}

serve(async (req) => {
  const cors = getCors(req);
  const headers = {
    ...cors.headers,
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
  };
  const reply = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { headers, status });
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (!cors.allowed) return reply({ error: "Origin not allowed." }, 403);
  if (req.method !== "POST")
    return reply({ error: "Method not allowed." }, 405);
  try {
    const a = await authorize(req, "lecture");
    const input = await req.text();
    if (input.length > 250000)
      return reply({ error: "Request too large." }, 413);
    const raw = JSON.parse(input);
    if (!raw || typeof raw !== "object" || Array.isArray(raw))
      throw new Error("Invalid request.");
    const operation = raw.operation;
    if (!raw.pdf && input.length > 20000)
      return reply({ error: "Request too large." }, 413);
    const ownChat = async (chatId: unknown) => {
      const { data, error } = await a.admin
        .from("curve_visual_chats")
        .select("*")
        .eq("id", id(chatId))
        .eq("user_id", a.user.id)
        .maybeSingle();
      check(error);
      if (!data) throw new Error("Lesson chat not found.");
      return data;
    };
    const gate = async () => {
      const thread = await threadFor(a);
      if (await checkpointFor(a, thread))
        throw new Error(
          "Finish your independent check before opening a lesson.",
        );
    };
    const signNarration = async (lesson: ReturnType<typeof parseLesson>) => {
      const clips = lesson.beats.filter((beat) =>
        beat.audioPath?.startsWith(`${a.user.id}/`),
      );
      if (!clips.length) return {};
      const { data, error } = await a.admin.storage
        .from("visual-lesson-audio")
        .createSignedUrls(
          clips.map((beat) => beat.audioPath!),
          3600,
        );
      check(error);
      const urls = new Map(
        data
          ?.filter((item) => !item.error && item.signedUrl)
          .map((item) => [item.path, item.signedUrl]),
      );
      return Object.fromEntries(
        clips
          .filter((beat) => urls.has(beat.audioPath!))
          .map((beat) => [beat.id, urls.get(beat.audioPath!)]),
      );
    };
    const requireGenerationAccess = async () => {
      const {data, error} = await a.sb.rpc("curve_lecture_access");
      check(error);
      return data.member || (!data.firstUsed && !data.trialUsed);
    };
    const paywall = () => reply({error: "Your free lesson is saved. Choose a plan to continue learning."}, 402);
    if (operation === "prepare_pdf") {
      if (!await requireGenerationAccess()) return paywall();
      await gate();
      const chat = await ownChat(raw.chatId);
      if (chat.archived) throw new Error("This lesson chat is archived.");
      const fileId = crypto.randomUUID();
      const path = `${a.user.id}/${chat.id}/${fileId}.pdf`;
      const upload = await a.admin.storage
        .from("visual-lesson-pdfs")
        .createSignedUploadUrl(path);
      check(upload.error);
      return reply({ fileId, path, token: upload.data!.token });
    }
    if (operation === "narration") {
      await gate();
      const chat = await ownChat(raw.chatId);
      const found = await a.admin
        .from("curve_visual_lessons")
        .select("document")
        .eq("id", id(raw.revisionId))
        .eq("chat_id", chat.id)
        .maybeSingle();
      check(found.error);
      if (!found.data) throw new Error("Lesson revision not found.");
      return reply({
        audio: await signNarration(parseLesson(found.data.document)),
      });
    }
    if (operation === "list") {
      const [access, chats, jobs] = await Promise.all([
        a.sb.rpc("curve_lecture_access"),
        a.admin
          .from("curve_visual_chats")
          .select("*")
          .eq("user_id", a.user.id)
          .eq("archived", false)
          .order("updated_at", { ascending: false })
          .limit(100),
        a.admin
          .from("curve_visual_jobs")
          .select("id,chat_id,status,stage,error,created_at,updated_at")
          .eq("user_id", a.user.id)
          .order("created_at", { ascending: false })
          .limit(40),
      ]);
      check(chats.error);
      check(jobs.error);
      check(access.error);
      return reply({ chats: chats.data, jobs: jobs.data, access: access.data });
    }
    if (operation === "create_chat") {
      // A client request UUID is also the chat ID, making retries idempotent.
      const chatId = id(raw.requestId);
      const prior = await a.admin
        .from("curve_visual_chats")
        .select("*")
        .eq("id", chatId)
        .eq("user_id", a.user.id)
        .maybeSingle();
      check(prior.error);
      if (prior.data) return reply({ chat: prior.data });
      if (!await requireGenerationAccess()) return paywall();
      const count = await a.admin
        .from("curve_visual_chats")
        .select("id", { count: "exact", head: true })
        .eq("user_id", a.user.id)
        .eq("archived", false);
      check(count.error);
      if ((count.count || 0) >= 100)
        throw new Error("Archive a lesson chat before creating another.");
      const { data, error } = await a.admin
        .from("curve_visual_chats")
        .insert({
          id: chatId,
          user_id: a.user.id,
          title: raw.title ? text(raw.title, 160) : "New lesson",
        })
        .select("*")
        .single();
      check(error);
      return reply({ chat: data }, 201);
    }
    if (operation === "generate" || operation === "revise") {
      await gate();
      const chat = await ownChat(raw.chatId);
      if (chat.archived) throw new Error("This lesson chat is archived.");
      const requestId = id(raw.requestId);
      const prompt = text(raw.prompt, 2000);
      const baseId = raw.baseRevisionId ? id(raw.baseRevisionId) : null;
      if (operation === "revise" && !baseId)
        throw new Error("Choose the lesson revision to change.");
      if (baseId) {
        const prior = await a.admin
          .from("curve_visual_lessons")
          .select("id")
          .eq("id", baseId)
          .eq("chat_id", chat.id)
          .maybeSingle();
        check(prior.error);
        if (!prior.data) throw new Error("Lesson revision not found.");
      }
      const pathLesson = parsePathLessonBrief(raw.pathLesson);
      const context = {
        beatId: raw.beatId === undefined ? null : text(raw.beatId, 80),
        timeMs:
          typeof raw.timeMs === "number" && Number.isFinite(raw.timeMs)
            ? Math.max(0, Math.min(raw.timeMs, 11520000))
            : 0,
        ...(pathLesson ? { pathLesson } : {}),
      };
      const config = raw.config === undefined ? null : parseConfig(raw.config);
      const pdf = raw.pdf ? parsePdfSource(raw.pdf) : undefined;
      const { data, error } = pdf
        ? await a.sb.rpc("enqueue_pdf_lecture", {
            p_chat: chat.id,
            p_request: requestId,
            p_prompt: prompt,
            p_base: baseId,
            p_source: pdf,
            p_passages: pdfPassages(raw.pdfPages, pdf.pageCount),
            p_focused: raw.pdfFocused === true,
          })
        : await a.sb.rpc("enqueue_visual_lesson", {
            p_chat: chat.id,
            p_request: requestId,
            p_prompt: prompt,
            p_base: baseId,
            p_config: config,
          });
      if (error) {
        if (/Lecture subscription required/i.test(error.message)) return paywall();
        if (/First lesson in progress/i.test(error.message)) return reply({error: "Your first free lesson is still generating."}, 409);
        if (/daily/i.test(error.message))
          return reply(
            {
              error:
                "Your daily lesson generation limit is reached. Your saved lessons remain available.",
            },
            429,
          );
        if (/limit|active|running|already generating/i.test(error.message))
          return reply(
            {
              error:
                "Two lessons are already generating. Wait for one to finish.",
            },
            429,
          );
        if (/conflict|revision/i.test(error.message))
          return reply(
            {
              error: "This lesson changed. Reload before submitting your edit.",
            },
            409,
          );
        check(error);
      }
      const job = Array.isArray(data) ? data[0] : data;
      if (
        !pdf &&
        job?.id &&
        job.status === "queued" &&
        job.attempts === 0 &&
        !job.checkpoint?.context &&
        (raw.beatId !== undefined || raw.timeMs !== undefined || pathLesson !== undefined)
      ) {
        const saved = await a.admin
          .from("curve_visual_jobs")
          .update({ checkpoint: { ...(job.checkpoint || {}), context } })
          .eq("id", job.id)
          .eq("user_id", a.user.id)
          .eq("status", "queued")
          .eq("attempts", 0);
        check(saved.error);
      }
      // Best-effort Auto-Adapt prompt signal & learning-path node linking.
      try {
        if (typeof loadLearnerStateFromDb === "function" && typeof analyzePromptAndAdapt === "function") {
          const learner = await loadLearnerStateFromDb(a.admin, a.user.id);
          if (learner.storageReady) {
            const subjectInfo = pathLesson?.lessonTitle && learner.profile
              ? {
                  key: normalizeSubjectKey(learner.profile.primarySubject),
                  label: learner.profile.primarySubject,
                }
              : inferSubjectFromPrompt(prompt, raw.config?.engine);
            const adapted = analyzePromptAndAdapt(learner.autoAdapt, {
              subject: subjectInfo.key,
              subjectLabel: subjectInfo.label,
              prompt,
              isRevision: operation === "revise",
            });
            if (adapted.event) {
              await a.admin
                .from("curve_learner_profiles")
                .upsert({
                  user_id: a.user.id,
                  onboarding: learner.profile || {},
                  auto_adapt: adapted.profile,
                  updated_at: new Date().toISOString(),
                });
            }
            if (pathLesson?.pathId && pathLesson.lessonId) {
              const targetPath = learner.paths.find((p) => p.id === pathLesson.pathId);
              if (targetPath) {
                const nextDoc = updatePathLessonState(targetPath, pathLesson.lessonId, {
                  status: "in_progress",
                  linkedChatId: chat.id,
                });
                await a.admin
                  .from("curve_learning_paths")
                  .update({
                    document: nextDoc,
                    updated_at: nextDoc.updatedAt,
                  })
                  .eq("id", targetPath.id)
                  .eq("user_id", a.user.id);
              }
            }
          }
        }
      } catch {
        /* Auto-adapt prompt tuning never blocks lesson generation. */
      }
      await wakeWorker(a.admin);
      return reply({ job }, 202);
    }
    if (operation === "load") {
      await gate();
      const chat = await ownChat(raw.chatId);
      const revisionId = raw.revisionId
        ? id(raw.revisionId)
        : chat.active_revision_id;
      const [messages, jobs, revisions] = await Promise.all([
        a.admin
          .from("curve_visual_messages")
          .select("*")
          .eq("chat_id", chat.id)
          .order("created_at", { ascending: false })
          .limit(100),
        a.admin
          .from("curve_visual_jobs")
          .select("id,chat_id,status,stage,error,created_at,updated_at")
          .eq("chat_id", chat.id)
          .eq("user_id", a.user.id)
          .order("created_at", { ascending: false })
          .limit(15),
        a.admin
          .from("curve_visual_lessons")
          .select("id,created_at,document")
          .eq("chat_id", chat.id)
          .order("created_at", { ascending: false })
          .limit(30),
      ]);
      check(messages.error);
      check(jobs.error);
      check(revisions.error);
      let lesson = null;
      let progress = null;
      const audio: Record<string, string> = {};
      if (revisionId) {
        const found = await a.admin
          .from("curve_visual_lessons")
          .select("document")
          .eq("id", revisionId)
          .eq("chat_id", chat.id)
          .maybeSingle();
        check(found.error);
        if (!found.data) throw new Error("Lesson revision not found.");
        lesson = parseLesson(found.data.document);
        const saved = await a.admin
          .from("curve_visual_progress")
          .select("*")
          .eq("user_id", a.user.id)
          .eq("revision_id", revisionId)
          .maybeSingle();
        check(saved.error);
        progress = saved.data;
        Object.assign(audio, await signNarration(lesson));
      }
      let pdfUrl: string | undefined;
      if (lesson?.pdf) {
        const signed = await a.admin.storage
          .from("visual-lesson-pdfs")
          .createSignedUrl(
            `${a.user.id}/${chat.id}/${lesson.pdf.fileId}.pdf`,
            3600,
          );
        pdfUrl = signed.data?.signedUrl;
      }
      return reply({
        chat,
        pdfUrl,
        lesson,
        audio,
        progress,
        messages: (messages.data || []).reverse(),
        jobs: jobs.data,
        revisions: (revisions.data || []).map((r) => ({
          id: r.id,
          title: r.document?.title,
          created_at: r.created_at,
        })),
      });
    }
    if (operation === "save_progress") {
      const revisionId = id(raw.revisionId);
      id(raw.requestId);
      const row = await a.admin
        .from("curve_visual_lessons")
        .select("document,chat_id")
        .eq("id", revisionId)
        .maybeSingle();
      check(row.error);
      if (!row.data) throw new Error("Lesson revision not found.");
      await ownChat(row.data.chat_id);
      const lesson = parseLesson(row.data.document);
      const position = raw.positionMs ?? raw.position_ms;
      if (
        typeof position !== "number" ||
        !Number.isFinite(position) ||
        position < 0 ||
        position > lesson.beats.reduce((n, b) => n + b.durationMs, 0)
      )
        throw new Error("Invalid playback position.");
      const answers = raw.answers ?? {};
      if (
        !answers ||
        typeof answers !== "object" ||
        Array.isArray(answers) ||
        Object.keys(answers).length > 12
      )
        throw new Error("Invalid prediction answers.");
      for (const [key, choice] of Object.entries(answers)) {
        const q = lesson.beats.find((b) => b.id === key)?.question;
        if (
          !q ||
          typeof choice !== "number" ||
          !Number.isInteger(choice) ||
          choice < 0 ||
          choice >= q.options.length
        )
          throw new Error("Invalid prediction answer.");
      }
      let previousAnswers: Record<string, number> = {};
      try {
        const existingProgress = await a.admin
          .from("curve_visual_progress")
          .select("answers")
          .eq("user_id", a.user.id)
          .eq("revision_id", revisionId)
          .maybeSingle();
        if (existingProgress.data?.answers && typeof existingProgress.data.answers === "object") {
          previousAnswers = existingProgress.data.answers as Record<string, number>;
        }
      } catch {
        previousAnswers = {};
      }
      const { error } = await a.admin.from("curve_visual_progress").upsert(
        {
          user_id: a.user.id,
          revision_id: revisionId,
          position_ms: Math.round(position),
          answers,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id,revision_id" },
      );
      check(error);
      let adaptPayload: { autoAdapt: AutoAdaptProfile; adaptationEvent: unknown } | null = null;
      if (Object.keys(answers).length > 0 && typeof recordLessonCheckAnswers === "function") {
        try {
          const learner = await loadLearnerStateFromDb(a.admin, a.user.id);
          if (learner.storageReady && learner.autoAdapt.enabled) {
            const subjectInfo = inferSubjectFromPrompt(lesson.title, lesson.engine);
            const res = recordLessonCheckAnswers(learner.autoAdapt, {
              subject: subjectInfo.key,
              subjectLabel: subjectInfo.label,
              previousAnswers,
              nextAnswers: answers as Record<string, number>,
              beats: lesson.beats,
            });
            if (JSON.stringify(res.profile) !== JSON.stringify(learner.autoAdapt)) {
              await a.admin.from("curve_learner_profiles").upsert({
                user_id: a.user.id,
                onboarding: learner.profile || {},
                auto_adapt: res.profile,
                updated_at: new Date().toISOString(),
              });
            }
            adaptPayload = { autoAdapt: res.profile, adaptationEvent: res.event };
          }
        } catch {
          /* Progress saves succeed even if Auto-Adapt sync is skipped. */
        }
      }
      return reply({ ok: true, ...(adaptPayload || {}) });
    }
    if (operation === "onboarding_state") {
      return reply(await loadLearnerStateFromDb(a.admin, a.user.id));
    }
    if (operation === "generate_quiz") {
      const draftRaw = raw.profile && typeof raw.profile === "object" ? raw.profile : null;
      const state = await loadLearnerStateFromDb(a.admin, a.user.id);
      const profile = parseOnboardingProfile(draftRaw || state.profile);
      if (!profile) throw new Error("Choose a skill or subject before generating a placement quiz.");
      const metaKey = await resolveMetaApiKey(a.admin);
      let quiz: PlacementQuiz = buildFallbackPlacementQuiz(profile);
      if (metaKey && typeof callMetaJSON === "function") {
        try {
          const generated = await callMetaJSON<Record<string, unknown>>(
            [
              { role: "system", content: PLACEMENT_QUIZ_SYSTEM_GUIDE },
              {
                role: "user",
                content: JSON.stringify({
                  primarySubject: profile.primarySubject,
                  proficiency: profile.proficiency,
                  existingKnowledge: profile.existingKnowledge,
                  existingNotes: profile.existingNotes,
                  desiredOutcome: profile.desiredOutcome,
                }),
              },
            ],
            {
              apiKey: metaKey,
              maxOutputTokens: 2200,
              reasoningEffort: "low",
              retryInvalidJSON: true,
              signal: AbortSignal.timeout(16000),
            },
          );
          quiz = parsePlacementQuiz(generated, profile);
        } catch {
          quiz = buildFallbackPlacementQuiz(profile);
        }
      }
      if (state.storageReady) {
        await a.admin.from("curve_learner_profiles").upsert({
          user_id: a.user.id,
          onboarding: state.profile || profile,
          quiz_draft: quiz,
          auto_adapt: state.autoAdapt,
          updated_at: new Date().toISOString(),
        });
      }
      return reply({ quiz });
    }
    if (operation === "save_onboarding") {
      const profile = parseOnboardingProfile(raw.profile);
      if (!profile) throw new Error("Complete your skills and preferences before saving.");
      const state = await loadLearnerStateFromDb(a.admin, a.user.id);
      const autoAdapt = seedAutoAdaptFromOnboarding(
        {
          primarySubject: profile.primarySubject,
          skills: profile.skills,
          interests: profile.interests,
          proficiency: profile.proficiency,
          desiredOutcome: profile.desiredOutcome,
          preferredModalities: profile.preferredModalities,
          explanationOrder: profile.explanationOrder,
          feedbackTone: profile.feedbackTone,
          dailyMinutes: profile.dailyMinutes,
        },
        state.autoAdapt,
      );
      const targetPathId = typeof raw.pathId === "string" && ID.test(raw.pathId) ? raw.pathId : undefined;
      const path = await generateTailoredPath(a.admin, profile, targetPathId);
      if (state.storageReady) {
        const now = new Date().toISOString();
        const savedProfile = await a.admin.from("curve_learner_profiles").upsert({
          user_id: a.user.id,
          onboarding: profile,
          auto_adapt: autoAdapt,
          updated_at: now,
        });
        check(savedProfile.error);
        const savedPath = await a.admin.from("curve_learning_paths").upsert({
          id: path.id,
          user_id: a.user.id,
          subject: path.subjectLabel,
          title: path.title,
          status: path.status,
          target_tier: path.targetTier,
          current_tier: path.currentTier,
          document: path,
          updated_at: now,
        });
        check(savedPath.error);
      }
      await syncLegacyStudyPreferences(a.admin, a.user.id, profile);
      return reply({
        storageReady: state.storageReady,
        profile,
        autoAdapt,
        path,
      });
    }
    if (operation === "submit_quiz") {
      const state = await loadLearnerStateFromDb(a.admin, a.user.id);
      const draftProfile = raw.profile ? parseOnboardingProfile(raw.profile) : state.profile;
      const profile = draftProfile;
      if (!profile) throw new Error("Complete onboarding profile before submitting the quiz.");
      const quiz = parsePlacementQuiz(raw.quiz || state.quizDraft, profile);
      const answersRaw = Array.isArray(raw.answers) ? raw.answers : [];
      const answers: QuizAnswerInput[] = answersRaw
        .filter((x: unknown): x is Record<string, unknown> => Boolean(x && typeof x === "object"))
        .slice(0, 10)
        .map((x) => ({
          questionId: String(x.questionId || ""),
          choice:
            typeof x.choice === "number" && Number.isInteger(x.choice) ? x.choice : null,
          confidence:
            x.confidence === "guess" || x.confidence === "skip" ? x.confidence : "sure",
        }));
      const quizResult = evaluatePlacementQuiz(quiz, answers);
      const updatedProfile: IntelligentOnboardingProfile = {
        ...profile,
        quizStatus: "completed",
        quizResult,
        updatedAt: quizResult.completedAt,
      };
      const scoped = state.profile && (raw.secondaryPlacement === true || typeof raw.pathId === "string")
        && normalizeSubjectKey(state.profile.primarySubject) !== quizResult.subject;
      const savedProfile = scoped ? state.profile : updatedProfile;
      const seeded = scoped ? state.autoAdapt : seedAutoAdaptFromOnboarding(updatedProfile, state.autoAdapt);
      const { profile: autoAdapt, event: adaptationEvent } = applyQuizToAutoAdapt(seeded, {
        subject: profile.primarySubject,
        scorePct: quizResult.scorePct,
        calibratedTier: quizResult.calibratedTier,
        questionCount: quizResult.questionCount,
        correctCount: quizResult.correctCount,
      });

      const targetPath =
        (typeof raw.pathId === "string" && ID.test(raw.pathId)
          ? state.paths.find((p) => p.id === raw.pathId && p.subject === quizResult.subject)
          : undefined) ||
        state.paths.find((p) => p.subject === normalizeSubjectKey(profile.primarySubject));

      const path = {
        ...(targetPath
          ? recalibrateLearningPathWithQuiz(targetPath, quizResult)
          : await generateTailoredPath(a.admin, updatedProfile)),
        placementCompletedAt: quizResult.completedAt,
      };

      if (state.storageReady) {
        const now = new Date().toISOString();
        const profUp = await a.admin.from("curve_learner_profiles").upsert({
          user_id: a.user.id,
          onboarding: savedProfile,
          quiz_draft: null,
          auto_adapt: autoAdapt,
          updated_at: now,
        });
        check(profUp.error);
        const pathUp = await a.admin.from("curve_learning_paths").upsert({
          id: path.id,
          user_id: a.user.id,
          subject: path.subjectLabel,
          title: path.title,
          status: path.status,
          target_tier: path.targetTier,
          current_tier: path.currentTier,
          document: path,
          updated_at: now,
        });
        check(pathUp.error);
      }
      return reply({
        storageReady: state.storageReady,
        profile: savedProfile,
        autoAdapt,
        quizResult,
        path,
        adaptationEvent,
      });
    }
    if (operation === "generate_path") {
      const subject = text(raw.subject, 120);
      const state = await loadLearnerStateFromDb(a.admin, a.user.id);
      const baseProfile = state.profile || parseOnboardingProfile({ primarySubject: subject, skills: [subject] })!;
      const scopedProfile: IntelligentOnboardingProfile = {
        ...baseProfile,
        primarySubject: subject,
        skills: [subject, ...baseProfile.skills.filter((s) => s.toLowerCase() !== subject.toLowerCase())].slice(0, 6),
        desiredOutcome:
          typeof raw.desiredOutcome === "string" && raw.desiredOutcome.trim()
            ? raw.desiredOutcome.trim().slice(0, 400)
            : `Master ${subject} with confidence`,
        quizStatus: baseProfile.proficiency === "fresh" ? "skipped_fresh" : "completed",
        quizResult: undefined,
      };
      const path = await generateTailoredPath(a.admin, scopedProfile);
      if (state.storageReady) {
        const now = new Date().toISOString();
        const saved = await a.admin.from("curve_learning_paths").insert({
          id: path.id,
          user_id: a.user.id,
          subject: path.subjectLabel,
          title: path.title,
          status: path.status,
          target_tier: path.targetTier,
          current_tier: path.currentTier,
          document: path,
          created_at: now,
          updated_at: now,
        });
        check(saved.error);
      }
      return reply({ path, storageReady: state.storageReady });
    }
    if (operation === "update_path_lesson") {
      const pathId = id(raw.pathId);
      const lessonId = text(raw.lessonId, 80);
      const state = await loadLearnerStateFromDb(a.admin, a.user.id);
      const existing = state.paths.find((p) => p.id === pathId);
      if (!existing) throw new Error("Learning path not found.");
      const status =
        typeof raw.status === "string" &&
        ["mastered_skipped", "up_next", "in_progress", "completed", "locked_quiz_required", "locked"].includes(
          raw.status,
        )
          ? (raw.status as LessonNodeStatus)
          : undefined;
      const updatedPath = updatePathLessonState(existing, lessonId, {
        ...(status ? { status } : {}),
        ...(typeof raw.linkedChatId === "string" && ID.test(raw.linkedChatId)
          ? { linkedChatId: raw.linkedChatId }
          : {}),
        ...(typeof raw.linkedRevisionId === "string" && ID.test(raw.linkedRevisionId)
          ? { linkedRevisionId: raw.linkedRevisionId }
          : {}),
      });
      if (state.storageReady) {
        const { error } = await a.admin
          .from("curve_learning_paths")
          .update({
            status: updatedPath.status,
            current_tier: updatedPath.currentTier,
            document: updatedPath,
            updated_at: updatedPath.updatedAt,
          })
          .eq("id", updatedPath.id)
          .eq("user_id", a.user.id);
        check(error);
      }
      return reply({ path: updatedPath, autoAdapt: state.autoAdapt });
    }
    if (operation === "update_auto_adapt") {
      const state = await loadLearnerStateFromDb(a.admin, a.user.id);
      const nextAutoAdapt = applyManualAutoAdaptUpdate(state.autoAdapt, {
        ...(typeof raw.enabled === "boolean" ? { enabled: raw.enabled } : {}),
        ...(typeof raw.subject === "string" && raw.subject.trim()
          ? { subject: raw.subject.trim().slice(0, 80), subjectLabel: raw.subject.trim().slice(0, 80) }
          : {}),
        ...(typeof raw.overrideTier === "number" ? { overrideTier: clampTier(raw.overrideTier) } : {}),
        ...(raw.reset === true ? { reset: true } : {}),
      });
      if (state.storageReady) {
        const { error } = await a.admin.from("curve_learner_profiles").upsert({
          user_id: a.user.id,
          onboarding: state.profile || {},
          auto_adapt: nextAutoAdapt,
          updated_at: new Date().toISOString(),
        });
        check(error);
      }
      return reply({ autoAdapt: nextAutoAdapt, storageReady: state.storageReady });
    }
    if (operation === "cancel") {
      const { error } = await a.admin
        .from("curve_visual_jobs")
        .update({
          status: "cancelled",
          stage: "cancelled",
          lease_id: null,
          lease_until: null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", id(raw.jobId))
        .eq("user_id", a.user.id)
        .in("status", ["queued", "running"]);
      check(error);
      return reply({ ok: true });
    }
    if (operation === "archive") {
      const chat = await ownChat(raw.chatId);
      // Archive first so a concurrent enqueue cannot create a job after cancellation.
      const { error } = await a.admin
        .from("curve_visual_chats")
        .update({ archived: true, updated_at: new Date().toISOString() })
        .eq("id", chat.id)
        .eq("user_id", a.user.id);
      check(error);
      const jobs = await a.admin
        .from("curve_visual_jobs")
        .update({
          status: "cancelled",
          stage: "cancelled",
          lease_id: null,
          lease_until: null,
          updated_at: new Date().toISOString(),
        })
        .eq("chat_id", chat.id)
        .eq("user_id", a.user.id)
        .in("status", ["queued", "running"]);
      check(jobs.error);
      return reply({ ok: true });
    }
    return reply({ error: "Unsupported operation." }, 400);
  } catch (error) {
    const status =
      typeof (error as { status?: unknown })?.status === "number"
        ? (error as { status: number }).status
        : 400;
    // Only deliberate application errors escape; SQL/provider messages never do.
    const message =
      error instanceof SyntaxError
        ? "Invalid request JSON."
        : error instanceof Error &&
            !/fetch|database|JWT|secret|key|SQL/i.test(error.message)
          ? error.message
          : "Could not complete this lesson request. Please retry.";
    return reply({ error: message }, status);
  }
});
