export interface PdfSource {
  fileId: string;
  name: string;
  pageCount: number;
}
export interface PdfPassage {
  page: number;
  text: string;
}
export const PDF_MAX_BYTES = 20 * 1024 * 1024;
export const PDF_MAX_BEATS = 64;

export function parsePdfSource(value: unknown): PdfSource {
  const item = value as Partial<PdfSource> | null;
  if (
    !item ||
    typeof item.fileId !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      item.fileId,
    ) ||
    typeof item.name !== "string" ||
    !item.name.trim() ||
    item.name.length > 180 ||
    !Number.isSafeInteger(item.pageCount) ||
    item.pageCount! < 1 ||
    item.pageCount! > 160
  )
    throw new Error("Invalid PDF attachment.");
  return {
    fileId: item.fileId,
    name: item.name.trim(),
    pageCount: item.pageCount!,
  };
}

// Only whitespace is normalized. Every spoken passage comes from one physical page.
export function pdfPassages(input: unknown, pageCount: number): PdfPassage[] {
  if (!Array.isArray(input) || !input.length || input.length > 160)
    throw new Error("Select pages for the lecture.");
  const result: PdfPassage[] = [];
  let total = 0,
    previous = 0;
  for (const page of input) {
    if (
      !page ||
      typeof page.text !== "string" ||
      !Number.isInteger(page.page) ||
      page.page <= previous ||
      page.page > pageCount
    )
      throw new Error("Invalid PDF page order.");
    previous = page.page;
    let rest = page.text.replace(/\s+/gu, " ").trim();
    if (!rest)
      throw new Error(
        `Page ${page.page} has no selectable text. Choose a text-bearing range or upload an OCR copy.`,
      );
    total += rest.length;
    while (rest.length) {
      const head = rest.slice(0, 1200);
      const sentences = [...head.matchAll(/[.!?。！？](?:\s+|$)/gu)];
      const sentence = sentences[sentences.length - 1];
      let end = head.length;
      if (rest.length > end) {
        const boundary =
          sentence && sentence.index! >= 480
            ? sentence.index! + sentence[0].length
            : head.lastIndexOf(" ");
        if (boundary > 0) end = boundary;
        else if (/[\uD800-\uDBFF]/u.test(head.slice(-1))) end--;
      }
      result.push({ page: page.page, text: rest.slice(0, end).trimEnd() });
      rest = rest.slice(end).trimStart();
      if (result.length > PDF_MAX_BEATS || total > 60000)
        throw new Error(
          "This selection is too long for one lecture. Choose a smaller page range.",
        );
    }
  }
  return result;
}
