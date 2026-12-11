import {
  DocumentList,
} from "@/components/documents/document-list";

import {
  DocumentUploadCard,
} from "@/components/documents/document-upload-card";

export default function AppPage() {
  return (
    <div className="space-y-8">
      <div>
        <p className="text-sm font-medium text-muted-foreground">
          Workspace
        </p>

        <h1 className="mt-1 text-3xl font-semibold tracking-tight">
          Your documents
        </h1>

        <p className="mt-2 max-w-2xl text-muted-foreground">
          Upload private PDFs, track
          their lifecycle and manage
          document versions.
        </p>
      </div>

      <div className="grid gap-6 xl:grid-cols-[360px_minmax(0,1fr)]">
        <div>
          <DocumentUploadCard />
        </div>

        <DocumentList />
      </div>
    </div>
  );
}