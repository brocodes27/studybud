import { studyTasks } from './StudyTasks';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { studyJourney, dailyStudyBrief, studyAction } from './studyJourney';
import { rankedStudyTopics, visibleSuggestions } from '../../../supabase/functions/_shared/guided-study';
import { emptyWorkspace, type SemesterPlan } from './contracts';
import { localDate } from './semesterPlanner';
import type { Material, StudySession, StudyResult } from '../model';
import type { ResearchArtifact } from '../../../supabase/functions/_shared/learning-workflows';

const now = new Date(2026, 9, 29, 12);
const today = localDate(now);
const yesterday = new Date(2026, 9, 28, 12).toISOString();
const twoDaysAgo = new Date(2026, 9, 27, 12).toISOString();
const material: Material = {id: 'math', title: 'Calculus notes', created_at: twoDaysAgo, extracted_text: 'Limits and derivatives', metadata: {course: 'Math', semester: 'Semester 1', confirmed: true, topics: ['Limits', 'Derivatives']}};
const plan: SemesterPlan = {
  semester: 'Semester 1', dailyMinutes: 20, stage: 'mid', stageLabel: 'Mid semester',
  courses: [{course: 'Math', taughtTopics: ['Limits', 'Derivatives']}], exams: [],
  breaks: {restDaysPerWeek: 1, preExamBufferHours: 24},
  roadmap: [{date: today, dayLabel: 'Today', type: 'study', title: 'Study Limits', course: 'Math', topics: ['Limits'], minutes: 20}],
  createdAt: twoDaysAgo, updatedAt: yesterday,
};
function result(correct: boolean, assisted = false): StudyResult {
  return {question_id: 'q', correct, assisted, expected: 'A', explanation: 'Source explanation', quote: 'Evidence from notes.', page: 1};
}
function session(patch: Partial<StudySession> = {}): StudySession {
  return {id: 'session', material_id: 'math', mode: 'checkpoint', topic: 'Limits', questions: [{id: 'q', topic: 'Limits', question: 'What is a limit?', options: ['A', 'B'], page: 1}], answers: {}, hints: [], results: [result(false)], created_at: yesterday, completed_at: yesterday, ...patch};
}
function brief(id: string, date: string, patch: Partial<ResearchArtifact> = {}): ResearchArtifact {
  return {id, kind: 'research', title: 'Limits', topic: 'Limits', materialId: 'math', text: 'Source-backed findings', sources: [{title: 'Calculus', url: 'https://example.com/calculus'}], createdAt: date, ...patch};
}

test('regression evaluation: first use progresses from upload to scope setup to a source-backed learning action', () => {
  const state = emptyWorkspace();
  assert.equal(studyJourney([], [], state, null, now).action.type, 'upload');
  assert.equal(studyJourney([material], [], state, null, now).action.type, 'setup');
  const next = studyJourney([material], [], state, plan, now);
  assert.equal(next.action.type, 'study');
  if (next.action.type !== 'study') throw new Error('Expected a guided study action');
  assert.equal(next.action.study.kind, 'learn');
  assert.equal(next.action.study.topic, 'Limits');
  assert.match(next.reason, /source-backed explanation/);
});

test('regression evaluation: interrupted sessions resume saved answers instead of repeating intake', () => {
  const pending = session({id: 'saved-draft', completed_at: null, results: null, answers: {q: 1}});
  const next = studyJourney([material], [pending], emptyWorkspace(), plan, now);
  assert.deepEqual(next.action, {type: 'session', id: 'saved-draft'});
  assert.equal(studyAction(material, 'Limits', [pending], now).sessionId, 'saved-draft');
});

test('regression evaluation: an active independent check takes priority over new sources and research', () => {
  const state = {...emptyWorkspace(), checkpointId: 'current-check', artifacts: [brief('new-research', now.toISOString())]};
  const next = studyJourney([], [], state, null, now);
  assert.deepEqual(next.action, {type: 'session', id: 'current-check'});
  assert.match(next.reason, /on your own before opening explanations/);
});

test('regression evaluation: rest and exam days do not launch unsolicited study work', () => {
  for (const type of ['rest', 'exam'] as const) {
    const dayPlan = {...plan, roadmap: [{...plan.roadmap[0], type}]};
    const next = studyJourney([material], [session({completed_at: null})], emptyWorkspace(), dayPlan, now);
    assert.equal(next.action.type, 'done');
    assert.equal(next.minutes, undefined);
  }
});

test('regression evaluation: completing work today produces a stopping point and a saved outcome', () => {
  const completed = session({completed_at: new Date(2026, 9, 29, 10).toISOString()});
  const next = studyJourney([material], [completed], emptyWorkspace(), plan, now);
  assert.deepEqual(next.action, {type: 'session', id: completed.id});
  assert.match(next.reason, /take a break/);
  assert.doesNotMatch(next.label, /start|assess/i);
});

test('regression evaluation: newer independent evidence replaces an older resolved gap', () => {
  const old = session({id: 'old-gap', created_at: twoDaysAgo, completed_at: twoDaysAgo, results: [result(false), result(false)]});
  const latest = session({id: 'new-check', results: [result(true), result(true)]});
  const action = studyAction(material, 'Limits', [old, latest], now);
  assert.equal(action.kind, 'checkpoint');
  assert.match(action.reason, /2 of 2 correctly without help/);
  const daily = dailyStudyBrief([material], [old, latest], emptyWorkspace(), plan, undefined, now);
  assert.equal(daily.needsAttention.some(topic => topic.topic === 'Limits'), false);
  assert.equal(daily.canWait.some(topic => topic.topic === 'Limits'), true);
});

test('regression evaluation: completion time decides newest evidence for a resumed older check', () => {
  const oldDraftFinishedLater = session({id: 'resumed-check', created_at: twoDaysAgo, completed_at: yesterday, results: [result(true), result(true)]});
  const newerDraftFinishedEarlier = session({id: 'earlier-gap', created_at: new Date(2026, 9, 27, 18).toISOString(), completed_at: new Date(2026, 9, 27, 19).toISOString(), results: [result(false), result(false)]});
  assert.equal(studyAction(material, 'Limits', [oldDraftFinishedLater, newerDraftFinishedEarlier], now).kind, 'checkpoint');
});

test('regression evaluation: assisted correctness cannot become independent mastery', () => {
  const assisted = session({results: [result(true, true), result(true, true)]});
  const action = studyAction(material, 'Limits', [assisted], now);
  assert.equal(action.kind, 'learn');
  assert.match(action.reason, /0 of 2/);
  const ranked = rankedStudyTopics([material], [assisted], plan, [], now, today);
  assert.equal(ranked.find(topic => topic.topic === 'Limits')!.accuracy, 0);
  assert.equal(ranked.find(topic => topic.topic === 'Limits')!.recentlyCovered, false);
});

test('regression evaluation: imminent exams prioritize eligible current-semester topics', () => {
  const physics: Material = {...material, id: 'physics', title: 'Mechanics notes', metadata: {course: 'Physics', semester: 'Semester 1', confirmed: true, topics: ['Energy', 'Optics']}};
  const oldSemester: Material = {...physics, id: 'old-physics', metadata: {...physics.metadata, semester: 'Semester 0'}};
  const examPlan: SemesterPlan = {...plan, courses: [...plan.courses, {course: 'Physics', taughtTopics: ['Energy','Optics']}], exams: [{id: 'physics-exam', title: 'Mechanics exam', course: 'Physics', date: '2026-10-30', topics: ['Energy']}]};
  const ranked = rankedStudyTopics([material, physics, oldSemester], [], examPlan, [], now, today);
  assert.equal(ranked[0].material.id, 'physics');
  assert.equal(ranked[0].topic, 'Energy');
  assert.equal(ranked.some(topic => topic.material.id === 'old-physics'), false);
  assert.equal(ranked.some(topic => topic.topic === 'Optics'), false);
  const next = studyJourney([material, physics, oldSemester], [], emptyWorkspace(), examPlan, now);
  assert.equal(next.action.type, 'study');
  if (next.action.type === 'study') assert.equal(next.action.study.topic, 'Energy');
  assert.match(next.reason, /Mechanics exam scope/);
});

test('regression evaluation: duplicate suggestions collapse across job IDs and hides suppress the topic', () => {
  const artifacts = [brief('job-old', twoDaysAgo), brief('job-new', yesterday), brief('job-different', yesterday, {topic: 'Derivatives'})];
  assert.deepEqual(visibleSuggestions(artifacts, [], [], now).map(item => item.id), ['job-new', 'job-different']);
  const hidden = [{materialId: 'math', topic: 'Limits', until: new Date(now.getTime() + 86400000).toISOString()}];
  assert.deepEqual(visibleSuggestions(artifacts, hidden, [], now).map(item => item.id), ['job-different']);
  const state = {...emptyWorkspace(), artifacts, hiddenSuggestions: hidden};
  assert.deepEqual(dailyStudyBrief([material], [], state, plan, undefined, now).suggestions.map(item => item.id), ['job-different']);
});

test('regression evaluation: suppression expires, reviewed work stays excluded, and empty findings stay hidden', () => {
  const artifacts = [brief('new', yesterday), brief('empty', now.toISOString(), {topic: 'Derivatives', text: ' '})];
  const expired = [{materialId: 'math', topic: 'Limits', until: yesterday}];
  assert.deepEqual(visibleSuggestions(artifacts, expired, [], now).map(item => item.id), ['new']);
  assert.equal(visibleSuggestions(artifacts, expired, ['new'], now).length, 0);
});

test('regression evaluation: missing confirmations and failed research remain explicit in the brief', () => {
  const unconfirmed = {...material, metadata: {...material.metadata, confirmed: false}};
  const daily = dailyStudyBrief([unconfirmed], [], emptyWorkspace(), null, {enabled: true, status: 'failed', error: 'Add teaching notes and retry.'}, now);
  assert.equal(daily.suggestions.length, 0);
  assert.equal(daily.needsAttention.length, 0);
  assert.ok(daily.couldNotCheck.some(reason => reason.includes('Calculus notes: review and confirm')));
  assert.ok(daily.couldNotCheck.some(reason => reason.includes('Exam priorities')));
  assert.ok(daily.couldNotCheck.includes('Add teaching notes and retry.'));
});


test('regression evaluation: later successful research clears historical incomplete-coverage notices',()=>{
  const failed=brief('old',twoDaysAgo,{couldNotCheck:['Derivatives']});
  const success=brief('new',yesterday,{topic:'Derivatives'});
  const state={...emptyWorkspace(),artifacts:[failed,success]};
  assert.equal(dailyStudyBrief([material],[],state,plan,undefined,now).couldNotCheck.length,0);
});
test('regression evaluation: task inbox shares suggestion suppression and shows durable interrupted work',()=>{
  const state={...emptyWorkspace(),artifacts:[brief('old',twoDaysAgo),brief('new',yesterday)]};
  assert.equal(studyTasks(state,[]).length,1);
  const hidden={...state,hiddenSuggestions:[{materialId:'math',topic:'Limits',until:new Date(Date.now()+14*86400000).toISOString()}]};
  const tasks=studyTasks(hidden,[],undefined,[{id:'action:interrupted',title:'Preparing questions',status:'failed',createdAt:yesterday,error:'Interrupted',tool:{name:'start_guided_study',args:{materialId:'math',topic:'Limits'}}}]);
  assert.equal(tasks.length,1);assert.equal(tasks[0].status,'Failed');assert.equal(tasks[0].tool?.name,'start_guided_study');
});


test('regression evaluation: explicitly finishing a saved outcome leaves a clear stopping state',()=>{
  const completed=session({completed_at:new Date(2026,9,29,10).toISOString()});
  const state={...emptyWorkspace(),resolvedTaskIds:[`session:${completed.id}`]};
  assert.equal(studyJourney([material],[completed],state,plan,now).action.type,'done');
});
test('regression evaluation: a completed diagnostic continues its saved recovery instead of ending study',()=>{
  const diagnostic=session({id:'diagnostic',completed_at:new Date(2026,9,29,10).toISOString()});
  const recovery={id:'recovery',kind:'assessment' as const,title:'Revision',goal:'Learn',mode:'study' as const,status:'ready' as const,targets:[{materialId:'math',topic:'Limits'}],sessionIds:['diagnostic'],steps:[{materialId:'math',topic:'Limits',accuracy:0,minutes:15,gaps:['Limit'],instruction:'Review limits.'}]};
  const state={...emptyWorkspace(),artifacts:[recovery]};
  assert.deepEqual(studyJourney([material],[diagnostic],state,plan,now).action,{type:'artifact',id:'recovery'});
  const followup=session({id:'followup',created_at:new Date(2026,9,29,11).toISOString(),completed_at:new Date(2026,9,29,11).toISOString(),results:[result(true)]});
  assert.notEqual(studyJourney([material],[diagnostic,followup],state,plan,now).action.type,'artifact');
  const stale={...state,artifacts:[{...recovery,steps:[...recovery.steps,{...recovery.steps[0],materialId:'removed',topic:'Old course'}]}]};
  assert.notEqual(studyJourney([material],[diagnostic,followup],stale,plan,now).action.type,'artifact');
});
