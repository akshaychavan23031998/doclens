export interface AssistantCitationInput {
  chunkId: string;
  quote: string;
}

export interface AppendAssistantMessageInput {
  content: string;

  expectedActiveVersionId:
    string;

  citations:
    AssistantCitationInput[];
}