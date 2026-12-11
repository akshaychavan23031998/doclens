import type {
  Metadata,
} from "next";

import {
  ConversationList,
} from "@/components/conversations/conversation-list";

export const metadata: Metadata = {
  title: "Conversations",
};

export default function ConversationsPage() {
  return (
    <div className="space-y-8">
      <div>
        <p className="text-sm font-medium text-muted-foreground">
          Workspace
        </p>

        <h1 className="mt-1 text-3xl font-semibold tracking-tight">
          Conversations
        </h1>

        <p className="mt-2 max-w-2xl text-muted-foreground">
          Conversations stay scoped to
          one document so future RAG
          retrieval has an explicit
          evidence boundary.
        </p>
      </div>

      <ConversationList />
    </div>
  );
}