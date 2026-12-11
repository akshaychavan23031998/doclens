import {
  MAX_DOCUMENT_SIZE_BYTES,
} from "@doclens/contracts";

export function validatePdfFile(
  file: File,
): string | null {
  if (
    !file.name
      .toLowerCase()
      .endsWith(".pdf")
  ) {
    return "Only PDF files are supported.";
  }

  if (
    file.type &&
    file.type !== "application/pdf"
  ) {
    return "The selected file is not a PDF.";
  }

  if (file.size <= 0) {
    return "The selected PDF is empty.";
  }

  if (
    file.size >
    MAX_DOCUMENT_SIZE_BYTES
  ) {
    return "PDF files must be 25 MB or smaller.";
  }

  return null;
}

export async function calculateSha256(
  file: File,
): Promise<string> {
  const buffer =
    await file.arrayBuffer();

  const digest =
    await crypto.subtle.digest(
      "SHA-256",
      buffer,
    );

  return Array.from(
    new Uint8Array(digest),
  )
    .map((value) =>
      value
        .toString(16)
        .padStart(2, "0"),
    )
    .join("");
}

export function formatBytes(
  bytes: number,
): string {
  if (bytes === 0) {
    return "0 B";
  }

  const units = [
    "B",
    "KB",
    "MB",
    "GB",
  ];

  const unitIndex =
    Math.min(
      Math.floor(
        Math.log(bytes) /
          Math.log(1024),
      ),
      units.length - 1,
    );

  const value =
    bytes /
    1024 ** unitIndex;

  return `${value.toFixed(
    unitIndex === 0 ? 0 : 1,
  )} ${units[unitIndex]}`;
}