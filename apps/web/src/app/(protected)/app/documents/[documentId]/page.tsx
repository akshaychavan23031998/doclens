import type {
  Metadata,
} from "next";

import {
  DocumentDetail,
} from "@/components/documents/document-detail";

export const metadata: Metadata = {
  title: "Document",
};

interface DocumentPageProps {
  params: Promise<{
    documentId: string;
  }>;
}

export default async function DocumentPage({
  params,
}: DocumentPageProps) {
  const {
    documentId,
  } =
    await params;

  return (
    <DocumentDetail
      documentId={
        documentId
      }
    />
  );
}