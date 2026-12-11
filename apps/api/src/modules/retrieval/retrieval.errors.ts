export class RetrievalUnavailableError
  extends Error {
  public constructor(
    message =
      "The conversation document is not ready for retrieval",
  ) {
    super(message);

    this.name =
      "RetrievalUnavailableError";
  }
}

export class InvalidRetrievalQueryError
  extends Error {
  public constructor(
    message =
      "Retrieval query is invalid",
  ) {
    super(message);

    this.name =
      "InvalidRetrievalQueryError";
  }
}