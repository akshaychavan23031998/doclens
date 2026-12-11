import {
  FileText,
  MessageSquare,
  Upload,
} from "lucide-react";

import {
  CurrentUserCard,
} from "@/components/dashboard/current-user-card";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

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
          The frontend foundation is connected.
          Document upload and management arrive
          in the next frontend phase.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader>
            <Upload className="size-5" />

            <CardTitle className="text-base">
              Upload
            </CardTitle>
          </CardHeader>

          <CardContent className="text-sm text-muted-foreground">
            Private signed PDF upload workflow
            comes next.
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <FileText className="size-5" />

            <CardTitle className="text-base">
              Documents
            </CardTitle>
          </CardHeader>

          <CardContent className="text-sm text-muted-foreground">
            List, version, replace and delete
            document workflows come next.
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <MessageSquare className="size-5" />

            <CardTitle className="text-base">
              Conversations
            </CardTitle>
          </CardHeader>

          <CardContent className="text-sm text-muted-foreground">
            Chat UI and citation rendering arrive
            in frontend phase three.
          </CardContent>
        </Card>
      </div>

      <CurrentUserCard />
    </div>
  );
}