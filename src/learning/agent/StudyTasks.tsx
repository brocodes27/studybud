import { suggestionKey, visibleSuggestions } from '../../../supabase/functions/_shared/guided-study';
import type { ResearchStatus } from '../../../supabase/functions/_shared/learning-workflows';
import type { StudySession } from '../model';
import type { WorkspaceState, WorkspaceTool, WorkspaceTask } from './contracts';

export function studyTasks(state:WorkspaceState,sessions:StudySession[],research?:ResearchStatus,work:WorkspaceTask[]=[]) {
  const visibleResearch = new Set(visibleSuggestions(state.artifacts.filter(a=>a.kind==='research'),state.hiddenSuggestions,state.closedArtifactIds).map(a=>a.id));
  const tasks = state.artifacts.filter(a=>['assessment','session','research'].includes(a.kind) && (a.kind!=='research' || visibleResearch.has(a.id))).map(artifact=>{
    const session = artifact.kind==='session' ? sessions.find(s=>s.id===artifact.sessionId) : undefined;
    const resolved = state.resolvedTaskIds?.includes(artifact.id) || (artifact.kind==='research' && state.hiddenSuggestions?.some(h=>suggestionKey(h.materialId,h.topic)===suggestionKey(artifact.materialId,artifact.topic) && Date.parse(h.until)>Date.now())) || (artifact.kind==='research' && state.reviewedArtifactIds?.includes(artifact.id));
    const status = resolved ? 'Resolved' : artifact.kind==='assessment' && artifact.status==='setup' ? 'Needs input'
      : artifact.kind==='assessment' && artifact.status==='assessing' ? 'Needs input'
      : artifact.kind==='session' && !session?.completed_at ? 'Needs input' : 'Ready for review';
    return {id:artifact.id,title:artifact.title,status,reason:status==='Needs input' ? 'Continue with your saved choices and answers.' : status==='Resolved' ? 'Saved for later reference.' : 'Your saved work is ready to open.',resolvable:status==='Ready for review'};
  });
  if(research?.enabled && (research.status==='running' || research.status==='failed' || research.status==='pending')) tasks.unshift({id:'background-research',title:'Preparing help for your study topics',status:research.status==='failed'?'Failed':research.status==='running'?'Working':'Scheduled',reason:research.error || (research.status==='running'?'You can leave. This work continues in the background.':'Your next preparation will appear here when it is ready.'),resolvable:false});
  return [...work.map(t=>({id:t.id,title:t.title,status:state.resolvedTaskIds?.includes(t.id)?'Resolved':t.status==='working'?'Working':'Failed',reason:t.error || 'You can leave this page. Your preparation will be saved here.',resolvable:t.status==='failed',tool:t.tool})),...tasks.map(t=>({...t,tool:undefined as WorkspaceTool|undefined}))];
}

export function StudyTasks({state,sessions,research,tasks:work,busy,onOpen,onAction,onRetry}: {onRetry?:(id:string,tool:WorkspaceTool)=>void;tasks?:WorkspaceTask[];state:WorkspaceState;sessions:StudySession[];research?:ResearchStatus;busy:boolean;onOpen:(id:string)=>void;onAction:(tool:WorkspaceTool)=>void}) {
  const tasks = studyTasks(state,sessions,research,work);
  const open = tasks.filter(t=>t.status!=='Resolved');
  const resolved = tasks.filter(t=>t.status==='Resolved');
  function row(task:typeof tasks[number]) {
    return <article className="study-task-row" key={task.id}><span className="study-task-status">{task.status}</span><strong>{task.title}</strong><p>{task.reason}</p><div className="guided-actions">
      {task.id!=='background-research' && !task.id.startsWith('action:') && <button type="button" className="learn-button subtle small" disabled={busy} onClick={()=>onOpen(task.id)}>{task.status==='Needs input'?'Continue':'Open saved work'}</button>}
      {task.id.startsWith('action:') && task.status==='Failed' && task.tool && <button type="button" className="learn-button subtle small" disabled={busy} onClick={()=>onRetry ? onRetry(task.id,task.tool!) : onAction(task.tool!)}>Try again</button>}
      {task.id==='background-research' && task.status==='Failed' && <button type="button" className="learn-button subtle small" disabled={busy} onClick={()=>onAction({name:'retry_research',args:{}})}>Try again</button>}
      {task.resolvable && <button type="button" className="text-button" disabled={busy} onClick={()=>onAction({name:'resolve_task',args:{artifactId:task.id}})}>Mark resolved</button>}
    </div></article>;
  }
  return <details className="study-task-inbox"><summary>Your tasks · {open.length} open</summary>{open.length?open.map(row):<p className="guided-small">Nothing is waiting on you. Your saved work stays here.</p>}{resolved.length>0 && <details><summary>Resolved · {resolved.length}</summary>{resolved.map(row)}</details>}</details>;
}
