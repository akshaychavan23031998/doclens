import {
  describe,
  expect,
  it,
} from "vitest";

import type {
  ExtractedPdfDocument,
} from "../src/infrastructure/pdf/pdf-extractor.js";

import {
  chunkDocument,
} from "../src/modules/ingestion/chunker.js";

function createPdf(
  pages: Array<{
    pageNumber: number;
    text: string;
  }>,
): ExtractedPdfDocument {
  return {
    pageCount:
      pages.length,

    pages:
      pages.map(
        (page) => ({
          ...page,

          lineCount:
            page.text
              .split("\n")
              .filter(Boolean)
              .length,
        }),
      ),
  };
}

describe(
  "document chunker",
  () => {
    it(
      "keeps chunks page-aware and assigns deterministic indexes",
      () => {
        const document =
          createPdf([
            {
              pageNumber:
                1,

              text: [
                "Page one introduction.",
                "",
                "Page one contains the first section of the report.",
              ].join(
                "\n",
              ),
            },

            {
              pageNumber:
                2,

              text: [
                "Page two introduction.",
                "",
                "Page two contains the second section of the report.",
              ].join(
                "\n",
              ),
            },
          ]);

        const chunks =
          chunkDocument(
            document,
            {
              maxCharacters:
                200,

              overlapCharacters:
                30,
            },
          );

        expect(
          chunks.length,
        ).toBeGreaterThan(
          0,
        );

        expect(
          chunks.map(
            (chunk) =>
              chunk.chunkIndex,
          ),
        ).toEqual(
          chunks.map(
            (
              _,
              index,
            ) => index,
          ),
        );

        for (
          const chunk of chunks
        ) {
          if (
            chunk.pageNumber ===
            1
          ) {
            expect(
              chunk.content,
            ).not.toContain(
              "Page two",
            );
          }

          if (
            chunk.pageNumber ===
            2
          ) {
            expect(
              chunk.content,
            ).not.toContain(
              "Page one",
            );
          }

          expect(
            chunk.metadata
              .pageNumber,
          ).toBe(
            chunk.pageNumber,
          );

          expect(
            chunk.metadata
              .source,
          ).toBe(
            "pdf",
          );
        }
      },
    );

    it(
      "produces the same chunks for identical input",
      () => {
        const paragraph =
          Array.from(
            {
              length:
                80,
            },
            (
              _,
              index,
            ) =>
              `Sentence ${index + 1} explains deterministic document chunking.`,
          ).join(
            " ",
          );

        const document =
          createPdf([
            {
              pageNumber:
                1,

              text:
                paragraph,
            },
          ]);

        const options = {
          maxCharacters:
            300,

          overlapCharacters:
            50,
        };

        const first =
          chunkDocument(
            document,
            options,
          );

        const second =
          chunkDocument(
            document,
            options,
          );

        expect(
          second,
        ).toEqual(
          first,
        );
      },
    );

    it(
      "adds controlled overlap without crossing page boundaries",
      () => {
        const firstParagraph =
          Array.from(
            {
              length:
                30,
            },
            (
              _,
              index,
            ) =>
              `Alpha${index}`,
          ).join(
            " ",
          );

        const secondParagraph =
          Array.from(
            {
              length:
                30,
            },
            (
              _,
              index,
            ) =>
              `Beta${index}`,
          ).join(
            " ",
          );

        const document =
          createPdf([
            {
              pageNumber:
                1,

              text:
                `${firstParagraph}\n\n${secondParagraph}`,
            },

            {
              pageNumber:
                2,

              text:
                "This is an entirely separate second page.",
            },
          ]);

        const chunks =
          chunkDocument(
            document,
            {
              maxCharacters:
                220,

              overlapCharacters:
                40,
            },
          );

        const pageOne =
          chunks.filter(
            (chunk) =>
              chunk.pageNumber ===
              1,
          );

        expect(
          pageOne.length,
        ).toBeGreaterThan(
          1,
        );

        expect(
          pageOne[1]
            ?.metadata
            .overlapCharacters,
        ).toBeGreaterThan(
          0,
        );

        const pageTwo =
          chunks.find(
            (chunk) =>
              chunk.pageNumber ===
              2,
          );

        expect(
          pageTwo,
        ).toBeDefined();

        expect(
          pageTwo
            ?.metadata
            .overlapCharacters,
        ).toBe(
          0,
        );
      },
    );

    it(
      "skips pages that contain no extractable text",
      () => {
        const document =
          createPdf([
            {
              pageNumber:
                1,
              text:
                "Visible text.",
            },

            {
              pageNumber:
                2,
              text:
                "   \n\n   ",
            },
          ]);

        const chunks =
          chunkDocument(
            document,
          );

        expect(
          chunks.every(
            (chunk) =>
              chunk.pageNumber ===
              1,
          ),
        ).toBe(
          true,
        );
      },
    );
  },
);