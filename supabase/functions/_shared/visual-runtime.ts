import { voiceConfig, type VoiceConfig } from "./workspace-voice.ts";
type SecretReader = {
  rpc: (name: string) => PromiseLike<{ data: unknown; error: unknown }>;
};
/** Called only with a backend service client. No runtime secrets are returned to the browser. */
export async function visualRuntime(
  admin: SecretReader,
  getEnv: (name: string) => string | undefined,
): Promise<{ voice: VoiceConfig; workerSecret?: string }> {
  const { data, error } = await admin.rpc("visual_ai_runtime_config");
  if (error)
    throw new Error("The lesson service configuration is unavailable.");
  const stored =
    data && typeof data === "object" && !Array.isArray(data)
      ? (data as Record<string, unknown>)
      : {};
  const read = (name: string) =>
    typeof stored[name] === "string" && stored[name]
      ? (stored[name] as string)
      : getEnv(name);
  return {
    voice: voiceConfig(read),
    workerSecret: read("VISUAL_LESSON_WORKER_SECRET"),
  };
}
