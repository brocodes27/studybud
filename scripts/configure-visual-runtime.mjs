// Run only after the Vault migration. Credentials are never written to console.
import "dotenv/config";
import { randomBytes } from "node:crypto";
import { appendFileSync } from "node:fs";
const base = process.env.VITE_SUPABASE_URL;
if (!base || new URL(base).hostname !== "yjdcshkqgzcubniinwoc.supabase.co")
  throw new Error("Supabase project does not match this deployment");
const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
const muse = process.env.MUSE_API_KEY || process.env.MODEL_API_KEY;
const eleven = process.env.ELEVENLABS_API_KEY;
if (!service || !muse || !eleven)
  throw new Error("Required server-side credentials are missing");
const worker =
  process.env.VISUAL_LESSON_WORKER_SECRET || randomBytes(32).toString("hex");
if (!process.env.VISUAL_LESSON_WORKER_SECRET)
  appendFileSync(".env", `\nVISUAL_LESSON_WORKER_SECRET=${worker}\n`);
const credentials = {
  MUSE_API_KEY: muse,
  ELEVENLABS_API_KEY: eleven,
  ELEVENLABS_VOICE_ID:
    process.env.ELEVENLABS_VOICE_ID || "cjVigY5qzO86Huf0OWal",
  visual_lessons_worker_secret: worker,
  visual_lessons_worker_url: `${base}/functions/v1/visual-lesson-worker`,
};
for (const [name, value] of Object.entries(credentials)) {
  const r = await fetch(`${base}/rest/v1/rpc/configure_visual_ai_secret`, {
    method: "POST",
    headers: {
      apikey: service,
      Authorization: `Bearer ${service}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ p_name: name, p_value: value }),
    signal: AbortSignal.timeout(30000),
  });
  if (!r.ok)
    throw new Error(`Credential configuration failed: HTTP ${r.status}`);
  console.log("Configured", name);
}
const r = await fetch(`${base}/rest/v1/rpc/visual_ai_runtime_config`, {
  method: "POST",
  headers: {
    apikey: service,
    Authorization: `Bearer ${service}`,
    "Content-Type": "application/json",
  },
  body: "{}",
  signal: AbortSignal.timeout(30000),
});
if (!r.ok) throw new Error(`Runtime verification failed: HTTP ${r.status}`);
const config = await r.json();
if (
  config.MUSE_API_KEY !== muse ||
  config.ELEVENLABS_API_KEY !== eleven ||
  config.VISUAL_LESSON_WORKER_SECRET !== worker
)
  throw new Error("Runtime verification failed");
const anon = process.env.VITE_SUPABASE_ANON_KEY;
const denied = await fetch(`${base}/rest/v1/rpc/visual_ai_runtime_config`, {
  method: "POST",
  headers: {
    apikey: anon,
    Authorization: `Bearer ${anon}`,
    "Content-Type": "application/json",
  },
  body: "{}",
  signal: AbortSignal.timeout(30000),
});
if (denied.ok)
  throw new Error("Runtime credentials must not be publicly accessible");
console.log("Vault runtime verified; anonymous reads denied.");
