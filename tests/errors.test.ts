import { describe, expect, test } from "bun:test";

import {
  BotchaError,
  ChallengeExpiredError,
  ChallengeNotFoundError,
  ConfigurationError,
  InvalidAnswerError,
  StorageConnectionError,
} from "../src/errors";

describe("BotchaError", () => {
  test("should create error with message", () => {
    const error = new BotchaError("Test error message");

    expect(error.message).toBe("Test error message");
    expect(error.name).toBe("BotchaError");
  });

  test("should be instance of Error", () => {
    const error = new BotchaError("Test");

    expect(error).toBeInstanceOf(Error);
    expect(error).toBeInstanceOf(BotchaError);
  });

  test("should capture stack trace", () => {
    const error = new BotchaError("Test");

    expect(error.stack).toBeDefined();
    expect(error.stack).toContain("BotchaError");
  });

  test("should handle empty message", () => {
    const error = new BotchaError("");

    expect(error.message).toBe("");
    expect(error.name).toBe("BotchaError");
  });

  test("should handle long message", () => {
    const longMessage = "a".repeat(10_000);
    const error = new BotchaError(longMessage);

    expect(error.message).toBe(longMessage);
  });

  test("should handle special characters in message", () => {
    const message = "Error: @#$%^&*()<script>alert('xss')</script>";
    const error = new BotchaError(message);

    expect(error.message).toBe(message);
  });

  test("should handle unicode in message", () => {
    const message = "エラー 错误 오류 ошибка";
    const error = new BotchaError(message);

    expect(error.message).toBe(message);
  });
});

describe("ChallengeNotFoundError", () => {
  test("should create error with id", () => {
    const error = new ChallengeNotFoundError("challenge-123");

    expect(error.message).toContain("challenge-123");
    expect(error.name).toBe("ChallengeNotFoundError");
  });

  test("should be instance of BotchaError", () => {
    const error = new ChallengeNotFoundError("id");

    expect(error).toBeInstanceOf(BotchaError);
    expect(error).toBeInstanceOf(ChallengeNotFoundError);
  });

  test("should have descriptive message", () => {
    const error = new ChallengeNotFoundError("test-id");

    expect(error.message).toContain("not found");
    expect(error.message).toContain("expired");
    expect(error.message).toContain("completed");
  });

  test("should handle empty id", () => {
    const error = new ChallengeNotFoundError("");

    expect(error.message).toContain("''");
    expect(error.name).toBe("ChallengeNotFoundError");
  });

  test("should handle special characters in id", () => {
    const id = "id-with-special-chars-!@#$%^&*()";
    const error = new ChallengeNotFoundError(id);

    expect(error.message).toContain(id);
  });

  test("should handle long id", () => {
    const id = "a".repeat(1000);
    const error = new ChallengeNotFoundError(id);

    expect(error.message).toContain(id);
  });

  test("should handle unicode in id", () => {
    const id = "チャレンジ-挑战-도전";
    const error = new ChallengeNotFoundError(id);

    expect(error.message).toContain(id);
  });

  test("should be throwable", () => {
    expect(() => {
      throw new ChallengeNotFoundError("test");
    }).toThrow(ChallengeNotFoundError);
  });

  test("should be catchable as BotchaError", () => {
    let caught = false;
    try {
      throw new ChallengeNotFoundError("test");
    } catch (error) {
      if (error instanceof BotchaError) {
        caught = true;
      }
    }
    expect(caught).toBe(true);
  });
});

describe("ChallengeExpiredError", () => {
  test("should create error with default message", () => {
    const error = new ChallengeExpiredError();

    expect(error.message).toBe(
      "Challenge has expired. Please request a new challenge."
    );
    expect(error.name).toBe("ChallengeExpiredError");
  });

  test("should be instance of BotchaError", () => {
    const error = new ChallengeExpiredError();

    expect(error).toBeInstanceOf(BotchaError);
    expect(error).toBeInstanceOf(ChallengeExpiredError);
  });

  test("should be throwable", () => {
    expect(() => {
      throw new ChallengeExpiredError();
    }).toThrow(ChallengeExpiredError);
  });

  test("message should suggest requesting new challenge", () => {
    const error = new ChallengeExpiredError();

    expect(error.message).toContain("request a new challenge");
  });

  test("should be catchable as BotchaError", () => {
    let caught = false;
    try {
      throw new ChallengeExpiredError();
    } catch (error) {
      if (error instanceof BotchaError) {
        caught = true;
      }
    }
    expect(caught).toBe(true);
  });
});

describe("InvalidAnswerError", () => {
  test("should create error with default message", () => {
    const error = new InvalidAnswerError();

    expect(error.message).toBe("The provided answer is incorrect.");
    expect(error.name).toBe("InvalidAnswerError");
  });

  test("should be instance of BotchaError", () => {
    const error = new InvalidAnswerError();

    expect(error).toBeInstanceOf(BotchaError);
    expect(error).toBeInstanceOf(InvalidAnswerError);
  });

  test("should be throwable", () => {
    expect(() => {
      throw new InvalidAnswerError();
    }).toThrow(InvalidAnswerError);
  });

  test("message should indicate answer is incorrect", () => {
    const error = new InvalidAnswerError();

    expect(error.message).toContain("incorrect");
  });

  test("should be catchable as BotchaError", () => {
    let caught = false;
    try {
      throw new InvalidAnswerError();
    } catch (error) {
      if (error instanceof BotchaError) {
        caught = true;
      }
    }
    expect(caught).toBe(true);
  });
});

describe("StorageConnectionError", () => {
  test("should create error with adapter name", () => {
    const error = new StorageConnectionError("Redis");

    expect(error.message).toContain("Redis");
    expect(error.name).toBe("StorageConnectionError");
  });

  test("should include cause when provided", () => {
    const cause = new Error("Connection refused");
    const error = new StorageConnectionError("PostgreSQL", cause);

    expect(error.message).toContain("PostgreSQL");
    expect(error.message).toContain("Connection refused");
  });

  test("should not include cause section when not provided", () => {
    const error = new StorageConnectionError("MySQL");

    expect(error.message).toBe("Failed to connect to MySQL storage.");
    expect(error.message).not.toContain("Cause:");
  });

  test("should be instance of BotchaError", () => {
    const error = new StorageConnectionError("SQLite");

    expect(error).toBeInstanceOf(BotchaError);
    expect(error).toBeInstanceOf(StorageConnectionError);
  });

  test("should handle various adapter names", () => {
    const adapters = [
      "Redis",
      "PostgreSQL",
      "MySQL",
      "SQLite",
      "MongoDB",
      "DynamoDB",
    ];

    for (const adapter of adapters) {
      const error = new StorageConnectionError(adapter);
      expect(error.message).toContain(adapter);
    }
  });

  test("should handle error cause with no message", () => {
    const cause = new Error();
    const error = new StorageConnectionError("Redis", cause);

    expect(error.message).toContain("Cause:");
  });

  test("should handle cause with special characters in message", () => {
    const cause = new Error("Error: @#$%^&*()");
    const error = new StorageConnectionError("PostgreSQL", cause);

    expect(error.message).toContain("@#$%^&*()");
  });

  test("should handle empty adapter name", () => {
    const error = new StorageConnectionError("");

    expect(error.message).toBe("Failed to connect to  storage.");
  });

  test("should be throwable", () => {
    expect(() => {
      throw new StorageConnectionError("Redis");
    }).toThrow(StorageConnectionError);
  });

  test("should be catchable as BotchaError", () => {
    let caught = false;
    try {
      throw new StorageConnectionError("Redis");
    } catch (error) {
      if (error instanceof BotchaError) {
        caught = true;
      }
    }
    expect(caught).toBe(true);
  });
});

describe("ConfigurationError", () => {
  test("should create error with message", () => {
    const error = new ConfigurationError("Invalid timeout value");

    expect(error.message).toBe("Invalid timeout value");
    expect(error.name).toBe("ConfigurationError");
  });

  test("should be instance of BotchaError", () => {
    const error = new ConfigurationError("Test");

    expect(error).toBeInstanceOf(BotchaError);
    expect(error).toBeInstanceOf(ConfigurationError);
  });

  test("should handle various configuration messages", () => {
    const messages = [
      "Invalid timeout value",
      "Missing required field: storage",
      "Invalid challenge type: unknown",
      "Expiration must be at least 1000ms",
    ];

    for (const message of messages) {
      const error = new ConfigurationError(message);
      expect(error.message).toBe(message);
    }
  });

  test("should handle empty message", () => {
    const error = new ConfigurationError("");

    expect(error.message).toBe("");
    expect(error.name).toBe("ConfigurationError");
  });

  test("should be throwable", () => {
    expect(() => {
      throw new ConfigurationError("Test");
    }).toThrow(ConfigurationError);
  });

  test("should be catchable as BotchaError", () => {
    let caught = false;
    try {
      throw new ConfigurationError("Test");
    } catch (error) {
      if (error instanceof BotchaError) {
        caught = true;
      }
    }
    expect(caught).toBe(true);
  });
});

describe("Error inheritance hierarchy", () => {
  test("all errors should extend BotchaError", () => {
    const errors = [
      new ChallengeNotFoundError("id"),
      new ChallengeExpiredError(),
      new InvalidAnswerError(),
      new StorageConnectionError("Redis"),
      new ConfigurationError("test"),
    ];

    for (const error of errors) {
      expect(error).toBeInstanceOf(BotchaError);
      expect(error).toBeInstanceOf(Error);
    }
  });

  test("all errors should have correct names", () => {
    expect(new BotchaError("test").name).toBe("BotchaError");
    expect(new ChallengeNotFoundError("id").name).toBe(
      "ChallengeNotFoundError"
    );
    expect(new ChallengeExpiredError().name).toBe("ChallengeExpiredError");
    expect(new InvalidAnswerError().name).toBe("InvalidAnswerError");
    expect(new StorageConnectionError("Redis").name).toBe(
      "StorageConnectionError"
    );
    expect(new ConfigurationError("test").name).toBe("ConfigurationError");
  });

  test("errors should maintain prototype chain", () => {
    const errors = [
      new ChallengeNotFoundError("id"),
      new ChallengeExpiredError(),
      new InvalidAnswerError(),
      new StorageConnectionError("Redis"),
      new ConfigurationError("test"),
    ];

    for (const error of errors) {
      expect(Object.getPrototypeOf(error)).toBe(error.constructor.prototype);
    }
  });
});

describe("Error comparison", () => {
  test("errors with same message should not be equal", () => {
    const error1 = new BotchaError("test");
    const error2 = new BotchaError("test");

    expect(error1).not.toBe(error2);
    expect(error1.message).toBe(error2.message);
  });

  test("errors with different messages should have different messages", () => {
    const error1 = new BotchaError("test1");
    const error2 = new BotchaError("test2");

    expect(error1.message).not.toBe(error2.message);
  });
});

describe("Error serialization", () => {
  test("should serialize to string correctly", () => {
    const error = new BotchaError("Test message");
    const str = error.toString();

    expect(str).toContain("BotchaError");
    expect(str).toContain("Test message");
  });

  test("should work with JSON.stringify", () => {
    const error = new ChallengeNotFoundError("challenge-id");
    const json = JSON.stringify(error, Object.getOwnPropertyNames(error));
    const parsed = JSON.parse(json);

    expect(parsed.name).toBe("ChallengeNotFoundError");
    expect(parsed.message).toContain("challenge-id");
  });
});
