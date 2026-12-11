export class AuthenticationError extends Error {
  public constructor(message = "Authentication required") {
    super(message);

    this.name = "AuthenticationError";
  }
}