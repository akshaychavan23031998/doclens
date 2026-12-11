"use client";

import {
  FileUp,
  LoaderCircle,
} from "lucide-react";

import {
  useState,
} from "react";

import {
  Button,
} from "@/components/ui/button";

import {
  Input,
} from "@/components/ui/input";

import {
  Progress,
} from "@/components/ui/progress";

import {
  validatePdfFile,
} from "@/lib/documents/file-utils";

import type {
  UploadStageState,
} from "@/lib/documents/upload";

import {
  useReplaceDocumentMutation,
} from "@/lib/queries/documents";

interface ReplaceDocumentFormProps {
  documentId: string;
}

export function ReplaceDocumentForm({
  documentId,
}: ReplaceDocumentFormProps) {
  const [file, setFile] =
    useState<File | null>(
      null,
    );

  const [
    validationError,
    setValidationError,
  ] =
    useState<string | null>(
      null,
    );

  const [
    uploadState,
    setUploadState,
  ] =
    useState<UploadStageState | null>(
      null,
    );

  const mutation =
    useReplaceDocumentMutation();

  async function handleReplace(
    event:
      React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    setValidationError(null);

    if (!file) {
      setValidationError(
        "Choose a replacement PDF.",
      );

      return;
    }

    const fileError =
      validatePdfFile(file);

    if (fileError) {
      setValidationError(
        fileError,
      );

      return;
    }

    try {
      await mutation.mutateAsync({
        documentId,
        file,
        onStage:
          setUploadState,
      });

      setFile(null);

      const input =
        document.getElementById(
          "replacement-file",
        ) as
          | HTMLInputElement
          | null;

      if (input) {
        input.value = "";
      }
    } catch {
      // Rendered from mutation state.
    }
  }

  return (
    <form
      className="space-y-4"
      onSubmit={
        handleReplace
      }
    >
      <Input
        id="replacement-file"
        type="file"
        accept="application/pdf,.pdf"
        disabled={
          mutation.isPending
        }
        onChange={(
          event,
        ) => {
          const selected =
            event.target
              .files?.[0];

          if (!selected) {
            setFile(null);
            return;
          }

          const error =
            validatePdfFile(
              selected,
            );

          setValidationError(
            error,
          );

          setFile(
            error
              ? null
              : selected,
          );
        }}
      />

      {file ? (
        <p className="text-xs text-muted-foreground">
          Selected:{" "}
          {file.name}
        </p>
      ) : null}

      {validationError ? (
        <p className="text-sm text-destructive">
          {validationError}
        </p>
      ) : null}

      {mutation.isError ? (
        <p className="text-sm text-destructive">
          {
            mutation.error
              .message
          }
        </p>
      ) : null}

      {uploadState &&
      mutation.isPending ? (
        <div className="space-y-2">
          <div className="flex justify-between gap-3 text-xs">
            <span>
              {
                uploadState.message
              }
            </span>

            <span className="text-muted-foreground">
              {
                uploadState.progress
              }
              %
            </span>
          </div>

          <Progress
            value={
              uploadState.progress
            }
          />
        </div>
      ) : null}

      {mutation.isSuccess ? (
        <p className="text-sm">
          Replacement uploaded successfully.
          The current active version remains
          unchanged until processing succeeds.
        </p>
      ) : null}

      <Button
        type="submit"
        variant="outline"
        disabled={
          mutation.isPending
        }
      >
        {mutation.isPending ? (
          <LoaderCircle className="size-4 animate-spin" />
        ) : (
          <FileUp className="size-4" />
        )}

        Upload replacement
      </Button>
    </form>
  );
}