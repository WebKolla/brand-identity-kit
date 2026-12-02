import { readFile, stat } from "node:fs/promises";
import { basename, extname } from "node:path";
import type { DocumentInput } from "../onboarding/extract-document.js";
import type { ImageInput } from "../onboarding/analyze-image.js";

export type DocumentType = "pdf" | "docx" | "markdown" | "text";

export interface ParsedDocument {
  text: string;
  warning?: string;
}

/** Below this many characters a PDF is probably scanned/image-only. */
const SCANNED_PDF_THRESHOLD = 50;
export const MAX_FILE_BYTES = 25 * 1024 * 1024;

const DOCUMENT_EXTENSIONS: Record<string, DocumentType> = {
  ".pdf": "pdf",
  ".docx": "docx",
  ".md": "markdown",
  ".markdown": "markdown",
  ".mdx": "markdown",
  ".txt": "text",
};

const IMAGE_EXTENSIONS: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
};

export function documentTypeFor(fileName: string): DocumentType | undefined {
  return DOCUMENT_EXTENSIONS[extname(fileName).toLowerCase()];
}

export function imageMediaTypeFor(fileName: string): string | undefined {
  return IMAGE_EXTENSIONS[extname(fileName).toLowerCase()];
}

export async function parseDocument(data: Uint8Array, type: DocumentType): Promise<ParsedDocument> {
  switch (type) {
    case "pdf": {
      const { PDFParse } = await import("pdf-parse");
      const { getPath } = await import("pdf-parse/worker");
      // Resolve the worker to an absolute path so it also works in bundled/serverless runtimes.
      PDFParse.setWorker(getPath());
      const pdf = new PDFParse({ data });
      try {
        // No page joiner: the default "-- N of M --" markers would make an image-only PDF look like it has text.
        const text = (await pdf.getText({ pageJoiner: "" })).text.trim();
        return text.length < SCANNED_PDF_THRESHOLD
          ? { text, warning: "Very little text found — this may be a scanned PDF. Export a text PDF or paste the content as Markdown." }
          : { text };
      } finally {
        await pdf.destroy();
      }
    }
    case "docx": {
      const mammoth = (await import("mammoth")).default;
      const result = await mammoth.extractRawText({ buffer: Buffer.from(data) });
      return { text: result.value.trim() };
    }
    case "markdown":
    case "text":
      return { text: new TextDecoder().decode(data).trim() };
  }
}

async function readChecked(path: string): Promise<Buffer> {
  const info = await stat(path);
  if (!info.isFile()) throw new Error(`${path} is not a file`);
  if (info.size > MAX_FILE_BYTES) {
    throw new Error(`${basename(path)} is ${(info.size / 1024 / 1024).toFixed(1)} MB; the limit is 25 MB`);
  }
  return readFile(path);
}

/** Read and parse a document from disk (PDF, DOCX, Markdown or plain text). */
export async function loadDocument(path: string): Promise<DocumentInput & { warning?: string }> {
  const type = documentTypeFor(path);
  if (!type) {
    throw new Error(`Unsupported document type: ${basename(path)} (use .pdf, .docx, .md or .txt)`);
  }
  const parsed = await parseDocument(await readChecked(path), type);
  return { name: basename(path), text: parsed.text, ...(parsed.warning ? { warning: parsed.warning } : {}) };
}

/** Read an image from disk for brand analysis. */
export async function loadImage(path: string): Promise<ImageInput> {
  const mediaType = imageMediaTypeFor(path);
  if (!mediaType) {
    throw new Error(`Unsupported image type: ${basename(path)} (use .png, .jpg, .webp or .gif)`);
  }
  return { name: basename(path), data: new Uint8Array(await readChecked(path)), mediaType };
}
