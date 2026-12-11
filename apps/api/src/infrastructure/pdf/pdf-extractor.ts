import {
  getDocument,
} from "pdfjs-dist/legacy/build/pdf.mjs";

export interface ExtractedPdfPage {
  pageNumber: number;
  text: string;
  lineCount: number;
}

export interface ExtractedPdfDocument {
  pageCount: number;
  pages: ExtractedPdfPage[];
}

interface PositionedTextItem {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
  hasEOL: boolean;
}

interface TextLine {
  y: number;
  height: number;
  items: PositionedTextItem[];
}

const LINE_Y_TOLERANCE =
  2.5;

const TABLE_GAP_THRESHOLD =
  12;

function toPositionedTextItem(
  value: unknown,
): PositionedTextItem | null {
  if (
    typeof value !==
      "object" ||
    value === null ||
    !("str" in value) ||
    !("transform" in value)
  ) {
    return null;
  }

  const candidate =
    value as {
      str?: unknown;
      transform?: unknown;
      width?: unknown;
      height?: unknown;
      hasEOL?: unknown;
    };

  if (
    typeof candidate.str !==
      "string" ||
    !Array.isArray(
      candidate.transform,
    ) ||
    candidate.transform.length <
      6
  ) {
    return null;
  }

  const x =
    candidate.transform[4];

  const y =
    candidate.transform[5];

  if (
    typeof x !==
      "number" ||
    typeof y !==
      "number"
  ) {
    return null;
  }

  return {
    str:
      candidate.str,

    x,
    y,

    width:
      typeof candidate.width ===
        "number"
        ? candidate.width
        : 0,

    height:
      typeof candidate.height ===
        "number"
        ? candidate.height
        : 0,

    hasEOL:
      candidate.hasEOL ===
      true,
  };
}

function groupIntoLines(
  items: PositionedTextItem[],
): TextLine[] {
  const sorted =
    [...items].sort(
      (
        left,
        right,
      ) => {
        const yDifference =
          right.y -
          left.y;

        if (
          Math.abs(
            yDifference,
          ) >
          LINE_Y_TOLERANCE
        ) {
          return yDifference;
        }

        return (
          left.x -
          right.x
        );
      },
    );

  const lines:
    TextLine[] = [];

  for (
    const item of sorted
  ) {
    const existing =
      lines.find(
        (line) =>
          Math.abs(
            line.y -
              item.y,
          ) <=
          LINE_Y_TOLERANCE,
      );

    if (existing) {
      existing.items.push(
        item,
      );

      existing.height =
        Math.max(
          existing.height,
          item.height,
        );

      continue;
    }

    lines.push({
      y: item.y,
      height:
        item.height,
      items: [
        item,
      ],
    });
  }

  return lines.sort(
    (
      left,
      right,
    ) =>
      right.y -
      left.y,
  );
}

function renderLine(
  line: TextLine,
): string {
  const items =
    [...line.items].sort(
      (
        left,
        right,
      ) =>
        left.x -
        right.x,
    );

  let text = "";
  let previousEnd:
    | number
    | null = null;

  for (
    const item of items
  ) {
    const value =
      item.str.trim();

    if (!value) {
      continue;
    }

    if (
      previousEnd !==
      null
    ) {
      const gap =
        item.x -
        previousEnd;

      if (
        gap >=
        TABLE_GAP_THRESHOLD
      ) {
        text += "\t";
      } else if (
        gap > 1
      ) {
        text += " ";
      }
    }

    text += value;

    previousEnd =
      item.x +
      item.width;

    if (item.hasEOL) {
      previousEnd =
        null;
    }
  }

  return text.trim();
}

function renderPageText(
  lines: TextLine[],
): string {
  const output:
    string[] = [];

  let previous:
    | TextLine
    | undefined;

  for (
    const line of lines
  ) {
    const rendered =
      renderLine(
        line,
      );

    if (!rendered) {
      continue;
    }

    if (previous) {
      const verticalGap =
        previous.y -
        line.y;

      const expectedLineHeight =
        Math.max(
          previous.height,
          line.height,
          8,
        );

      if (
        verticalGap >
        expectedLineHeight *
          1.8
      ) {
        output.push("");
      }
    }

    output.push(
      rendered,
    );

    previous =
      line;
  }

  return output
    .join("\n")
    .replace(
      /\n{3,}/g,
      "\n\n",
    )
    .trim();
}

export async function extractPdf(
  bytes: Uint8Array,
): Promise<ExtractedPdfDocument> {
  if (
    bytes.byteLength === 0
  ) {
    throw new Error(
      "PDF is empty",
    );
  }

  const loadingTask =
    getDocument({
      data:
        new Uint8Array(
          bytes,
        ),
    });

  try {
    const pdf =
      await loadingTask.promise;

    const pages:
      ExtractedPdfPage[] =
        [];

    for (
      let pageNumber = 1;
      pageNumber <=
      pdf.numPages;
      pageNumber += 1
    ) {
      const page =
        await pdf.getPage(
          pageNumber,
        );

      try {
        const textContent =
          await page
            .getTextContent();

        const positionedItems =
          textContent.items
            .map(
              toPositionedTextItem,
            )
            .filter(
              (
                item,
              ): item is PositionedTextItem =>
                item !==
                null,
            );

        const lines =
          groupIntoLines(
            positionedItems,
          );

        pages.push({
          pageNumber,

          text:
            renderPageText(
              lines,
            ),

          lineCount:
            lines.filter(
              (line) =>
                renderLine(
                  line,
                ).length >
                0,
            ).length,
        });
      } finally {
        page.cleanup();
      }
    }

    return {
      pageCount:
        pdf.numPages,

      pages,
    };
  } finally {
    await loadingTask.destroy();
  }
}