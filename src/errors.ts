export class BotchaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BotchaError";
  }
}

export class ChallengeNotFoundError extends BotchaError {
  constructor(id: string) {
    super(
      `Challenge with id '${id}' not found. It may have expired or been completed.`
    );
    this.name = "ChallengeNotFoundError";
  }
}

export class ChallengeExpiredError extends BotchaError {
  constructor() {
    super("Challenge has expired. Please request a new challenge.");
    this.name = "ChallengeExpiredError";
  }
}

export class InvalidAnswerError extends BotchaError {
  constructor() {
    super("The provided answer is incorrect.");
    this.name = "InvalidAnswerError";
  }
}

export class StorageConnectionError extends BotchaError {
  constructor(adapter: string, cause?: Error) {
    super(
      `Failed to connect to ${adapter} storage.${cause ? ` Cause: ${cause.message}` : ""}`
    );
    this.name = "StorageConnectionError";
  }
}

export class ConfigurationError extends BotchaError {
  constructor(message: string) {
    super(message);
    this.name = "ConfigurationError";
  }
}
