import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { GuidedToday } from '../src/learning/agent/GuidedToday';
import { StudyTasks } from '../src/learning/agent/StudyTasks';
import { MemoryPanel, RoutinePanel } from '../src/learning/agent/StudySettings';
import { emptyWorkspace, type SemesterPlan, type WorkspaceTool } from '../src/learning/agent/contracts';
import type { Material, StudySession } from '../src/learning/model';
import type { LearningMemory } from '../supabase/functions/_shared/learning-memory';
import { defaultRoutine, type StudyRoutine } from '../supabase/functions/_shared/study-routines';
import type { ResearchArtifact, ResearchStatus } from '../supabase/functions/_shared/learning-workflows';
import '../src/index.css';
import '../src/learning/learning.css';
import '../src/learning/agent/workspace.css';
import '../src/learning/agent/study-flow.css';

const now = new Date(2026, 9, 29, 12);
const source: Material = {id: 'sample-calculus', title: 'Calculus lecture notes', created_at: '2026-10-28T12:00:00Z', extracted_text: 'A limit describes the value a function approaches.', metadata: {course: 'Calculus', semester: 'Semester 1', confirmed: true, topics: ['Limits and continuity'], pages: [{page: 1, text: 'A limit describes the value a function approaches.'}]}};
const plan: SemesterPlan = {semester: 'Semester 1', dailyMinutes: 20, stage: 'mid', stageLabel: 'Mid semester', courses: [{course: 'Calculus', taughtTopics: ['Limits and continuity']}], exams: [{id: 'exam', title: 'Calculus quiz', course: 'Calculus', date: '2026-10-30', topics: ['Limits and continuity']}], breaks: {restDaysPerWeek: 1, preExamBufferHours: 24}, roadmap: [{date: '2026-10-29', dayLabel: 'Today', type: 'study', title: 'Study limits', course: 'Calculus', topics: ['Limits and continuity'], minutes: 20}], createdAt: '2026-10-28T12:00:00Z', updatedAt: '2026-10-28T12:00:00Z'};
const brief: ResearchArtifact = {id: 'sample-brief', kind: 'research', title: 'Limits and continuity', topic: 'Limits and continuity', materialId: source.id, text: 'A limit describes the value a function approaches. Compare the two sides of a point before deciding whether its limit exists.', sources: [{title: 'Sample lecture notes', url: 'https://example.com/lecture-notes'}], createdAt: '2026-10-29T07:00:00Z'};
const savedSession: StudySession = {id: 'sample-session', material_id: source.id, topic: 'Limits and continuity', mode: 'practice', questions: [{id: 'q1', topic: 'Limits and continuity', question: 'What does a limit describe?', options: ['What a function approaches', 'How many variables a function has'], page: 1}], answers: {q1: 0}, hints: [], results: null, completed_at: null, created_at: '2026-10-28T12:00:00Z'};
const initialMemory: LearningMemory = {observations: [{key: 'focus_blocks', kind: 'preference', statement: 'I prefer 20-minute study blocks.', adjustment: 'Use shorter focused sessions.', focusMinutes: 20, evidence: [{requestId: 'sample', sessionId: 'sample', quote: 'I prefer 20-minute study blocks.', at: '2026-10-28T12:00:00Z'}]}]};

function Preview() {
  const [scenario, setScenario] = useState('planned');
  const [state, setState] = useState({...emptyWorkspace(), artifacts: [brief]});
  const [memory, setMemory] = useState(initialMemory);
  const [routine, setRoutine] = useState(defaultRoutine('Asia/Kolkata'));
  const [panel, setPanel] = useState<'today' | 'setup' | 'explanation' | 'session' | 'brief'>('today');
  const [notice, setNotice] = useState('');
  const materials = scenario === 'empty' ? [] : [scenario === 'scope' ? {...source, metadata: {...source.metadata, confirmed: false}} : source];
  const sessions = scenario === 'pending' ? [savedSession] : scenario === 'completed' ? [{...savedSession, completed_at: new Date(2026, 9, 29, 11).toISOString(), results: [{question_id: 'q1', correct: true, assisted: false, expected: 'What a function approaches', explanation: 'A limit describes the approached value.', quote: 'A limit describes the value a function approaches.', page: 1}]}] : [];
  const currentPlan = ['empty', 'scope'].includes(scenario) ? null : scenario === 'rest' ? {...plan, roadmap: [{...plan.roadmap[0], type: 'rest' as const}]} : plan;
  const research: ResearchStatus = {enabled: true, status: scenario === 'failed' ? 'failed' : 'ready', ...(scenario === 'failed' ? {error: 'New research could not finish. Your saved notes are available.'} : {})};
  async function action(tool: WorkspaceTool) {
    if (tool.name === 'update_learning_memory') {
      const {key, statement, forget} = tool.args;
      setMemory(current => ({observations: current.observations.filter(item => !(forget && item.key === key)).map(item => item.key === key ? {...item, statement: String(statement), evidence: [{requestId: 'sample-correction', sessionId: 'sample-correction', quote: String(statement), at: now.toISOString()}]} : item)}));
    } else if (tool.name === 'set_study_routine') setRoutine(tool.args.routine as StudyRoutine);
    else if (tool.name === 'hide_suggestion') setState(current => ({...current, hiddenSuggestions: [{materialId: source.id, topic: brief.topic, until: new Date(now.getTime() + 14 * 86400000).toISOString()}]}));
    else if (tool.name === 'resolve_task') setState(current => ({...current, resolvedTaskIds: [String(tool.args.artifactId)]}));
    else if (tool.name === 'retry_research') {setScenario('planned'); setNotice('Sample retry completed. Saved preparation is available.');}
    else if (tool.name === 'start_guided_study') {setPanel('explanation'); setNotice('Your source-backed explanation is open.');}
  }
  function open(id: string) {setPanel(id === brief.id ? 'brief' : 'session');}
  return <main className="learn" style={{minHeight: '100dvh'}}>
    <header style={{padding: '20px 5vw', borderBottom: '1px solid var(--learn-line)', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 16}}><strong>Curve / Guided study</strong><label>Sample state <select aria-label="Sample state" value={scenario} onChange={event => {setScenario(event.target.value); setPanel('today'); setNotice('');}}>{['empty', 'scope', 'planned', 'pending', 'completed', 'rest', 'failed'].map(value => <option key={value}>{value}</option>)}</select></label></header>
    <div style={{maxWidth: 1000, margin: 'auto', padding: 'clamp(20px, 4vw, 48px)'}}>
      <p className="journey-small">Interactive preview · invented study data · no network requests or account writes</p>
      {notice && <p role="status">{notice}</p>}
      {panel === 'today' ? <GuidedToday materials={materials} sessions={sessions} state={state} plan={currentPlan} research={research} busy={false} now={now} onAction={tool => {void action(tool);}} onOpen={open} onSession={() => setPanel('session')} onSetup={() => setPanel('setup')} onUpload={() => {setScenario('scope'); setPanel('setup');}} /> : <section className="guided-primary" style={{marginBlock: 20}}>
        <button type="button" className="learn-button subtle small" onClick={() => setPanel('today')}>Back to today</button>
        {panel === 'setup' ? <><h1>Your starting point</h1><p>Sample Calculus lecture notes · Limits and continuity · 20 minutes each day.</p><p>Review the source and confirm this scope. Your next session will use it without asking again.</p><button className="learn-button dark" onClick={() => {setScenario('planned'); setPanel('today'); setNotice('Your scope is saved. Your first learning action is ready.');}}>Confirm sample study scope</button></> : panel === 'explanation' ? <><h1>Limits and continuity</h1><p>A limit describes the value a function approaches. We begin with the source, then practise using the idea.</p><p className="journey-small">Sample lecture notes · page 1</p><button className="learn-button dark" onClick={() => {setPanel('session'); setScenario('pending');}}>Try it yourself</button></> : panel === 'brief' ? <><h1>{brief.title}</h1><p>{brief.text}</p><p className="journey-small">One sample source attached</p><button className="learn-button dark" onClick={() => {void action({name: 'start_guided_study', args: {materialId: source.id, topic: brief.topic}});}}>Build your understanding</button></> : <><h1>{scenario === 'completed' ? 'Your work is saved' : 'Your saved practice'}</h1>{scenario === 'completed' ? <><p>You finished this sample session. Take a break; your future study stays in the plan.</p><button className="learn-button dark" onClick={() => setPanel('today')}>Finish for today</button></> : <><p>{savedSession.questions[0].question}</p><p>Saved answer: What a function approaches.</p><button className="learn-button dark" onClick={() => {setScenario('completed'); setNotice('Sample session saved. Review the outcome, then take a break.');}}>Submit sample session</button></>}</>}
      </section>}
      <StudyTasks state={state} sessions={sessions} research={research} busy={false} onOpen={open} onAction={tool => {void action(tool);}} />
      <details className="guided-brief"><summary>What Curve remembers</summary><MemoryPanel memory={memory} busy={false} onAction={action} /></details>
      <details className="guided-brief"><summary>Study routine</summary><RoutinePanel routine={routine} busy={false} onAction={action} /></details>
    </div>
  </main>;
}
createRoot(document.getElementById('root')!).render(<React.StrictMode><Preview /></React.StrictMode>);
