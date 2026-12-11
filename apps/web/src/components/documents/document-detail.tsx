"use client";

import Link from "next/link";

import {
  ArrowLeft,
  FileText,
  LoaderCircle,
  RefreshCw,
} from "lucide-react";

import {
  CreateConversationButton,
} from "@/components/conversations/create-conversation-button";

import {
  DeleteDocumentButton,
} from "@/components/documents/delete-document-button";

import {
  DocumentStatusBadge,
} from "@/components/documents/document-status-badge";

import {
  ReplaceDocumentForm,
} from "@/components/documents/replace-document-form";

import {
  Button,
} from "@/components/ui/button";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import {
  formatBytes,
} from "@/lib/documents/file-utils";

import {
  useDocumentQuery,
} from "@/lib/queries/documents";

interface DocumentDetailProps {
  documentId: string;
}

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

export function DocumentDetail({
  documentId,
}: DocumentDetailProps) {
  const query =
    useDocumentQuery(
      documentId,
    );

  if (query.isPending) {
    return (
      <div className="flex min-h-64 items-center justify-center">
        <LoaderCircle className="size-6 animate-spin" />
      </div>
    );
  }

  if (query.isError) {
    return (
      <div className="space-y-5">
        <Button
          asChild
          variant="ghost"
          size="sm"
        >
          <Link href="/app">
            <ArrowLeft className="size-4" />

            Documents
          </Link>
        </Button>

        <Card>
          <CardContent className="space-y-4 p-6">
            <p className="text-destructive">
              {
                query.error
                  .message
              }
            </p>

            <Button
              variant="outline"
              onClick={() => {
                void query.refetch();
              }}
            >
              <RefreshCw className="size-4" />

              Retry
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const document =
    query.data;

  const canStartConversation =
    document.status !==
      "DELETING" &&
    document.status !==
      "DELETED";

  return (
    <div className="space-y-8">
      <div className="space-y-4">
        <Button
          asChild
          variant="ghost"
          size="sm"
        >
          <Link href="/app">
            <ArrowLeft className="size-4" />

            Documents
          </Link>
        </Button>

        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div>
            <p className="text-sm font-medium text-muted-foreground">
              Document
            </p>

            <div className="mt-1 flex flex-wrap items-center gap-3">
              <h1 className="text-3xl font-semibold tracking-tight">
                {
                  document.name
                }
              </h1>

              <DocumentStatusBadge
                status={
                  document.status
                }
              />
            </div>

            <p className="mt-2 text-sm text-muted-foreground">
              Updated{" "}
              {formatDate(
                document.updatedAt,
              )}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <CreateConversationButton
              documentId={
                document.id
              }
              documentName={
                document.name
              }
              disabled={
                !canStartConversation
              }
            />

            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                void query.refetch();
              }}
            >
              <RefreshCw className="size-4" />

              Refresh
            </Button>
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">
              Versions
            </CardTitle>

            <CardDescription>
              Uploaded versions are
              retained until superseded
              or the document is deleted.
            </CardDescription>
          </CardHeader>

          <CardContent>
            <div className="divide-y">
              {document.versions.map(
                (version) => (
                  <div
                    key={
                      version.id
                    }
                    className="flex flex-col gap-3 py-5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 gap-3">
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted">
                        <FileText className="size-4" />
                      </span>

                      <div className="min-w-0">
                        <p className="truncate font-medium">
                          {
                            version
                              .originalName
                          }
                        </p>

                        <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                          <span>
                            Version{" "}
                            {
                              version
                                .versionNumber
                            }
                          </span>

                          <span>
                            {formatBytes(
                              version
                                .sizeBytes,
                            )}
                          </span>

                          {version.pageCount ? (
                            <span>
                              {
                                version.pageCount
                              }{" "}
                              pages
                            </span>
                          ) : null}

                          <span>
                            {formatDate(
                              version
                                .createdAt,
                            )}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {document.activeVersionId ===
                      version.id ? (
                        <span className="text-xs font-medium">
                          Active
                        </span>
                      ) : null}

                      <DocumentStatusBadge
                        status={
                          version.status
                        }
                      />
                    </div>
                  </div>
                ),
              )}
            </div>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">
                Replace document
              </CardTitle>

              <CardDescription>
                Upload a newer PDF without
                destroying the current active
                version.
              </CardDescription>
            </CardHeader>

            <CardContent>
              <ReplaceDocumentForm
                documentId={
                  document.id
                }
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg text-destructive">
                Danger zone
              </CardTitle>

              <CardDescription>
                Permanently delete this
                document and its stored
                versions.
              </CardDescription>
            </CardHeader>

            <CardContent>
              <DeleteDocumentButton
                documentId={
                  document.id
                }
                documentName={
                  document.name
                }
              />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}