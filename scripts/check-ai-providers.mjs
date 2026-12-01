// Values stay in server memory. Default mode checks configuration without provider calls.
import "dotenv/config";
import { mkdir, writeFile } from "node:fs/promises";
const museKey = process.env.MUSE_API_KEY || process.env.MODEL_API_KEY;
const elevenKey = process.env.ELEVENLABS_API_KEY;
const voice = process.env.ELEVENLABS_VOICE_ID || "cjVigY5qzO86Huf0OWal";
console.log(
  "Muse:",
  museKey
    ? "configured (server-side)"
    : "missing MUSE_API_KEY or MODEL_API_KEY",
);
console.log(
  "ElevenLabs:",
  elevenKey ? "configured (server-side)" : "missing ELEVENLABS_API_KEY",
);
if (process.argv.includes("--live")) {
  let failures = 0;
  if (museKey) {
    try {
      const response = await fetch("https://api.meta.ai/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${museKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "muse-ember-1.0",
          messages: [{ role: "user", content: "Reply with OK." }],
          reasoning_effort: "minimal",
          max_completion_tokens: 256,
        }),
        signal: AbortSignal.timeout(45000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const result = await response.json();
      if (typeof result.choices?.[0]?.message?.content !== "string")
        throw new Error("Missing model response");
      console.log("Muse live check: passed");
    } catch (error) {
      failures++;
      console.log(
        "Muse live check: failed",
        error.message?.startsWith("HTTP ") ? error.message : "request failed",
      );
    }
  } else failures++;
  if (elevenKey) {
    try {
      if (!/^[a-zA-Z0-9_-]{1,100}$/.test(voice))
        throw new Error("Invalid voice");
      const response = await fetch(
        `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice)}?output_format=wav_24000`,
        {
          method: "POST",
          headers: {
            "xi-api-key": elevenKey,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            text: "A little more clarity.",
            model_id: "eleven_turbo_v2_5",
          }),
          signal: AbortSignal.timeout(45000),
        },
      );
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const bytes = Buffer.from(await response.arrayBuffer());
      if (
        bytes.length <= 44 ||
        bytes.length > 10000000 ||
        bytes.toString("ascii", 0, 4) !== "RIFF" ||
        bytes.toString("ascii", 8, 12) !== "WAVE"
      )
        throw new Error("Invalid WAV");
      await mkdir("output/visual-lessons", { recursive: true });
      await writeFile("output/visual-lessons/elevenlabs-smoke.wav", bytes);
      console.log(
        "ElevenLabs live check: passed; sample saved to output/visual-lessons/elevenlabs-smoke.wav",
      );
    } catch (error) {
      failures++;
      console.log(
        "ElevenLabs live check: failed",
        error.message?.startsWith("HTTP ") ? error.message : "request failed",
      );
    }
  } else failures++;
  process.exitCode = failures ? 1 : 0;
}
