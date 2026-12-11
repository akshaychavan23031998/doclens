"use client";

import {
  LoaderCircle,
  Trash2,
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
  useDeleteConversationMutation,
} from "@/lib/queries/conversations";

interface DeleteConversationButtonProps {
  conversationId: string;
}

export function DeleteConversationButton({
  conversationId,
}: DeleteConversationButtonProps) {
  const router =
    useRouter();

  const [error, setError] =
    useState<string | null>(
      null,
    );

  const mutation =
    useDeleteConversationMutation();

  async function handleDelete() {
    const confirmed =
      window.confirm(
        "Delete this conversation and all of its messages?",
      );

    if (!confirmed) {
      return;
    }

    setError(null);

    try {
      await mutation.mutateAsync(
        conversationId,
      );

      router.replace(
        "/app/conversations",
      );

      router.refresh();
    } catch (mutationError) {
      setError(
        mutationError instanceof Error
          ? mutationError.message
          : "Could not delete conversation.",
      );
    }
  }

  return (
    <div className="space-y-2">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={
          mutation.isPending
        }
        onClick={() => {
          void handleDelete();
        }}
      >
        {mutation.isPending ? (
          <LoaderCircle className="size-4 animate-spin" />
        ) : (
          <Trash2 className="size-4" />
        )}

        Delete
      </Button>

      {error ? (
        <p className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}