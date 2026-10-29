import { rankedStudyTopics, studyAction, visibleSuggestions, type StudyAction } from '../../../supabase/functions/_shared/guided-study';
import { topicConfirmed } from '../../../supabase/functions/_shared/learning-workflows';
import type { Material, StudySession } from '../model';
import type { ResearchStatus, ResearchArtifact } from '../../../supabase/functions/_shared/learning-workflows';
import type { SemesterPlan, WorkspaceState } from './contracts';
import { buildSemesterSchedule, localDate } from './semesterPlanner';

export interface JourneyStep {
  title: string; reason: string; label: string; minutes?: number;
  action: { type: 'study'; study: StudyAction } | { type: 'artifact'; id: string } | { type: 'session'; id: string } | { type: 'setup' } | { type: 'upload' } | { type: 'done' };
}

/** One primary action. Rest, submitted work and saved drafts are first-class states. */
export function studyJourney(materials: Material[], sessions: StudySession[], state: WorkspaceState, plan?: SemesterPlan | null, now = new Date()): JourneyStep {
  const today = localDate(now);
  const ranked = rankedStudyTopics(materials,sessions,plan,state.hiddenSuggestions,now,today);
  const inScope = (id:string,topic:string) => ranked.some(r => r.material.id === id && r.topic === topic);
  if (state.checkpointId) return {title:'Pick up your independent check',reason:'Your saved answers are ready. Finish on your own before opening explanations.',label:'Continue check',action:{type:'session',id:state.checkpointId}};
  const assessment = [...state.artifacts].reverse().find(a => a.kind === 'assessment' && !state.resolvedTaskIds?.includes(a.id) && (a.status === 'setup' || a.status === 'assessing') && (!a.targets.length || a.targets.some(t => inScope(t.materialId,t.topic))));
  if (assessment) return {title:'Continue from your saved starting point',reason:'Your topic choices and progress are saved. There is no need to set them up again.',label:'Continue',action:{type:'artifact',id:assessment.id}};
  if (!materials.length) return {title:'Start with something you’re learning',reason:'Add notes, slides or a syllabus. Curve will take you through the next steps.',label:'Add your first material',action:{type:'upload'}};
  if (!plan || !ranked.length) return {title:'Let’s choose a useful starting point',reason:'Review your topics and available time once. Curve will carry that context into your sessions.',label:'Set my starting point',action:{type:'setup'}};
  const currentPlan = plan.roadmap.some(d => d.date === today) ? plan : buildSemesterSchedule(plan,plan.dailyMinutes || 30,now).semesterPlan;
  const day = currentPlan.roadmap.find(d => d.date === today);
  if (day?.type === 'rest' || day?.type === 'exam') return {title:day.type === 'exam' ? 'Give your exam your attention' : 'Today has room to recharge',reason:day.type === 'exam' ? 'Your study work is saved. Come back afterwards to reflect on the exam.' : 'No study block is scheduled today. Your next session is already in the plan.',label:'You’re set for today',action:{type:'done'}};
  const completedToday = sessions.find(s => s.completed_at && localDate(new Date(s.completed_at)) === today && inScope(s.material_id,s.topic));
  const pending = sessions.filter(s => !s.completed_at && s.questions.length && inScope(s.material_id,s.topic)).sort((a,b)=>b.created_at.localeCompare(a.created_at))[0];
  if (pending) return {title:`Pick up ${pending.topic}`,reason:'Your answers are saved. Continue where you stopped.',label:'Continue session',minutes:10,action:{type:'session',id:pending.id}};
  const finished = completedToday && (state.resolvedTaskIds?.includes(`session:${completedToday.id}`) || state.closedArtifactIds?.includes(`session:${completedToday.id}`));
  if (finished) return {title:'Your work today is saved',reason:'You’ve finished for today. Your results and next study steps are saved.',label:'You’re finished for today',action:{type:'done'}};
  const recovery = [...state.artifacts].reverse().find(a=>{
    if(a.kind!=='assessment' || a.status!=='ready' || state.resolvedTaskIds?.includes(a.id) || !a.steps?.some(step=>inScope(step.materialId,step.topic))) return false;
    const diagnosticAt=Math.max(0,...sessions.filter(s=>a.sessionIds.includes(s.id) && s.completed_at).map(s=>Date.parse(s.completed_at!)));
    return a.steps.filter(step=>inScope(step.materialId,step.topic)).some(step=>{
      const check=sessions.filter(s=>s.mode==='checkpoint' && s.completed_at && !a.sessionIds.includes(s.id) && s.material_id===step.materialId && s.topic===step.topic && Date.parse(s.completed_at)>diagnosticAt && Date.parse(s.completed_at)<=now.getTime()).sort((x,y)=>Date.parse(y.completed_at!)-Date.parse(x.completed_at!))[0];
      return !check?.results?.length || check.results.filter(r=>r.correct && !r.assisted).length/check.results.length<.8;
    });
  });
  if(recovery) return {title:'Your next learning step is ready',reason:'Your knowledge check found where to focus. Continue the saved revision plan without another diagnostic.',label:'Continue my revision',action:{type:'artifact',id:recovery.id}};
  if (completedToday) return {title:'Your work today is saved',reason:'You’ve finished a study session. Review the outcome, then take a break. Future study stays in your plan.',label:'Review today’s outcome',action:{type:'session',id:completedToday.id}};
  const chosen = ranked.find(r => r.exam && r.exam.date <= new Date(Date.parse(today)+3*86400000).toISOString().slice(0,10) && !r.recentlyCovered)
    || ranked.find(r => r.material.metadata.course === day?.course && day?.topics?.includes(r.topic)) || ranked[0];
  if (!chosen) return {title:'Your next session needs a source',reason:'Add or confirm the material for your current topics.',label:'Add material',action:{type:'upload'}};
  return {title:`Let’s work on ${chosen.topic}`,reason:`${chosen.action.reason}${chosen.exam ? ` It is in your ${chosen.exam.title} scope (${chosen.exam.date}).` : ''}`,label:chosen.action.label,minutes:Math.min(day?.minutes || plan.dailyMinutes || 20,chosen.action.minutes),action:{type:'study',study:chosen.action}};
}

export function dailyStudyBrief(materials:Material[],sessions:StudySession[],state:WorkspaceState,plan?:SemesterPlan|null,research?:ResearchStatus,now=new Date()) {
  const ranked = rankedStudyTopics(materials,sessions,plan,state.hiddenSuggestions,now,localDate(now));
  const couldNotCheck = materials.filter(m => !m.metadata.topics?.some(t => topicConfirmed(m.metadata,t))).map(m=>`${m.title}: review and confirm topics.`);
  const latestResearch = state.artifacts.filter((a): a is ResearchArtifact=>a.kind==='research' && !state.closedArtifactIds?.includes(a.id) && ranked.some(r=>r.material.id===a.materialId && r.topic===a.topic)).sort((a,b)=>b.createdAt.localeCompare(a.createdAt))[0];
  for (const topic of new Set(latestResearch?.couldNotCheck || [])) if(ranked.some(r=>r.topic===topic)) couldNotCheck.push(`${topic}: the latest source research did not finish.`);
  if (!plan) couldNotCheck.push('Exam priorities: add your current study scope and dates.');
  if (research?.status === 'failed') couldNotCheck.push(research.error || 'New research could not finish. Your saved sources remain available.');
  const suggestions = visibleSuggestions(state.artifacts.filter(a=>a.kind === 'research'),state.hiddenSuggestions,[...(state.closedArtifactIds || []),...(state.reviewedArtifactIds || [])],now)
    .filter(a=>ranked.some(r=>r.material.id===a.materialId && r.topic===a.topic)).slice(0,3);
  return {needsAttention:ranked.filter(r=>r.accuracy>=0 && r.accuracy<.8).slice(0,2),canWait:ranked.filter(r=>r.recentlyCovered).slice(0,2),couldNotCheck,suggestions};
}

export { studyAction };
