import type {
  CitationDto,
} from "@doclens/contracts";

import {
  BookOpen,
} from "lucide-react";

interface CitationListProps {
  citations: CitationDto[];
}

export function CitationList({
  citations,
}: CitationListProps) {
  if (citations.length === 0) {
    return null;
  }

  return (
    <div className="mt-4 space-y-2">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Sources
      </p>

      <div className="space-y-2">
        {citations.map(
          (
            citation,
            index,
          ) => (
            <div
              key={
                citation.id
              }
              className="rounded-md border bg-background/80 p-3"
            >
              <div className="mb-2 flex items-center gap-2 text-xs font-medium">
                <BookOpen className="size-3.5" />

                Source{" "}
                {index + 1}
                {" · "}
                Page{" "}
                {
                  citation.pageNumber
                }
              </div>

              <blockquote className="text-xs leading-5 text-muted-foreground">
                “
                {
                  citation.quote
                }
                ”
              </blockquote>
            </div>
          ),
        )}
      </div>
    </div>
  );
}