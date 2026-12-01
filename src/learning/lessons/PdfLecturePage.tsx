import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { ExternalLink } from "lucide-react";
import { openPdf } from "./pdfDocument";

export function PdfLecturePage({
  url,
  page,
  name,
  text,
}: {
  url?: string;
  page: number;
  name: string;
  text: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [rendered, setRendered] = useState("");
  useEffect(() => {
    let disposed = false,
      opened: PDFDocumentProxy | undefined;
    setDoc(null);
    if (url)
      void openPdf(url)
        .then((result) => {
          if (disposed) {
            void result.destroy();
            return;
          }
          opened = result;
          setDoc(result);
        })
        .catch(() => {});
    return () => {
      disposed = true;
      if (opened) void opened.destroy();
    };
  }, [url]);
  useEffect(() => {
    const element = canvas.current;
    if (!doc || !element) return;
    let disposed = false,
      task:
        | ReturnType<Awaited<ReturnType<PDFDocumentProxy["getPage"]>>["render"]>
        | undefined;
    setRendered("");
    void doc
      .getPage(page)
      .then(async (p) => {
        if (disposed) return;
        const normal = p.getViewport({ scale: 1 });
        const scale = Math.min(2, 1500 / normal.width, 2000 / normal.height);
        const viewport = p.getViewport({ scale });
        element.width = Math.ceil(viewport.width);
        element.height = Math.ceil(viewport.height);
        const ctx = element.getContext("2d");
        if (!ctx) return;
        task = p.render({ canvasContext: ctx, viewport });
        await task.promise;
        if (!disposed) setRendered(url + "#" + page);
      })
      .catch(() => {});
    return () => {
      disposed = true;
      task?.cancel();
    };
  }, [doc, page, url]);
  const ready = !!url && rendered === url + "#" + page;
  return (
    <figure className="pdf-page">
      <figcaption>
        <strong>{name}</strong>
        {url ? (
          <a href={url + "#page=" + page} target="_blank" rel="noreferrer">
            Page {page} <ExternalLink size={13} />
          </a>
        ) : (
          <span>Page {page}</span>
        )}
      </figcaption>
      <canvas
        ref={canvas}
        hidden={!ready}
        aria-label={`Original PDF page ${page}`}
      />
      {!ready && <blockquote>{text}</blockquote>}
    </figure>
  );
}
