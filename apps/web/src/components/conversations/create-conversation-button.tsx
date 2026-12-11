"use client";

import {
  LoaderCircle,
  MessageSquarePlus,
} from "lucide-react";

import {
  useRouter,
} from "next/navigation";

import {
  useState,
} from "react";

import {
  Button,
} from "@/components/ui/button";

import {
  useCreateConversationMutation,
} from "@/lib/queries/conversations";

interface CreateConversationButtonProps {
  documentId: string;
  documentName: string;
  disabled?: boolean;
}

export function CreateConversationButton({
  documentId,
  documentName,
  disabled = false,
}: CreateConversationButtonProps) {
  const router =
    useRouter();

  const [error, setError] =
    useState<string | null>(
      null,
    );

  const mutation =
    useCreateConversationMutation();

  async function handleCreate() {
    setError(null);

    try {
      const conversation =
        await mutation.mutateAsync({
          documentId,
          title:
            `Chat about ${documentName}`,
        });

      router.push(
        `/app/conversations/${conversation.id}`,
      );
    } catch (mutationError) {
      setError(
        mutationError instanceof Error
          ? mutationError.message
          : "Could not create conversation.",
      );
    }
  }

  return (
    <div className="space-y-2">
      <Button
        type="button"
        disabled={
          disabled ||
          mutation.isPending
        }
        onClick={() => {
          void handleCreate();
        }}
      >
        {mutation.isPending ? (
          <LoaderCircle className="size-4 animate-spin" />
        ) : (
          <MessageSquarePlus className="size-4" />
        )}

        {mutation.isPending
          ? "Creating..."
          : "Start conversation"}
      </Button>

      {error ? (
        <p className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}