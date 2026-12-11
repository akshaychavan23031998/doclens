"use client";

import Link from "next/link";

import {
  ArrowRight,
  LoaderCircle,
  MessageSquare,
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
  useConversationsQuery,
} from "@/lib/queries/conversations";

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

export function ConversationList() {
  const query =
    useConversationsQuery();

  if (query.isPending) {
    return (
      <Card>
        <CardContent className="flex min-h-48 items-center justify-center">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <LoaderCircle className="size-4 animate-spin" />

            Loading conversations...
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
            onClick={() => {
              void query.refetch();
            }}
          >
            <RefreshCw className="size-4" />

            Retry
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (
    query.data.data.length ===
    0
  ) {
    return (
      <Card>
        <CardContent className="flex min-h-64 flex-col items-center justify-center text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-muted">
            <MessageSquare className="size-5" />
          </span>

          <p className="mt-4 font-medium">
            No conversations yet
          </p>

          <p className="mt-1 max-w-md text-sm text-muted-foreground">
            Open one of your documents
            and start a conversation
            from its detail page.
          </p>

          <Button
            asChild
            className="mt-5"
          >
            <Link href="/app">
              Browse documents
            </Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <div>
          <CardTitle className="text-lg">
            Conversations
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
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            void query.refetch();
          }}
        >
          <RefreshCw className="size-4" />

          Refresh
        </Button>
      </CardHeader>

      <CardContent>
        <div className="divide-y">
          {query.data.data.map(
            (conversation) => (
              <div
                key={
                  conversation.id
                }
                className="flex flex-col gap-4 py-5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/app/conversations/${conversation.id}`}
                      className="truncate font-medium hover:underline"
                    >
                      {
                        conversation.title ??
                        conversation
                          .document
                          .name
                      }
                    </Link>

                    <DocumentStatusBadge
                      status={
                        conversation
                          .document
                          .status
                      }
                    />
                  </div>

                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <span>
                      {
                        conversation
                          .document
                          .name
                      }
                    </span>

                    <span>
                      {
                        conversation
                          .messageCount
                      }{" "}
                      messages
                    </span>

                    <span>
                      Updated{" "}
                      {formatDate(
                        conversation
                          .updatedAt,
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
                    href={`/app/conversations/${conversation.id}`}
                  >
                    Open

                    <ArrowRight className="size-4" />
                  </Link>
                </Button>
              </div>
            ),
          )}
        </div>
      </CardContent>
    </Card>
  );
}