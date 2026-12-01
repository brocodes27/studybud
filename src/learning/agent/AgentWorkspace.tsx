import { useAnalytics } from '../../hooks/useAnalytics';
import { defaultRoutine } from '../../../supabase/functions/_shared/study-routines';
import { GuidedToday } from './GuidedToday';
import { MemoryPanel, RoutinePanel } from './StudySettings';
import { StudyTasks } from './StudyTasks';
import { createTabSelectionQueue } from './tabSelectionQueue';
import { buildSemesterSchedule, localDate } from './semesterPlanner';
import ReactMarkdown from 'react-markdown';
import { AssessmentView, ResearchView } from './AssessmentView';
import type { AssessmentDraftCache } from './useAssessmentDraft';
import { topicConfirmed, assessmentLabel, assessmentForSession, type AssessmentArtifact, type ResearchStatus } from '../../../supabase/functions/_shared/learning-workflows';
import { useEffect, useRef, useState, FormEvent, KeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  CalendarDays,
  Home,
  Settings2,
  FileText,
  LogOut,
  Mic,
  MicOff,
  NotebookPen,
  Paperclip,
  PhoneOff,
  Plus,
  Send,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { useStudyPreferences } from '../StudyPreferences';
import { confirmMaterial, fetchLibrary, fetchMaterial } from '../api';
import type { Material, StudySession } from '../model';
import { MaterialUpload } from '../Workspace';
import {
  type AgentAction,
  type Citation,
  type SemesterPlan,
  type StudyPlan,
  type StudyPlanStep,
  type WorkspaceTool,
  type WorkspaceEvent,
  type WorkspaceMessage,
  type WorkspaceSnapshot,
  type WorkspaceThread,
  emptyWorkspace,
  mergeWorkspaceMessages,
} from './contracts';
import {
  activateWorkspaceArtifact,
  executeWorkspaceTool,
  loadWorkspaceSnapshot,
  sendWorkspaceMessage,
} from './api';
import { useVoice } from './useVoice';
import {
  ExplanationView,
  MaterialView,
  ProgressView,
  SessionView,
  StudyPlanBanner,
} from './WorkspaceViews';
import { HomeView } from './DashboardHome';

import { CurveMark } from '../Preview';
import { CurveOrb } from './CurveOrb';
import { ActivityTabs } from './ActivityTabs';


import './workspace.css';
import './study-flow.css';

export function AgentWorkspace() {
  const { user, fullName } = useAuth();
  const { track } = useAnalytics();
  const preferences = useStudyPreferences();
  const [snapshot, setSnapshot] = useState<WorkspaceSnapshot | null>(null);
  const [thread, setThread] = useState<WorkspaceThread>({
    id: 'local',
    state: emptyWorkspace(),
    updated_at: new Date().toISOString(),
  });
  const [messages, setMessages] = useState<WorkspaceMessage[]>([]);
  const [runningActions, setRunningActions] = useState<AgentAction[]>([]);
  const [streamingText, setStreamingText] = useState<string>('');
  const [input, setInput] = useState<string>('');
  const [busy, setBusy] = useState<boolean>(false);
  const operationRef = useRef(false);
  const assessmentDrafts = useRef<AssessmentDraftCache>(new Map());
  useEffect(() => { assessmentDrafts.current.clear(); },[user?.id]);
  const [research,setResearch] = useState<ResearchStatus | undefined>();
  const [actionError,setActionError] = useState('');
  const navigationVersion = useRef(0);
  const savedActiveId = useRef<string | null>(null);
  const visitedActivities = useRef(new Set<string | null>());
  const [activityRevision, setActivityRevision] = useState(0);
  const tabSelection = useRef<ReturnType<typeof createTabSelectionQueue> | null>(null);
  if (!tabSelection.current) tabSelection.current = createTabSelectionQueue(
    async id => {
      await activateWorkspaceArtifact(id);
      savedActiveId.current = id;
    },
    (error, id) => {
      setThread(current => current.state.activeId === id
        ? { ...current, state: { ...current.state, activeId: savedActiveId.current } }
        : current);
      setActionError(error instanceof Error ? error.message : 'Could not save this tab. Please retry.');
    },
  );
  useEffect(() => () => tabSelection.current?.clearPending(), []);
  const [workspaceLoading, setWorkspaceLoading] = useState(true);
  const [workspaceError, setWorkspaceError] = useState('');
  const [workspaceRevision, setWorkspaceRevision] = useState(0);
  const loadedUserRef = useRef<string | null>(null);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [setupRequested, setSetupRequested] = useState(false);
  const [lastFailedTool, setLastFailedTool] = useState<WorkspaceTool | null>(null);
  const [mobileTab, setMobileTab] = useState<'chat' | 'workspace'>('workspace');

  // Library & sessions data for home state & fallback
  const [materials, setMaterials] = useState<Material[]>([]);
  const [sessions, setSessions] = useState<StudySession[]>([]);
  const [libraryLoading, setLibraryLoading] = useState(true);
  const [libraryError, setLibraryError] = useState('');
  const [libraryRevision, setLibraryRevision] = useState(0);
  const [showUpload, setShowUpload] = useState<boolean>(false);
  const [semesterPlan, setSemesterPlan] = useState<SemesterPlan | null>(() => {
    if (!user) return null;
    try {
      const raw = localStorage.getItem(`curve:semester-plan:${user.id}`);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [userCourses, setUserCourses] = useState<string[]>(preferences?.courses || []);

  // LearningEntry has already fetched these preferences before mounting us.
  useEffect(() => {
    if (preferences) setUserCourses(preferences.courses);
    const remotePlan = preferences?.onboarding_answers?.semester_plan as unknown as SemesterPlan | undefined;
    if (!remotePlan) return;
    setSemesterPlan(remotePlan);
    if (user) {
      try {
        localStorage.setItem(`curve:semester-plan:${user.id}`, JSON.stringify(remotePlan));
      } catch {}
    }
  }, [preferences, user?.id]);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Auto-scroll chat on new message or streaming delta
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streamingText, runningActions, busy]);

  // Reload the library independently so retries preserve the conversation.
  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    setLibraryLoading(true);
    setLibraryError('');
    // Load materials and past sessions
    fetchLibrary(user.id)
      .then((data) => {
        if (cancelled) return;
        setMaterials(data.materials);
        setSessions(data.sessions);
      })
      .catch(() => {
        if (!cancelled)
          setLibraryError(
            'Your library could not load. Try again to pick up where you left off.'
          );
      })
      .finally(() => {
        if (!cancelled) setLibraryLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user?.id, libraryRevision]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    if (loadedUserRef.current !== user.id) {
      loadedUserRef.current = user.id;
      setMessages([]);

      setThread({ id: 'local', state: emptyWorkspace(), updated_at: new Date().toISOString() });
    }
    setWorkspaceLoading(true);
    setWorkspaceError('');
    // Load workspace agent state
    loadWorkspaceSnapshot()
      .then((snap) => {
        if (cancelled) return;
        setResearch(snap.research);
        setSnapshot(snap);
        savedActiveId.current = snap.thread.state.activeId;
        setThread(snap.thread);
        setMessages(current => mergeWorkspaceMessages(current, snap.messages));
      })
      .catch(() => {
        if (!cancelled) setWorkspaceError('Your saved conversation could not load. Please retry.');
      })
      .finally(() => { if (!cancelled) setWorkspaceLoading(false); });

    return () => {
      cancelled = true;
    };
  }, [user?.id, workspaceRevision]);

  const handleEvent = (event: WorkspaceEvent, refreshLibrary = true) => {
    if (event.type === 'text') {
      setStreamingText((prev) => prev + event.text);
    } else if (event.type === 'action') {
      setRunningActions((prev) => {
        const filtered = prev.filter((a) => a.id !== event.action.id);
        return event.action.status === 'completed'
          ? filtered
          : [...filtered, event.action];
      });
    } else if (event.type === 'state') {
      savedActiveId.current = event.thread.state.activeId;
      setThread(event.thread);
      if (event.thread.state.activeId) setMobileTab('workspace');
    } else if (event.type === 'done') {
      if (refreshLibrary) {
        setLibraryRevision(value => value + 1);
        setActivityRevision(value => value + 1);
      }
      if (event.snapshot) {
        setResearch(event.snapshot.research);
        setSnapshot(event.snapshot);
        savedActiveId.current = event.snapshot.thread.state.activeId;
        setThread(event.snapshot.thread);
        setMessages(current => mergeWorkspaceMessages(current, event.snapshot.messages));
      }
      setStreamingText('');
      setRunningActions([]);
    } else if (event.type === 'error') {
      setActionError(event.error);
      setStreamingText('');
      setRunningActions([]);
    }
  };

  const handleSendMessage = async (textToSend?: string, signal?: AbortSignal) => {
    const text = (textToSend ?? input).trim();
    if (!text || operationRef.current || workspaceLoading || workspaceError) return;

    operationRef.current = true;
    setActionError('');

    setInput('');
    setBusy(true);
    setStreamingText('');

    // Optimistically show user message
    const tempUserMsg: WorkspaceMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: text,
      created_at: new Date().toISOString(),
    };
    tempUserMsg.request_id = tempUserMsg.id;
    setMessages((prev) => [...prev, tempUserMsg]);

    try {
      await tabSelection.current!.flush();
      const snap = await sendWorkspaceMessage(text, handleEvent, signal, tempUserMsg.id);
      if (snap) {
        setResearch(snap.research);
        setSnapshot(snap);
        setThread(snap.thread);
        setMessages(current => mergeWorkspaceMessages(current, snap.messages));
        return [...snap.messages].reverse().find(message => message.role === 'assistant' && message.request_id === tempUserMsg.id)?.content || null;
      }
    } catch (err) {
      if (signal?.aborted) return null;
      const errText =
        err instanceof Error ? err.message : 'Could not complete action.';
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: errText,
          created_at: new Date().toISOString(),
        },
      ]);
    } finally {
      operationRef.current = false;
      setBusy(false);
      setStreamingText('');
      setRunningActions([]);
    }
  };

  const voice = useVoice({ onMessage: (text, signal) => handleSendMessage(text, signal), busy: busy || workspaceLoading || !!workspaceError });

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSendMessage();
    }
  };

  const runTool = async (tool: WorkspaceTool) => {
    if (operationRef.current || workspaceLoading || workspaceError) throw new Error('Please wait for the current action to finish.');

    operationRef.current = true; setBusy(true); setActionError(''); setLastFailedTool(null);
    try { await tabSelection.current!.flush(); await track('curve_study_action',{action:tool.name,status:'started'}); await executeWorkspaceTool(tool,handleEvent); await track('curve_study_action',{action:tool.name,status:'completed'}); }
    catch(e) { void track('curve_study_action',{action:tool.name,status:'failed'}); setLastFailedTool(tool); setActionError(e instanceof Error ? e.message : 'Could not finish. Please retry.'); throw e; }
    finally { operationRef.current=false;setBusy(false);setStreamingText('');setRunningActions([]); }
  };
  const launchTool = (tool: WorkspaceTool) => { void runTool(tool).catch(()=>{}); };

  const handleSelectTab = async (artifactId: string | null) => {
    if (operationRef.current) return;

    if (thread.state.checkpointId) {
      const target = artifacts.find(a => a.id === artifactId);
      const isCurrentCheck = target && ((target.kind === 'session' && target.sessionId === thread.state.checkpointId) || (target.kind === 'assessment' && target.sessionIds.includes(thread.state.checkpointId)));
      if (!isCurrentCheck) {
        const confirmQuit = artifactId === null || window.confirm("You have an independent check in progress. Would you like to end the check and switch activities?");
        if (!confirmQuit) return;
        operationRef.current = true; setBusy(true); setActionError(''); setLastFailedTool(null);
        try {
          await tabSelection.current!.flush();
          await activateWorkspaceArtifact(artifactId, event => handleEvent(event, false), true);
          savedActiveId.current = artifactId;
        } catch (e) {
          setActionError(e instanceof Error ? e.message : 'Could not switch tabs.');
        } finally {
          operationRef.current = false; setBusy(false);
        }
        return;
      }
    }
    if (artifactId === thread.state.activeId) return;
    // Navigation stays local; saves are serialized and coalesced in the background.
    navigationVersion.current += 1;
    setThread(current => ({ ...current, state: { ...current.state, activeId: artifactId } }));
    setActionError('');
    tabSelection.current!.select(artifactId);
  };

  const handleQuitCheckpoint = () => runTool({ name: 'cancel_checkpoint', args: {} });
  const handleCloseTab = (artifactId: string) => runTool({ name: 'close_artifact', args: { artifactId } });

  // Refresh completed background work on return and while the dashboard is open.
  // A response started before a foreground action must never overwrite that action.
  useEffect(() => {
    if (!user || workspaceLoading || workspaceError) return;
    let cancelled=false;
    const refresh=async()=>{
      if(operationRef.current || tabSelection.current!.pending || document.visibilityState==='hidden')return;
      const before=thread.updated_at;
      const navigation = navigationVersion.current;
      try {const snap=await loadWorkspaceSnapshot();if(cancelled || operationRef.current || tabSelection.current!.pending || navigation !== navigationVersion.current)return;
        setThread(current=>current.updated_at===before ? snap.thread : current);
        setResearch(snap.research);
        setSnapshot(snap);
        setMessages(current=>mergeWorkspaceMessages(current,snap.messages));
      }catch{/* Existing saved work stays visible; foreground retry remains available. */}
    };
    const timer=window.setInterval(()=>void refresh(),30000);
    const visible=()=>{void refresh();};window.addEventListener('focus',visible);document.addEventListener('visibilitychange',visible);
    return()=>{cancelled=true;clearInterval(timer);window.removeEventListener('focus',visible);document.removeEventListener('visibilitychange',visible);};
  },[user?.id,workspaceLoading,workspaceError,thread.updated_at]);

  const handlePlanStepClick = (step: StudyPlanStep) => {
    if (step.materialId) {
      launchTool({
        name: 'start_guided_study',
        args: {
          materialId: step.materialId,
          topic: step.topic,
          mode: step.kind === 'checkpoint' ? 'checkpoint' : 'practice',
        },
      });
    } else {
      launchTool({
        name: 'open_assessment',
        args: {
          mode: 'exam',
          goal: `Prepare for ${step.topic}`,
          topic: step.topic,
        },
      });
    }
  };

  const handleStartPlanStep = (step: StudyPlanStep) => {
    handlePlanStepClick(step);
  };

  const handleSaveSemesterPlan = async (newPlan: SemesterPlan, newStudyPlan: StudyPlan) => {
    if (!user) return;
    const { data: current, error: readError } = await supabase
      .from('curve_study_preferences').select('onboarding_answers').eq('user_id', user.id).maybeSingle();
    if (readError) throw new Error('Could not load your plan. Please retry.');
    const existingAnswers = (current?.onboarding_answers as Record<string, unknown>) || {};
    const { error: saveError } = await supabase.from('curve_study_preferences').update({
      courses: newPlan.courses.map(c => c.course),
      daily_minutes: newPlan.dailyMinutes || 30,
      exam_date: newPlan.exams.filter(e => !e.isRecent && e.date >= localDate()).sort((a, b) => a.date.localeCompare(b.date))[0]?.date || null,
      onboarding_answers: { ...existingAnswers, semester_plan: newPlan, day_one_plan: newStudyPlan, semester_stage: newPlan.stage },
    }).eq('user_id', user.id).select('user_id').single();
    if (saveError) throw new Error('Could not save your updated plan. Your answers are still here.');
    setSetupRequested(false);
    requestAnimationFrame(()=>document.getElementById('guided-next-action')?.focus());
    setSemesterPlan(newPlan);
    setUserCourses(newPlan.courses.map(course => course.course));
    try { localStorage.setItem(`curve:semester-plan:${user.id}`, JSON.stringify(newPlan)); } catch {}
    setThread(prev => ({ ...prev, state: { ...prev.state, plan: newStudyPlan, semesterPlan: newPlan } }));

    const assistantMsg: WorkspaceMessage = {
      id: crypto.randomUUID(),
      role: 'assistant',
      content: `I've updated your semester plan across **${newPlan.courses.map((c) => c.course).join(', ')}** around your remaining exams and study routine. We've built in **${newPlan.breaks.restDaysPerWeek} weekly rest day(s)** and pre-exam buffers so you don't burn out.\n\n${newStudyPlan.steps.length ? `Your next focus session is on **${newStudyPlan.steps[0].topic}**. Start from your dashboard.` : 'Today is reserved for your exam or rest. Your next study block is already scheduled.'}`,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, assistantMsg]);
  };

  useEffect(() => {
    const refresh = () => {
      if (!semesterPlan || !semesterPlan.courses.length || semesterPlan.roadmap[0]?.date === localDate() || operationRef.current) return;
      const updated = buildSemesterSchedule(semesterPlan, semesterPlan.dailyMinutes || 30);
      void handleSaveSemesterPlan(updated.semesterPlan, updated.studyPlan).catch(() => setActionError('Your daily plan could not refresh. Please retry from Adjust Plan & Exams.'));
    };
    refresh();
    window.addEventListener('focus', refresh);
    const timer = window.setInterval(refresh, 60000);
    return () => { window.removeEventListener('focus', refresh); window.clearInterval(timer); };
  }, [semesterPlan, user?.id]);

  const handleOpenMaterial = (m: Material) => launchTool({name:'open_material',args:{materialId:m.id}});
  const handleOpenSession = (sessionId:string) => launchTool({name:'resume_session',args:{sessionId}});
  const handleStartPracticeFromMaterial = (material:Material,topic:string) => launchTool(topicConfirmed(material.metadata,topic) ? {name:'start_guided_study',args:{materialId:material.id,topic}} : {name:'open_assessment',args:{goal:`Study ${topic}`,materialId:material.id,topic}});
  const handleOpenCitation = (c:Citation) => launchTool({name:'open_material',args:{materialId:c.materialId,page:c.page}});

  // Active artifact
  const artifacts = thread.state.artifacts || [];
  const activeArtifact = artifacts.find((a) => a.id === thread.state.activeId);
  const activeActivityId = activeArtifact?.id || null;
  useEffect(()=>{
    const canvas = document.getElementById('study-canvas');
    canvas?.focus({preventScroll:true});
  },[activeActivityId]);
  visitedActivities.current.add(activeActivityId);
  const visitedArtifacts = [undefined, ...artifacts].filter(artifact => visitedActivities.current.has(artifact?.id || null));
  const activityTitle = (artifact: typeof artifacts[number]) => artifact.kind === 'assessment' ? assessmentLabel(artifact) : artifact.title;

  return (
    <div
      className={`learn agent-workspace-container ${activeArtifact ? 'has-artifact' : 'is-dashboard'} ${messages.length || busy ? 'has-conversation' : 'is-welcome'}`}
      data-mobile-view={mobileTab}
      data-assistant-open={assistantOpen || voice.state !== 'disconnected'}
    >
      <header className="agent-app-header">
        <Link className="learn-brand" to="/" aria-label="Curve dashboard">
          <CurveMark />
          <span className="rail-brand-name">curve</span>
        </Link>
        <nav aria-label="Workspace">
          <Link className="active" aria-current="page" to="/" title="Dashboard">
            <Home size={20} /><span>Today</span>
          </Link>
          <Link to="/library" title="Library"><BookOpen size={20} /><span>Library</span></Link>
          <Link to="/courses" title="Courses"><FileText size={20} /><span>Courses</span></Link>
          <Link to="/lecture-notebook" title="Lecture notebook"><NotebookPen size={20} /><span>Lecture notebook</span></Link>
          <Link to="/progress" title="Progress"><TrendingUp size={20} /><span>Progress</span></Link>
          <Link to="/map" title="Learning stages"><CalendarDays size={20} /><span>Topic map</span></Link>
        </nav>
        <Link
          className="agent-account"
          to="/settings"
          aria-label="Account settings"
        >
          <Settings2 size={17} />
          <span className="user-avatar">
            {(fullName || user?.email || 'S')[0].toUpperCase()}
          </span>
        </Link>
      </header>
      {/* Mobile Switcher */}
      <nav className="agent-mobile-tabs" aria-label="View selection">
        <button
          className={`mobile-tab-btn ${mobileTab === 'workspace' ? 'active' : ''}`}
          aria-pressed={mobileTab === 'workspace'}
          onClick={() => setMobileTab('workspace')}
        >
          Dashboard
        </button>
        <button
          className={`mobile-tab-btn ${mobileTab === 'chat' ? 'active' : ''}`}
          aria-pressed={mobileTab === 'chat'}
          onClick={() => setMobileTab('chat')}
        >
          Conversation {messages.length > 0 && `(${messages.length})`}
        </button>
      </nav>

      {/* Conversation and voice assistant */}
      <aside className="agent-chat-pane" id="curve-assistant">
        <header className="chat-pane-header">
          <div className="chat-header-brand">
            <Sparkles size={16} />
            <strong>Your study companion</strong>
          </div>
          <div className="chat-header-actions">
            <Link to="/library" className="nav-link-subtle" title="Library">
              <BookOpen size={16} />
            </Link>
            <Link to="/progress" className="nav-link-subtle" title="Progress">
              <TrendingUp size={16} />
            </Link>
          </div>
        </header>

        <div className="assistant-greeting">
          <div><h1>Curve</h1><p>Ask about your notes, plan, or a difficult topic.</p></div>
        </div>
        {/* Living Curve Orb Stage */}
        {voice.state !== 'disconnected' && <section
          className={`orb-hero-stage state-${voice.state}`}
          aria-label="Curve Voice Orb"
        >
          <CurveOrb
            state={voice.state}
            isMuted={voice.isMuted}
            size={156}
            onClick={() => {
              if (voice.state !== 'disconnected') {
                voice.disconnect();
              } else {
                void voice.connect();
              }
            }}
          />
          <div className="orb-status-details">
            <div className="orb-status-badge">
              <span className={`orb-status-light ${voice.state}`} />
              <span className="orb-status-text">
                {voice.state === 'connecting'
                    ? 'Connecting…'
                    : voice.state === 'listening'
                      ? 'Listening'
                      : voice.state === 'working'
                        ? 'Synthesizing'
                        : voice.state === 'speaking'
                          ? 'Speaking'
                          : 'Muted'}
              </span>
            </div>
            <p className="orb-caption">
              {voice.state === 'connecting'
                  ? 'Connecting voice…'
                : voice.state === 'listening'
                  ? 'Speak your goal or question naturally'
                  : voice.state === 'speaking'
                    ? 'Tap orb anytime to interrupt'
                    : voice.state === 'working'
                      ? 'Reasoning over materials…'
                      : 'Microphone is currently muted'}
            </p>

              <div className="orb-quick-controls">
                <button
                  type="button"
                  className={`orb-btn-compact ${voice.isMuted ? 'active-mute' : ''}`}
                  onClick={voice.toggleMute}
                  title={
                    voice.isMuted ? 'Unmute microphone' : 'Mute microphone'
                  }
                >
                  {voice.isMuted ? <MicOff size={13} /> : <Mic size={13} />}
                  <span>{voice.isMuted ? 'Unmute' : 'Mute'}</span>
                </button>
                <button
                  type="button"
                  className="orb-btn-compact end-call"
                  onClick={voice.disconnect}
                  title="End voice session"
                >
                  <PhoneOff size={13} />
                  <span>End call</span>
                </button>
              </div>
          </div>

          {/* Live Transcript ticker directly beneath the orb */}
          {voice.liveTranscript && (
            <div className="orb-live-ticker">
              <span className="ticker-dot" />
              <p className="ticker-text">{voice.liveTranscript}</p>
            </div>
          )}
        </section>}

        {/* Scrollable messages */}
        <div className="chat-messages-container" role="log" aria-label="Study conversation" aria-live="polite">
          {actionError && (
            <div role="alert" className="learn-error" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <span>{actionError}</span>
            {lastFailedTool && <button type="button" className="learn-button subtle small" disabled={busy} onClick={()=>launchTool(lastFailedTool)}>Try again</button>}
              {thread.state.checkpointId && (
                <button
                  type="button"
                  className="learn-button subtle small"
                  disabled={busy}
                  onClick={() => { void handleQuitCheckpoint().catch(() => {}); }}
                  style={{ flexShrink: 0, padding: '4px 10px', fontSize: '12px' }}
                >
                  Quit independent check
                </button>
              )}
            </div>
          )}
          {workspaceLoading && <p role="status">Loading your conversation…</p>}
          {voice.error && <p role="alert" className="learn-error">{voice.error}</p>}
          {workspaceError && (
            <div role="alert" className="learn-error">
              {workspaceError}{' '}
              <button type="button" onClick={() => setWorkspaceRevision(value => value + 1)}>Retry</button>
            </div>
          )}
          {!workspaceLoading && !workspaceError && messages.length === 0 && !streamingText && (
            <div className="chat-proactive-kickoff">
              <h3>{semesterPlan ? 'Your plan is ready.' : 'Start with your semester.'}</h3>
              <p>{semesterPlan ? 'Ask a question here, or follow your next study step.' : 'Add your subjects and exams to get a study plan.'}</p>
              <button type="button" className="learn-button subtle" disabled={busy} onClick={() => { void handleSelectTab(null); setMobileTab('workspace'); }}>
                {semesterPlan ? 'Open today’s plan' : 'Set up my plan'}
              </button>
            </div>
          )}

          {messages.map((m) => (
            <div key={m.id} className={`message-bubble ${m.role}`}>
              <div className="message-content"><ReactMarkdown>{m.content}</ReactMarkdown></div>
              {m.role === 'assistant' && m.request_id && artifacts.filter(a => a.kind === 'explanation' && a.ui && a.id.startsWith(`explanation:${m.request_id}:`)).map(a => (
                <button key={a.id} type="button" className="learn-button subtle" disabled={busy || workspaceLoading} onClick={() => { void handleSelectTab(a.id); setMobileTab('workspace'); }}>
                  Explore {a.title} interactively
                </button>
              ))}
              <span className="message-time">
                {new Date(m.created_at).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </div>
          ))}

          {busy && !streamingText && <div className="message-bubble assistant typing-bubble" role="status" aria-label="Curve is thinking"><span className="typing-dots" aria-hidden="true"><i/><i/><i/></span><span>Curve is {runningActions.length ? 'preparing your workspace' : 'thinking'}…</span></div>}

          {/* Running Action Badges */}
          {runningActions.map((action) => (
            <div
              key={action.id}
              className={`action-status-card ${action.status}`}
            >
              <span>{action.name.replace(/_/g, ' ')}…</span>
            </div>
          ))}

          {/* Assistant Streaming Response */}
          {streamingText && (
            <div className="message-bubble assistant">
              <div className="message-content"><ReactMarkdown>{streamingText}</ReactMarkdown></div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Composer */}
        <div className="chat-composer-wrap">
          <form
            className="composer-form"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              void handleSendMessage();
            }}
          >
            <button
              type="button"
              className="composer-tool-btn"
              title="Add course notes"
              onClick={() => setShowUpload(true)}
            >
              <Paperclip size={16} />
            </button>

            <textarea
              ref={textareaRef}
              aria-label="Message Curve"
              rows={1}
              className="composer-textarea"
              placeholder={
                thread.state.checkpointId
                  ? 'Independent check: type A, B, C, or D…'
                  : 'Ask Curve…'
              }
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={busy || workspaceLoading || !!workspaceError}
            />

            {/* Talk to Curve (Voice toggle) */}
            <button
              type="button"
              className={`voice-toggle-btn ${
                voice.state !== 'disconnected' ? 'active' : ''
              }`}
              onClick={() => {
                if (voice.state !== 'disconnected') {
                  voice.disconnect();
                } else {
                  void voice.connect();
                }
              }}
              title="Talk to Curve with voice"
            >
              <Mic size={15} />
              <span>{voice.state !== 'disconnected' ? 'Active' : 'Talk'}</span>
            </button>

            <button
              type="submit"
              className="composer-send-btn"
              disabled={!input.trim() || busy || workspaceLoading || !!workspaceError}
              title="Send"
            >
              <Send size={15} />
            </button>
          </form>
        </div>
      </aside>

      {/* Study activity and artifact workspace */}
      <main className="agent-working-pane">
        <a className="flow-skip-link" href="#study-canvas">Skip to study space</a>
        <ActivityTabs artifacts={artifacts} activeId={activeArtifact?.id} busy={busy || workspaceLoading} reviewedIds={thread.state.reviewedArtifactIds} onSelect={id => { void handleSelectTab(id); }} onClose={id => { void handleCloseTab(id).catch(() => {}); }}/>
        <header className="workspace-toolbar">
          <span className="workspace-activity-title">{activeArtifact ? activityTitle(activeArtifact) : 'Your study space'}</span>
          {activeArtifact && activeArtifact.kind !== 'session' && !(activeArtifact.kind === 'assessment' && activeArtifact.status === 'assessing') && (
            <div className="workspace-toolbar-artifact-actions">
              <button
                type="button"
                className="workspace-end-activity-button"
                disabled={busy}
                onClick={() => { void handleCloseTab(activeArtifact.id).catch(() => {}); }}
                aria-label={`Quit ${activityTitle(activeArtifact)}`}
                title="End this activity and return to Today"
              >
                <LogOut size={13} />
                <span>{activeArtifact.kind === 'assessment' ? 'Leave activity' : 'Close activity'}</span>
              </button>

            </div>
          )}
          <button type="button" className="assistant-toggle" aria-controls="curve-assistant" aria-expanded={assistantOpen} onClick={() => { setAssistantOpen(!assistantOpen); setMobileTab(assistantOpen ? 'workspace' : 'chat'); }}>Ask Curve</button>
          <details className="workspace-options">
            <summary>Options</summary>
            <div className="workspace-options-panel">
              <button type="button" disabled={busy || workspaceLoading} onClick={e=>{e.currentTarget.closest('details')!.open=false;setShowUpload(true);}}><Plus size={16}/> Add material</button>
              <button type="button" disabled={busy || workspaceLoading} onClick={e=>{e.currentTarget.closest('details')!.open=false;setSetupRequested(true);void handleSelectTab(null);}}><CalendarDays size={16}/> Adjust semester plan & exams</button>
              <button type="button" disabled={busy || workspaceLoading} onClick={e=>{e.currentTarget.closest('details')!.open=false;launchTool({name:'open_assessment',args:{mode:'exam',goal:'Prepare for my upcoming exam based on what I already know.'}});}}>Prepare for an exam</button>
              <button type="button" disabled={busy || workspaceLoading} onClick={e=>{e.currentTarget.closest('details')!.open=false;launchTool({name:'open_exam_results',args:{goal:'Review an exam I took outside Curve and fix the gaps.'}});}}>Add external exam result</button>
              <MemoryPanel memory={thread.state.learningMemory} busy={busy} onAction={runTool}/>
              <RoutinePanel routine={{...(thread.state.studyRoutine || defaultRoutine(Intl.DateTimeFormat().resolvedOptions().timeZone)),enabled:research?.enabled ?? false}} busy={busy || !research} onAction={runTool}/>
              <div className="workspace-research-settings">

                <p className="research-status" role="status">{!research ? 'Loading research…' : research.enabled ? research.status === 'ready' ? 'Research is ready in your activities' : research.status === 'running' ? 'Research in progress' : research.status === 'failed' ? 'Research will retry automatically' : 'Research scheduled' : 'Research paused'}</p>
                {research?.error && <p className="research-notice">{research.error}</p>}
              </div>
            </div>
          </details>
        </header>
        {actionError && (
          <div role="alert" className="learn-error workspace-action-error" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <span>{actionError}</span>
            {lastFailedTool && <button type="button" className="learn-button subtle small" disabled={busy} onClick={()=>launchTool(lastFailedTool)}>Try again</button>}
            {thread.state.checkpointId && (
              <button
                type="button"
                className="learn-button subtle small"
                disabled={busy}
                onClick={() => { void handleQuitCheckpoint().catch(() => {}); }}
                style={{ flexShrink: 0, padding: '4px 10px', fontSize: '12px' }}
              >
                Quit independent check
              </button>
            )}
          </div>
        )}
        {busy && <p role="status" className="workspace-running">Preparing your next step…</p>}
        {activeArtifact && thread.state.plan && <details className="session-plan-details"><summary>Your study plan</summary><StudyPlanBanner plan={thread.state.plan} onStepClick={handlePlanStepClick}/></details>}

        {/* Working Area Canvas View */}
        <div className="agent-view-canvas" id="study-canvas" role="tabpanel" aria-labelledby={`activity-tab-${activeArtifact?.id || 'today'}`} tabIndex={-1}>
          {visitedArtifacts.map(artifact => {
            const selected = (artifact?.id || null) === activeActivityId;
            const activeArtifact = artifact;
            return <div key={artifact?.id || 'today'} hidden={!selected}>
          {activeArtifact ? (
            activeArtifact.kind === 'assessment' ? (
              <AssessmentView onUpload={()=>setShowUpload(true)} drafts={assessmentDrafts.current} revision={String(activityRevision)} key={activeArtifact.id} artifact={activeArtifact} materials={materials} busy={busy} onAction={runTool}/>
            ) : activeArtifact.kind === 'research' ? (
              <ResearchView key={activeArtifact.id} artifact={activeArtifact} busy={busy} reviewed={!!thread.state.reviewedArtifactIds?.includes(activeArtifact.id)} onStart={()=>launchTool({name:'start_guided_study',args:{artifactId:activeArtifact.id,materialId:activeArtifact.materialId,topic:activeArtifact.topic}})} onHide={()=>launchTool({name:'hide_suggestion',args:{artifactId:activeArtifact.id}})} onNext={()=>launchTool({name:'review_artifact',args:{artifactId:activeArtifact.id}})} onClose={()=>{ void handleCloseTab(activeArtifact.id).catch(() => {}); }}/>
            ) : activeArtifact.kind === 'material' ? (
              <>
              <button type="button" className="learn-button subtle" disabled={busy} onClick={() => { void handleSelectTab(null); }}>Back to today’s plan</button>
              <MaterialView
                materialId={activeArtifact.materialId}
                initialPage={activeArtifact.page}
                onSaved={() => setLibraryRevision(r => r + 1)}
                onStartPractice={handleStartPracticeFromMaterial}
              />
              </>
            ) : activeArtifact.kind === 'session' ? (() => {
              const currentSession = sessions.find(s => s.id === activeArtifact.sessionId);
              const linkedAssessment = currentSession ? assessmentForSession(artifacts.filter((a): a is AssessmentArtifact => a.kind === 'assessment'),currentSession) : undefined;
              const readyAssessment = linkedAssessment?.status === 'ready' ? linkedAssessment : undefined;
              let nextTopicName: string | null = null;
              let targetStepIdx = 0;
              if (readyAssessment) {
                const sessionTopic = (activeArtifact.title || '').trim().toLowerCase();
                const currentIdx = (readyAssessment.steps || []).findIndex(
                  (st) => st.topic.trim().toLowerCase() === sessionTopic
                );
                if (currentIdx !== -1) {
                  const nextIdx = currentIdx + 1;
                  if (nextIdx < (readyAssessment.steps?.length || 0)) {
                    targetStepIdx = nextIdx;
                    nextTopicName = readyAssessment.steps![nextIdx].topic;
                  } else {
                    targetStepIdx = currentIdx;
                  }
                }
              }
              return (
                <SessionView
                  onNextStudy={s=>{
                    if (s.mode==='practice') launchTool({name:'start_practice',args:{materialId:s.material_id,topic:s.topic,mode:'checkpoint'}});
                    else if (s.results?.some(r=>!r.correct || r.assisted)) launchTool({name:'explain',args:{materialId:s.material_id,topic:s.topic}});
                    else launchTool({name:'resolve_task',args:{artifactId:activeArtifact.id}});
                  }}
                  revision={String(activityRevision)}
                  key={activeArtifact.sessionId}
                  sessionId={activeArtifact.sessionId}
                  onReturnToPlan={
                    readyAssessment
                      ? () => {
                          sessionStorage.setItem(`curve:assessment-step:${readyAssessment.id}`, String(targetStepIdx));
                          void handleSelectTab(readyAssessment.id);
                        }
                      : () => { void handleSelectTab(null); }
                  }
                  onQuit={() => handleCloseTab(activeArtifact.id)}
                  returnToPlanLabel={readyAssessment ? undefined : "Back to today’s plan →"}
                  nextTopic={nextTopicName}
                  onCompleted={(s) => {
                    void track('curve_study_completed',{mode:s.mode,questionCount:s.results?.length || 0,correctWithoutHelp:s.results?.filter(r=>r.correct && !r.assisted).length || 0});
                    setSessions((prev) => [
                      s,
                      ...prev.filter((x) => x.id !== s.id),
                    ]);
                    const correct = s.results?.filter((r) => r.correct).length ?? 0;
                    const total = s.results?.length ?? 5;
                    if (readyAssessment && nextTopicName) {
                      void handleSendMessage(
                        `I completed the gap check for ${s.topic} (${correct}/${total} correct). Ready to move to the next topic: ${nextTopicName}.`
                      );
                    } else if (readyAssessment) {
                      void handleSendMessage(
                        `I completed the final gap check for ${s.topic} (${correct}/${total} correct). Review my recorded results and recommend the next action based on any remaining gaps.`
                      );
                    }
                    // The saved result drives the daily recommendation without navigating away from it.
                  }}
                />
              );
            })() : activeArtifact.kind === 'explanation' ? (
              <>
              <ExplanationView
                title={activeArtifact.title}
                text={activeArtifact.text}
                citations={activeArtifact.citations}
                ui={activeArtifact.ui}
                onOpenCitation={handleOpenCitation}
              />
              <section className="guided-continuation" aria-label="Next learning step"><strong>Try the idea yourself</strong><p>You’ve read the explanation. Work through a few questions with help available, then check what you remember.</p><div className="guided-actions"><button type="button" className="learn-button dark" disabled={busy} onClick={()=>launchTool({name:'start_practice',args:{materialId:activeArtifact.citations[0]?.materialId,topic:activeArtifact.title,mode:'practice'}})}>Try a few questions</button><button type="button" className="text-button" disabled={busy} onClick={()=>{void handleSelectTab(null);}}>Save and finish for now</button></div></section>
              </>
            ) : activeArtifact.kind === 'progress' ? (
              <ProgressView sessions={sessions} />
            ) : null
          ) : (
            <HomeView
              researchDesk={!workspaceLoading && !workspaceError && !libraryLoading && !libraryError ? <><GuidedToday materials={materials} sessions={sessions} state={thread.state} plan={semesterPlan} research={research} busy={busy} onAction={launchTool} onOpen={id=>{void handleSelectTab(id);}} onSession={handleOpenSession} onSetup={()=>setSetupRequested(true)} onUpload={()=>setShowUpload(true)}/><StudyTasks onRetry={(id,tool)=>{void (async()=>{await runTool({name:'resolve_task',args:{artifactId:id}});await runTool(tool);})().catch(()=>{});}} tasks={snapshot?.tasks} state={thread.state} sessions={sessions} research={research} busy={busy} onOpen={id=>{void handleSelectTab(id);}} onAction={launchTool}/></> : undefined}
              guided
              setupRequested={setupRequested}
              onSetupFinished={()=>setSetupRequested(false)}

              onLoadMaterial={material => fetchMaterial(material.id, user!.id)}
              onConfirmMaterial={async material => {
                if (!user) throw new Error('Sign in again to save your topics.');
                const saved = await confirmMaterial(user.id, material);
                setMaterials(current => current.map(item => item.id === saved.id ? saved : item));
              }}
              firstName={fullName?.trim().split(/\s+/)[0] || 'friend'}
              loading={libraryLoading}
              error={libraryError}
              busy={busy}
              semesterPlan={semesterPlan}
              initialCourses={userCourses}
              onSaveSemesterPlan={handleSaveSemesterPlan}
              onStartPlanStep={handleStartPlanStep}
              onReviewExam={(exam) => launchTool({ name: 'open_exam_results', args: { goal: `Review ${exam.title} (${exam.course}, ${exam.date}) and identify gaps. Unfinished revision is not evidence of mastery.`, topic: exam.topics.join(', ') } })}
              onRetry={() => setLibraryRevision((value) => value + 1)}
              materials={materials}
              sessions={sessions}
              onOpenMaterial={handleOpenMaterial}
              onOpenSession={handleOpenSession}
              onUploadClick={() => setShowUpload(true)}
              onPromptClick={(p) => {
                setAssistantOpen(true);
                setMobileTab('chat');
                void handleSendMessage(p);
              }}
            />
          )}
            </div>;
          })}
        </div>
      </main>

      {/* Upload Modal */}
      {showUpload && (
        <MaterialUpload
          onClose={() => setShowUpload(false)}
          onSaved={(newMat) => {
            setShowUpload(false);
            setLibraryRevision(value => value + 1);
            setMaterials((prev) => [newMat, ...prev.filter(material => material.id !== newMat.id)]);
            if (activeArtifact?.kind === 'assessment' && activeArtifact.status === 'setup') return;
            if (semesterPlan) handleOpenMaterial(newMat);
            else void handleSelectTab(null);
          }}
        />
      )}
    </div>
  );
}

export default AgentWorkspace;
