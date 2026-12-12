"use client";

import Link from "next/link";

import {
  ArrowRight,
  FileText,
  LoaderCircle,
  RefreshCw,
} from "lucide-react";

import {
  Button,
} from "@/components/ui/button";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import {
  DocumentStatusBadge,
} from "@/components/documents/document-status-badge";

import {
  formatBytes,
} from "@/lib/documents/file-utils";

import {
  useDocumentsQuery,
} from "@/lib/queries/documents";

function formatDate(
  value: string,
): string {
  return new Intl.DateTimeFormat(
    "en-IN",
    {
      dateStyle: "medium",
      timeStyle: "short",
    },
  ).format(
    new Date(value),
  );
}

export function DocumentList() {
  const query =
    useDocumentsQuery();

  if (query.isPending) {
    return (
      <Card>
        <CardContent className="flex min-h-40 items-center justify-center">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <LoaderCircle className="size-4 animate-spin" />

            Loading documents...
          </div>
        </CardContent>
      </Card>
    );
  }

  if (query.isError) {
    return (
      <Card>
        <CardContent className="space-y-4 p-6">
          <p className="text-sm text-destructive">
            {
              query.error
                .message
            }
          </p>

          <Button
            variant="outline"
            size="sm"
            disabled={
              query.isFetching
            }
            onClick={() => {
              void query.refetch();
            }}
          >
            <RefreshCw
              className={`size-4 ${
                query.isFetching
                  ? "animate-spin"
                  : ""
              }`}
            />

            {query.isFetching
              ? "Retrying..."
              : "Retry"}
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (
    query.data.data.length === 0
  ) {
    return (
      <Card>
        <CardContent className="flex min-h-52 flex-col items-center justify-center gap-3 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-muted">
            <FileText className="size-5" />
          </span>

          <div>
            <p className="font-medium">
              No documents yet
            </p>

            <p className="mt-1 text-sm text-muted-foreground">
              Upload your first PDF
              to get started.
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <div>
          <CardTitle className="text-lg">
            Documents
          </CardTitle>

          <p className="mt-1 text-sm text-muted-foreground">
            {
              query.data
                .pagination.total
            }{" "}
            total
          </p>
        </div>

        <Button
          variant="ghost"
          size="sm"
          disabled={
            query.isFetching
          }
          onClick={() => {
            void query.refetch();
          }}
        >
          <RefreshCw
            className={`size-4 ${
              query.isFetching
                ? "animate-spin"
                : ""
            }`}
          />

          {query.isFetching
            ? "Refreshing..."
            : "Refresh"}
        </Button>
      </CardHeader>

      <CardContent>
        <div className="divide-y">
          {query.data.data.map(
            (document) => {
              const latestVersion =
                document
                  .versions[0];

              return (
                <div
                  key={
                    document.id
                  }
                  className="flex flex-col gap-4 py-5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/app/documents/${document.id}`}
                        className="truncate font-medium hover:underline"
                      >
                        {
                          document.name
                        }
                      </Link>

                      <DocumentStatusBadge
                        status={
                          document.status
                        }
                      />
                    </div>

                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      {latestVersion ? (
                        <>
                          <span>
                            {
                              latestVersion
                                .originalName
                            }
                          </span>

                          <span>
                            {formatBytes(
                              latestVersion
                                .sizeBytes,
                            )}
                          </span>

                          <span>
                            Version{" "}
                            {
                              latestVersion
                                .versionNumber
                            }
                          </span>
                        </>
                      ) : null}

                      <span>
                        Updated{" "}
                        {formatDate(
                          document.updatedAt,
                        )}
                      </span>
                    </div>
                  </div>

                  <Button
                    asChild
                    variant="outline"
                    size="sm"
                  >
                    <Link
                      href={`/app/documents/${document.id}`}
                    >
                      Open

                      <ArrowRight className="size-4" />
                    </Link>
                  </Button>
                </div>
              );
            },
          )}
        </div>
      </CardContent>
    </Card>
  );
}