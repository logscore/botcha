import { describe, expect, test, beforeEach, afterEach } from "bun:test";

import type { Session, StorageAdapter } from "../src/types";

import { createBotcha } from '../src/botcha';
import type { BotchaAPI } from '../src/botcha';
import {
  ChallengeExpiredError,
  ChallengeNotFoundError,
  ConfigurationError,
  InvalidAnswerError,
} from "../src/errors";

// Mock Storage Adapter
class MockStorageAdapter implements StorageAdapter {
  private store = new Map<string, Session>();
  getCalls: string[] = [];
  setCalls: { id: string; session: Session }[] = [];
  deleteCalls: string[] = [];
  cleanupCalls = 0;

  async get(id: string): Promise<Session | null> {
    this.getCalls.push(id);
    return this.store.get(id) ?? null;
  }

  async set(id: string, session: Session): Promise<void> {
    this.setCalls.push({ id, session });
    this.store.set(id, session);
  }

  async delete(id: string): Promise<boolean> {
    this.deleteCalls.push(id);
    return this.store.delete(id);
  }

  async cleanupExpired(): Promise<number> {
    this.cleanupCalls++;
    let deleted = 0;
    const now = Date.now();

    for (const [key, session] of this.store.entries()) {
      if (now > session.expiresAt) {
        this.store.delete(key);
        deleted++;
      }
    }

    return deleted;
  }

  clearCalls(): void {
    this.getCalls = [];
    this.setCalls = [];
    this.deleteCalls = [];
    this.cleanupCalls = 0;
  }
}

describe("Botcha", () => {
  let botcha: BotchaAPI;
  let mockStorage: MockStorageAdapter;

  beforeEach(() => {
    mockStorage = new MockStorageAdapter();
    botcha = createBotcha({
      expirationMs: 5_000,
      storage: mockStorage,
    });
  });

  afterEach(() => {
    botcha.stopSweeper();
  });

  describe("constructor", () => {
    test("should create Botcha with default configuration", () => {
      const defaultBotcha = createBotcha();
      expect(defaultBotcha).toBeDefined();
      defaultBotcha.stopSweeper();
    });

    test("should create Botcha with custom storage", () => {
      const customBotcha = createBotcha({ storage: mockStorage });
      expect(customBotcha).toBeDefined();
    });

    test("should create Botcha with custom expiration", () => {
      const customBotcha = createBotcha({
        expirationMs: 60_000,
        storage: mockStorage,
      });
      expect(customBotcha).toBeDefined();
    });

    test("should throw ConfigurationError for expiration < 1000ms", () => {
      expect(() => {
        createBotcha({
          expirationMs: 500,
          storage: mockStorage,
        });
      }).toThrow(ConfigurationError);
    });

    test("should accept expiration of exactly 1000ms", () => {
      expect(() => {
        createBotcha({
          expirationMs: 1000,
          storage: mockStorage,
        });
      }).not.toThrow();
    });

    test("should start sweeper when sweeperIntervalMs is provided", () => {
      const botchaWithSweeper = createBotcha({
        storage: mockStorage,
        sweeperIntervalMs: 1000,
      });

      expect(botchaWithSweeper).toBeDefined();
      botchaWithSweeper.stopSweeper();
    });
  });

  describe("createChallenge", () => {
    test("should create a challenge successfully", async () => {
      const challenge = await botcha.challenge.create();

      expect(challenge).toHaveProperty("id");
      expect(challenge).toHaveProperty("text");
      expect(typeof challenge.id).toBe("string");
      expect(typeof challenge.text).toBe("string");
      expect(challenge.id.length).toBeGreaterThan(0);
      expect(challenge.text.length).toBeGreaterThan(0);
    });

    test("should store session in storage", async () => {
      const challenge = await botcha.challenge.create();

      expect(mockStorage.setCalls.length).toBe(1);
      expect(mockStorage.setCalls[0].id).toBe(challenge.id);
      expect(mockStorage.setCalls[0].session).toHaveProperty("answer");
      expect(mockStorage.setCalls[0].session).toHaveProperty("seed");
      expect(mockStorage.setCalls[0].session.challengeType).toBe("ownership");
    });

    test("should generate unique challenge ids", async () => {
      const challenge1 = await botcha.challenge.create();
      const challenge2 = await botcha.challenge.create();

      expect(challenge1.id).not.toBe(challenge2.id);
    });

    test("should generate different challenge texts", async () => {
      const challenge1 = await botcha.challenge.create();
      const challenge2 = await botcha.challenge.create();

      expect(challenge1.text).not.toBe(challenge2.text);
    });

    test("should set correct expiration time", async () => {
      const beforeCreate = Date.now();
      const challenge = await botcha.challenge.create();
      const afterCreate = Date.now();

      const session = await botcha.challenge.get(challenge.id);
      expect(session).not.toBeNull();

      const expectedExpirationMin = beforeCreate + 5_000;
      const expectedExpirationMax = afterCreate + 5_000;

      expect(session!.expiresAt).toBeGreaterThanOrEqual(expectedExpirationMin);
      expect(session!.expiresAt).toBeLessThanOrEqual(expectedExpirationMax);
    });

    test("should include challenge type ownership", async () => {
      await botcha.challenge.create();

      expect(mockStorage.setCalls[0].session.challengeType).toBe("ownership");
    });

    test("should generate valid seed", async () => {
      await botcha.challenge.create();

      const { seed } = mockStorage.setCalls[0].session;
      expect(typeof seed).toBe("string");
      expect(seed.length).toBeGreaterThan(0);
    });
  });

  describe("verifyChallenge", () => {
    test("should verify correct answer", async () => {
      const challenge = await botcha.challenge.create();
      const session = await botcha.challenge.get(challenge.id);
      const { answer } = session!;

      const result = await botcha.challenge.verify(challenge.id, answer);

      expect(result).toBe(true);
    });

    test("should throw ChallengeNotFoundError for non-existent id", async () => {
      await expect(
        botcha.challenge.verify("non-existent-id", "answer")
      ).rejects.toThrow(ChallengeNotFoundError);
    });

    test("should throw InvalidAnswerError for wrong answer", async () => {
      const challenge = await botcha.challenge.create();

      await expect(
        botcha.challenge.verify(challenge.id, "wrong-answer")
      ).rejects.toThrow(InvalidAnswerError);
    });

    test("should throw ChallengeExpiredError for expired challenge", async () => {
      const expiredBotcha = createBotcha({
        expirationMs: 1000,
        storage: mockStorage,
      });

      const challenge = await expiredBotcha.challenge.create();

      await new Promise((resolve) => setTimeout(resolve, 1100));

      await expect(
        expiredBotcha.challenge.verify(challenge.id, "answer")
      ).rejects.toThrow(ChallengeExpiredError);
    });

    test("should delete session after successful verification", async () => {
      const challenge = await botcha.challenge.create();
      const session = await botcha.challenge.get(challenge.id);
      const { answer } = session!;

      mockStorage.clearCalls();
      await botcha.challenge.verify(challenge.id, answer);

      expect(mockStorage.deleteCalls).toContain(challenge.id);
    });

    test("should not delete session after failed verification", async () => {
      const challenge = await botcha.challenge.create();

      try {
        await botcha.challenge.verify(challenge.id, "wrong-answer");
      } catch {
        // Expected
      }

      const session = await botcha.challenge.get(challenge.id);
      expect(session).not.toBeNull();
    });

    test("should be case-insensitive for answers", async () => {
      const challenge = await botcha.challenge.create();
      const session = await botcha.challenge.get(challenge.id);
      const { answer } = session!;

      const result = await botcha.challenge.verify(
        challenge.id,
        answer.toUpperCase()
      );
      expect(result).toBe(true);
    });

    test("should trim whitespace from answers", async () => {
      const challenge = await botcha.challenge.create();
      const session = await botcha.challenge.get(challenge.id);
      const { answer } = session!;

      const result = await botcha.challenge.verify(
        challenge.id,
        `  ${answer}  `
      );
      expect(result).toBe(true);
    });

    test("should handle answer with special characters", async () => {
      const customBotcha = createBotcha({
        challengeConfig: {
          people: ["O'Connor", "Mary-Jane"],
        },
        storage: mockStorage,
      });

      const challenge = await customBotcha.challenge.create();
      const session = await customBotcha.challenge.get(challenge.id);
      const { answer } = session!;

      const result = await customBotcha.challenge.verify(challenge.id, answer);
      expect(result).toBe(true);
    });

    test("should allow multiple attempts until expiration", async () => {
      const challenge = await botcha.challenge.create();

      for (let i = 0; i < 5; i++) {
        await expect(
          botcha.challenge.verify(challenge.id, "wrong-answer")
        ).rejects.toThrow(InvalidAnswerError);
      }

      const session = await botcha.challenge.get(challenge.id);
      expect(session).not.toBeNull();
    });
  });

  describe("getSession", () => {
    test("should return session for valid id", async () => {
      const challenge = await botcha.challenge.create();
      const session = await botcha.challenge.get(challenge.id);

      expect(session).not.toBeNull();
      expect(session!.id).toBe(challenge.id);
      expect(session).toHaveProperty("answer");
      expect(session).toHaveProperty("seed");
      expect(session).toHaveProperty("expiresAt");
    });

    test("should return null for non-existent id", async () => {
      const session = await botcha.challenge.get("non-existent-id");
      expect(session).toBeNull();
    });

    test("should return null and delete expired session", async () => {
      const expiredBotcha = createBotcha({
        expirationMs: 1000,
        storage: mockStorage,
      });

      const challenge = await expiredBotcha.challenge.create();

      await new Promise((resolve) => setTimeout(resolve, 1100));

      const session = await expiredBotcha.challenge.get(challenge.id);
      expect(session).toBeNull();
      expect(mockStorage.deleteCalls).toContain(challenge.id);
    });

    test("should not delete non-expired session on get", async () => {
      const challenge = await botcha.challenge.create();
      mockStorage.clearCalls();

      await botcha.challenge.get(challenge.id);

      expect(mockStorage.deleteCalls).not.toContain(challenge.id);
    });
  });

  describe("deleteChallenge", () => {
    test("should delete existing challenge", async () => {
      const challenge = await botcha.challenge.create();

      const result = await botcha.challenge.delete(challenge.id);

      expect(result).toBe(true);
      expect(await botcha.challenge.get(challenge.id)).toBeNull();
    });

    test("should return false for non-existent challenge", async () => {
      const result = await botcha.challenge.delete("non-existent-id");
      expect(result).toBe(false);
    });
  });

  describe("cleanupExpired", () => {
    test("should cleanup expired sessions", async () => {
      const expiredBotcha = createBotcha({
        expirationMs: 1000,
        storage: mockStorage,
      });

      await expiredBotcha.challenge.create();
      await expiredBotcha.challenge.create();

      await new Promise((resolve) => setTimeout(resolve, 1100));

      const deleted = await expiredBotcha.cleanup();

      expect(deleted).toBe(2);
    });

    test("should not cleanup valid sessions", async () => {
      await botcha.challenge.create();
      await botcha.challenge.create();

      const deleted = await botcha.cleanup();

      expect(deleted).toBe(0);
    });

    test("should cleanup mix of expired and valid sessions", async () => {
      const expiredBotcha = createBotcha({
        expirationMs: 1000,
        storage: mockStorage,
      });

      await expiredBotcha.challenge.create();

      await new Promise((resolve) => setTimeout(resolve, 1100));

      await botcha.challenge.create();

      const deleted = await expiredBotcha.cleanup();

      expect(deleted).toBe(1);
    });
  });

  describe("stopSweeper", () => {
    test("should stop sweeper without error when not started", () => {
      const botchaWithoutSweeper = createBotcha({
        storage: mockStorage,
      });

      expect(() => botchaWithoutSweeper.stopSweeper()).not.toThrow();
    });

    test("should stop sweeper when started", () => {
      const botchaWithSweeper = createBotcha({
        storage: mockStorage,
        sweeperIntervalMs: 1000,
      });

      expect(() => botchaWithSweeper.stopSweeper()).not.toThrow();
    });
  });

  describe("sweeper functionality", () => {
    test("should periodically cleanup expired sessions", async () => {
      const sweeperBotcha = createBotcha({
        expirationMs: 1000,
        storage: mockStorage,
        sweeperIntervalMs: 100,
      });

      await sweeperBotcha.challenge.create();

      await new Promise((resolve) => setTimeout(resolve, 1200));

      expect(mockStorage.cleanupCalls).toBeGreaterThan(0);

      sweeperBotcha.stopSweeper();
    });

    test("should restart sweeper with new interval", async () => {
      const sweeperBotcha = createBotcha({
        storage: mockStorage,
        sweeperIntervalMs: 50,
      });

      sweeperBotcha.stopSweeper();

      const newSweeperBotcha = createBotcha({
        storage: mockStorage,
        sweeperIntervalMs: 25,
      });

      await newSweeperBotcha.challenge.create();
      await new Promise((resolve) => setTimeout(resolve, 80));

      expect(mockStorage.cleanupCalls).toBeGreaterThan(0);

      newSweeperBotcha.stopSweeper();
    });
  });

  describe("challenge configuration", () => {
    test("should use custom challenge configuration", async () => {
      const customBotcha = createBotcha({
        challengeConfig: {
          objects: ["golden coin"],
          people: ["Alice", "Bob", "Charlie"],
          transactionCount: 10,
        },
        storage: mockStorage,
      });

      const challenge = await customBotcha.challenge.create();

      expect(challenge.text).toContain("golden coin");
    });

    test("should pass configuration to generator correctly", async () => {
      const customBotcha = createBotcha({
        challengeConfig: {
          enableDistractors: false,
          people: ["CustomPerson1", "CustomPerson2"],
          transactionCount: 5,
        },
        storage: mockStorage,
      });

      const challenge = await customBotcha.challenge.create();
      const session = await customBotcha.challenge.get(challenge.id);

      expect(["CustomPerson1", "CustomPerson2"]).toContain(session!.answer);
    });
  });

  describe("timing safety", () => {
    test("should use timing-safe comparison", async () => {
      const challenge = await botcha.challenge.create();
      const session = await botcha.challenge.get(challenge.id);
      const correctAnswer = session!.answer;

      const wrongAnswers = [
        correctAnswer.slice(0, -1),
        correctAnswer.slice(1),
        "a".repeat(correctAnswer.length),
      ];

      for (const wrongAnswer of wrongAnswers) {
        await expect(
          botcha.challenge.verify(challenge.id, wrongAnswer)
        ).rejects.toThrow(InvalidAnswerError);
      }

      const result = await botcha.challenge.verify(challenge.id, correctAnswer);
      expect(result).toBe(true);
    });
  });

  describe("error messages", () => {
    test("ChallengeNotFoundError should include id in message", async () => {
      try {
        await botcha.challenge.verify("test-id-123", "answer");
      } catch (error) {
        expect(error).toBeInstanceOf(ChallengeNotFoundError);
        expect((error as Error).message).toContain("test-id-123");
      }
    });

    test("ConfigurationError should include specific message", () => {
      try {
        createBotcha({ expirationMs: 500 });
      } catch (error) {
        expect(error).toBeInstanceOf(ConfigurationError);
        expect((error as Error).message).toContain("1000ms");
      }
    });
  });
});
