import { nextRoutineAt, validateRoutine } from '../_shared/study-routines.ts';
import { visibleSuggestions } from '../_shared/guided-study.ts';
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3';
import { buildDailyResearch, researchFailure } from '../_shared/workspace-research.ts';

serve(async req => {
  const secret = Deno.env.get('WORKSPACE_RESEARCH_SECRET');
  if (req.method !== 'POST' || !secret || req.headers.get('X-Research-Secret') !== secret) return new Response('Unauthorized', {status:401});
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const work = async () => {
    // Atomic SKIP LOCKED claims keep overlapping cron invocations from duplicating work.
    const {data:job,error} = await db.rpc('claim_workspace_research');
    if (error) throw new Error('Research queue unavailable');
    if (!job) return;
    let status = 'ready', artifacts: unknown[] = [], failure: string | null = null;
    let routine: ReturnType<typeof validateRoutine> | undefined;
    try {
      const [thread,preferences,ready] = await Promise.all([
        db.from('curve_workspace_threads').select('state,research_enabled').eq('user_id',job.user_id).single(),
        db.from('curve_study_preferences').select('onboarding_answers').eq('user_id',job.user_id).maybeSingle(),
        db.from('curve_workspace_research').select('artifacts').eq('user_id',job.user_id).eq('status','ready').neq('artifacts','[]').order('updated_at',{ascending:false}).limit(100),
      ]);
      if (thread.error || preferences.error || ready.error) throw new Error('Could not load study context.');
      if (thread.data.state.studyRoutine) routine = validateRoutine(thread.data.state.studyRoutine);
      const state = thread.data.state;
      // A pause made after claiming prevents new provider work; completed work stays saved.
      if (thread.data.research_enabled) artifacts = await buildDailyResearch(db, job.user_id, job.id, {
        plan:preferences.data?.onboarding_answers?.semester_plan,hidden:state.hiddenSuggestions,routine,
        open:visibleSuggestions([...state.artifacts.filter((a:{kind:string})=>a.kind==='research'),...(ready.data || []).flatMap((r:{artifacts:[]})=>r.artifacts)],state.hiddenSuggestions,[...(state.reviewedArtifactIds || []),...(state.closedArtifactIds || [])]),
        localDay:routine ? new Intl.DateTimeFormat('en-CA',{timeZone:routine.timezone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()) : undefined,
      });
    }
    catch (error) { status = 'failed'; failure = researchFailure(error); }
    const {data:saved,error:writeError} = await db.from('curve_workspace_research').update({status,artifacts,error:failure,updated_at:new Date().toISOString()}).eq('id',job.id).eq('user_id',job.user_id).eq('attempts',job.attempts).select('id');
    if (writeError) throw new Error('Could not save research');
    if (!saved?.length) return;
    const now = new Date();
    const next = status === 'failed' && job.attempts < 3 ? new Date(now.getTime()+1800000).toISOString() : routine ? nextRoutineAt(routine,now) : new Date(now.getTime()+86400000).toISOString();
    const {error:scheduleError} = await db.from('curve_workspace_threads').update({research_next_at:next || now.toISOString()}).eq('user_id',job.user_id).eq('research_next_at',job.claim_next_at);
    if (scheduleError) throw new Error('Could not schedule the next preparation.');
  };
  const pending = Promise.allSettled([work(),work(),work()]);
  // The scheduled HTTP request returns immediately; work survives browser closure.
  EdgeRuntime.waitUntil(pending);
  return new Response(JSON.stringify({accepted:true}), {status:202,headers:{'Content-Type':'application/json'}});
});
