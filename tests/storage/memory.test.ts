import { describe, expect, test, beforeEach } from "bun:test";

import type { Session } from "../../src/types";

import { MemoryStorage } from "../../src/storage/memory";

describe("MemoryStorage", () => {
  let storage: MemoryStorage;

  beforeEach(() => {
    storage = new MemoryStorage();
  });

  describe("get", () => {
    test("should return null for non-existent session", async () => {
      const result = await storage.get("non-existent-id");

      expect(result).toBeNull();
    });

    test("should return session for existing id", async () => {
      const session: Session = {
        answer: "Alice",
        challengeType: "ownership",
        expiresAt: Date.now() + 5_000,
        id: "test-id",
        seed: "abc123",
      };

      await storage.set("test-id", session);
      const result = await storage.get("test-id");

      expect(result).toEqual(session);
    });

    test("should return correct session from multiple sessions", async () => {
      const session1: Session = {
        answer: "Alice",
        challengeType: "ownership",
        expiresAt: Date.now() + 5_000,
        id: "id-1",
        seed: "seed1",
      };

      const session2: Session = {
        answer: "Bob",
        challengeType: "ownership",
        expiresAt: Date.now() + 5_000,
        id: "id-2",
        seed: "seed2",
      };

      await storage.set("id-1", session1);
      await storage.set("id-2", session2);

      const result1 = await storage.get("id-1");
      const result2 = await storage.get("id-2");

      expect(result1).toEqual(session1);
      expect(result2).toEqual(session2);
    });

    test("should handle empty id", async () => {
      const result = await storage.get("");

      expect(result).toBeNull();
    });

    test("should handle special characters in id", async () => {
      const session: Session = {
        answer: "Alice",
        challengeType: "ownership",
        expiresAt: Date.now() + 5_000,
        id: "special-id-123!@#",
        seed: "seed123",
      };

      await storage.set("special-id-123!@#", session);
      const result = await storage.get("special-id-123!@#");

      expect(result).toEqual(session);
    });

    test("should handle very long id", async () => {
      const longId = "a".repeat(1000);
      const session: Session = {
        answer: "Alice",
        challengeType: "ownership",
        expiresAt: Date.now() + 5_000,
        id: longId,
        seed: "seed",
      };

      await storage.set(longId, session);
      const result = await storage.get(longId);

      expect(result).toEqual(session);
    });
  });

  describe("set", () => {
    test("should store session successfully", async () => {
      const session: Session = {
        answer: "Alice",
        challengeType: "ownership",
        expiresAt: Date.now() + 5_000,
        id: "test-id",
        seed: "abc123",
      };

      await storage.set("test-id", session);
      const result = await storage.get("test-id");

      expect(result).toEqual(session);
    });

    test("should overwrite existing session with same id", async () => {
      const session1: Session = {
        answer: "Alice",
        challengeType: "ownership",
        expiresAt: Date.now() + 5_000,
        id: "test-id",
        seed: "seed1",
      };

      const session2: Session = {
        answer: "Bob",
        challengeType: "ownership",
        expiresAt: Date.now() + 60_000,
        id: "test-id",
        seed: "seed2",
      };

      await storage.set("test-id", session1);
      await storage.set("test-id", session2);
      const result = await storage.get("test-id");

      expect(result).toEqual(session2);
    });

    test("should store multiple sessions independently", async () => {
      const sessions: Session[] = [];

      for (let i = 0; i < 100; i++) {
        const session: Session = {
          answer: `Person${i}`,
          challengeType: "ownership",
          expiresAt: Date.now() + 5_000,
          id: `id-${i}`,
          seed: `seed${i}`,
        };
        sessions.push(session);
        await storage.set(`id-${i}`, session);
      }

      for (let i = 0; i < 100; i++) {
        const result = await storage.get(`id-${i}`);
        expect(result).toEqual(sessions[i]);
      }
    });

    test("should handle session with past expiration", async () => {
      const session: Session = {
        answer: "Alice",
        challengeType: "ownership",
        expiresAt: Date.now() - 1000,
        id: "expired-id",
        seed: "seed",
      };

      await storage.set("expired-id", session);
      const result = await storage.get("expired-id");

      expect(result).toEqual(session);
    });

    test("should handle session with distant future expiration", async () => {
      const session: Session = {
        answer: "Alice",
        challengeType: "ownership",
        expiresAt: Date.now() + 365 * 24 * 60 * 60 * 1000,
        id: "future-id",
        seed: "seed",
      };

      await storage.set("future-id", session);
      const result = await storage.get("future-id");

      expect(result).toEqual(session);
    });

    test("should handle session with zero expiration", async () => {
      const session: Session = {
        answer: "Alice",
        challengeType: "ownership",
        expiresAt: 0,
        id: "zero-id",
        seed: "seed",
      };

      await storage.set("zero-id", session);
      const result = await storage.get("zero-id");

      expect(result).toEqual(session);
    });
  });

  describe("delete", () => {
    test("should return false for non-existent session", async () => {
      const result = await storage.delete("non-existent-id");

      expect(result).toBe(false);
    });

    test("should return true and delete existing session", async () => {
      const session: Session = {
        answer: "Alice",
        challengeType: "ownership",
        expiresAt: Date.now() + 5_000,
        id: "test-id",
        seed: "seed",
      };

      await storage.set("test-id", session);
      const deleteResult = await storage.delete("test-id");
      const getResult = await storage.get("test-id");

      expect(deleteResult).toBe(true);
      expect(getResult).toBeNull();
    });

    test("should handle deleting already deleted session", async () => {
      const session: Session = {
        answer: "Alice",
        challengeType: "ownership",
        expiresAt: Date.now() + 5_000,
        id: "test-id",
        seed: "seed",
      };

      await storage.set("test-id", session);
      await storage.delete("test-id");
      const secondDelete = await storage.delete("test-id");

      expect(secondDelete).toBe(false);
    });

    test("should not affect other sessions when deleting one", async () => {
      const session1: Session = {
        answer: "Alice",
        challengeType: "ownership",
        expiresAt: Date.now() + 5_000,
        id: "id-1",
        seed: "seed1",
      };

      const session2: Session = {
        answer: "Bob",
        challengeType: "ownership",
        expiresAt: Date.now() + 5_000,
        id: "id-2",
        seed: "seed2",
      };

      await storage.set("id-1", session1);
      await storage.set("id-2", session2);
      await storage.delete("id-1");

      const result1 = await storage.get("id-1");
      const result2 = await storage.get("id-2");

      expect(result1).toBeNull();
      expect(result2).toEqual(session2);
    });

    test("should handle empty id delete", async () => {
      const result = await storage.delete("");

      expect(result).toBe(false);
    });
  });

  describe("cleanupExpired", () => {
    test("should return 0 when no sessions exist", async () => {
      const result = await storage.cleanupExpired();

      expect(result).toBe(0);
    });

    test("should return 0 when no sessions are expired", async () => {
      const session: Session = {
        answer: "Alice",
        challengeType: "ownership",
        expiresAt: Date.now() + 5_000,
        id: "future-id",
        seed: "seed",
      };

      await storage.set("future-id", session);
      const result = await storage.cleanupExpired();

      expect(result).toBe(0);
    });

    test("should delete expired sessions", async () => {
      const expiredSession: Session = {
        answer: "Alice",
        challengeType: "ownership",
        expiresAt: Date.now() - 1000,
        id: "expired-id",
        seed: "seed1",
      };

      const validSession: Session = {
        answer: "Bob",
        challengeType: "ownership",
        expiresAt: Date.now() + 5_000,
        id: "valid-id",
        seed: "seed2",
      };

      await storage.set("expired-id", expiredSession);
      await storage.set("valid-id", validSession);

      const deletedCount = await storage.cleanupExpired();
      const expiredResult = await storage.get("expired-id");
      const validResult = await storage.get("valid-id");

      expect(deletedCount).toBe(1);
      expect(expiredResult).toBeNull();
      expect(validResult).toEqual(validSession);
    });

    test("should delete multiple expired sessions", async () => {
      for (let i = 0; i < 5; i++) {
        const expiredSession: Session = {
          answer: `Person${i}`,
          challengeType: "ownership",
          expiresAt: Date.now() - 1000 * (i + 1),
          id: `expired-${i}`,
          seed: `seed${i}`,
        };
        await storage.set(`expired-${i}`, expiredSession);
      }

      const deletedCount = await storage.cleanupExpired();
      expect(deletedCount).toBe(5);

      for (let i = 0; i < 5; i++) {
        const result = await storage.get(`expired-${i}`);
        expect(result).toBeNull();
      }
    });

    test("should handle sessions at exact expiration boundary", async () => {
      const exactSession: Session = {
        answer: "Alice",
        challengeType: "ownership",
        expiresAt: Date.now() - 1,
        id: "exact-id",
        seed: "seed", // 1ms in the past to ensure it's expired
      };

      await storage.set("exact-id", exactSession);
      const deletedCount = await storage.cleanupExpired();
      const result = await storage.get("exact-id");

      expect(deletedCount).toBe(1);
      expect(result).toBeNull();
    });

    test("should preserve non-expired sessions when cleaning up", async () => {
      for (let i = 0; i < 10; i++) {
        const session: Session = {
          answer: `Person${i}`,
          challengeType: "ownership",
          expiresAt: Date.now() + 5_000 + i * 1000,
          id: `id-${i}`,
          seed: `seed${i}`,
        };
        await storage.set(`id-${i}`, session);
      }

      const deletedCount = await storage.cleanupExpired();
      expect(deletedCount).toBe(0);

      for (let i = 0; i < 10; i++) {
        const result = await storage.get(`id-${i}`);
        expect(result).not.toBeNull();
      }
    });

    test("should handle mixed expired and valid sessions correctly", async () => {
      const sessions: Session[] = [];

      for (let i = 0; i < 20; i++) {
        const session: Session = {
          answer: `Person${i}`,
          challengeType: "ownership",
          expiresAt: i % 2 === 0 ? Date.now() - 1000 : Date.now() + 5_000,
          id: `id-${i}`,
          seed: `seed${i}`,
        };
        sessions.push(session);
        await storage.set(`id-${i}`, session);
      }

      const deletedCount = await storage.cleanupExpired();
      expect(deletedCount).toBe(10);

      for (let i = 0; i < 20; i++) {
        const result = await storage.get(`id-${i}`);
        if (i % 2 === 0) {
          expect(result).toBeNull();
        } else {
          expect(result).toEqual(sessions[i]);
        }
      }
    });

    test("should return 0 for empty storage cleanup", async () => {
      const result = await storage.cleanupExpired();
      expect(result).toBe(0);
    });
  });

  describe("isolation", () => {
    test("should maintain independent storage instances", async () => {
      const storage1 = new MemoryStorage();
      const storage2 = new MemoryStorage();

      const session1: Session = {
        answer: "Alice",
        challengeType: "ownership",
        expiresAt: Date.now() + 5_000,
        id: "shared-id",
        seed: "seed1",
      };

      const session2: Session = {
        answer: "Bob",
        challengeType: "ownership",
        expiresAt: Date.now() + 5_000,
        id: "shared-id",
        seed: "seed2",
      };

      await storage1.set("shared-id", session1);
      await storage2.set("shared-id", session2);

      const result1 = await storage1.get("shared-id");
      const result2 = await storage2.get("shared-id");

      expect(result1).toEqual(session1);
      expect(result2).toEqual(session2);
      expect(result1).not.toEqual(result2);
    });
  });

  describe("session data integrity", () => {
    test("should preserve all session fields", async () => {
      const session: Session = {
        answer: "Complex Answer With Spaces & Symbols!",
        challengeType: "ownership",
        expiresAt: 1_234_567_890_123,
        id: "complex-id-123!@#",
        seed: "a".repeat(1000),
      };

      await storage.set("complex-id-123!@#", session);
      const result = await storage.get("complex-id-123!@#");

      expect(result).toEqual(session);
    });

    test("should handle unicode in session fields", async () => {
      const session: Session = {
        answer: "田中 さん",
        challengeType: "ownership",
        expiresAt: Date.now() + 5_000,
        id: "unicode-id",
        seed: "π≈3.14",
      };

      await storage.set("unicode-id", session);
      const result = await storage.get("unicode-id");

      expect(result).toEqual(session);
    });
  });
});
