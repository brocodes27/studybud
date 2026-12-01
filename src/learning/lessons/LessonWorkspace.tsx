import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import {
  Archive,
  Paperclip,
  ArrowLeft,
  ArrowRight,
  AudioLines,
  BookOpen,
  Check,
  ChevronDown,
  Compass,
  GitBranch,
  Loader2,
  MessageSquare,
  NotebookPen,
  Pause,
  Play,
  Plus,
  Settings2,
  Volume2,
  VolumeX,
  X,
  Search,
  Moon,
  Sun,
  HelpCircle,
  PanelLeft,
  ArrowUp,
  SlidersHorizontal,
  PencilLine,
  Music2,
  Code2,
  Triangle,
  Orbit,
  Languages,
  ImageIcon,
  CircuitBoard,
  Square,
  PanelRight,
  Maximize2,
  Captions,
  Minimize2,
} from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { CurveBrandMark } from "../../components/CurveBrandMark";
import {
  createLesson,
  locate,
  parseLesson,
  type Config,
  type Engine,
  type Lesson,
} from "../../../supabase/functions/_shared/visual-lessons";
import { supabase } from "../../lib/supabase";
import { AttachmentControls, type PdfAttachment } from "./PdfAttachment";
import { PdfLecturePage } from "./PdfLecturePage";
import { pdfPassages } from "../../../supabase/functions/_shared/pdf-source";
import { lessonRequest } from "./api";
import { requestVoiceSpeech } from "../agent/api";
import { playLecture, prepareLectureAudio } from "./lecturePlayback";
import { LessonScene } from "./LessonScene";
import { LearningSketch } from "./LearningSketch";
import { LectureBilling } from "./LectureBilling";
import { KnowledgeTree } from "./KnowledgeTree";
import {
  GenerationAnimation,
  generationTopic,
  type GenerationTopic,
} from "./GenerationAnimation";
import {
  createLessonAgUIInput,
  deriveLessonFollowUpChips,
  splitNarrationProgress,
} from "./lessonAgUI";
import { MotionVideoDownload } from "./MotionStudio";
import { isMotionLesson } from "./motionVideo";
import { AutoAdaptControl } from "../onboarding/AutoAdaptControl";
import { LearningPathsView } from "../onboarding/LearningPathsView";
import { AutoAdaptWaveSvg } from "../onboarding/OnboardingIllustrations";
import {
  loadLearnerState,
  markPathLessonProgress,
  readLocalLearnerState,
  recordLocalProgressAdaptation,
  recordLocalPromptAdaptation,
  updateAutoAdaptSettings,
  writeLocalLearnerState,
  type LearnerWorkspaceState,
} from "../onboarding/onboardingApi";
import {
  inferSubjectFromPrompt,
  normalizeSubjectKey,
  parseAutoAdaptProfile,
  type AdaptationEvent,
  type PathLessonBrief,
} from "../../../supabase/functions/_shared/auto-adapt";
import { findNextUpLesson, secondaryTargetNeedingPlacement } from "../../../supabase/functions/_shared/learner-onboarding";
import "./lessons.css";
import "./workspace-design.css";
import "./motion-studio.css";
const engineLabels: Record<Engine, string> = {
  custom: "Custom learning",
  algorithms: "Computer science",
  geometry: "Mathematics",
  projectile: "Physics",
  music: "Music",
  breadboard: "Electronics",
  language: "Languages",
  images: "Visual exploration",
};
interface Chat {
  id: string;
  title: string;
  active_revision_id?: string;
  updated_at?: string;
}
interface Job {
  id: string;
  chat_id: string;
  status: string;
  stage: string;
  error?: string;
}
interface Message {
  id: string;
  role: string;
  content: string;
  revision_id?: string;
}
const format = (ms: number) =>
  `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;

const generatingStageTitles: Record<GenerationTopic, string> = {
  music: "Studio lesson",
  algorithms: "Code lesson",
  geometry: "Geometry lesson",
  projectile: "Physics lab",
  breadboard: "Electronics lab",
  language: "Language lesson",
  images: "Visual exploration",
  custom: "Interactive lesson",
  general: "Interactive lesson",
};

const STAGE_INSTRUCTIONS: Record<Engine, string> = {
  geometry:
    "Drag corner A or B on the grid: the two smaller squares always add up to the biggest.",
  projectile:
    "Press Launch or tune angle and speed, then compare your trajectory trials.",
  breadboard:
    "Hover any hole to inspect joined strips, then toggle parts to close the 5 V loop.",
  algorithms:
    "Step through the sort and watch comparisons add up—open main.py to trace each line.",
  music:
    "Listen as the studio plays—tap keys, switch tabs, or audition harmonic changes.",
  language:
    "Tap any word to hear pronunciation, or switch to Practice pairs when ready.",
  images:
    "Scrub the timeline or click numbered badges to examine each annotated detail.",
  custom: "Explore each interactive cue as the lesson unfolds.",
};

export default function LessonWorkspace() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const { chatId: routeChatId } = useParams();
  const { pathname, search } = useLocation();
  const [access, setAccess] = useState<{member:boolean; firstUsed:boolean; trialUsed:boolean} | null>(null);
  const [chats, setChats] = useState<Chat[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [chatId, setChatId] = useState<string | null>(null);
  const activeChat = useRef<string | null>(null);
  const loadSequence = useRef(0);
  const loadingChat = useRef<string | null>(null);
  const pinnedRevision = useRef(false);
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [original, setOriginal] = useState<Lesson | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [revisions, setRevisions] = useState<{ id: string; title: string }[]>(
    [],
  );
  const [attachment, setAttachment] = useState<PdfAttachment | null>(null);
  const [readingPdf, setReadingPdf] = useState(false);
  const [pdfUrl, setPdfUrl] = useState<string>();
  const fileInput = useRef<HTMLInputElement>(null);
  const pdfRead = useRef(0);
  const [prompt, setPrompt] = useState(() => {
    try {
      return sessionStorage.getItem("curve.chatDraft") || "";
    } catch {
      return "";
    }
  });
  const [error, setError] = useState("");
  const [upgradeRequired, setUpgradeRequired] = useState(false);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const billing = pathname === "/subscription" || pathname === "/pricing";
  const curriculum = pathname === "/subjects";
  const pathsView = pathname === "/paths" || pathname.startsWith("/paths/");
  const selectedPathId = pathname.startsWith("/paths/")
    ? pathname.slice("/paths/".length)
    : undefined;
  const setCurriculum = (open: boolean) =>
    navigate(open ? "/subjects" : chatId ? `/c/${chatId}` : "/");
  const [learnerState, setLearnerState] = useState<LearnerWorkspaceState>(() =>
    readLocalLearnerState(user?.id),
  );
  const [adaptationNotice, setAdaptationNotice] = useState<AdaptationEvent | null>(
    null,
  );
  const prevSavedAnswers = useRef<Record<string, number>>({});
  const pendingPathLesson = useRef<PathLessonBrief | null>(null);
  const [selectedSubject, setSelectedSubject] = useState<Engine | null>(null);
  const [sidebar, setSidebar] = useState(
    () => window.matchMedia("(min-width: 1100px)").matches,
  );
  const [canvasOpen, setCanvasOpen] = useState(true);
  const [chatSearch, setChatSearch] = useState("");
  const [accountOpen, setAccountOpen] = useState(false);
  const sending = useRef(false);
  const conversationEnd = useRef<HTMLDivElement>(null);
  const [lightTheme, setLightTheme] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [composerSettings, setComposerSettings] = useState(false);
  const [exploring, setExploring] = useState(false);
  const [time, setTime] = useState(0);
  const timeRef = useRef(0);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [audio, setAudio] = useState<Record<string, string>>({});
  const recordings = useRef(audio);
  recordings.current = audio;
  const media = useRef<HTMLAudioElement | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const transport = useRef<ReturnType<typeof playLecture> | null>(null);
  const pendingStarts = useRef(new Map<string, string | undefined>());
  const [showCaptions, setShowCaptions] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [showAllEarlier, setShowAllEarlier] = useState(false);
  useEffect(() => {
    setShowAllEarlier(false);
  }, [lesson?.id]);
  const viewingTree = useRef(curriculum);
  viewingTree.current = curriculum || billing || pathsView;
  const answersRef = useRef(answers);
  answersRef.current = answers;
  const [failedAudio, setFailedAudio] = useState(false);
  const lessonRef = useRef(lesson);
  lessonRef.current = lesson;
  const playingRef = useRef(playing);
  playingRef.current = playing;
  const learnerStateRef = useRef(learnerState);
  learnerStateRef.current = learnerState;
  useEffect(() => {
    let cancelled = false;
    setLearnerState(readLocalLearnerState(user?.id));
    void loadLearnerState(user?.id).then((state) => {
      if (!cancelled) setLearnerState(state);
    });
    return () => {
      cancelled = true;
    };
  }, [user?.id]);
  useEffect(() => {
    const query = window.matchMedia("(min-width: 1100px)");
    const resize = () => setSidebar(query.matches);
    query.addEventListener("change", resize);
    return () => query.removeEventListener("change", resize);
  }, []);
  const seek = useCallback((t: number) => {
    timeRef.current = Math.max(0, t);
    setTime(timeRef.current);
  }, []);
  const refresh = useCallback(async () => {
    if (!user) return;
    const data = await lessonRequest("list");
    setAccess(data.access || null);
    setChats(data.chats || []);
    setJobs(data.jobs || []);
  }, [user]);
  const load = useCallback(
    async (id: string, revisionId?: string) => {
      const sequence = ++loadSequence.current;
      loadingChat.current = id;
      pinnedRevision.current = !!revisionId;
      setPlaying(false);
      const previousChat = activeChat.current;
      activeChat.current = id;
      setChatId(id);
      setBusy(true);
      if (previousChat !== id) {
        pdfRead.current++;
        setReadingPdf(false);
        setAttachment(null);
        setPdfUrl(undefined);
        setLesson(null);
        setOriginal(null);
        setMessages([]);
        setPrompt("");
      }
      setError("");
      try {
        const data = await lessonRequest("load", {
          chatId: id,
          ...(revisionId ? { revisionId } : {}),
        });
        if (activeChat.current !== id || loadSequence.current !== sequence)
          return;
        setNotice("");
        const l = data.lesson
          ? parseLesson(data.lesson.document || data.lesson)
          : null;
        setLesson(l);
        setOriginal(l);
        setAudio(data.audio || {});
        setPdfUrl(data.pdfUrl);
        setMessages(data.messages || []);
        setRevisions(data.revisions || []);
        const loadedAnswers = data.progress?.answers || {};
        prevSavedAnswers.current = loadedAnswers;
        setAnswers(loadedAnswers);
        const awaiting = pendingStarts.current;
        const building = data.jobs?.[0] as Job | undefined;
        if (
          building &&
          ["running", "queued"].includes(building.status) &&
          !awaiting.has(id)
        )
          awaiting.set(id, data.chat.active_revision_id);

        if (
          l &&
          !revisionId &&
          awaiting.has(id) &&
          awaiting.get(id) !== l.id &&
          !viewingTree.current &&
          !document.hidden
        ) {
          awaiting.delete(id);
          setPlaying(true);
        }
        setExploring(false);
        setFailedAudio(false);
        seek(data.progress?.position_ms || 0);
        if (window.innerWidth < 1100) setSidebar(false);
      } catch (e) {
        if (activeChat.current === id && sequence === loadSequence.current)
          setError((e as Error).message);
      } finally {
        if (activeChat.current === id && sequence === loadSequence.current) {
          loadingChat.current = null;
          setBusy(false);
        }
      }
    },
    [seek],
  );
  useEffect(() => {
    void refresh().catch((e) => {
      if (e.status === 402) setUpgradeRequired(true);
      else setError(e.message);
    });
  }, [refresh]);
  useEffect(() => {
    if (!user) return;
    const timer = window.setInterval(() => {
      void lessonRequest("list")
        .then((data) => {
          setAccess(data.access || null);
    setChats(data.chats || []);
          setJobs(data.jobs || []);
          const id = activeChat.current;
          if (id) {
            const chat = data.chats?.find((c: Chat) => c.id === id);
            const latest = data.jobs?.find((job: Job) => job.chat_id === id);
            if (
              latest &&
              ["running", "queued"].includes(latest.status) &&
              !pendingStarts.current.has(id)
            )
              pendingStarts.current.set(id, chat?.active_revision_id);
            if (latest && ["failed", "cancelled"].includes(latest.status))
              pendingStarts.current.delete(id);
            if (
              chat?.active_revision_id &&
              loadingChat.current !== id &&
              chat.active_revision_id !== lessonRef.current?.id &&
              !playingRef.current &&
              !pinnedRevision.current
            )
              void load(id);
          }
        })
        .catch(() => {});
    }, 5000);
    return () => clearInterval(timer);
  }, [user, load]);
  useEffect(() => {
    if (curriculum || billing || pathsView) {
      setPlaying(false);
      setFocusMode(false);
    }
  }, [curriculum, billing, pathsView]);
  useEffect(() => {
    const resumePending = () => {
      const id = activeChat.current;
      const l = lessonRef.current;
      if (
        !document.hidden &&
        !viewingTree.current &&
        !pinnedRevision.current &&
        id &&
        l &&
        pendingStarts.current.has(id) &&
        pendingStarts.current.get(id) !== l.id
      ) {
        pendingStarts.current.delete(id);
        setPlaying(true);
      }
    };
    document.addEventListener("visibilitychange", resumePending);
    return () =>
      document.removeEventListener("visibilitychange", resumePending);
  }, []);
  const save = useCallback(() => {
    const l = lessonRef.current;
    if (user && activeChat.current && l && !exploring) {
      const prevAnswersSnapshot = prevSavedAnswers.current;
      const currentAnswersSnapshot = { ...answersRef.current };
      void lessonRequest("save_progress", {
        requestId: crypto.randomUUID(),
        revisionId: l.id,
        positionMs: timeRef.current,
        answers: currentAnswersSnapshot,
      })
        .then((res) => {
          const subjectInfo = inferSubjectFromPrompt(l.title, l.engine);
          if (res?.autoAdapt) {
            const parsedAdapt = parseAutoAdaptProfile(res.autoAdapt);
            const updated: LearnerWorkspaceState = {
              ...learnerStateRef.current,
              autoAdapt: parsedAdapt,
            };
            writeLocalLearnerState(user.id, updated);
            setLearnerState(updated);
            if (res.adaptationEvent) {
              setAdaptationNotice(res.adaptationEvent as AdaptationEvent);
            }
          } else if (Object.keys(currentAnswersSnapshot).length > 0) {
            const localRes = recordLocalProgressAdaptation(user.id, {
              subject: subjectInfo.key,
              subjectLabel: subjectInfo.label,
              previousAnswers: prevAnswersSnapshot,
              nextAnswers: currentAnswersSnapshot,
              beats: l.beats,
            });
            setLearnerState(localRes.state);
            if (localRes.event) setAdaptationNotice(localRes.event);
          }
          prevSavedAnswers.current = currentAnswersSnapshot;
        })
        .catch((e) => setNotice(`Progress could not sync: ${e.message}`));
    }
  }, [user, exploring]);
  useEffect(() => {
    if (!playing) {
      save();
      return;
    }
    const checkpoint = () => {
      if (document.hidden) save();
    };
    const timer = window.setInterval(save, 15000);
    document.addEventListener("visibilitychange", checkpoint);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", checkpoint);
    };
  }, [playing, save]);
  useEffect(() => {
    const timer = setTimeout(save, 600);
    return () => clearTimeout(timer);
  }, [answers, save]);
  useEffect(() => {
    if (!lesson || !playing) return;
    const element = (media.current ??= new Audio());
    transport.current = playLecture({
      lesson,
      audio: exploring ? {} : recordings.current,
      element,
      position: timeRef.current,
      onTime: seek,
      onEnd: () => setPlaying(false),
      onBlocked: () => {
        setPlaying(false);
        setNotice(
          "Your browser needs a tap to start narration. Press Play to begin.",
        );
      },
      onMissingAudio: setFailedAudio,
    });
    return () => {
      transport.current?.stop();
      transport.current = null;
    };
  }, [lesson, playing, exploring, seek]);
  useEffect(() => {
    if (!exploring) transport.current?.updateAudio(audio);
  }, [audio, exploring]);
  const missingAudio = !!lesson && lesson.beats.some((beat) => !audio[beat.id]);
  useEffect(() => {
    if (!lesson || !chatId || exploring) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const refreshUrls = async () => {
      try {
        const data = await lessonRequest("narration", {
          chatId,
          revisionId: lesson.id,
        });
        if (!cancelled) setAudio(data.audio || {});
      } catch {
        /* Keep currently playable clips if refresh is temporarily unavailable. */
      }
      if (!cancelled) timer = setTimeout(refreshUrls, interval);
    };
    const interval = missingAudio || failedAudio ? 30000 : 50 * 60000;
    timer = setTimeout(refreshUrls, interval);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [chatId, lesson, exploring, missingAudio, failedAudio]);
  useEffect(() => {
    if (media.current) {
      media.current.muted = muted;
      media.current.defaultPlaybackRate = speed;
      media.current.playbackRate = speed;
    }
  }, [muted, speed, playing]);
  const togglePlay = () => {
    if (!lesson) return;
    if (!playing) {
      primeAudio();
      if (timeRef.current >= locate(lesson, 0).total) seek(0);
      setNotice("");
    }
    setPlaying(!playing);
  };
  function primeAudio() {
    const element = (media.current ??= new Audio());
    prepareLectureAudio(element);
  }
  const jump = (position: number) => {
    if (transport.current) transport.current.jump(position);
    else seek(position);
  };
  const resetConversation = useCallback(() => {
    pdfRead.current++;
    setReadingPdf(false);
    setAttachment(null);
    setPdfUrl(undefined);
    try {
      sessionStorage.removeItem("curve.chatDraft");
    } catch {
      /* Storage can be disabled. */
    }
    setPrompt("");
    setSelectedSubject(null);
    setComposerSettings(false);
    setBusy(false);
    loadSequence.current++;
    loadingChat.current = null;
    pinnedRevision.current = false;
    save();
    setPlaying(false);
    setChatId(null);
    activeChat.current = null;
    setLesson(null);
    setOriginal(null);
    setMessages([]);
    setRevisions([]);
    setAudio({});
    setError("");
    setUpgradeRequired(false);
    setNotice("");
    seek(0);
    if (window.innerWidth < 1100) setSidebar(false);
    setAnswers({});
    setExploring(false);
    setCanvasOpen(true);
    setFocusMode(false);
    setShowAllEarlier(false);
  }, [save, seek]);
  const newChat = () => {
    resetConversation();
    navigate("/");
    requestAnimationFrame(() =>
      document.querySelector<HTMLTextAreaElement>("#home-prompt")?.focus(),
    );
  };
  useEffect(() => {
    if (routeChatId && user && routeChatId !== activeChat.current) {
      save();
      void load(routeChatId);
    } else if (!routeChatId && pathname === "/" && activeChat.current) {
      resetConversation();
    }
  }, [routeChatId, pathname, user, load, save, resetConversation]);
  useEffect(() => {
    conversationEnd.current?.scrollIntoView({
      block: "end",
      behavior: "instant",
    });
  }, [messages, busy]);
  const activeJob = jobs.find(
    (j) => j.chat_id === chatId && ["queued", "running"].includes(j.status),
  );
  const composerKeyDown = (event: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing &&
      event.keyCode !== 229
    ) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  };
  useEffect(() => {
    const field = document.querySelector<HTMLTextAreaElement>(
      "#home-prompt, #followup",
    );
    if (field) {
      field.style.height = "auto";
      field.style.height = `${Math.min(180, Math.max(24, field.scrollHeight))}px`;
    }
  }, [prompt, lesson, chatId]);
  const chooseSubject = (engine: Engine) => {
    newChat();
    setSelectedSubject(engine);
    requestAnimationFrame(() =>
      document.querySelector<HTMLTextAreaElement>("#home-prompt")?.focus(),
    );
  };
  const generate = async (
    event?: FormEvent,
    override?: string,
    newSubject?: Engine,
    pathLessonContext?: PathLessonBrief,
  ) => {
    event?.preventDefault();
    const activePathLesson = pathLessonContext || pendingPathLesson.current || undefined;
    pendingPathLesson.current = null;
    const pdf = !newSubject && !override ? attachment : null;
    const focus = (override || prompt).trim();
    const text =
      focus ||
      (pdf ? `Read ${pdf.file.name}, pages ${pdf.first}–${pdf.last}.` : "");
    if (readingPdf) return;
    const pages = pdf?.pages.filter(
      (p) => p.page >= pdf.first && p.page <= pdf.last,
    );
    if (pdf) {
      try {
        if (
          !Number.isInteger(pdf.first) ||
          !Number.isInteger(pdf.last) ||
          pdf.first < 1 ||
          pdf.last > pdf.pages.length ||
          pdf.first > pdf.last
        )
          throw new Error("Choose a valid PDF page range.");
        pdfPassages(pages, pdf.pages.length);
      } catch (e) {
        setError((e as Error).message);
        return;
      }
    }
    if (!text || (!newSubject && (busy || activeJob)) || sending.current)
      return;
    if (!user) {
      try {
        sessionStorage.setItem("curve.chatDraft", text);
      } catch {
        /* Storage can be disabled. */
      }
      navigate(
        routeChatId ? `/auth?next=${encodeURIComponent(pathname)}` : "/auth",
      );
      return;
    }
    const learner = learnerStateRef.current;
    const requestedPath = learner.paths.find((path) => path.id === activePathLesson?.pathId);
    const placementSubject = !pdf && (!activePathLesson || requestedPath)
      ? secondaryTargetNeedingPlacement(requestedPath?.subjectLabel || text, learner.profile, learner.paths)
      : undefined;
    if (placementSubject) {
      navigate(`/paths?placement=${encodeURIComponent(placementSubject)}`, {
        state: { placementOutcome: activePathLesson ? undefined : text.slice(0, 400) },
      });
      return;
    }
    if (newSubject) {
      resetConversation();
      setSelectedSubject(newSubject);
      navigate("/", { replace: true });
    }
    primeAudio();
    sending.current = true;
    const messageId = crypto.randomUUID();
    setMessages((m) => [...m, { id: messageId, role: "user", content: text }]);
    setPrompt("");
    const navigation = loadSequence.current;
    setBusy(true);
    setCanvasOpen(true);
    setError("");
    setPlaying(false);
    try {
      let id = newSubject ? null : chatId;
      if (!id) {
        const result = await lessonRequest("create_chat", {
          requestId: crypto.randomUUID(),
          title: text.slice(0, 100),
        });
        id = result.chat.id;
        if (loadSequence.current === navigation) {
          activeChat.current = id;
          setChatId(id);
          navigate(`/c/${id}`, { replace: true });
        }
      }
      const requestId = crypto.randomUUID();
      const subject = newSubject || selectedSubject;
      const revising = Boolean(!newSubject && lesson && chatId);
      const submittedPrompt =
        subject &&
        subject !== "custom" &&
        !revising &&
        text.length + engineLabels[subject].length + 2 <= 2000
          ? `${engineLabels[subject]}: ${text}`
          : text;
      const operation = revising ? "revise" : "generate";
      const agInput = createLessonAgUIInput({
        threadId: id!,
        runId: requestId,
        prompt: submittedPrompt,
        operation,
        engine: newSubject || lesson?.engine || selectedSubject,
        beatId:
          !newSubject && lesson
            ? locate(lesson, timeRef.current).beat.id
            : undefined,
      });
      let fileId =
        pdf?.uploaded?.chatId === id ? pdf.uploaded.fileId : undefined;
      if (pdf && !fileId) {
        const upload = await lessonRequest("prepare_pdf", { chatId: id });
        const result = await supabase.storage
          .from("visual-lesson-pdfs")
          .uploadToSignedUrl(upload.path, upload.token, pdf.file, {
            contentType: "application/pdf",
          });
        if (result.error)
          throw new Error("The PDF upload failed. Please try again.");
        fileId = upload.fileId;
        if (loadSequence.current === navigation)
          setAttachment({ ...pdf, uploaded: { chatId: id!, fileId: fileId! } });
      }
      await lessonRequest(operation, {
        requestId: agInput.runId,
        ...(pdf
          ? {
              pdf: {
                fileId,
                name: pdf.file.name.slice(0, 180),
                pageCount: pdf.pages.length,
              },
              pdfPages: pages,
              pdfFocused: !!focus,
            }
          : {}),
        chatId: id,
        prompt: submittedPrompt,
        agui: agInput,
        ...(activePathLesson ? { pathLesson: activePathLesson } : {}),
        ...(revising && lesson
          ? {
              baseRevisionId: original?.id,
              ...(lesson.engine !== "custom" ? { config: lesson.config } : {}),
              beatId: locate(lesson, timeRef.current).beat.id,
              timeMs: timeRef.current,
            }
          : {}),
      });
      if (activePathLesson?.pathId && activePathLesson.lessonId) {
        void markPathLessonProgress(user.id, {
          pathId: activePathLesson.pathId,
          lessonId: activePathLesson.lessonId,
          status: "in_progress",
          linkedChatId: id!,
        }).then(setLearnerState);
      }
      const promptSubject = inferSubjectFromPrompt(submittedPrompt, subject || lesson?.engine);
      const promptAdapt = recordLocalPromptAdaptation(user.id, {
        subject: promptSubject.key,
        subjectLabel: promptSubject.label,
        prompt: submittedPrompt,
        isRevision: revising,
        exploredControls: exploring,
      });
      if (promptAdapt.event) {
        setLearnerState(promptAdapt.state);
        setAdaptationNotice(promptAdapt.event);
      }
      pendingStarts.current.set(id!, revising ? original?.id : undefined);
      if (loadSequence.current === navigation && activeChat.current === id)
        pinnedRevision.current = false;
      if (loadSequence.current !== navigation) {
        await refresh();
        return;
      }
      setAttachment(null);
      try {
        sessionStorage.removeItem("curve.chatDraft");
      } catch {
        /* Storage can be disabled. */
      }
      setNotice(
        "Your lesson is generating. You can open another chat while it works.",
      );
      await refresh();
    } catch (e) {
      if (loadSequence.current === navigation) {
        setError((e as Error).message);
        setUpgradeRequired((e as Error & { status?: number }).status === 402);
        setMessages((m) => m.filter((message) => message.id !== messageId));
        setPrompt(focus);
      }
    } finally {
      sending.current = false;
      if (loadSequence.current === navigation) setBusy(false);
    }
  };
  const activePath = learnerState.paths[0] || null;
  const quizPending =
    activePath?.quizStatus === "pending_mandatory" ||
    learnerState.profile?.quizStatus === "pending_mandatory";
  const activeSubjectInfo = inferSubjectFromPrompt(
    lesson?.title || activePath?.subjectLabel || learnerState.profile?.primarySubject || "",
    lesson?.engine || selectedSubject,
  );
  const activeSubjectTier =
    learnerState.autoAdapt.subjects[normalizeSubjectKey(activeSubjectInfo.key)]?.tier ??
    learnerState.autoAdapt.globalTier;
  useEffect(() => {
    if (!user || pathname !== "/" || routeChatId || busy || sending.current) return;
    let raw: string | null = null;
    try {
      raw = sessionStorage.getItem("curve.pendingPathLessonLaunch.v1");
      if (raw) sessionStorage.removeItem("curve.pendingPathLessonLaunch.v1");
    } catch {
      raw = null;
    }
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as {
        pathId?: string;
        lessonId?: string;
        moduleTitle?: string;
        lessonTitle?: string;
        objectives?: string[];
        difficultyTier?: 1 | 2 | 3 | 4 | 5;
        analogyHook?: string;
        recommendedEngine?: Engine;
        tailoredPrompt?: string;
      };
      if (parsed.tailoredPrompt) {
        void generate(
          undefined,
          parsed.tailoredPrompt,
          parsed.recommendedEngine || "custom",
          {
            pathId: parsed.pathId,
            lessonId: parsed.lessonId,
            moduleTitle: parsed.moduleTitle,
            lessonTitle: parsed.lessonTitle,
            objectives: parsed.objectives,
            difficultyTier: parsed.difficultyTier,
            analogyHook: parsed.analogyHook,
          },
        );
      }
    } catch {
      /* Ignore malformed pending launch payloads. */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, pathname, routeChatId]);
  const at = lesson ? locate(lesson, time) : null;
  const latestJob = jobs.find((j) => j.chat_id === chatId);
  const failure = latestJob?.status === "failed" ? latestJob : undefined;
  const lastUserPrompt =
    messages
      .slice()
      .reverse()
      .find((m) => m.role === "user")?.content || prompt;
  const isGenerating = Boolean(activeJob || (busy && sending.current));
  const activeTopic = generationTopic(
    lastUserPrompt,
    selectedSubject || lesson?.engine,
  );
  const change = (config: Config) => {
    setPlaying(false);
    if (lesson && lesson.engine !== "custom") {
      setLesson({
        ...lesson,
        config,
        beats: createLesson(lesson.engine, config).beats,
      });
      setExploring(true);
      setNotice(
        "Exploring your changes. Choose “Explain this version” for matching narration.",
      );
      seek(0);
    }
  };
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        document
          .querySelector<HTMLTextAreaElement>(
            lesson || chatId || busy ? "#followup" : "#home-prompt",
          )
          ?.focus();
      }
      if (event.key === "Escape") {
        setAccountOpen(false);
        setSidebar(false);
        setHelpOpen(false);
        setFocusMode(false);
        setComposerSettings(false);
      }
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [lesson, chatId, busy]);
  const attachButton = (
    <button
      type="button"
      className="icon-button attach-pdf"
      aria-label="Attach PDF"
      title="Attach PDF"
      disabled={busy || !!activeJob || readingPdf}
      onClick={() => {
        if (!user) {
          try {
            sessionStorage.setItem("curve.chatDraft", prompt);
          } catch {
            /* Storage may be disabled. */
          }
          navigate("/auth?next=" + encodeURIComponent(pathname));
          return;
        }
        fileInput.current?.click();
      }}
    >
      {readingPdf ? (
        <Loader2 size={17} className="spin" />
      ) : (
        <Paperclip size={17} />
      )}
    </button>
  );
  const attachmentControls = attachment && (
    <AttachmentControls
      pdf={attachment}
      onChange={setAttachment}
      disabled={busy || !!activeJob}
    />
  );
  const stageCanvasVisible = Boolean((lesson || isGenerating) && canvasOpen);
  const followUpDock = (
    <>
      {lesson &&
        !lesson.pdf &&
        at &&
        !activeJob &&
        (() => {
          const chips = deriveLessonFollowUpChips(
            lesson,
            time,
            undefined,
            learnerState.autoAdapt.enabled ? activeSubjectTier : undefined,
          );
          return (
            <div
              className="agui-followup-bar"
              aria-label="Follow-up suggestions"
            >
              {chips.map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  className="agui-chip"
                  onClick={() => {
                    setPrompt(chip.prompt);
                    requestAnimationFrame(() =>
                      document
                        .querySelector<HTMLTextAreaElement>("#followup")
                        ?.focus(),
                    );
                  }}
                >
                  {chip.label}
                </button>
              ))}
            </div>
          );
        })()}
      <form
        className={`followup-composer ${activeJob || busy ? "is-generating" : ""} ${prompt ? "has-prompt" : ""}`}
        onSubmit={generate}
      >
        {attachmentControls}
        {attachButton}
        <label htmlFor="followup" className="sr-only">
          Follow-up question
        </label>
        <textarea
          id="followup"
          wrap="soft"
          value={prompt}
          onKeyDown={composerKeyDown}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder={
            attachment || lesson?.pdf
              ? "Focus on a topic in the PDF…"
              : "Ask a follow-up…"
          }
          maxLength={2000}
          rows={1}
        />
        {activeJob ? (
          <button
            type="button"
            className="send-button"
            aria-label="Stop generating"
            onClick={() =>
              void lessonRequest("cancel", { jobId: activeJob.id })
                .then(() => {
                  setNotice(
                    "Generation stopped. Send another message to continue.",
                  );
                  return refresh();
                })
                .catch((e) => setError(e.message))
            }
          >
            <Square size={14} fill="currentColor" />
          </button>
        ) : (
          <button
            className="send-button"
            disabled={
              busy || readingPdf || (!prompt.trim() && !attachment)
            }
            aria-label="Send follow-up"
          >
            {busy ? (
              <Loader2 size={17} className="spin" />
            ) : (
              <ArrowUp size={17} />
            )}
          </button>
        )}
        <span className="followup-mode">
          <i />
          Visual tutor
          <PencilLine size={14} aria-hidden="true" />
        </span>
      </form>
      {exploring && (
        <button
          className="lesson-new"
          disabled={busy || !!activeJob}
          onClick={() =>
            void generate(
              undefined,
              "Explain this version using my updated controls",
            )
          }
        >
          Explain this version <ArrowRight size={16} />
        </button>
      )}
    </>
  );
  return (
    <div
      className={`lesson-app reference-ui chat-ui ${focusMode && !curriculum && !billing ? "lecture-focus" : ""} ${sidebar ? "sidebar-open" : ""} ${lightTheme ? "reference-light" : ""} ${lesson ? "has-lesson" : ""}`}
      data-engine={lesson?.engine || "home"}
    >
      <input
        ref={fileInput}
        hidden
        type="file"
        accept="application/pdf,.pdf"
        aria-label="PDF file"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          const seq = ++pdfRead.current;
          setReadingPdf(true);
          setError("");
          try {
            const { extractPdfPages } = await import("./pdfDocument");
            const pages = await extractPdfPages(file);
            if (!pages.some((p) => p.text.trim()))
              throw new Error(
                "This PDF contains only scanned images. Upload a searchable or OCR’d PDF for verbatim narration.",
              );
            if (seq === pdfRead.current)
              setAttachment({ file, pages, first: 1, last: pages.length });
          } catch (error) {
            if (seq === pdfRead.current)
              setError(
                (error as Error).name === "PasswordException"
                  ? "Unlock this PDF before attaching it."
                  : (error as Error).message,
              );
          } finally {
            if (seq === pdfRead.current) setReadingPdf(false);
          }
        }}
      />
      {sidebar && (
        <button
          className="sidebar-backdrop"
          aria-label="Close navigation"
          onClick={() => setSidebar(false)}
        />
      )}
      <aside
        id="chat-sidebar"
        aria-hidden={!sidebar}
        className={`lesson-sidebar ${sidebar ? "is-open" : ""}`}
      >
        <Link to="/" className="lesson-brand">
          <CurveBrandMark className="lesson-brand-mark" size={36} />
          <span>curve</span>
          <span className="brand-note">a little more clarity</span>
        </Link>
        <button className="lesson-new" onClick={newChat}>
          <Plus size={18} />
          New chat
        </button>
        <nav>
          <button
            className={curriculum ? "selected" : ""}
            onClick={() => {
              setCurriculum(!curriculum);
              if (window.innerWidth < 1100) setSidebar(false);
            }}
          >
            <BookOpen size={17} />
            Explore subjects
          </button>
          <Link
            to="/paths"
            className={pathsView ? "selected" : ""}
            onClick={() => {
              if (window.innerWidth < 1100) setSidebar(false);
            }}
          >
            <Compass size={17} />
            <span>Learning paths</span>
            {quizPending && <span className="sidebar-badge">Quiz</span>}
          </Link>
          <Link to="/lecture-notebook">
            <NotebookPen size={17} />
            Lecture notebook
          </Link>
        </nav>
        <div className="sidebar-label">
          Chats <span>{chats.length}</span>
        </div>
        <label className="chat-search">
          <Search size={15} />
          <input
            id="chat-search"
            aria-label="Search chats"
            placeholder="Search chats"
            value={chatSearch}
            onChange={(e) => setChatSearch(e.target.value)}
          />
        </label>
        <div className="lesson-chat-list">
          {chats
            .filter((c) =>
              c.title.toLowerCase().includes(chatSearch.toLowerCase()),
            )
            .map((c) => (
              <button
                key={c.id}
                className={c.id === chatId ? "selected" : ""}
                onClick={() => {
                  save();
                  if (c.id === chatId) void load(c.id);
                  navigate(`/c/${c.id}`);
                }}
              >
                <MessageSquare size={16} />
                <span>{c.title}</span>
                {jobs.some(
                  (j) =>
                    j.chat_id === c.id &&
                    ["queued", "running"].includes(j.status),
                ) && <Loader2 size={14} className="spin" />}
              </button>
            ))}
          {!chats.length && (
            <p>
              {user
                ? "Your chats will appear here."
                : "Sign in to keep your conversations."}
            </p>
          )}
          {!!chats.length &&
            !chats.some((c) =>
              c.title.toLowerCase().includes(chatSearch.toLowerCase()),
            ) && <p>No matching chats.</p>}
        </div>
        <div className="sidebar-bottom">
          {user ? (
            <button
              aria-label="Account menu"
              aria-expanded={accountOpen}
              onClick={() => setAccountOpen((v) => !v)}
            >
              <span className="avatar">
                {user.email?.slice(0, 1).toUpperCase()}
              </span>
              <span>
                {user.email?.split("@")[0]}
                <small>Account and settings</small>
              </span>
              <Settings2 size={16} />
            </button>
          ) : (
            <Link
              className="signin-link"
              to={
                (routeChatId || billing)
                  ? `/auth?next=${encodeURIComponent(pathname)}`
                  : "/auth"
              }
            >
              Log in <ArrowRight size={16} />
            </Link>
          )}
          {accountOpen && user && (
            <div className="account-menu">
              <Link to="/onboarding" onClick={() => { setAccountOpen(false); if (window.innerWidth < 1100) setSidebar(false); }}>Learning profile & setup</Link>
              <Link to="/subscription" onClick={() => { setAccountOpen(false); if (window.innerWidth < 1100) setSidebar(false); }}>Manage plan</Link>
              <Link to="/privacy">Privacy policy</Link>
              <button onClick={() => void signOut().then(() => navigate("/"))}>
                Log out
              </button>
            </div>
          )}
          <div className="sidebar-legal">
            <Link to="/cover">About Curve</Link>
            <Link to="/privacy">Privacy</Link>
            <Link to="/terms">Terms</Link>
          </div>
        </div>
      </aside>
      <div className="lesson-main">
        <header className="lesson-header">
          <div className="header-breadcrumb">
            <button
              className="icon-button"
              aria-label="Open navigation"
              aria-expanded={sidebar}
              aria-controls="chat-sidebar"
              onClick={() => setSidebar((v) => !v)}
            >
              <PanelLeft size={17} />
            </button>
            <button className="header-home" onClick={newChat}>
              <CurveBrandMark className="lesson-brand-mark" size={24} />
              <span>Curve</span> <span className="header-model">Visual tutor</span>
            </button>
            {billing && <span className="billing-crumb">/ &nbsp; Billing</span>}
            {!billing && lesson && (
              <>
                <span className="breadcrumb-divider">/</span>
                <button
                  className="header-topic"
                  onClick={() => setCurriculum(!curriculum)}
                >
                  {lesson.title}
                  <ChevronDown size={13} />
                </button>
              </>
            )}
          </div>
          <div className="header-tools">
            {(user || learnerState.profile?.completed) && !billing && (
              <AutoAdaptControl
                autoAdapt={learnerState.autoAdapt}
                activeSubject={activeSubjectInfo.label}
                recentNotice={adaptationNotice}
                onDismissNotice={() => setAdaptationNotice(null)}
                onUpdate={async (update) => {
                  const next = await updateAutoAdaptSettings(user?.id, update);
                  setLearnerState(next);
                }}
              />
            )}
            <button
              className="icon-button"
              aria-label="Help"
              onClick={() => setHelpOpen((v) => !v)}
            >
              <HelpCircle size={17} />
            </button>
            {!billing && <><button
              className="icon-button"
              aria-label="Search or ask a question"
              onClick={() =>
                document
                  .querySelector<HTMLTextAreaElement>(
                    lesson || chatId || busy ? "#followup" : "#home-prompt",
                  )
                  ?.focus()
              }
            >
              <Search size={17} />
            </button>
            <span className="keyboard-hint">⌘ K</span></>}
            <button
              className="icon-button theme-switch"
              aria-label={lightTheme ? "Use dark theme" : "Use light theme"}
              onClick={() => setLightTheme((v) => !v)}
            >
              {lightTheme ? <Sun size={17} /> : <Moon size={17} />}
            </button>
            {!billing && chatId && (
              <button
                className="icon-button"
                aria-label="Archive lesson chat"
                onClick={() =>
                  void lessonRequest("archive", { chatId })
                    .then(() => {
                      newChat();
                      return refresh();
                    })
                    .catch((e) => setError(e.message))
                }
              >
                <Archive size={17} />
              </button>
            )}
            {!billing && lesson && (
              <button
                className="canvas-toggle"
                aria-pressed={canvasOpen}
                onClick={() => {
                  setFocusMode(false);
                  setCanvasOpen((v) => !v);
                }}
              >
                <PanelRight size={16} />
                {canvasOpen ? "Hide canvas" : "Open canvas"}
              </button>
            )}
            {!user && (
              <Link
                to={
                  (routeChatId || billing)
                    ? `/auth?next=${encodeURIComponent(pathname)}`
                    : "/auth"
                }
                className="chat-login"
              >
                Log in
              </Link>
            )}
          </div>
        </header>
        {helpOpen && (
          <section
            className="reference-help"
            role="dialog"
            aria-label="How to use Curve"
          >
            <button
              className="icon-button"
              onClick={() => setHelpOpen(false)}
              aria-label="Close help"
            >
              <X size={16} />
            </button>
            <h2>A lesson you can play with.</h2>
            <p>
              Ask a question. Play the explanation, move through the timeline,
              and change the controls to explore your own version.
            </p>
            <p>
              Use Explore subjects to browse topics. Sign in to generate and
              save personalized lessons.
            </p>
          </section>
        )}
        {!billing && error && (
          <div className="lesson-error" role="alert">
            {error}
            {upgradeRequired && (
              <Link to="/subscription" className="chat-upgrade">
                Choose a plan <ArrowRight size={14} />
              </Link>
            )}
            <button onClick={() => setError("")} aria-label="Dismiss error">
              <X size={16} />
            </button>
          </div>
        )}
        {billing ? <LectureBilling key={user?.id ?? "guest"} /> : pathsView ? (
          <div className="lesson-paths-scroll">
            <LearningPathsView
              key={`${user?.id ?? "guest"}:${pathname}:${search}`}
              requestedSubject={new URLSearchParams(search).get("placement")}
              userId={user?.id}
              learnerState={learnerState}
              selectedPathId={selectedPathId}
              onStateChange={setLearnerState}
              onStartLesson={(pathLesson, path, mod) => {
                const brief: PathLessonBrief = {
                  pathId: path.id,
                  lessonId: pathLesson.id,
                  moduleTitle: mod.title,
                  lessonTitle: pathLesson.title,
                  objectives: pathLesson.objectives,
                  difficultyTier: pathLesson.difficultyTier,
                  analogyHook: pathLesson.analogyHook,
                };
                pendingPathLesson.current = brief;
                void generate(
                  undefined,
                  pathLesson.tailoredPrompt,
                  pathLesson.recommendedEngine,
                  brief,
                );
              }}
              onOpenChat={(id) => navigate(`/c/${id}`)}
            />
          </div>
        ) : curriculum ? (
          <section className="curriculum-view">
            <KnowledgeTree
              onSelect={chooseSubject}
              onStart={(engine, title) =>
                void generate(undefined, `Teach me ${title}.`, engine)
              }
              chats={chats.filter((c) => c.active_revision_id)}
              onOpen={(id) => navigate(`/c/${id}`)}
            />
          </section>
        ) : !lesson && !chatId && !messages.length && !busy && !activeJob ? (
          <section className="lesson-home">
            <div className="lesson-start">
              <LearningSketch />
              <h1>What would you like to learn today?</h1>
              <p className="lesson-start-description">
                Ask a question or attach a PDF to start an interactive lesson.
              </p>
              <form
                className={`hero-composer ${prompt ? "has-prompt" : ""}`}
                onSubmit={generate}
              >
                {attachmentControls}
                <label htmlFor="home-prompt" className="sr-only">
                  What would you like to understand?
                </label>
                <textarea
                  id="home-prompt"
                  wrap="soft"
                  value={prompt}
                  onKeyDown={composerKeyDown}
                  onChange={(e) => setPrompt(e.target.value)}
                  maxLength={2000}
                  placeholder={
                    attachment
                      ? "Read the selected pages, or enter a topic to focus on…"
                      : selectedSubject
                        ? `Ask a question about ${engineLabels[selectedSubject].toLowerCase()}…`
                        : "Ask a question…"
                  }
                  rows={1}
                />
                <div className="composer-actions">
                  {attachButton}
                  <button
                    className="send-button"
                    disabled={
                      busy || readingPdf || (!prompt.trim() && !attachment)
                    }
                    aria-label="Generate lesson"
                  >
                    <span>Generate lesson</span>
                    <ArrowUp size={17} aria-hidden="true" />
                  </button>
                </div>
              </form>
              {(!user || (access && !access.member && !access.firstUsed && !access.trialUsed)) && <Link className="free-lesson-note" to="/pricing">Your first lesson is free. No card required.</Link>}
              <div className="tutor-mode">
                {selectedSubject ? engineLabels[selectedSubject] : "Visual tutor"}
                <button
                  className="icon-button"
                  aria-label="Tutor settings"
                  onClick={() => setComposerSettings((v) => !v)}
                >
                  <SlidersHorizontal size={13} />
                </button>
                {composerSettings && (
                  <label className="composer-settings">
                    <input
                      type="checkbox"
                      checked={!muted}
                      onChange={(e) => setMuted(!e.target.checked)}
                    />
                    Play lesson narration
                  </label>
                )}
              </div>
              {(() => {
                const nextUp = findNextUpLesson(activePath);
                if (quizPending) {
                  return (
                    <div className="curve-path-callout is-quiz-pending">
                      <div className="callout-lead">
                        <AutoAdaptWaveSvg enabled={true} tier={activeSubjectTier} size={26} />
                        <div className="callout-copy">
                          <span className="callout-label">Calibration quiz pending</span>
                          <strong>Finish your 2-minute placement check</strong>
                          <span>
                            Unlocks full {activePath?.subjectLabel || "learning"} modules and precision Auto-Adapt.
                          </span>
                        </div>
                      </div>
                      <div className="callout-actions">
                        <Link to="/onboarding?step=quiz" className="paths-primary-btn compact">
                          Start quiz now →
                        </Link>
                        {activePath && (
                          <Link to="/paths" className="paths-secondary-btn">
                            Open path
                          </Link>
                        )}
                      </div>
                    </div>
                  );
                }
                if (activePath && nextUp) {
                  return (
                    <div className="curve-path-callout">
                      <div className="callout-lead">
                        <AutoAdaptWaveSvg enabled={true} tier={activeSubjectTier} size={26} />
                        <div className="callout-copy">
                          <span className="callout-label">
                            Up next · {activePath.subjectLabel} · L{activeSubjectTier}
                          </span>
                          <strong>{nextUp.lesson.title}</strong>
                          <span>{nextUp.module.title} · {nextUp.lesson.estimatedMinutes} min</span>
                        </div>
                      </div>
                      <div className="callout-actions">
                        <button
                          type="button"
                          className="paths-primary-btn compact"
                          onClick={() => {
                            const brief: PathLessonBrief = {
                              pathId: activePath.id,
                              lessonId: nextUp.lesson.id,
                              moduleTitle: nextUp.module.title,
                              lessonTitle: nextUp.lesson.title,
                              objectives: nextUp.lesson.objectives,
                              difficultyTier: nextUp.lesson.difficultyTier,
                              analogyHook: nextUp.lesson.analogyHook,
                            };
                            pendingPathLesson.current = brief;
                            void generate(
                              undefined,
                              nextUp.lesson.tailoredPrompt,
                              nextUp.lesson.recommendedEngine,
                              brief,
                            );
                          }}
                        >
                          <Play size={13} /> Start lesson
                        </button>
                        <Link to="/paths" className="paths-secondary-btn">
                          View path
                        </Link>
                      </div>
                    </div>
                  );
                }
                if (user) {
                  return (
                    <div className="curve-path-callout">
                      <div className="callout-lead">
                        <AutoAdaptWaveSvg enabled={true} tier={activeSubjectTier} size={26} />
                        <div className="callout-copy">
                          <span className="callout-label">Personalized paths & Auto-Adapt</span>
                          <strong>Tailor Curve to your skills & goals</strong>
                          <span>
                            2-minute interactive setup + adaptive knowledge calibration.
                          </span>
                        </div>
                      </div>
                      <div className="callout-actions">
                        <Link to="/onboarding" className="paths-primary-btn compact">
                          Personalize path →
                        </Link>
                      </div>
                    </div>
                  );
                }
                return (
                  <Link className="onboarding-entry-note" to="/onboarding">
                    Personalize your learning path →
                  </Link>
                );
              })()}
            </div>
          </section>
        ) : (
          <div
            className={`lesson-session ${(lesson || isGenerating) && canvasOpen ? "canvas-is-open" : ""}`}
          >
            <div className="lesson-conversation">
              {messages.length ? (
                messages
                  .filter(
                    (m) => m.role === "user" || m.revision_id !== original?.id,
                  )
                  .map((m) => (
                    <article key={m.id} className={`lesson-message ${m.role}`}>
                      {m.role !== "user" && (
                        <div className="assistant-name">
                          <CurveBrandMark className="lesson-brand-mark" size={20} />Curve
                        </div>
                      )}
                      <p>{m.content}</p>
                      {m.revision_id && (
                        <button
                          className="text-button"
                          onClick={() =>
                            chatId && void load(chatId, m.revision_id)
                          }
                        >
                          Open this lesson <ArrowRight size={14} />
                        </button>
                      )}
                    </article>
                  ))
              ) : (
                <article className="lesson-message assistant">
                  <small>CURVE</small>
                  <p>
                    Try the controls, step through the explanation, or ask me to
                    explore your lesson.
                  </p>
                </article>
              )}
              {lesson && at && (
                <div className="tutor-transcript">
                  <div className="assistant-name">
                    <CurveBrandMark className="lesson-brand-mark" size={20} />Curve
                  </div>
                  <button
                    className={`lesson-artifact ${canvasOpen ? "is-compact" : ""}`}
                    onClick={() => {
                      setFocusMode(false);
                      setCanvasOpen((v) => !v);
                    }}
                  >
                    <PanelRight size={21} />
                    <span>
                      <strong>{lesson.title}</strong>
                      <small>
                        {lesson.beats.length} lesson steps
                      </small>
                    </span>
                    <ArrowRight size={17} />
                  </button>
                  {(() => {
                    const beatStarts: number[] = [];
                    let acc = 0;
                    for (const item of lesson.beats) {
                      beatStarts.push(acc);
                      acc += item.durationMs;
                    }
                    const earlierHidden = Math.max(0, at.index - 1);
                    const startVisible = showAllEarlier ? 0 : earlierHidden;
                    return (
                      <>
                        {earlierHidden > 0 && (
                          <button
                            type="button"
                            className="earlier-steps-toggle"
                            aria-expanded={showAllEarlier}
                            onClick={() => setShowAllEarlier((v) => !v)}
                          >
                            {showAllEarlier
                              ? "▾ Hide earlier steps"
                              : `▴ Earlier in this lesson · ${earlierHidden} ${earlierHidden === 1 ? "step" : "steps"}`}
                          </button>
                        )}
                        {lesson.beats.slice(startVisible, at.index + 1).map((b, relIdx) => {
                          const i = startVisible + relIdx;
                          const isCurrent = i === at.index;
                          if (!isCurrent) {
                            return (
                              <button
                                type="button"
                                className="earlier-step"
                                key={b.id}
                                title="Jump to this step"
                                onClick={() => jump(beatStarts[i] ?? 0)}
                              >
                                {b.narration}
                              </button>
                            );
                          }
                          const { spoken, upcoming } = splitNarrationProgress(
                            b.narration,
                            at.progress,
                            true,
                          );
                          return (
                            <p className="current" key={b.id}>
                              <span className="narration-spoken">{spoken}</span>
                              {upcoming && (
                                <>
                                  {" "}
                                  <span className="narration-upcoming">{upcoming}</span>
                                </>
                              )}
                            </p>
                          );
                        })}
                      </>
                    );
                  })()}
                  <button className="speaking-pill" onClick={togglePlay}>
                    <AudioLines size={15} />
                    {playing
                      ? muted || failedAudio || exploring || !audio[at.beat.id]
                        ? "Playing"
                        : "Speaking"
                      : "Ready to explain"}
                    <strong>{playing ? "Pause" : "Play"}</strong>
                  </button>
                  {isGenerating && (
                    <span className="generating-inline-pill" role="status">
                      <span className="generating-inline-dot" aria-hidden="true" />
                      Planning how to show it…
                    </span>
                  )}
                </div>
              )}
              {isGenerating && !canvasOpen && !lesson && (
                <div className="chat-thinking">
                  <GenerationAnimation
                    topic={activeTopic}
                    stage={activeJob?.stage}
                  />
                </div>
              )}
              {busy && !activeJob && !sending.current && (
                <p className="lesson-notice" role="status">
                  Opening your chat…
                </p>
              )}
              {notice && (
                <p className="lesson-notice" role="status">
                  {notice}
                </p>
              )}
              {lesson && access?.firstUsed && !access.member && <Link className="free-lesson-note" to="/subscription">{access.trialUsed ? "View lecture plans" : "Start a seven-day trial to create your next lesson"} →</Link>}
              {failure && (
                <p className="lesson-error">
                  {failure.error ||
                    "Generation failed. Send your question again to retry."}
                </p>
              )}
              {revisions.length > 1 && (
                <label className="revision-select">
                  <GitBranch size={15} />
                  Version
                  <select
                    value={original?.id || ""}
                    onChange={(e) =>
                      chatId && void load(chatId, e.target.value)
                    }
                  >
                    {revisions.map((r, i) => (
                      <option key={r.id} value={r.id}>
                        Version {revisions.length - i} · {r.title}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <div ref={conversationEnd} />
              {!stageCanvasVisible && followUpDock}
            </div>
            {stageCanvasVisible && (
              <section
                className={`lesson-stage ${isGenerating && !lesson ? "is-generating" : ""}`}
                aria-label="Interactive lesson canvas"
              >
                {isGenerating && !lesson ? (
                  <>
                    <div className="stage-heading">
                      <div className="lesson-title-group">
                        <span className={`engine-icon engine-${activeTopic}`}>
                          {activeTopic === "algorithms" ? (
                            <Code2 size={18} />
                          ) : activeTopic === "music" ? (
                            <Music2 size={18} />
                          ) : activeTopic === "geometry" ? (
                            <Triangle size={18} />
                          ) : activeTopic === "projectile" ? (
                            <Orbit size={18} />
                          ) : activeTopic === "breadboard" ? (
                            <CircuitBoard size={18} />
                          ) : activeTopic === "language" ? (
                            <Languages size={18} />
                          ) : (
                            <ImageIcon size={18} />
                          )}
                        </span>
                        <span className="lesson-type">LESSON</span>
                        <h1>
                          {generatingStageTitles[activeTopic]}
                        </h1>
                      </div>
                    </div>
                    <div className="stage-generating-canvas">
                      <GenerationAnimation topic={activeTopic} stage={activeJob?.stage} />
                    </div>
                  </>
                ) : (
                  lesson &&
                  at && (
                    <>
                      <div className="stage-heading">
                        <div className="lesson-title-group">
                          <span
                            className={`engine-icon engine-${lesson.engine}`}
                          >
                            {lesson.engine === "algorithms" ? (
                              <Code2 size={18} />
                            ) : lesson.engine === "music" ? (
                              <Music2 size={18} />
                            ) : lesson.engine === "geometry" ? (
                              <Triangle size={18} />
                            ) : lesson.engine === "projectile" ? (
                              <Orbit size={18} />
                            ) : lesson.engine === "breadboard" ? (
                              <CircuitBoard size={18} />
                            ) : lesson.engine === "language" ? (
                              <Languages size={18} />
                            ) : (
                              <ImageIcon size={18} />
                            )}
                          </span>
                          <span className="lesson-type">LESSON</span>
                          <h1>{lesson.title}</h1>
                        </div>
                        <div className="lesson-toolbar">
                          <button
                            className="toolbar-pause"
                            aria-label={
                              playing ? "Pause narration" : "Play narration"
                            }
                            onClick={togglePlay}
                          >
                            {playing ? (
                              <Pause size={15} />
                            ) : (
                              <Volume2 size={15} />
                            )}
                          </button>
                          <span
                            className="step-ring"
                            aria-label={`Step ${at.index + 1} of ${lesson.beats.length}`}
                          >
                            <svg
                              viewBox="0 0 32 32"
                              width="30"
                              height="30"
                              aria-hidden="true"
                            >
                              <circle
                                cx="16"
                                cy="16"
                                r="13.5"
                                fill="none"
                                stroke="var(--line)"
                                strokeWidth="2.3"
                              />
                              <circle
                                cx="16"
                                cy="16"
                                r="13.5"
                                fill="none"
                                stroke="var(--mint)"
                                strokeWidth="2.3"
                                strokeLinecap="round"
                                strokeDasharray={84.823}
                                strokeDashoffset={
                                  84.823 *
                                  (1 - (at.index + 1) / lesson.beats.length)
                                }
                                transform="rotate(-90 16 16)"
                              />
                            </svg>
                            <span className="step-ring-num">
                              {at.index + 1}
                            </span>
                          </span>
                          <button
                            className="continue-button"
                            onClick={() => {
                              if (at.index === lesson.beats.length - 1) {
                                setCurriculum(true);
                              } else jump(at.start + at.beat.durationMs);
                            }}
                          >
                            {at.index === lesson.beats.length - 1
                              ? "Explore more"
                              : "Continue"}
                            <ArrowRight size={15} />
                          </button>
                        </div>
                      </div>
                      <div className="canvas-instruction">
                        <p className="stage-instruction-copy">
                          {STAGE_INSTRUCTIONS[lesson.engine] || at.beat.title}
                        </p>
                        <div className="stage-instruction-actions">
                          <label className="chapter-picker">
                            <span>
                              {at.index + 1} / {lesson.beats.length}
                            </span>
                            <select
                              aria-label="Jump to chapter"
                              value={at.index}
                              onChange={(e) =>
                                jump(
                                  lesson.beats
                                    .slice(0, Number(e.target.value))
                                    .reduce(
                                      (sum, beat) => sum + beat.durationMs,
                                      0,
                                    ),
                                )
                              }
                            >
                              {lesson.beats.map((beat, index) => (
                                <option key={beat.id} value={index}>
                                  {beat.title}
                                </option>
                              ))}
                            </select>
                          </label>
                          <button
                            className="icon-button lecture-focus-toggle"
                            aria-label={
                              focusMode ? "Exit focus view" : "Focus on lecture"
                            }
                            title={
                              focusMode ? "Exit focus view" : "Focus on lecture"
                            }
                            aria-pressed={focusMode}
                            onClick={() => setFocusMode(!focusMode)}
                          >
                            {focusMode ? (
                              <Minimize2 size={18} />
                            ) : (
                              <Maximize2 size={18} />
                            )}
                          </button>
                        </div>
                      </div>
                      <nav
                        className="chapter-rail"
                        aria-label="Lesson chapters"
                      >
                        {lesson.beats.map((beat, index) => (
                          <button
                            key={beat.id}
                            aria-current={
                              index === at.index ? "step" : undefined
                            }
                            aria-label={`Chapter ${index + 1}: ${beat.title}`}
                            title={beat.title}
                            className={index < at.index ? "complete" : ""}
                            onClick={() =>
                              jump(
                                lesson.beats
                                  .slice(0, index)
                                  .reduce(
                                    (sum, item) => sum + item.durationMs,
                                    0,
                                  ),
                              )
                            }
                          >
                            <i
                              style={{
                                transform: `scaleX(${index < at.index ? 1 : index === at.index ? at.progress : 0})`,
                              }}
                            />
                          </button>
                        ))}
                      </nav>
                      <div className="scene-container">
                        {lesson.pdf && at.beat.sourcePage ? (
                          <PdfLecturePage
                            url={pdfUrl}
                            page={at.beat.sourcePage}
                            name={lesson.pdf.name}
                            text={at.beat.narration}
                          />
                        ) : (
                          <LessonScene
                            lesson={lesson}
                            time={time}
                            onConfigChange={change}
                            onAskFollowup={(text) => {
                              setFocusMode(false);
                              setPlaying(false);
                              setPrompt(text);
                              requestAnimationFrame(() =>
                                document
                                  .querySelector<HTMLTextAreaElement>(
                                    "#followup",
                                  )
                                  ?.focus(),
                              );
                            }}
                            fetchPronunciationAudio={(word, language, signal) =>
                              requestVoiceSpeech(
                                word,
                                signal,
                                language.split("-")[0].toLowerCase(),
                              )
                            }
                            playing={playing}
                            speed={speed}
                            muted={muted}
                          />
                        )}
                      </div>
                      {isMotionLesson(lesson) && (
                        <MotionVideoDownload key={lesson.id} lesson={lesson} audio={audio} />
                      )}
                      <div
                        className={`lesson-caption ${showCaptions || failedAudio || (focusMode && !audio[at.beat.id]) ? "visible" : ""}`}
                        aria-live={playing ? "off" : "polite"}
                      >
                        <Captions size={17} aria-hidden="true" />
                        <div>
                          <h2>Transcript</h2>
                          <p>{at.beat.narration}</p>
                        </div>
                      </div>
                      {chatId && !exploring && !audio[at.beat.id] && (
                        <p className="lesson-notice" role="status">
                          This chapter’s narration is being prepared. You can
                          follow the captions while it’s recording.
                        </p>
                      )}
                      {failedAudio && (
                        <p className="lesson-notice" role="status">
                          This chapter’s audio is unavailable. Captions will
                          continue until the next chapter.
                        </p>
                      )}
                      <footer className="lesson-player">
                        <input
                          aria-label="Lesson timeline"
                          type="range"
                          min={0}
                          max={at.total}
                          step={10}
                          value={time}
                          onChange={(e) => {
                            jump(+e.target.value);
                          }}
                        />
                        <div>
                          <div className="player-actions">
                            <button
                              className="icon-button"
                              aria-label="Previous step"
                              onClick={() => {
                                jump(
                                  lesson.beats
                                    .slice(0, Math.max(0, at.index - 1))
                                    .reduce((n, b) => n + b.durationMs, 0),
                                );
                              }}
                            >
                              <ArrowLeft size={18} />
                            </button>
                            <button
                              className="play-button"
                              aria-label={
                                playing ? "Pause lesson" : "Play lesson"
                              }
                              onClick={togglePlay}
                            >
                              {playing ? (
                                <Pause size={20} />
                              ) : (
                                <Play size={20} />
                              )}
                            </button>
                            <button
                              className="icon-button"
                              aria-label="Next step"
                              onClick={() => {
                                jump(at.start + at.beat.durationMs);
                              }}
                            >
                              <ArrowRight size={18} />
                            </button>
                            <span className="player-time">
                              {format(time)} <span>/ {format(at.total)}</span>
                            </span>
                          </div>
                          <div className="player-options">
                            <button
                              className="icon-button"
                              aria-label="Show captions"
                              title="Captions"
                              aria-pressed={showCaptions}
                              onClick={() => setShowCaptions(!showCaptions)}
                            >
                              <Captions size={18} />
                            </button>
                            <label>
                              <span className="sr-only">Playback speed</span>
                              <select
                                value={speed}
                                onChange={(e) => setSpeed(+e.target.value)}
                              >
                                {[0.75, 1, 1.25, 1.5, 2].map((v) => (
                                  <option key={v} value={v}>
                                    {v}×
                                  </option>
                                ))}
                              </select>
                            </label>
                            <button
                              className="icon-button"
                              onClick={() => setMuted((v) => !v)}
                              aria-label={
                                muted ? "Unmute narration" : "Mute narration"
                              }
                            >
                              {muted ? (
                                <VolumeX size={18} />
                              ) : (
                                <Volume2 size={18} />
                              )}
                            </button>
                            <span>
                              {audio[at.beat.id] && !failedAudio && !exploring
                                ? "Narrated"
                                : "Visual + captions"}
                            </span>
                          </div>
                        </div>
                      </footer>
                      {at.beat.question && (
                        <div className="prediction-gate">
                          <span className="lesson-eyebrow">YOUR TURN</span>
                          <h3>{at.beat.question.prompt}</h3>
                          <div>
                            {at.beat.question.options.map((o, i) => (
                              <button
                                className={
                                  answers[at.beat.id] === i ? "chosen" : ""
                                }
                                key={o}
                                onClick={() => {
                                  setAnswers((a) => ({
                                    ...a,
                                    [at.beat.id]: i,
                                  }));
                                }}
                              >
                                <span>{String.fromCharCode(65 + i)}</span>
                                {o}
                                {answers[at.beat.id] === i && (
                                  <Check size={15} />
                                )}
                              </button>
                            ))}
                          </div>
                          {answers[at.beat.id] !== undefined && (
                            <p role="status">
                              {answers[at.beat.id] === at.beat.question.answer
                                ? "That’s right. "
                                : "Try again. "}
                              {at.beat.question.explanation}
                            </p>
                          )}
                          <button
                            className="text-button"
                            onClick={() => {
                              jump(at.start + at.beat.durationMs);
                            }}
                          >
                            Skip question <ArrowRight size={14} />
                          </button>
                        </div>
                      )}
                      <details className="lesson-transcript">
                        <summary>
                          Transcript & sources <ChevronDown size={15} />
                        </summary>
                        {lesson.beats.map((b, i) => (
                          <button
                            key={b.id}
                            onClick={() => {
                              jump(
                                lesson.beats
                                  .slice(0, i)
                                  .reduce((n, v) => n + v.durationMs, 0),
                              );
                            }}
                          >
                            <strong>{b.title}</strong>
                            <span>{b.narration}</span>
                          </button>
                        ))}
                        {lesson.sources.map((s) => (
                          <a
                            href={s.url}
                            key={s.url}
                            target="_blank"
                            rel="noreferrer"
                          >
                            {s.title} ↗
                          </a>
                        ))}
                      </details>
                    </>
                  )
                )}
                <div className="stage-followup-dock">{followUpDock}</div>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
