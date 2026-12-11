import type {
  Metadata,
} from "next";

import {
  ConversationDetail,
} from "@/components/conversations/conversation-detail";

export const metadata: Metadata = {
  title: "Conversation",
};

interface ConversationPageProps {
  params: Promise<{
    conversationId: string;
  }>;
}

export default async function ConversationPage({
  params,
}: ConversationPageProps) {
  const {
    conversationId,
  } =
    await params;

  return (
    <ConversationDetail
      conversationId={
        conversationId
      }
    />
  );
}