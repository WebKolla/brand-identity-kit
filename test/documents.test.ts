import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import JSZip from "jszip";
import { beforeAll, describe, expect, it } from "vitest";
import { loadDocument, loadImage } from "../src/documents/parse.js";
import { PNG_BYTES } from "./helpers.js";

const TEXT = "Fernhill Coffee brand guidelines. Primary colour #2F4F3A. Headlines set in Fraunces.";

/** Hand-rolled single-page PDF 1.4 (no dependencies). */
function minimalPdf(text: string): Buffer {
  const stream = `BT\n/F1 12 Tf\n72 720 Td\n(${text.replace(/[\\()]/g, (c) => `\\${c}`)}) Tj\nET\n`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 5 0 R /Resources << /Font << /F1 4 0 R >> >> >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${Buffer.byteLength(stream, "latin1")} >>\nstream\n${stream}endstream`,
  ];
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(Buffer.byteLength(out, "latin1"));
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = Buffer.byteLength(out, "latin1");
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}

async function minimalDocx(text: string): Promise<Buffer> {
  const zip = new JSZip();
  zip.file(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`,
  );
  zip.file(
    "_rels/.rels",
    `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
  );
  zip.file(
    "word/document.xml",
    `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>${text}</w:t></w:r></w:p></w:body></w:document>`,
  );
  return zip.generateAsync({ type: "nodebuffer" });
}

let dir: string;
beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), "bik-docs-"));
  await writeFile(join(dir, "guide.pdf"), minimalPdf(TEXT));
  await writeFile(join(dir, "guide.docx"), await minimalDocx(TEXT));
  await writeFile(join(dir, "guide.md"), `# Guide\n\n${TEXT}\n`);
  await writeFile(join(dir, "scan.pdf"), minimalPdf("x"));
  await writeFile(join(dir, "logo.png"), PNG_BYTES);
  await writeFile(join(dir, "notes.rtf"), "nope");
});

describe("document loading", () => {
  it.each(["guide.pdf", "guide.docx", "guide.md"])("extracts text from %s", async (file) => {
    const doc = await loadDocument(join(dir, file));
    expect(doc.name).toBe(file);
    expect(doc.text).toContain("Primary colour #2F4F3A");
    expect(doc.warning).toBeUndefined();
  });

  it("warns about probable scanned PDFs", async () => {
    expect((await loadDocument(join(dir, "scan.pdf"))).warning).toMatch(/scanned/);
  });

  it("rejects unsupported types with a helpful message", async () => {
    await expect(loadDocument(join(dir, "notes.rtf"))).rejects.toThrow(/\.pdf, \.docx, \.md or \.txt/);
    await expect(loadImage(join(dir, "guide.md"))).rejects.toThrow(/Unsupported image type/);
  });

  it("loads images with a media type", async () => {
    expect(await loadImage(join(dir, "logo.png"))).toMatchObject({ name: "logo.png", mediaType: "image/png" });
  });
});
