import { SPEECH_TEXT_LIMIT } from "../../../supabase/functions/_shared/workspace-voice";

/** Keep speech chunks within the application limit, preserving words and Unicode. */
export function splitSpeechText(text: string): string[] {
  let remaining = Array.from(text.trim());
  const chunks: string[] = [];
  while (remaining.length > SPEECH_TEXT_LIMIT) {
    const prefix = remaining.slice(0, SPEECH_TEXT_LIMIT).join("");
    const breaks = [...prefix.matchAll(/[.!?](?:\s|$)|\s/g)];
    const last = breaks[breaks.length - 1];
    const length =
      last && last.index! > 80
        ? Array.from(prefix.slice(0, last.index! + last[0].length)).length
        : SPEECH_TEXT_LIMIT;
    chunks.push(remaining.slice(0, length).join("").trim());
    remaining = remaining.slice(length);
  }
  const tail = remaining.join("").trim();
  if (tail) chunks.push(tail);
  return chunks;
}
