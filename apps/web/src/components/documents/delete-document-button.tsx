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
  useDeleteDocumentMutation,
} from "@/lib/queries/documents";

interface DeleteDocumentButtonProps {
  documentId: string;
  documentName: string;
}

export function DeleteDocumentButton({
  documentId,
  documentName,
}: DeleteDocumentButtonProps) {
  const router =
    useRouter();

  const [error, setError] =
    useState<string | null>(
      null,
    );

  const mutation =
    useDeleteDocumentMutation();

  async function handleDelete() {
    const confirmed =
      window.confirm(
        `Delete "${documentName}"?\n\nThis removes the document, its uploaded versions and associated derived data. This action cannot be undone.`,
      );

    if (!confirmed) {
      return;
    }

    setError(null);

    try {
      await mutation.mutateAsync(
        documentId,
      );

      router.replace("/app");
      router.refresh();
    } catch (mutationError) {
      setError(
        mutationError instanceof Error
          ? mutationError.message
          : "Document deletion failed.",
      );
    }
  }

  return (
    <div className="space-y-2">
      <Button
        type="button"
        variant="destructive"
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

        {mutation.isPending
          ? "Deleting..."
          : "Delete document"}
      </Button>

      {error ? (
        <p className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}