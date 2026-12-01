export const TRANSCRIPTION_MODEL = "muse-voice-transcribe-1.0";
export const MAX_VOICE_BYTES = 1_000_000;

export interface VoiceConfig {
  metaKey?: string;
  elevenLabsKey?: string;
  voiceId?: string;
  languageCode?: string;
}

export function requireVoiceConfig(config: VoiceConfig) {
  if (!config.metaKey)
    throw new Error(
      "Speech recognition is not configured. You can keep typing.",
    );
  if (!config.elevenLabsKey)
    throw new Error("Hosted speech is not configured. You can keep typing.");
}

export async function transcribeVoice(
  audio: Uint8Array,
  config: VoiceConfig,
  signal?: AbortSignal,
): Promise<string> {
  if (!config.metaKey) throw new Error("Speech recognition is not configured.");
  if (audio.length < 44 || audio.length > MAX_VOICE_BYTES)
    throw new Error("Record a voice message of up to 25 seconds.");
  const view = new DataView(audio.buffer, audio.byteOffset, audio.byteLength);
  const tag = (start: number, length: number) =>
    new TextDecoder().decode(audio.slice(start, start + length));
  if (
    tag(0, 4) !== "RIFF" ||
    tag(8, 4) !== "WAVE" ||
    tag(12, 4) !== "fmt " ||
    tag(36, 4) !== "data" ||
    view.getUint16(20, true) !== 1 ||
    view.getUint16(22, true) !== 1 ||
    view.getUint32(24, true) !== 16000 ||
    view.getUint16(34, true) !== 16 ||
    view.getUint32(40, true) !== audio.length - 44
  ) {
    throw new Error("Voice audio must be mono 16 kHz PCM WAV.");
  }
  const form = new FormData();
  form.append(
    "request",
    new Blob(
      [
        JSON.stringify({
          model: TRANSCRIPTION_MODEL,
          audioEncoding: "WAV",
          mode: "PUSH_TO_TALK",
        }),
      ],
      { type: "application/json" },
    ),
  );
  form.append(
    "audio",
    new Blob([new Uint8Array(audio)], { type: "audio/wav" }),
    "speech.wav",
  );
  const response = await fetch("https://api.meta.ai/v1/asr/transcribe", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.metaKey}`,
      Accept: "text/plain",
    },
    body: form,
    signal: signal ?? AbortSignal.timeout(45000),
  });
  if (!response.ok)
    throw new Error("Speech recognition is unavailable. Please try again.");
  const transcript = (await response.text()).trim();
  if (transcript.length > 6000)
    throw new Error("Voice message is too long. Please try a shorter message.");
  return transcript;
}

export const SPEECH_MODEL = "eleven_turbo_v2_5";
export const DEFAULT_SPEECH_VOICE = "cjVigY5qzO86Huf0OWal";
export const SPEECH_OUTPUT_FORMAT = "wav_24000";
export const DEFAULT_VOICE_SETTINGS = {
  stability: 0.55,
  similarity_boost: 0.8,
  style: 0.15,
  use_speaker_boost: true,
};
// Application limit, below the provider model limit; bounds cost and function duration.
export const SPEECH_TEXT_LIMIT = 2000;
const MAX_SPEECH_BYTES = 10_000_000;

export function formatSpeechText(raw: string): string {
  return raw
    .trim()
    .replace(/\b([A-G])(?:#|♯)(?=\b|[\s,.;:!?—–-]|$)/g, "$1 sharp")
    .replace(/\b([A-G])♭(?=\b|[\s,.;:!?—–-]|$)/g, "$1 flat")
    .replace(
      /\b([A-G](?: (?:sharp|flat))?)\s*[-–—]\s*(?=[A-G](?:\b|#|♯|♭))/g,
      "$1, ",
    )
    .replace(
      /\b([A-G](?: (?:sharp|flat))?)\s*[-–—]\s*(?=[A-G](?:\b|#|♯|♭))/g,
      "$1, ",
    )
    .replace(/O\(n(?:²|\^2)\)/g, "O of n squared")
    .replace(/O\(n\s*log\s*n\)/gi, "O of n log n")
    .replace(/([a-zA-Z0-9)])²/g, "$1 squared")
    .replace(/([a-zA-Z0-9)])³/g, "$1 cubed")
    .replace(/vₓ/g, "v x")
    .replace(/vᵧ/g, "v y")
    .replace(/(\d)\s*°/g, "$1 degrees")
    .replace(/\s*[→↔]\s*/g, ", to ")
    .replace(/(\d)\s*×\s*(\d)/g, "$1 times $2")
    .replace(/\s+/g, " ")
    .trim();
}

export function voiceConfig(
  getEnv: (name: string) => string | undefined,
): VoiceConfig {
  return {
    metaKey: getEnv("MUSE_API_KEY") || getEnv("MODEL_API_KEY"),
    elevenLabsKey: getEnv("ELEVENLABS_API_KEY"),
    voiceId: getEnv("ELEVENLABS_VOICE_ID") || DEFAULT_SPEECH_VOICE,
  };
}

export async function synthesizeVoice(
  text: unknown,
  config: VoiceConfig,
  signal?: AbortSignal,
): Promise<Response> {
  if (!config.elevenLabsKey)
    throw new Error("Hosted speech is not configured. You can keep typing.");
  if (
    typeof text !== "string" ||
    !text.trim() ||
    Array.from(text).length > SPEECH_TEXT_LIMIT
  )
    throw new Error(
      `Speech requests require between 1 and ${SPEECH_TEXT_LIMIT} characters.`,
    );
  if (
    config.languageCode !== undefined &&
    !/^[a-z]{2}$/.test(config.languageCode)
  )
    throw new Error("Unsupported pronunciation language code.");
  const voiceId = config.voiceId || DEFAULT_SPEECH_VOICE;
  if (!/^[a-zA-Z0-9_-]{1,100}$/.test(voiceId))
    throw new Error("The hosted speech voice is not configured correctly.");
  const requestSignal = signal ?? AbortSignal.timeout(30000);
  requestSignal.throwIfAborted();
  const response = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=${SPEECH_OUTPUT_FORMAT}`,
    {
      method: "POST",
      signal: requestSignal,
      headers: {
        "xi-api-key": config.elevenLabsKey,
        "Content-Type": "application/json",
        Accept: "audio/wav",
      },
      body: JSON.stringify({
        text: formatSpeechText(text),
        model_id: SPEECH_MODEL,
        voice_settings: DEFAULT_VOICE_SETTINGS,
        ...(config.languageCode ? { language_code: config.languageCode } : {}),
      }),
    },
  );
  if (response.status === 429)
    throw new Error(
      "The speech provider is busy or its quota is exhausted. Your reply remains available in the conversation.",
    );
  if (!response.ok || !response.body)
    throw new Error(
      "Hosted speech is unavailable. Your reply is available in the conversation.",
    );
  // Validate and bound binary output, even when the upstream omits Content-Length.
  if (Number(response.headers.get("Content-Length") || 0) > MAX_SPEECH_BYTES) {
    await response.body.cancel();
    throw new Error("Hosted speech output exceeded the supported size.");
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      requestSignal.throwIfAborted();
      const { done, value } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > MAX_SPEECH_BYTES) {
        await reader.cancel();
        throw new Error("Hosted speech output exceeded the supported size.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  requestSignal.throwIfAborted();
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  const decoder = new TextDecoder();
  if (
    bytes.length <= 44 ||
    decoder.decode(bytes.slice(0, 4)) !== "RIFF" ||
    decoder.decode(bytes.slice(8, 12)) !== "WAVE"
  )
    throw new Error(
      "Hosted speech is unavailable. Your reply is available in the conversation.",
    );
  return new Response(bytes, {
    headers: {
      "Content-Type": "audio/wav",
      "Content-Length": String(bytes.length),
    },
  });
}
