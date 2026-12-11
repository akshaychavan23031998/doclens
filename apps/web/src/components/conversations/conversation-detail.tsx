"use client";

import Link from "next/link";

import {
  ArrowLeft,
  FileText,
  LoaderCircle,
  RefreshCw,
} from "lucide-react";

import {
  DeleteConversationButton,
} from "@/components/conversations/delete-conversation-button";

import {
  MessageComposer,
} from "@/components/conversations/message-composer";

import {
  MessageList,
} from "@/components/conversations/message-list";

import {
  DocumentStatusBadge,
} from "@/components/documents/document-status-badge";

import {
  Button,
} from "@/components/ui/button";

import {
  Card,
  CardContent,
} from "@/components/ui/card";

import {
  useConversationQuery,
} from "@/lib/queries/conversations";

interface ConversationDetailProps {
  conversationId:
    string;
}

export function ConversationDetail({
  conversationId,
}: ConversationDetailProps) {
  const query =
    useConversationQuery(
      conversationId,
    );

  if (
    query.isPending
  ) {
    return (
      <div className="flex min-h-64 items-center justify-center">
        <LoaderCircle className="size-6 animate-spin" />
      </div>
    );
  }

  if (
    query.isError
  ) {
    return (
      <div className="space-y-5">
        <Button
          asChild
          variant="ghost"
          size="sm"
        >
          <Link href="/app/conversations">
            <ArrowLeft className="size-4" />

            Conversations
          </Link>
        </Button>

        <Card>
          <CardContent className="space-y-4 p-6">
            <p className="text-destructive">
              {
                query.error.message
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

  const conversation =
    query.data;

  const chatReady =
    conversation.document.status ===
      "READY" &&
    Boolean(
      conversation.document
        .activeVersionId,
    );

  return (
    <div className="space-y-4">
      <Button
        asChild
        variant="ghost"
        size="sm"
      >
        <Link href="/app/conversations">
          <ArrowLeft className="size-4" />

          Conversations
        </Link>
      </Button>

      <Card className="overflow-hidden">
        <div className="flex flex-col justify-between gap-4 border-b p-4 sm:flex-row sm:items-center sm:p-6">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-xl font-semibold">
                {
                  conversation.title ??
                  "Conversation"
                }
              </h1>

              <DocumentStatusBadge
                status={
                  conversation.document
                    .status
                }
              />
            </div>

            <Link
              href={`/app/documents/${conversation.document.id}`}
              className="mt-2 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
            >
              <FileText className="size-4" />

              {
                conversation.document
                  .name
              }
            </Link>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                void query.refetch();
              }}
            >
              <RefreshCw className="size-4" />

              Refresh
            </Button>

            <DeleteConversationButton
              conversationId={
                conversation.id
              }
            />
          </div>
        </div>

        <div className="min-h-[420px] max-h-[calc(100vh-22rem)] overflow-y-auto">
          <MessageList
            messages={
              conversation.messages
            }
          />
        </div>

        <MessageComposer
          conversationId={
            conversation.id
          }
          disabled={
            !chatReady
          }
          disabledReason={
            "The active document version must finish processing before questions can be answered."
          }
        />
      </Card>

      <div className="rounded-lg border bg-muted/40 p-4 text-sm text-muted-foreground">
        Answers are generated only from
        retrieved evidence in the active
        document version. When the evidence
        is insufficient, DocLens abstains
        instead of guessing.
      </div>
    </div>
  );
}