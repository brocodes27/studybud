import { rankedStudyTopics, suggestionKey, type StudyScope, type HiddenSuggestion } from './guided-study.ts';
import type { StudyRoutine } from './study-routines.ts';
import { researchViaA2A } from './a2a-research.ts';
import { researchTopic } from './research-topic.ts';
import { type ResearchArtifact } from './learning-workflows.ts';
import type { Access } from './workspace.ts';

export async function researchSnapshot(a: Access) {
  const [settings, jobs, deliveries] = await Promise.all([
    a.sb.from('curve_workspace_threads').select('research_enabled').eq('user_id', a.user.id).single(),
    a.sb.from('curve_workspace_research').select('id,status,artifacts,error,updated_at,attempts').eq('user_id', a.user.id).order('updated_at', {ascending: false}).limit(1),
    a.sb.from('curve_workspace_research').select('status,artifacts').eq('user_id',a.user.id).eq('status','ready').neq('artifacts','[]').order('updated_at',{ascending:false}).limit(100),
  ]);
  if (settings.error || jobs.error || deliveries.error) throw new Error('Daily research could not load. Please retry.');
  const latest = jobs.data?.[0];
  return {
    status: { enabled: settings.data.research_enabled, status: latest?.status === 'failed' && latest.attempts === 0 ? 'pending' : latest?.status || 'pending', error: latest?.error || undefined, completedAt: latest?.status === 'ready' ? latest.updated_at : undefined },
    artifacts: (deliveries.data || []).filter(j => j.status === 'ready').flatMap(j => j.artifacts) as ResearchArtifact[],
  };
}

/** Search queries contain only course/topic names, never exam reports or chat. */
export async function buildDailyResearch(db: Access['admin'], userId: string, jobId: string, options: {plan?:StudyScope;hidden?:HiddenSuggestion[];open?:ResearchArtifact[];routine?:StudyRoutine;now?:Date;localDay?:string} = {}): Promise<ResearchArtifact[]> {
  const [materials, sessions] = await Promise.all([
    db.from('materials').select('id,title,metadata').eq('owner_user_id', userId).contains('metadata', {workspace:'curve'}).limit(50),
    db.from('curve_material_sessions').select('id,material_id,topic,mode,created_at,completed_at,results').eq('user_id', userId).eq('mode','checkpoint').not('completed_at', 'is', null).order('completed_at', {ascending:false}).limit(50),
  ]);
  if (materials.error || sessions.error) throw new Error('Your learning context is temporarily unavailable.');
  const ranked = rankedStudyTopics(materials.data || [],sessions.data || [],options.plan,options.hidden,options.now,options.localDay);
  if (!ranked.length) throw new Error('Add and confirm course material to start daily research.');
  const open = new Set((options.open || []).map(artifact=>suggestionKey(artifact.materialId,artifact.topic)));
  const eligible = ranked.filter(t => !t.suppressed && !t.recentlyCovered && !open.has(suggestionKey(t.material.id,t.topic)));
  const targets = eligible.filter(t => options.routine?.kind === 'retrieval' ? t.accuracy >= .8 : options.routine?.kind === 'gaps' ? t.accuracy >= 0 && t.accuracy < .8 : true).slice(0,3);
  if (!targets.length) return [];
  const key = Deno.env.get('TAVILY_API_KEY');
  const cardUrl = Deno.env.get('A2A_RESEARCH_CARD_URL');
  if (!key && !cardUrl) throw new Error('Daily web research is not configured yet. Your saved notes are available.');
  const results = await Promise.allSettled(targets.map(async ({material, topic}, i) => {
    if (cardUrl) {
      try {
        const brief = await researchViaA2A({cardUrl,token:Deno.env.get('A2A_RESEARCH_TOKEN')}, {course:String(material.metadata.course || ''),topic});
        return {id:`research:${jobId}:${i}`,kind:'research' as const,title:topic,topic,materialId:material.id,...brief,createdAt:new Date().toISOString()};
      } catch {
        console.warn('A2A research unavailable; using built-in research when configured.');
        if (!key) throw new Error('The research agent is temporarily unavailable.');
      }
    }
    const brief = await researchTopic(String(material.metadata.course || ''),topic);
    return {id:`research:${jobId}:${i}`,kind:'research' as const,title:topic,topic,materialId:material.id,...brief,createdAt:new Date().toISOString()};
  }));
  const artifacts = results.flatMap(result => result.status === 'fulfilled' ? [result.value] : []);
  if (!artifacts.length) throw (results[0] as PromiseRejectedResult).reason;
  const couldNotCheck = targets.filter((_,index)=>results[index].status==='rejected').map(t=>t.topic);
  return couldNotCheck.length ? artifacts.map(artifact=>({...artifact,couldNotCheck})) : artifacts;
}

export function researchFailure(error: unknown): string {
  const message = error instanceof Error ? error.message : '';
  if (message === 'Add and confirm course material to start daily research.' ||
      message === 'Daily web research is not configured yet. Your saved notes are available.' ||
      message === 'The research agent is temporarily unavailable.' ||
      message === 'No teaching sources were found for this topic. Add lecture notes or a textbook excerpt and retry.') return message;
  return 'Research could not finish. We will retry automatically; your saved notes are still available.';
}
