import type {
  ConversationMessageDto,
} from "@doclens/contracts";

import {
  Bot,
  MessageSquare,
} from "lucide-react";

import {
  CitationList,
} from "@/components/conversations/citation-list";

import {
  cn,
} from "@/lib/utils";

interface MessageListProps {
  messages:
    ConversationMessageDto[];
}

function formatTime(
  value: string,
): string {
  return new Intl.DateTimeFormat(
    "en-IN",
    {
      dateStyle:
        "medium",

      timeStyle:
        "short",
    },
  ).format(
    new Date(
      value,
    ),
  );
}

export function MessageList({
  messages,
}: MessageListProps) {
  if (
    messages.length ===
    0
  ) {
    return (
      <div className="flex min-h-80 flex-col items-center justify-center px-6 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-muted">
          <MessageSquare className="size-5" />
        </span>

        <p className="mt-4 font-medium">
          Start the conversation
        </p>

        <p className="mt-1 max-w-md text-sm text-muted-foreground">
          Ask a question about the active
          document. DocLens will retrieve
          evidence first and answer only
          from that evidence.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-4 sm:p-6">
      {messages.map(
        (
          message,
        ) => {
          const isUser =
            message.role ===
            "USER";

          return (
            <div
              key={
                message.id
              }
              className={cn(
                "flex gap-3",

                isUser &&
                  "justify-end",
              )}
            >
              {!isUser ? (
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                  <Bot className="size-4" />
                </span>
              ) : null}

              <div
                className={cn(
                  "max-w-[85%] rounded-2xl px-4 py-3 sm:max-w-[75%]",

                  isUser
                    ? "bg-primary text-primary-foreground"
                    : "border bg-card",
                )}
              >
                <p className="whitespace-pre-wrap break-words text-sm leading-6">
                  {
                    message.content
                  }
                </p>

                {!isUser ? (
                  <CitationList
                    citations={
                      message.citations
                    }
                  />
                ) : null}

                <p
                  className={cn(
                    "mt-2 text-[11px]",

                    isUser
                      ? "text-primary-foreground/70"
                      : "text-muted-foreground",
                  )}
                >
                  {
                    formatTime(
                      message.createdAt,
                    )
                  }
                </p>
              </div>
            </div>
          );
        },
      )}
    </div>
  );
}