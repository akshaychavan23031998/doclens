"use client";

import {
  MAX_CHAT_MESSAGE_LENGTH,
} from "@doclens/contracts";

import {
  LoaderCircle,
  Send,
} from "lucide-react";

import {
  useRef,
  useState,
} from "react";

import {
  Button,
} from "@/components/ui/button";

import {
  useAppendMessageMutation,
} from "@/lib/queries/conversations";

interface MessageComposerProps {
  conversationId:
    string;

  disabled?:
    boolean;

  disabledReason?:
    string;
}

interface PendingSubmission {
  clientRequestId:
    string;

  content:
    string;
}

export function MessageComposer({
  conversationId,
  disabled = false,
  disabledReason,
}: MessageComposerProps) {
  const [
    content,
    setContent,
  ] =
    useState(
      "",
    );

  const [
    error,
    setError,
  ] =
    useState<
      string | null
    >(
      null,
    );

  const pendingSubmission =
    useRef<
      PendingSubmission | null
    >(
      null,
    );

  const mutation =
    useAppendMessageMutation();

  const trimmed =
    content.trim();

  const isDisabled =
    disabled ||
    mutation.isPending;

  function getClientRequestId(
    submissionContent:
      string,
  ): string {
    const pending =
      pendingSubmission.current;

    if (
      pending &&
      pending.content ===
        submissionContent
    ) {
      return pending.clientRequestId;
    }

    const clientRequestId =
      crypto.randomUUID();

    pendingSubmission.current = {
      clientRequestId,
      content:
        submissionContent,
    };

    return clientRequestId;
  }

  async function submitMessage() {
    setError(
      null,
    );

    if (
      disabled ||
      !trimmed
    ) {
      return;
    }

    if (
      trimmed.length >
      MAX_CHAT_MESSAGE_LENGTH
    ) {
      setError(
        `Messages cannot exceed ${MAX_CHAT_MESSAGE_LENGTH} characters.`,
      );

      return;
    }

    const submissionContent =
      trimmed;

    const clientRequestId =
      getClientRequestId(
        submissionContent,
      );

    try {
      await mutation.mutateAsync({
        conversationId,

        content:
          submissionContent,

        clientRequestId,
      });

      pendingSubmission.current =
        null;

      setContent(
        "",
      );
    } catch (
      mutationError
    ) {
      /*
       * Keep pendingSubmission untouched.
       *
       * Retrying the same text therefore sends the
       * same clientRequestId and lets the backend
       * reuse the persisted USER message.
       */
      setError(
        mutationError instanceof
          Error
          ? mutationError.message
          : "Could not generate an answer.",
      );
    }
  }

  function handleKeyDown(
    event:
      React.KeyboardEvent<HTMLTextAreaElement>,
  ) {
    if (
      event.key ===
        "Enter" &&
      !event.shiftKey
    ) {
      event.preventDefault();

      if (
        !isDisabled
      ) {
        void submitMessage();
      }
    }
  }

  return (
    <div className="border-t bg-background p-4">
      <div className="mx-auto max-w-4xl space-y-2">
        <div className="flex items-end gap-2 rounded-xl border bg-card p-2">
          <textarea
            value={
              content
            }
            rows={
              2
            }
            maxLength={
              MAX_CHAT_MESSAGE_LENGTH
            }
            disabled={
              isDisabled
            }
            placeholder={
              disabled
                ? "This document is not ready for chat yet."
                : "Ask something about this document..."
            }
            className="min-h-12 flex-1 resize-none bg-transparent px-2 py-2 text-sm outline-none placeholder:text-muted-foreground"
            onChange={(
              event,
            ) => {
              setContent(
                event.target.value,
              );

              setError(
                null,
              );
            }}
            onKeyDown={
              handleKeyDown
            }
          />

          <Button
            type="button"
            size="icon"
            disabled={
              isDisabled ||
              !trimmed
            }
            onClick={() => {
              void submitMessage();
            }}
            aria-label="Send message"
          >
            {mutation.isPending ? (
              <LoaderCircle className="size-4 animate-spin" />
            ) : (
              <Send className="size-4" />
            )}
          </Button>
        </div>

        <div className="flex justify-between gap-4 text-xs text-muted-foreground">
          <span>
            {mutation.isPending
              ? "Searching the active document and generating a grounded answer..."
              : disabled
                ? (
                    disabledReason ??
                    "Document must be READY before chatting."
                  )
                : "Enter to send · Shift + Enter for a new line"}
          </span>

          <span>
            {
              content.length
            }
            /
            {
              MAX_CHAT_MESSAGE_LENGTH
            }
          </span>
        </div>

        {error ? (
          <p className="text-sm text-destructive">
            {
              error
            }
          </p>
        ) : null}
      </div>
    </div>
  );
}