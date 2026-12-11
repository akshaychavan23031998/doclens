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
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import {
  Input,
} from "@/components/ui/input";

import {
  Label,
} from "@/components/ui/label";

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
  useCreateDocumentMutation,
} from "@/lib/queries/documents";

export function DocumentUploadCard() {
  const [name, setName] =
    useState("");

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
    useCreateDocumentMutation();

  function handleFile(
    selectedFile:
      | File
      | undefined,
  ) {
    if (!selectedFile) {
      setFile(null);
      return;
    }

    const error =
      validatePdfFile(
        selectedFile,
      );

    if (error) {
      setValidationError(
        error,
      );

      setFile(null);
      return;
    }

    setValidationError(null);
    setFile(selectedFile);

    if (!name.trim()) {
      setName(
        selectedFile.name.replace(
          /\.pdf$/i,
          "",
        ),
      );
    }
  }

  async function handleSubmit(
    event:
      React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    setValidationError(null);

    if (!name.trim()) {
      setValidationError(
        "Enter a document name.",
      );

      return;
    }

    if (!file) {
      setValidationError(
        "Choose a PDF file.",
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
        name:
          name.trim(),
        file,
        onStage:
          setUploadState,
      });

      setName("");
      setFile(null);

      const input =
        document.getElementById(
          "document-file",
        ) as
          | HTMLInputElement
          | null;

      if (input) {
        input.value = "";
      }
    } catch {
      // Mutation state renders the error.
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <FileUp className="size-5" />
          </span>

          <div>
            <CardTitle className="text-lg">
              Upload document
            </CardTitle>

            <CardDescription>
              PDF only, maximum
              25 MB.
            </CardDescription>
          </div>
        </div>
      </CardHeader>

      <CardContent>
        <form
          className="space-y-5"
          onSubmit={
            handleSubmit
          }
        >
          <div className="space-y-2">
            <Label htmlFor="document-name">
              Document name
            </Label>

            <Input
              id="document-name"
              value={name}
              maxLength={120}
              disabled={
                mutation.isPending
              }
              onChange={(
                event,
              ) =>
                setName(
                  event.target.value,
                )
              }
              placeholder="e.g. Annual Report"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="document-file">
              PDF
            </Label>

            <Input
              id="document-file"
              type="file"
              accept="application/pdf,.pdf"
              disabled={
                mutation.isPending
              }
              onChange={(
                event,
              ) =>
                handleFile(
                  event.target
                    .files?.[0],
                )
              }
            />

            {file ? (
              <p className="text-xs text-muted-foreground">
                Selected:{" "}
                {file.name}
              </p>
            ) : null}
          </div>

          {validationError ? (
            <p
              role="alert"
              className="text-sm text-destructive"
            >
              {validationError}
            </p>
          ) : null}

          {mutation.isError ? (
            <div
              role="alert"
              className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
            >
              {
                mutation.error
                  .message
              }
            </div>
          ) : null}

          {uploadState &&
          mutation.isPending ? (
            <div className="space-y-2 rounded-md border p-3">
              <div className="flex justify-between gap-4 text-xs">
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
            <div className="rounded-md border bg-muted p-3 text-sm">
              PDF uploaded and verified successfully.
            </div>
          ) : null}

          <Button
            type="submit"
            disabled={
              mutation.isPending
            }
          >
            {mutation.isPending ? (
              <>
                <LoaderCircle className="size-4 animate-spin" />

                Uploading...
              </>
            ) : (
              <>
                <FileUp className="size-4" />

                Upload PDF
              </>
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}