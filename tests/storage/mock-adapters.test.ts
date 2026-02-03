import { describe, expect, test, beforeEach } from "bun:test";

import type { Session } from "../../src/types";

import { StorageConnectionError } from "../../src/errors";

// Mock Redis Storage Adapter
class MockRedisStorage {
  private store = new Map<string, Session>();
  private connected = false;
  private keyPrefix = "botcha:session:";

  async connect(): Promise<void> {
    if (this.connected) {
      return;
    }
    this.connected = true;
  }

  async disconnect(): Promise<void> {
    this.connected = false;
    this.store.clear();
  }

  async get(id: string): Promise<Session | null> {
    if (!this.connected) {
      throw new StorageConnectionError("Redis", new Error("Not connected"));
    }
    const key = `${this.keyPrefix}${id}`;
    const session = this.store.get(key);
    if (!session) {
      return null;
    }

    if (Date.now() > session.expiresAt) {
      this.store.delete(key);
      return null;
    }

    return session;
  }

  async set(id: string, session: Session): Promise<void> {
    if (!this.connected) {
      throw new StorageConnectionError("Redis", new Error("Not connected"));
    }
    const key = `${this.keyPrefix}${id}`;
    this.store.set(key, session);
  }

  async delete(id: string): Promise<boolean> {
    if (!this.connected) {
      throw new StorageConnectionError("Redis", new Error("Not connected"));
    }
    const key = `${this.keyPrefix}${id}`;
    return this.store.delete(key);
  }

  async cleanupExpired(): Promise<number> {
    if (!this.connected) {
      throw new StorageConnectionError("Redis", new Error("Not connected"));
    }
    let deleted = 0;
    for (const [key, session] of this.store.entries()) {
      if (Date.now() > session.expiresAt) {
        this.store.delete(key);
        deleted++;
      }
    }
    return deleted;
  }
}

// Mock PostgreSQL Storage Adapter
class MockPostgresStorage {
  private store = new Map<string, Session>();
  private connected = false;

  async connect(): Promise<void> {
    if (this.connected) {
      return;
    }
    this.connected = true;
  }

  async disconnect(): Promise<void> {
    this.connected = false;
    this.store.clear();
  }

  async get(id: string): Promise<Session | null> {
    if (!this.connected) {
      throw new StorageConnectionError(
        "PostgreSQL",
        new Error("Not connected")
      );
    }
    const session = this.store.get(id);
    if (!session) {
      return null;
    }

    if (Date.now() > session.expiresAt) {
      this.store.delete(id);
      return null;
    }

    return session;
  }

  async set(id: string, session: Session): Promise<void> {
    if (!this.connected) {
      throw new StorageConnectionError(
        "PostgreSQL",
        new Error("Not connected")
      );
    }
    this.store.set(id, session);
  }

  async delete(id: string): Promise<boolean> {
    if (!this.connected) {
      throw new StorageConnectionError(
        "PostgreSQL",
        new Error("Not connected")
      );
    }
    return this.store.delete(id);
  }

  async cleanupExpired(): Promise<number> {
    if (!this.connected) {
      throw new StorageConnectionError(
        "PostgreSQL",
        new Error("Not connected")
      );
    }
    let deleted = 0;
    for (const [key, session] of this.store.entries()) {
      if (Date.now() > session.expiresAt) {
        this.store.delete(key);
        deleted++;
      }
    }
    return deleted;
  }
}

// Mock SQLite Storage Adapter
class MockSQLiteStorage {
  private store = new Map<string, Session>();
  private connected = false;

  async connect(): Promise<void> {
    if (this.connected) {
      return;
    }
    this.connected = true;
  }

  async disconnect(): Promise<void> {
    this.connected = false;
    this.store.clear();
  }

  async get(id: string): Promise<Session | null> {
    if (!this.connected) {
      throw new Error("SQLite database not connected");
    }
    const session = this.store.get(id);
    if (!session) {
      return null;
    }

    if (Date.now() > session.expiresAt) {
      this.store.delete(id);
      return null;
    }

    return session;
  }

  async set(id: string, session: Session): Promise<void> {
    if (!this.connected) {
      throw new Error("SQLite database not connected");
    }
    this.store.set(id, session);
  }

  async delete(id: string): Promise<boolean> {
    if (!this.connected) {
      throw new Error("SQLite database not connected");
    }
    return this.store.delete(id);
  }

  async cleanupExpired(): Promise<number> {
    if (!this.connected) {
      throw new Error("SQLite database not connected");
    }
    let deleted = 0;
    for (const [key, session] of this.store.entries()) {
      if (Date.now() > session.expiresAt) {
        this.store.delete(key);
        deleted++;
      }
    }
    return deleted;
  }
}

// Mock MySQL Storage Adapter
class MockMySQLStorage {
  private store = new Map<string, Session>();
  private connected = false;

  async connect(): Promise<void> {
    if (this.connected) {
      return;
    }
    this.connected = true;
  }

  async disconnect(): Promise<void> {
    this.connected = false;
    this.store.clear();
  }

  async get(id: string): Promise<Session | null> {
    if (!this.connected) {
      throw new StorageConnectionError("MySQL", new Error("Not connected"));
    }
    const session = this.store.get(id);
    if (!session) {
      return null;
    }

    if (Date.now() > session.expiresAt) {
      this.store.delete(id);
      return null;
    }

    return session;
  }

  async set(id: string, session: Session): Promise<void> {
    if (!this.connected) {
      throw new StorageConnectionError("MySQL", new Error("Not connected"));
    }
    this.store.set(id, session);
  }

  async delete(id: string): Promise<boolean> {
    if (!this.connected) {
      throw new StorageConnectionError("MySQL", new Error("Not connected"));
    }
    return this.store.delete(id);
  }

  async cleanupExpired(): Promise<number> {
    if (!this.connected) {
      throw new StorageConnectionError("MySQL", new Error("Not connected"));
    }
    let deleted = 0;
    for (const [key, session] of this.store.entries()) {
      if (Date.now() > session.expiresAt) {
        this.store.delete(key);
        deleted++;
      }
    }
    return deleted;
  }
}

describe("MockRedisStorage", () => {
  let storage: MockRedisStorage;

  beforeEach(async () => {
    storage = new MockRedisStorage();
    await storage.connect();
  });

  describe("connection", () => {
    test("should connect successfully", async () => {
      const newStorage = new MockRedisStorage();
      await newStorage.connect();
      expect(await newStorage.get("test")).toBeNull();
    });

    test("should disconnect successfully", async () => {
      await storage.disconnect();
      await expect(storage.get("test")).rejects.toThrow(StorageConnectionError);
    });

    test("should throw when accessing without connection", async () => {
      await storage.disconnect();
      await expect(storage.get("test")).rejects.toThrow(StorageConnectionError);
      await expect(storage.set("test", {} as Session)).rejects.toThrow(
        StorageConnectionError
      );
      await expect(storage.delete("test")).rejects.toThrow(
        StorageConnectionError
      );
      await expect(storage.cleanupExpired()).rejects.toThrow(
        StorageConnectionError
      );
    });
  });

  describe("operations", () => {
    test("should store and retrieve sessions with key prefix", async () => {
      const session: Session = {
        answer: "Alice",
        challengeType: "ownership",
        expiresAt: Date.now() + 5_000,
        id: "test-id",
        seed: "seed",
      };

      await storage.set("test-id", session);
      const result = await storage.get("test-id");
      expect(result).toEqual(session);
    });

    test("should delete sessions", async () => {
      const session: Session = {
        answer: "Alice",
        challengeType: "ownership",
        expiresAt: Date.now() + 5_000,
        id: "test-id",
        seed: "seed",
      };

      await storage.set("test-id", session);
      const deleted = await storage.delete("test-id");
      expect(deleted).toBe(true);
      expect(await storage.get("test-id")).toBeNull();
    });

    test("should cleanup expired sessions", async () => {
      const expiredSession: Session = {
        answer: "Alice",
        challengeType: "ownership",
        expiresAt: Date.now() - 1000,
        id: "expired",
        seed: "seed",
      };

      const validSession: Session = {
        answer: "Bob",
        challengeType: "ownership",
        expiresAt: Date.now() + 5_000,
        id: "valid",
        seed: "seed2",
      };

      await storage.set("expired", expiredSession);
      await storage.set("valid", validSession);

      const deleted = await storage.cleanupExpired();
      expect(deleted).toBe(1);
      expect(await storage.get("expired")).toBeNull();
      expect(await storage.get("valid")).toEqual(validSession);
    });

    test("should return null for expired sessions on get", async () => {
      const expiredSession: Session = {
        answer: "Alice",
        challengeType: "ownership",
        expiresAt: Date.now() - 1000,
        id: "expired",
        seed: "seed",
      };

      await storage.set("expired", expiredSession);
      const result = await storage.get("expired");
      expect(result).toBeNull();
    });
  });
});

describe("MockPostgresStorage", () => {
  let storage: MockPostgresStorage;

  beforeEach(async () => {
    storage = new MockPostgresStorage();
    await storage.connect();
  });

  describe("connection", () => {
    test("should connect successfully", async () => {
      const newStorage = new MockPostgresStorage();
      await newStorage.connect();
      expect(await newStorage.get("test")).toBeNull();
    });

    test("should disconnect and clear storage", async () => {
      const session: Session = {
        answer: "Alice",
        challengeType: "ownership",
        expiresAt: Date.now() + 5_000,
        id: "test-id",
        seed: "seed",
      };

      await storage.set("test-id", session);
      await storage.disconnect();

      await expect(storage.get("test-id")).rejects.toThrow(
        StorageConnectionError
      );
    });

    test("should throw when accessing without connection", async () => {
      await storage.disconnect();
      await expect(storage.get("test")).rejects.toThrow(StorageConnectionError);
      await expect(storage.set("test", {} as Session)).rejects.toThrow(
        StorageConnectionError
      );
      await expect(storage.delete("test")).rejects.toThrow(
        StorageConnectionError
      );
      await expect(storage.cleanupExpired()).rejects.toThrow(
        StorageConnectionError
      );
    });
  });

  describe("operations", () => {
    test("should store and retrieve sessions", async () => {
      const session: Session = {
        answer: "Alice",
        challengeType: "ownership",
        expiresAt: Date.now() + 5_000,
        id: "test-id",
        seed: "seed",
      };

      await storage.set("test-id", session);
      const result = await storage.get("test-id");
      expect(result).toEqual(session);
    });

    test("should update existing sessions", async () => {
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

    test("should handle SQL-like query patterns", async () => {
      const sessions: Session[] = [];

      for (let i = 0; i < 10; i++) {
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

      const deleted = await storage.cleanupExpired();
      expect(deleted).toBe(5);

      for (let i = 0; i < 10; i++) {
        const result = await storage.get(`id-${i}`);
        if (i % 2 === 0) {
          expect(result).toBeNull();
        } else {
          expect(result).toEqual(sessions[i]);
        }
      }
    });
  });
});

describe("MockSQLiteStorage", () => {
  let storage: MockSQLiteStorage;

  beforeEach(async () => {
    storage = new MockSQLiteStorage();
    await storage.connect();
  });

  describe("connection", () => {
    test("should connect successfully", async () => {
      const newStorage = new MockSQLiteStorage();
      await newStorage.connect();
      expect(await newStorage.get("test")).toBeNull();
    });

    test("should disconnect and clear storage", async () => {
      const session: Session = {
        answer: "Alice",
        challengeType: "ownership",
        expiresAt: Date.now() + 5_000,
        id: "test-id",
        seed: "seed",
      };

      await storage.set("test-id", session);
      await storage.disconnect();

      await expect(storage.get("test-id")).rejects.toThrow();
    });

    test("should throw when accessing without connection", async () => {
      await storage.disconnect();
      await expect(storage.get("test")).rejects.toThrow();
      await expect(storage.set("test", {} as Session)).rejects.toThrow();
      await expect(storage.delete("test")).rejects.toThrow();
      await expect(storage.cleanupExpired()).rejects.toThrow();
    });
  });

  describe("operations", () => {
    test("should store and retrieve sessions", async () => {
      const session: Session = {
        answer: "Alice",
        challengeType: "ownership",
        expiresAt: Date.now() + 5_000,
        id: "test-id",
        seed: "seed",
      };

      await storage.set("test-id", session);
      const result = await storage.get("test-id");
      expect(result).toEqual(session);
    });

    test("should handle UPSERT-like behavior", async () => {
      const session: Session = {
        answer: "Alice",
        challengeType: "ownership",
        expiresAt: Date.now() + 5_000,
        id: "test-id",
        seed: "seed",
      };

      await storage.set("test-id", session);

      const updatedSession: Session = {
        ...session,
        answer: "Bob",
        seed: "new-seed",
      };

      await storage.set("test-id", updatedSession);

      const result = await storage.get("test-id");
      expect(result?.answer).toBe("Bob");
      expect(result?.seed).toBe("new-seed");
    });

    test("should handle in-memory storage patterns", async () => {
      const sessions: Map<string, Session> = new Map();

      for (let i = 0; i < 50; i++) {
        const session: Session = {
          answer: `Person${i}`,
          challengeType: "ownership",
          expiresAt: Date.now() + 5_000,
          id: `id-${i}`,
          seed: `seed${i}`,
        };
        sessions.set(`id-${i}`, session);
        await storage.set(`id-${i}`, session);
      }

      for (let i = 0; i < 50; i++) {
        const result = await storage.get(`id-${i}`);
        expect(result).toEqual(sessions.get(`id-${i}`));
      }
    });
  });
});

describe("MockMySQLStorage", () => {
  let storage: MockMySQLStorage;

  beforeEach(async () => {
    storage = new MockMySQLStorage();
    await storage.connect();
  });

  describe("connection", () => {
    test("should connect successfully", async () => {
      const newStorage = new MockMySQLStorage();
      await newStorage.connect();
      expect(await newStorage.get("test")).toBeNull();
    });

    test("should disconnect and clear storage", async () => {
      const session: Session = {
        answer: "Alice",
        challengeType: "ownership",
        expiresAt: Date.now() + 5_000,
        id: "test-id",
        seed: "seed",
      };

      await storage.set("test-id", session);
      await storage.disconnect();

      await expect(storage.get("test-id")).rejects.toThrow(
        StorageConnectionError
      );
    });

    test("should throw when accessing without connection", async () => {
      await storage.disconnect();
      await expect(storage.get("test")).rejects.toThrow(StorageConnectionError);
      await expect(storage.set("test", {} as Session)).rejects.toThrow(
        StorageConnectionError
      );
      await expect(storage.delete("test")).rejects.toThrow(
        StorageConnectionError
      );
      await expect(storage.cleanupExpired()).rejects.toThrow(
        StorageConnectionError
      );
    });
  });

  describe("operations", () => {
    test("should store and retrieve sessions", async () => {
      const session: Session = {
        answer: "Alice",
        challengeType: "ownership",
        expiresAt: Date.now() + 5_000,
        id: "test-id",
        seed: "seed",
      };

      await storage.set("test-id", session);
      const result = await storage.get("test-id");
      expect(result).toEqual(session);
    });

    test("should handle ON DUPLICATE KEY UPDATE behavior", async () => {
      const session: Session = {
        answer: "Alice",
        challengeType: "ownership",
        expiresAt: Date.now() + 5_000,
        id: "test-id",
        seed: "seed",
      };

      await storage.set("test-id", session);

      const updatedSession: Session = {
        ...session,
        answer: "Bob",
        expiresAt: Date.now() + 60_000,
      };

      await storage.set("test-id", updatedSession);

      const result = await storage.get("test-id");
      expect(result?.answer).toBe("Bob");
      expect(result?.expiresAt).toBe(updatedSession.expiresAt);
    });

    test("should return affectedRows-like behavior", async () => {
      const session: Session = {
        answer: "Alice",
        challengeType: "ownership",
        expiresAt: Date.now() + 5_000,
        id: "test-id",
        seed: "seed",
      };

      await storage.set("test-id", session);

      const deleted1 = await storage.delete("test-id");
      expect(deleted1).toBe(true);

      const deleted2 = await storage.delete("test-id");
      expect(deleted2).toBe(false);
    });

    test("should handle cleanup with affectedRows pattern", async () => {
      for (let i = 0; i < 10; i++) {
        const session: Session = {
          answer: `Person${i}`,
          challengeType: "ownership",
          expiresAt: Date.now() - 1000,
          id: `id-${i}`,
          seed: `seed${i}`,
        };
        await storage.set(`id-${i}`, session);
      }

      const deleted = await storage.cleanupExpired();
      expect(deleted).toBe(10);
    });
  });
});

describe("All mock adapters - common behavior", () => {
  const adapters = [
    { constructor: MockRedisStorage, name: "MockRedisStorage" },
    { constructor: MockPostgresStorage, name: "MockPostgresStorage" },
    { constructor: MockSQLiteStorage, name: "MockSQLiteStorage" },
    { constructor: MockMySQLStorage, name: "MockMySQLStorage" },
  ];

  for (const { name, constructor } of adapters) {
    describe(name, () => {
      let storage: InstanceType<typeof constructor>;

      beforeEach(async () => {
        storage = new constructor();
        await storage.connect();
      });

      test("should handle null/undefined id gracefully", async () => {
        const result = await storage.get("");
        expect(result).toBeNull();
      });

      test("should handle concurrent operations", async () => {
        const promises: Promise<void>[] = [];

        for (let i = 0; i < 10; i++) {
          const session: Session = {
            answer: `Person${i}`,
            challengeType: "ownership",
            expiresAt: Date.now() + 5_000,
            id: `concurrent-${i}`,
            seed: `seed${i}`,
          };
          promises.push(storage.set(`concurrent-${i}`, session));
        }

        await Promise.all(promises);

        for (let i = 0; i < 10; i++) {
          const result = await storage.get(`concurrent-${i}`);
          expect(result).not.toBeNull();
          expect(result?.answer).toBe(`Person${i}`);
        }
      });

      test("should handle session with all field types", async () => {
        const session: Session = {
          answer: "Complex Answer With Spaces & Symbols!",
          challengeType: "ownership",
          expiresAt: 9_999_999_999_999,
          id: "complex-id",
          seed: "a".repeat(100),
        };

        await storage.set("complex-id", session);
        const result = await storage.get("complex-id");
        expect(result).toEqual(session);
      });
    });
  }
});
