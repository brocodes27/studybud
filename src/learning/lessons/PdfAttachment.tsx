import { FileText, X } from "lucide-react";
import type { PdfPassage } from "../../../supabase/functions/_shared/pdf-source";
export type PdfAttachment = {
  file: File;
  pages: PdfPassage[];
  first: number;
  last: number;
  uploaded?: { chatId: string; fileId: string };
};

export function AttachmentControls({
  pdf,
  onChange,
  disabled,
}: {
  pdf: PdfAttachment;
  onChange: (value: PdfAttachment | null) => void;
  disabled: boolean;
}) {
  return (
    <div className="pdf-attachment">
      <FileText size={16} />
      <strong title={pdf.file.name}>{pdf.file.name}</strong>
      <label>
        Pages{" "}
        <input
          type="number"
          aria-label="First PDF page"
          min={1}
          max={pdf.pages.length}
          disabled={disabled}
          value={pdf.first || ""}
          onChange={(e) => onChange({ ...pdf, first: Number(e.target.value) })}
        />
      </label>
      <label>
        to{" "}
        <input
          type="number"
          aria-label="Last PDF page"
          min={pdf.first || 1}
          max={pdf.pages.length}
          disabled={disabled}
          value={pdf.last || ""}
          onChange={(e) => onChange({ ...pdf, last: Number(e.target.value) })}
        />
      </label>
      <small>of {pdf.pages.length}</small>
      <button
        type="button"
        aria-label="Remove PDF"
        disabled={disabled}
        onClick={() => onChange(null)}
      >
        <X size={15} />
      </button>
    </div>
  );
}
