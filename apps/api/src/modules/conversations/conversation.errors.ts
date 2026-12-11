export class ConversationNotFoundError extends Error {
  public constructor() {
    super("Conversation not found");
    this.name = "ConversationNotFoundError";
  }
}

export class ConversationDocumentNotFoundError extends Error {
  public constructor() {
    super("Document not found");
    this.name =
      "ConversationDocumentNotFoundError";
  }
}

export class InvalidAssistantCitationError extends Error {
  public constructor(
    message = "Assistant citations are invalid",
  ) {
    super(message);
    this.name = "InvalidAssistantCitationError";
  }
}