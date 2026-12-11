export class ConversationNotFoundError
  extends Error {
  public constructor() {
    super(
      "Conversation not found",
    );

    this.name =
      "ConversationNotFoundError";
  }
}

export class ConversationDocumentNotFoundError
  extends Error {
  public constructor() {
    super(
      "Document not found",
    );

    this.name =
      "ConversationDocumentNotFoundError";
  }
}

export class InvalidAssistantCitationError
  extends Error {
  public constructor(
    message =
      "Assistant citations are invalid",
  ) {
    super(
      message,
    );

    this.name =
      "InvalidAssistantCitationError";
  }
}

export class ConversationDocumentChangedError
  extends Error {
  public constructor() {
    super(
      "The document changed while the answer was being generated",
    );

    this.name =
      "ConversationDocumentChangedError";
  }
}

export class ConversationIdempotencyConflictError
  extends Error {
  public constructor() {
    super(
      "The request ID has already been used for a different chat message",
    );

    this.name =
      "ConversationIdempotencyConflictError";
  }
}