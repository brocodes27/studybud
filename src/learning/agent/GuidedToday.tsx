import { ArrowRight, Check, Clock3 } from 'lucide-react';
import type { Material, StudySession } from '../model';
import type { ResearchStatus } from '../../../supabase/functions/_shared/learning-workflows';
import type { SemesterPlan, WorkspaceState, WorkspaceTool } from './contracts';
import { studyJourney, dailyStudyBrief, studyAction } from './studyJourney';
import './guided-study.css';

export function GuidedToday({materials,sessions,state,plan,research,busy,onAction,onOpen,onSession,onSetup,onUpload,now=new Date()}: {
  materials:Material[];sessions:StudySession[];state:WorkspaceState;plan?:SemesterPlan|null;research?:ResearchStatus;busy:boolean;
  onAction:(tool:WorkspaceTool)=>void;onOpen:(id:string)=>void;onSession:(id:string)=>void;onSetup:()=>void;onUpload:()=>void;now?:Date;
}) {
  const next = studyJourney(materials,sessions,state,plan,now);
  const brief = dailyStudyBrief(materials,sessions,state,plan,research,now);
  function start() {
    const action = next.action;
    if (action.type==='upload') onUpload();
    else if (action.type==='setup') onSetup();
    else if (action.type==='artifact') onOpen(action.id);
    else if (action.type==='session') onSession(action.id);
    else if (action.type==='study') onAction({name:'start_guided_study',args:{materialId:action.study.materialId,topic:action.study.topic}});
  }
  return <section className="guided-today" aria-label="Your next step">
    <div className="guided-primary"><p className="flow-eyebrow">{now.toLocaleDateString(undefined,{weekday:'long',month:'short',day:'numeric'})} · Your next step</p><h1>{next.title}</h1><p>{next.reason}</p>
      {next.minutes && <p className="guided-duration"><Clock3 size={14}/>About {next.minutes} minutes</p>}
      {next.action.type==='done' ? <p className="guided-saved"><Check size={16}/>{next.label}</p> : <button type="button" id="guided-next-action" className="learn-button dark" disabled={busy} onClick={start}>{busy?'Preparing your next step…':next.label}<ArrowRight size={16}/></button>}
      <p className="guided-small">You can adjust your plan, choose another topic or stop whenever you need.</p>
    </div>
    {(brief.needsAttention.length>0 || brief.canWait.length>0 || brief.couldNotCheck.length>0) && <details className="guided-brief"><summary>Why this plan today</summary>
      {brief.needsAttention.length>0 && <div><h2>Needs attention</h2>{brief.needsAttention.map(r=><p key={`${r.material.id}:${r.topic}`}><strong>{r.topic}</strong> — {r.action.reason}</p>)}</div>}
      {brief.canWait.length>0 && <div><h2>Can wait</h2>{brief.canWait.map(r=><p key={`${r.material.id}:${r.topic}`}>{r.topic}: your recent check was strong. Give it space before another review.</p>)}</div>}
      {brief.couldNotCheck.length>0 && <div><h2>Couldn’t check yet</h2>{brief.couldNotCheck.map(text=><p key={text}>{text}</p>)}</div>}
    </details>}
    {brief.suggestions.length>0 && <details className="guided-suggestions"><summary>Prepared for your learning · {brief.suggestions.length}</summary><p className="guided-small">Optional help, ready when you need it.</p>{brief.suggestions.map(artifact=>{
      const material = materials.find(m=>m.id===artifact.materialId)!;
      const action = studyAction(material,artifact.topic,sessions,now);
      return <article key={artifact.id}><div><strong>{artifact.topic}</strong><p>{action.reason}</p><span className="guided-small">{artifact.sources.length} sources · {action.minutes} min</span></div><div className="guided-actions"><button type="button" className="learn-button subtle small" disabled={busy} onClick={()=>onAction({name:'start_guided_study',args:{materialId:artifact.materialId,topic:artifact.topic,artifactId:artifact.id}})}>{action.label}<ArrowRight size={14}/></button><button type="button" className="text-button" disabled={busy} onClick={()=>onOpen(artifact.id)}>Read brief</button><button type="button" className="text-button" disabled={busy} onClick={()=>onAction({name:'hide_suggestion',args:{artifactId:artifact.id}})}>Hide for 14 days</button></div></article>;
    })}</details>}
  </section>;
}
