import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { getCors } from "../_shared/cors.ts";

const MAX_TEXT_LENGTH = 2400;
const MAX_REQUEST_BYTES = 16_384;
const MAX_AUDIO_LENGTH = 12_000_000;

Deno.serve(async (req) => {
  const cors = getCors(req);
  const headers = { ...cors.headers, "Content-Type": "application/json" };

  if (req.method === "OPTIONS") return new Response("ok", { headers: cors.headers });
  if (!cors.allowed) return Response.json({ error: "Origin not allowed." }, { status: 403, headers });
  if (req.method !== "POST") return Response.json({ error: "Method not allowed." }, { status: 405, headers });

  const authorization = req.headers.get("Authorization") ?? "";
  const token = authorization.replace(/^Bearer\s+/i, "").trim();
  if (!token) return Response.json({ error: "Sign in required." }, { status: 401, headers });

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const inworldAuthorization = Deno.env.get("INWORLD_AUTHORIZATION");
  if (!supabaseUrl || !anonKey || !inworldAuthorization) {
    return Response.json({ error: "Speech generation is unavailable." }, { status: 503, headers });
  }

  const supabase = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: { user }, error: authError } = await supabase.auth.getUser(token);
  if (authError || !user) return Response.json({ error: "Sign in required." }, { status: 401, headers });

  if (!req.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return Response.json({ error: "Expected a JSON request." }, { status: 415, headers });
  }

  const contentLength = Number(req.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BYTES) {
    return Response.json({ error: "Request is too large." }, { status: 413, headers });
  }

  let body: { text?: unknown; voice?: unknown };
  try {
    const reader = req.body?.getReader();
    if (!reader) throw new Error("Missing request body.");
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_REQUEST_BYTES) {
        await reader.cancel();
        return Response.json({ error: "Request is too large." }, { status: 413, headers });
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    body = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return Response.json({ error: "Invalid request." }, { status: 400, headers });
  }

  const text = typeof body.text === "string" ? body.text.trim() : "";
  if (!text || text.length > MAX_TEXT_LENGTH) {
    return Response.json({ error: `Text must be between 1 and ${MAX_TEXT_LENGTH} characters.` }, { status: 400, headers });
  }

  // Do not allow arbitrary provider voice/model parameters from clients.
  const voiceId = typeof body.voice === "string" && body.voice.toLowerCase().includes("female")
    ? "Tessa"
    : "Dennis";

  try {
    const response = await fetch("https://api.inworld.ai/tts/v1/voice", {
      method: "POST",
      headers: {
        Authorization: inworldAuthorization,
        "Content-Type": "application/json",
      },
      signal: AbortSignal.timeout(20_000),
      body: JSON.stringify({
        text,
        voice_id: voiceId,
        audio_config: { audio_encoding: "MP3", speaking_rate: 1 },
        temperature: 1,
        model_id: "inworld-tts-1.5-max",
      }),
    });

    if (!response.ok) {
      return Response.json({ error: "Speech provider request failed." }, { status: 502, headers });
    }

    const result = await response.json();
    const audioContent = result?.audioContent;
    if (typeof audioContent !== "string" || audioContent.length > MAX_AUDIO_LENGTH || !/^[A-Za-z0-9+/]+={0,2}$/.test(audioContent)) {
      return Response.json({ error: "Speech provider returned an invalid result." }, { status: 502, headers });
    }

    return Response.json({ audioContent }, { headers });
  } catch {
    return Response.json({ error: "Speech generation failed." }, { status: 502, headers });
  }
});
