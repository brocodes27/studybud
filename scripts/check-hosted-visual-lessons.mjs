// Uses isolated disposable users. Never prints credentials or changes existing accounts.
import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
const url = process.env.VITE_SUPABASE_URL;
assert.equal(new URL(url).hostname, "yjdcshkqgzcubniinwoc.supabase.co");
const service = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, {auth:{persistSession:false, autoRefreshToken:false}});
const anon = process.env.VITE_SUPABASE_ANON_KEY;
const accounts = [];
const chats = [];
const assertOK = (r, label) => {if(r.error) throw new Error(`${label} failed: ${r.error.message}`); return r.data;};
async function api(token, operation, args = {}) {
  const r = await fetch(`${url}/functions/v1/visual-lessons`, {method:"POST",headers:{apikey:anon, ...(token ? {Authorization:`Bearer ${token}`} : {}),"Content-Type":"application/json"},body:JSON.stringify({operation,...args}),signal:AbortSignal.timeout(65000)});
  return {status:r.status, body:await r.json()};
}
async function user() {
  const email = `visual-check-${randomUUID()}@example.invalid`, password = randomBytes(32).toString("hex");
  const data = assertOK(await service.auth.admin.createUser({email,password,email_confirm:true,app_metadata:{deployment_test:true}}), "Test account");
  accounts.push(data.user.id);
  const client = createClient(url, anon, {auth:{persistSession:false,autoRefreshToken:false}});
  const auth = assertOK(await client.auth.signInWithPassword({email,password}), "Test sign-in");
  return {id:data.user.id, token:auth.session.access_token, client};
}
try {
  assert.equal((await api(null, "list")).status,401);
  const denied = await fetch(`${url}/functions/v1/visual-lesson-worker`, {method:"POST",body:"{}"});
  assert.equal(denied.status,401);
  console.log("Hosted anonymous API and worker requests denied.");
  const owner = await user();
  const stranger = await user();
  assert.equal((await api(owner.token,"list")).status,402);
  const plans = assertOK(await service.from("subscription_plans").select("id").limit(1), "Test plan lookup");
  assert.ok(plans.length, "A configured plan is required");
  for (const account of [owner,stranger]) {
    assertOK(await service.from("subscriptions").insert({user_id:account.id,plan_id:plans[0].id,status:"active",current_period_start:new Date(Date.now()-60000).toISOString(),current_period_end:new Date(Date.now()+3600000).toISOString(),payment_provider:"test"}), "Test entitlement");
  }
  for(const prompt of ["Prove the Pythagorean theorem for a right triangle with legs 3 and 4", "Launch a ball at 20 m/s and 30 degrees"]) {
    const chatId = randomUUID(); chats.push(chatId);
    const created = await api(owner.token,"create_chat",{requestId:chatId,title:"Deployment acceptance"});
    assert.equal(created.status,201, JSON.stringify(created.body));
    const requestId=randomUUID();
    const generated=await api(owner.token,"generate",{requestId,chatId,prompt});
    assert.ok(generated.status>=200&&generated.status<300,JSON.stringify(generated.body));
    const duplicate=await api(owner.token,"generate",{requestId,chatId,prompt});
    assert.ok(duplicate.status>=200&&duplicate.status<300,JSON.stringify(duplicate.body));
    const alien=await api(stranger.token,"load",{chatId});
    assert.notEqual(alien.status,200); assert.equal(alien.body.lesson,undefined);
  }
  console.log("Two chats queued with live Muse/ElevenLabs; duplicate requests and cross-user ownership checked.");
  const deadline=Date.now()+300000;
  const completed=new Set();
  while(Date.now()<deadline&&completed.size<chats.length) {
    for(const chatId of chats) {
      if(completed.has(chatId))continue;
      const loaded=await api(owner.token,"load",{chatId});
      assert.equal(loaded.status,200,JSON.stringify(loaded.body));
      const failed=loaded.body.jobs.find(j=>j.status==="failed");
      if(failed)throw new Error(`Hosted generation failed: ${failed.error}`);
      if(loaded.body.lesson) {
        const l=loaded.body.lesson;
        assert.ok(l.beats.length>0); assert.ok(Object.keys(loaded.body.audio).length>0,"Hosted narration was not produced");
        const signed=Object.values(loaded.body.audio)[0];
        const audio=await fetch(signed); assert.equal(audio.status,200);
        const bytes=new Uint8Array(await audio.arrayBuffer());
        assert.equal(new TextDecoder().decode(bytes.slice(0,4)),"RIFF");
        assert.ok(bytes.length>44);
        const direct=await stranger.client.from("curve_visual_lessons").select("id");
        assert.ok(direct.error,"Direct lesson table reads must be denied");
        completed.add(chatId);
        console.log(`Hosted ${l.engine} lesson published with ${Object.keys(loaded.body.audio).length} private WAV narration assets.`);
      }
    }
    if(completed.size<chats.length)await new Promise(r=>setTimeout(r,2000));
  }
  assert.equal(completed.size,chats.length,"Hosted generation timed out");
  console.log("Hosted generation, async chats, private audio and ownership acceptance passed.");
} finally {
  for(const chatId of chats)assertOK(await service.from("curve_visual_chats").delete().eq("id",chatId),"Test chat cleanup");
  for(const id of accounts) {
    const files=assertOK(await service.storage.from("visual-lesson-audio").list(id,{limit:1000}),"Test audio cleanup");
    if(files.length)assertOK(await service.storage.from("visual-lesson-audio").remove(files.map(f=>`${id}/${f.name}`)),"Test audio cleanup");
    await service.from("subscriptions").delete().eq("user_id",id);
    assertOK(await service.auth.admin.deleteUser(id),"Test account cleanup");
  }
  console.log("Disposable acceptance data cleaned up.");
}
