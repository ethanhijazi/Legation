import { createHash } from "node:crypto";
import type { DocumentVersion } from "../documents/archive.mts";
import { planInventory, type ArchiveInventory } from "../documents/reconcile.mts";
import { extract } from "./extract.mts";
import { extractionHash } from "./binding.mts";
// All documents here are synthetic. No county records or network access.
export function version(bytes: Buffer, kind: "agenda" | "minutes", clip: number): DocumentVersion {
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const url = `https://co-comal-tx.granicus.com/${kind === "agenda" ? "Agenda" : "Minutes"}Viewer.php?view_id=1&clip_id=${clip}`;
  return {
    id: "00000000-0000-4000-8000-000000000077",
    meeting: "granicus:view=1:clip=" + clip,
    kind,
    sourceUrl: url,
    resolvedUrl: url,
    sha256,
    byteSize: bytes.length,
    contentType: kind === "agenda" ? "application/pdf" : "text/html",
    retrievedAt: "2026-01-01T00:00:00Z",
    supersedesId: null,
    objectPath: "sha256/" + sha256,
  };
}

/** Prints fixed-width lines on real PDF pages, so Poppler rebuilds the columns. */
export function pdf(pages: string[]) {
  const kids = pages.map((_, i) => `${4 + i * 2} 0 R`).join(" ");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>",
  ];
  pages.forEach((page, i) => {
    const shown = page
      .split("\n")
      .map((l) => "(" + l.replace(/[\\()]/g, "\\$&") + ") Tj T*")
      .join("\n");
    const data = `BT /F1 8 Tf 10 TL 20 760 Td\n${shown}\nET`;
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R >>`,
      `<< /Length ${data.length} >>\nstream\n${data}\nendstream`,
    );
  });
  let file = "%PDF-1.4\n";
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  objects.forEach((object, i) => {
    xref += String(file.length).padStart(10, "0") + " 00000 n \n";
    file += `${i + 1} 0 obj\n${object}\nendobj\n`;
  });
  const start = file.length;
  return Buffer.from(
    `${file}${xref}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`,
  );
}

export function syntheticAgenda(
  pages = [
    "NOTICE OF SYNTHETIC MEETING\nACTION AGENDA:\n  1.    Discuss and consider a synthetic fee of $125.00.\nWORKSHOP AGENDA:\n  1.    Reports by Staff on items of interest.",
  ],
  clip = 900001,
) {
  const bytes = pdf(pages);
  const v = version(bytes, "agenda", clip);
  const prefix =
    "versions/" +
    createHash("sha256")
      .update(v.meeting + "/agenda")
      .digest("hex") +
    "/";
  const objects = new Map([
    [prefix + "first.json", Buffer.from(JSON.stringify(v))],
    [v.objectPath, bytes],
  ]);
  const inventory: ArchiveInventory = {
    objects,
    meetings: [
      {
        id: "00000000-0000-4000-8000-000000000009",
        external_id: v.meeting,
        source_id: "granicus-view-1",
      },
    ],
    heads: [{ meeting: v.meeting, kind: v.kind, expectedHead: v.id }],
    rows: [],
  };
  inventory.rows = planInventory(inventory).pending.map((row) => ({
    ...row,
    object_path: v.objectPath,
  }));
  const extraction = extract(v, bytes);
  const input = {
    meeting: v.meeting,
    kind: v.kind,
    extraction,
    expectedExtractionHash: extractionHash(extraction),
  };
  return { v, input, inventory, prefix, objects };
}
