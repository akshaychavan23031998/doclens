export interface AssistantCitationInput {
  chunkId:
    string;

  quote:
    string;
}

export interface AppendAssistantMessageInput {
  content:
    string;

  expectedActiveVersionId:
    string;

  replyToMessageId:
    string;

  citations:
    AssistantCitationInput[];
}