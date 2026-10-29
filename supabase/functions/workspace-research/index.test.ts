import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { build } from 'esbuild';

let handler: (req:Request)=>Promise<Response>;
const g=globalThis as any;
before(async()=>{
  g.Deno={env:{get:(name:string)=>name==='WORKSPACE_RESEARCH_SECRET'?'worker-secret':'test'}};
  g.EdgeRuntime={waitUntil:(promise:Promise<unknown>)=>{g.__researchWork=promise;}};
  const bundle=await build({entryPoints:[new URL('./index.ts',import.meta.url).pathname],bundle:true,write:false,platform:'node',format:'esm',plugins:[{name:'worker-fixture',setup(build){
    build.onResolve({filter:/http\/server/},()=>({path:'serve',namespace:'fixture'}));
    build.onResolve({filter:/https:.*supabase/},()=>({path:'db',namespace:'fixture'}));
    build.onResolve({filter:/_shared\/workspace-research\.ts$/},()=>({path:'research',namespace:'fixture'}));
    build.onLoad({filter:/.*/,namespace:'fixture'},({path})=>({contents:path==='serve'?'export const serve=handler=>{globalThis.__researchHandler=handler};':path==='db'?'export const createClient=()=>globalThis.__researchDb;':'export const buildDailyResearch=(...args)=>globalThis.__buildResearch(...args);export const researchFailure=()=>"Research could not finish.";'}));
  }}]});
  await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);
  handler=g.__researchHandler;
});

function fixture({paused=false,stale=false,fail=false}={}) {
  const job={id:'job',user_id:'student',attempts:1,claim_next_at:'2026-10-29T10:00:00Z'};
  const artifact={id:'research:previous:0',kind:'research',materialId:'material',topic:'Algebra',title:'Algebra',text:'Existing brief',sources:[],createdAt:'2026-10-28T00:00:00Z'};
  let offered=false;
  const writes:{table:string;value:any;filters:any[]}[]=[];
  const calls:any[]=[];
  g.__researchDb={rpc:async()=>({data:offered?null:(offered=true,job),error:null}),from:(table:string)=>{
    let value:any;const filters:any[]=[];
    const q:any={neq:()=>q,select:()=>q,eq:(...args:any[])=>{filters.push(args);return q;},order:()=>q,limit:()=>q,
      update:(next:any)=>{value=next;return q;},single:async()=>({data:{research_enabled:!paused,state:{artifacts:[]}},error:null}),maybeSingle:async()=>({data:null,error:null}),
      then:(resolve:any)=>{
        if(value) {writes.push({table,value,filters});resolve({data:stale?[]:[{id:job.id}],error:null});}
        else resolve({data:[{artifacts:[artifact]}],error:null});
      }};return q;
  }};
  g.__buildResearch=async(...args:any[])=>{calls.push(args);if(fail)throw new Error('provider-secret');return [];};
  return {job,artifact,writes,calls};
}
async function run(secret='worker-secret') {
  const response=await handler(new Request('https://project.supabase.co/functions/v1/workspace-research',{method:'POST',headers:{'X-Research-Secret':secret}}));
  if(response.status===202)await g.__researchWork;
  return response;
}
test('worker authentication rejects unauthorized scheduling before reading data',async()=>{
  const f=fixture();assert.equal((await run('wrong')).status,401);assert.equal(f.calls.length,0);assert.equal(f.writes.length,0);
});
test('background preparation suppresses ready briefs even before a browser has saved them',async()=>{
  const f=fixture();assert.equal((await run()).status,202);
  assert.equal(f.calls.length,1);assert.equal(f.calls[0][3].open[0].id,f.artifact.id);
  const result=f.writes.find(w=>w.table==='curve_workspace_research')!;
  assert.equal(result.value.status,'ready');assert.deepEqual(result.value.artifacts,[]);
  assert.ok(result.filters.some(([key,value])=>key==='attempts'&&value===f.job.attempts));
  const schedule=f.writes.find(w=>w.table==='curve_workspace_threads')!;
  assert.ok(schedule.filters.some(([key,value])=>key==='research_next_at'&&value===f.job.claim_next_at));
});
test('a stale attempt cannot advance the schedule belonging to another worker',async()=>{
  const f=fixture({stale:true});await run();assert.equal(f.writes.filter(w=>w.table==='curve_workspace_threads').length,0);
});
test('pausing after a claim prevents provider work and provider failures stay private',async()=>{
  const paused=fixture({paused:true});await run();assert.equal(paused.calls.length,0);
  const failed=fixture({fail:true});await run();
  const result=failed.writes.find(w=>w.table==='curve_workspace_research')!;
  assert.equal(result.value.status,'failed');assert.doesNotMatch(result.value.error,/provider-secret/);
});
