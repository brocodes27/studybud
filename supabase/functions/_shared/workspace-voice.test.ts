import assert from "node:assert/strict";
import { afterEach, mock, test } from "node:test";
import { encodeVoiceWav } from "../../../src/learning/agent/voiceAudio";
import {
  requireVoiceConfig,
  transcribeVoice,
  TRANSCRIPTION_MODEL,
  synthesizeVoice,
  SPEECH_MODEL,
  DEFAULT_SPEECH_VOICE,
  DEFAULT_VOICE_SETTINGS,
  SPEECH_OUTPUT_FORMAT,
  SPEECH_TEXT_LIMIT,
  formatSpeechText,
  voiceConfig,
} from "./workspace-voice";
const config = {
  metaKey: "test-meta",
  elevenLabsKey: "test-elevenlabs",
};
afterEach(() => mock.restoreAll());

test("voice configuration requires server-side Muse and ElevenLabs keys", () => {
  assert.throws(() => requireVoiceConfig({}), /recognition is not configured/);
  assert.throws(
    () => requireVoiceConfig({ metaKey: "test" }),
    /Hosted speech is not configured/,
  );
  requireVoiceConfig(config);
});
test("transcribes WAV through the dedicated Meta STT API without exposing keys", async () => {
  const wav = encodeVoiceWav([new Float32Array(16000)]);
  const signal = new AbortController().signal;
  mock.method(globalThis, "fetch", async (url: unknown, init: RequestInit) => {
    assert.equal(url, "https://api.meta.ai/v1/asr/transcribe");
    assert.equal(
      new Headers(init.headers).get("Authorization"),
      "Bearer test-meta",
    );
    assert.equal(new Headers(init.headers).get("Accept"), "text/plain");
    assert.equal(init.signal, signal);
    const form = init.body as FormData;
    assert.deepEqual(JSON.parse(await (form.get("request") as Blob).text()), {
      model: TRANSCRIPTION_MODEL,
      audioEncoding: "WAV",
      mode: "PUSH_TO_TALK",
    });
    assert.deepEqual(
      new Uint8Array(await (form.get("audio") as Blob).arrayBuffer()),
      wav,
    );
    return new Response("  Explain ATP synthesis.\n");
  });
  assert.equal(
    await transcribeVoice(wav, config, signal),
    "Explain ATP synthesis.",
  );
});
test("rejects invalid or oversized recordings before calling a provider", async () => {
  const fetch = mock.method(globalThis, "fetch", async () => {
    throw new Error("must not call");
  });
  await assert.rejects(
    transcribeVoice(new Uint8Array(10), config),
    /25 seconds/,
  );
  await assert.rejects(
    transcribeVoice(new Uint8Array(1_000_001), config),
    /25 seconds/,
  );
  await assert.rejects(
    transcribeVoice(encodeVoiceWav([new Float32Array(10)], 48000), config),
    /16 kHz/,
  );
  const corrupt = encodeVoiceWav([new Float32Array(10)]);
  corrupt[40] = 0;
  await assert.rejects(transcribeVoice(corrupt, config), /PCM WAV/);
  assert.equal(fetch.mock.callCount(), 0);
});
test("provider errors cannot expose response bodies", async () => {
  mock.method(
    globalThis,
    "fetch",
    async () => new Response("private upstream key", { status: 401 }),
  );
  await assert.rejects(
    transcribeVoice(encodeVoiceWav([new Float32Array(10)]), config),
    { message: "Speech recognition is unavailable. Please try again." },
  );
});

test("hosted TTS uses ElevenLabs with a bounded WAV response and server-side credentials", async () => {
  const signal = new AbortController().signal;
  const wav = encodeVoiceWav([new Float32Array(24000)], 24000);
  mock.method(globalThis, "fetch", async (url: unknown, init: RequestInit) => {
    assert.equal(
      url,
      `https://api.elevenlabs.io/v1/text-to-speech/${DEFAULT_SPEECH_VOICE}?output_format=${SPEECH_OUTPUT_FORMAT}`,
    );
    assert.equal(
      new Headers(init.headers).get("xi-api-key"),
      "test-elevenlabs",
    );
    assert.equal(new Headers(init.headers).has("Authorization"), false);
    assert.equal(init.signal, signal);
    assert.deepEqual(JSON.parse(String(init.body)), {
      model_id: SPEECH_MODEL,
      text: "Choice saved.",
      voice_settings: DEFAULT_VOICE_SETTINGS,
    });
    return new Response(wav, {
      headers: { "Content-Type": "application/octet-stream" },
    });
  });
  const response = await synthesizeVoice("Choice saved.", config, signal);
  assert.equal(response.headers.get("Content-Type"), "audio/wav");
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), wav);
});

test("speech validates character limits and reports quota exhaustion without exposing provider errors", async () => {
  const fetch = mock.method(
    globalThis,
    "fetch",
    async () => new Response("private upstream text", { status: 429 }),
  );
  await assert.rejects(
    synthesizeVoice("x".repeat(SPEECH_TEXT_LIMIT + 1), config),
    /2000 characters/,
  );
  assert.equal(fetch.mock.callCount(), 0);
  await assert.rejects(synthesizeVoice("Hello", config), /quota/);
});
test("TTS rejects non-audio responses and honors cancellation", async () => {
  mock.method(globalThis, "fetch", async (_url: unknown, init: RequestInit) => {
    init.signal?.throwIfAborted();
    return new Response("{}", {
      headers: { "Content-Type": "application/json" },
    });
  });
  await assert.rejects(
    synthesizeVoice("Hello", config),
    /Hosted speech is unavailable/,
  );
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    synthesizeVoice("Hello", config, controller.signal),
    /abort/i,
  );
});

test("server configuration prefers the Muse alias and retains the existing model key", () => {
  const env: Record<string, string> = {
    MUSE_API_KEY: "test-muse",
    MODEL_API_KEY: "test-legacy",
    ELEVENLABS_API_KEY: "test-eleven",
    ELEVENLABS_VOICE_ID: "test-voice",
  };
  assert.deepEqual(
    voiceConfig((n) => env[n]),
    {
      metaKey: "test-muse",
      elevenLabsKey: "test-eleven",
      voiceId: "test-voice",
    },
  );
  delete env.MUSE_API_KEY;
  assert.equal(voiceConfig((n) => env[n]).metaKey, "test-legacy");
  delete env.ELEVENLABS_VOICE_ID;
  assert.equal(voiceConfig((n) => env[n]).voiceId, DEFAULT_SPEECH_VOICE);
});
test("custom ElevenLabs voices are used without accepting URL injection", async () => {
  const wav = encodeVoiceWav([new Float32Array(24000)], 24000);
  const fetch = mock.method(globalThis, "fetch", async (url: unknown) => {
    assert.match(String(url), /text-to-speech\/custom_voice\?/);
    return new Response(wav);
  });
  await synthesizeVoice("Hello", { ...config, voiceId: "custom_voice" });
  await assert.rejects(
    synthesizeVoice("Hello", { ...config, voiceId: "../../unexpected" }),
    /not configured correctly/,
  );
  assert.equal(fetch.mock.callCount(), 1);
});
test("speech rejects oversized streamed output even without Content-Length", async () => {
  let cancelled = false;
  mock.method(
    globalThis,
    "fetch",
    async () =>
      new Response(
        new ReadableStream({
          start(controller) {
            controller.enqueue(new Uint8Array(10_000_001));
          },
          cancel() {
            cancelled = true;
          },
        }),
      ),
  );
  await assert.rejects(synthesizeVoice("Hello", config), /supported size/);
  assert.equal(cancelled, true);
});
test("speech HTTP errors do not expose credentials or upstream response bodies", async () => {
  for (const status of [401, 403, 500]) {
    mock.method(
      globalThis,
      "fetch",
      async () => new Response("private upstream key and prompt", { status }),
    );
    await assert.rejects(synthesizeVoice("Hello", config), {
      message:
        "Hosted speech is unavailable. Your reply is available in the conversation.",
    });
  }
});

test("ElevenLabs pronunciation forwards the target language and rejects malformed codes", async () => {
  const wav = encodeVoiceWav([new Float32Array(24000)], 24000);
  const fetch = mock.method(
    globalThis,
    "fetch",
    async (_url: unknown, init: RequestInit) => {
      assert.equal(JSON.parse(String(init.body)).language_code, "fr");
      return new Response(wav);
    },
  );
  await synthesizeVoice("bonjour", { ...config, languageCode: "fr" });
  await assert.rejects(
    synthesizeVoice("bonjour", { ...config, languageCode: "fr-FR" }),
    /language code/,
  );
  assert.equal(fetch.mock.callCount(), 1);
});

test("formatSpeechText normalizes musical notes and math symbols for natural TTS", () => {
  assert.equal(
    formatSpeechText("B-C#-D-E-F#-G-A-B"),
    "B, C sharp, D, E, F sharp, G, A, B",
  );
  assert.equal(
    formatSpeechText("a² + b² = c² at 30°"),
    "a squared + b squared = c squared at 30 degrees",
  );
});
