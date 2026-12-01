import { PDF_MAX_BYTES } from "../../../supabase/functions/_shared/pdf-source";

export async function openPdf(source: File | string) {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = (
    await import("pdfjs-dist/build/pdf.worker.min.mjs?url")
  ).default;
  return pdfjs.getDocument({
    ...(typeof source === "string"
      ? { url: source }
      : { data: await source.arrayBuffer() }),
    isEvalSupported: false,
  }).promise;
}

export async function extractPdfPages(file: File) {
  if (file.size > PDF_MAX_BYTES) throw new Error("Choose a PDF up to 20 MB.");
  if (!/\.pdf$/i.test(file.name)) throw new Error("Choose a PDF file.");
  const doc = await openPdf(file);
  try {
    if (doc.numPages > 160)
      throw new Error("Split this PDF into files of up to 160 pages.");
    const pages = [];
    for (let page = 1; page <= doc.numPages; page++) {
      const proxy = await doc.getPage(page);
      const content = await proxy.getTextContent();
      pages.push({
        page,
        text: content.items
          .map((item) =>
            "str" in item ? item.str + (item.hasEOL ? "\n" : " ") : "",
          )
          .join(""),
      });
      proxy.cleanup();
    }
    return pages;
  } finally {
    await doc.destroy();
  }
}
