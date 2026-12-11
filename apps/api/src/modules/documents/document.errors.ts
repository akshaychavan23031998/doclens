export class DocumentNotFoundError extends Error {
  public constructor() {
    super("Document not found");
    this.name = "DocumentNotFoundError";
  }
}

export class DocumentVersionNotFoundError extends Error {
  public constructor() {
    super("Document version not found");
    this.name = "DocumentVersionNotFoundError";
  }
}

export class InvalidDocumentStateError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "InvalidDocumentStateError";
  }
}

export class DocumentUploadVerificationError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "DocumentUploadVerificationError";
  }
}

export class DocumentStorageError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "DocumentStorageError";
  }
}