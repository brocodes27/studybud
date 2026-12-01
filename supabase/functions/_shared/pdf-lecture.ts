import { parseLesson, DEFAULT_CONFIG, type Lesson } from "./visual-lessons.ts";
import {
  type PdfSource,
  type PdfPassage,
  PDF_MAX_BEATS,
} from "./pdf-source.ts";

export function buildPdfLecture(
  source: PdfSource,
  passages: PdfPassage[],
  selection?: unknown,
  parentId?: string,
): Lesson {
  if (!passages.length || passages.length > PDF_MAX_BEATS)
    throw new Error("Invalid PDF passages.");
  let chosen = passages;
  if (selection !== undefined) {
    if (
      !Array.isArray(selection) ||
      selection.some(
        (i) => !Number.isInteger(i) || i < 0 || i >= passages.length,
      )
    )
      throw new Error("Invalid PDF passage selection.");
    if (!selection.length)
      throw new Error(
        "The requested topic was not found in the selected PDF pages.",
      );
    const ids = new Set(selection);
    chosen = passages.filter((_, i) => ids.has(i));
  }
  const pageTotals = new Map<number, number>();
  for (const { page } of chosen)
    pageTotals.set(page, (pageTotals.get(page) ?? 0) + 1);
  const positions = new Map<number, number>();
  return parseLesson({
    schemaVersion: 1,
    engine: "custom",
    id: crypto.randomUUID(),
    pdf: source,
    parentId,
    title: source.name.replace(/\.pdf$/i, "").slice(0, 160) || "PDF lecture",
    config: DEFAULT_CONFIG,
    photos: [],
    sources: [],
    createdAt: new Date().toISOString(),
    beats: chosen.map(({ page, text }, i) => {
      const position = (positions.get(page) ?? 0) + 1;
      positions.set(page, position);
      const total = pageTotals.get(page);
      return {
        sourcePage: page,
        title: total === 1 ? `Page ${page}` : `Page ${page} · Passage ${position} of ${total}`,
        narration: text,
        event: i,
        durationMs: Math.max(5500, text.length * 65),
      };
    }),
  });
}
