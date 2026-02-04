import {
  describe,
  expect,
  test,
  beforeAll,
  afterAll,
} from "bun:test";
import { spawn, spawnSync } from "child_process";
import { resolve } from "path";
import { nanoid } from "nanoid";

import type { Session } from "../../src/types";

import { RedisStorage } from "../../src/storage/redis";
import { PostgresStorage } from "../../src/storage/postgres";
import { MySQLStorage } from "../../src/storage/mysql";

/**
 * Integration tests for storage adapters using real Docker containers.
 * Containers are automatically started before tests and stopped after.
 *
 * These tests use non-standard ports to avoid conflicts with local development:
 * - Redis: 6380 (instead of 6379)
 * - PostgreSQL: 5433 (instead of 5432)
 * - MySQL: 3307 (instead of 3306)
 */

const COMPOSE_FILE = resolve(__dirname, "docker-compose.yml");
const REDIS_URL = process.env.TEST_REDIS_URL ?? "redis://localhost:6380";
const POSTGRES_URL =
  process.env.TEST_POSTGRES_URL ??
  "postgresql://botcha:botcha_test@localhost:5433/botcha_test";
const MYSQL_CONFIG = {
  host: process.env.TEST_MYSQL_HOST ?? "localhost",
  port: Number(process.env.TEST_MYSQL_PORT ?? "3307"),
  user: process.env.TEST_MYSQL_USER ?? "botcha",
  password: process.env.TEST_MYSQL_PASSWORD ?? "botcha_test",
  database: process.env.TEST_MYSQL_DATABASE ?? "botcha_test",
};

// Track if we started the containers (so we know to stop them)
let containersStartedByTests = false;

function isDockerAvailable(): boolean {
  const result = spawnSync("docker", ["info"], {
    stdio: "pipe",
    timeout: 5000,
  });
  return result.status === 0;
}

function areContainersRunning(): boolean {
  const result = spawnSync(
    "docker",
    ["compose", "-f", COMPOSE_FILE, "ps", "--status=running", "-q"],
    { stdio: "pipe", timeout: 10000 }
  );
  return result.status === 0 && result.stdout.toString().trim().length > 0;
}

function startContainers(): Promise<void> {
  return new Promise((resolve, reject) => {
    console.log("Starting Docker containers for integration tests...");
    const proc = spawn(
      "docker",
      ["compose", "-f", COMPOSE_FILE, "up", "-d", "--wait"],
      { stdio: "inherit" }
    );

    proc.on("close", (code) => {
      if (code === 0) {
        containersStartedByTests = true;
        console.log("Docker containers started successfully.");
        resolve();
      } else {
        reject(new Error(`Failed to start containers (exit code: ${code})`));
      }
    });

    proc.on("error", (err) => {
      reject(new Error(`Failed to start containers: ${err.message}`));
    });
  });
}

function stopContainers(): Promise<void> {
  return new Promise((resolve) => {
    if (!containersStartedByTests) {
      resolve();
      return;
    }

    console.log("Stopping Docker containers...");
    const proc = spawn("docker", ["compose", "-f", COMPOSE_FILE, "down"], {
      stdio: "inherit",
    });

    proc.on("close", () => {
      console.log("Docker containers stopped.");
      resolve();
    });

    proc.on("error", () => {
      // Ignore errors when stopping
      resolve();
    });
  });
}

async function waitForService(
  checkFn: () => Promise<void>,
  maxRetries = 30,
  delayMs = 1000
): Promise<boolean> {
  for (let i = 0; i < maxRetries; i++) {
    try {
      await checkFn();
      return true;
    } catch {
      if (i < maxRetries - 1) {
        await new Promise((r) => setTimeout(r, delayMs));
      }
    }
  }
  return false;
}

function createTestSession(overrides: Partial<Session> = {}): Session {
  return {
    answer: "TestAnswer",
    challengeType: "ownership",
    expiresAt: Date.now() + 60_000,
    id: nanoid(),
    seed: "test-seed-123",
    ...overrides,
  };
}

// Global setup and teardown
let dockerAvailable = false;
let redisAvailable = false;
let postgresAvailable = false;
let mysqlAvailable = false;

let redisStorage: RedisStorage;
let postgresStorage: PostgresStorage;
let mysqlStorage: MySQLStorage;

beforeAll(async () => {
  dockerAvailable = isDockerAvailable();

  if (!dockerAvailable) {
    console.warn(
      "Docker not available. Skipping all integration tests."
    );
    return;
  }

  // Start containers if not already running
  if (!areContainersRunning()) {
    await startContainers();
  } else {
    console.log("Docker containers already running.");
  }

  // Initialize storage adapters with retry logic
  redisStorage = new RedisStorage({ url: REDIS_URL });
  postgresStorage = new PostgresStorage({ connectionString: POSTGRES_URL });
  mysqlStorage = new MySQLStorage(MYSQL_CONFIG);

  // Wait for services to be ready (with retries)
  const [redis, postgres, mysql] = await Promise.all([
    waitForService(() => redisStorage.connect(), 30, 1000),
    waitForService(() => postgresStorage.connect(), 30, 1000),
    waitForService(() => mysqlStorage.connect(), 30, 1000),
  ]);

  redisAvailable = redis;
  postgresAvailable = postgres;
  mysqlAvailable = mysql;

  if (!redisAvailable) console.warn("Redis not available after waiting.");
  if (!postgresAvailable) console.warn("PostgreSQL not available after waiting.");
  if (!mysqlAvailable) console.warn("MySQL not available after waiting.");
}, 120000); // 2 minute timeout for container startup

afterAll(async () => {
  // Disconnect all storage adapters
  const disconnects: Promise<void>[] = [];

  if (redisAvailable && redisStorage) {
    disconnects.push(redisStorage.disconnect().catch(() => {}));
  }
  if (postgresAvailable && postgresStorage) {
    disconnects.push(postgresStorage.disconnect().catch(() => {}));
  }
  if (mysqlAvailable && mysqlStorage) {
    disconnects.push(mysqlStorage.disconnect().catch(() => {}));
  }

  await Promise.all(disconnects);

  // Small delay to ensure all connections are fully closed
  await new Promise((r) => setTimeout(r, 500));

  // Stop containers if we started them
  await stopContainers();
}, 30000);

describe("RedisStorage Integration", () => {
  describe("connection", () => {
    test("should connect successfully", async () => {
      if (!redisAvailable) return;
      // Already connected in beforeAll, just verify we can operate
      const session = createTestSession();
      await redisStorage.set(session.id, session);
      const result = await redisStorage.get(session.id);
      expect(result).not.toBeNull();
      await redisStorage.delete(session.id);
    });
  });

  describe("CRUD operations", () => {
    test("should store and retrieve a session", async () => {
      if (!redisAvailable) return;

      const session = createTestSession();
      await redisStorage.set(session.id, session);

      const result = await redisStorage.get(session.id);

      expect(result).not.toBeNull();
      expect(result?.answer).toBe(session.answer);
      expect(result?.challengeType).toBe(session.challengeType);
      expect(result?.seed).toBe(session.seed);

      await redisStorage.delete(session.id);
    });

    test("should return null for non-existent session", async () => {
      if (!redisAvailable) return;

      const result = await redisStorage.get("non-existent-id-12345");
      expect(result).toBeNull();
    });

    test("should delete a session", async () => {
      if (!redisAvailable) return;

      const session = createTestSession();
      await redisStorage.set(session.id, session);

      const deleted = await redisStorage.delete(session.id);
      expect(deleted).toBe(true);

      const result = await redisStorage.get(session.id);
      expect(result).toBeNull();
    });

    test("should return false when deleting non-existent session", async () => {
      if (!redisAvailable) return;

      const deleted = await redisStorage.delete("non-existent-id-delete-test");
      expect(deleted).toBe(false);
    });

    test("should update an existing session", async () => {
      if (!redisAvailable) return;

      const session = createTestSession();
      await redisStorage.set(session.id, session);

      const updatedSession = {
        ...session,
        answer: "UpdatedAnswer",
        seed: "updated-seed",
      };
      await redisStorage.set(session.id, updatedSession);

      const result = await redisStorage.get(session.id);
      expect(result?.answer).toBe("UpdatedAnswer");
      expect(result?.seed).toBe("updated-seed");

      await redisStorage.delete(session.id);
    });
  });

  describe("TTL and expiration", () => {
    test("should not store sessions that are already expired", async () => {
      if (!redisAvailable) return;

      const session = createTestSession({
        expiresAt: Date.now() - 1000,
      });

      await redisStorage.set(session.id, session);
      const result = await redisStorage.get(session.id);

      // Redis won't store sessions with TTL <= 0
      expect(result).toBeNull();
    });

    test("should handle sessions with short TTL", async () => {
      if (!redisAvailable) return;

      const session = createTestSession({
        expiresAt: Date.now() + 2000, // 2 seconds
      });

      await redisStorage.set(session.id, session);
      const result = await redisStorage.get(session.id);

      expect(result).not.toBeNull();

      await redisStorage.delete(session.id);
    });
  });

  describe("key prefix", () => {
    test("should use custom key prefix", async () => {
      if (!redisAvailable) return;

      const customStorage = new RedisStorage({
        url: REDIS_URL,
        keyPrefix: "custom:prefix:",
      });

      const session = createTestSession();
      await customStorage.set(session.id, session);

      const result = await customStorage.get(session.id);
      expect(result).not.toBeNull();

      await customStorage.delete(session.id);
      await customStorage.disconnect();
    });
  });

  describe("concurrent operations", () => {
    test("should handle concurrent writes", async () => {
      if (!redisAvailable) return;

      const sessions = Array.from({ length: 10 }, () => createTestSession());

      await Promise.all(sessions.map((s) => redisStorage.set(s.id, s)));

      const results = await Promise.all(
        sessions.map((s) => redisStorage.get(s.id))
      );

      expect(results.every((r) => r !== null)).toBe(true);

      await Promise.all(sessions.map((s) => redisStorage.delete(s.id)));
    });
  });
});

describe("PostgresStorage Integration", () => {
  describe("connection", () => {
    test("should connect successfully", async () => {
      if (!postgresAvailable) return;
      // Already connected in beforeAll, just verify we can operate
      const session = createTestSession();
      await postgresStorage.set(session.id, session);
      const result = await postgresStorage.get(session.id);
      expect(result).not.toBeNull();
      await postgresStorage.delete(session.id);
    });
  });

  describe("CRUD operations", () => {
    test("should store and retrieve a session", async () => {
      if (!postgresAvailable) return;

      const session = createTestSession();
      await postgresStorage.set(session.id, session);

      const result = await postgresStorage.get(session.id);

      expect(result).not.toBeNull();
      expect(result?.answer).toBe(session.answer);
      expect(result?.challengeType).toBe(session.challengeType);
      expect(result?.seed).toBe(session.seed);

      await postgresStorage.delete(session.id);
    });

    test("should return null for non-existent session", async () => {
      if (!postgresAvailable) return;

      const result = await postgresStorage.get("non-existent-pg-id-12345");
      expect(result).toBeNull();
    });

    test("should delete a session", async () => {
      if (!postgresAvailable) return;

      const session = createTestSession();
      await postgresStorage.set(session.id, session);

      const deleted = await postgresStorage.delete(session.id);
      expect(deleted).toBe(true);

      const result = await postgresStorage.get(session.id);
      expect(result).toBeNull();
    });

    test("should return false when deleting non-existent session", async () => {
      if (!postgresAvailable) return;

      const deleted = await postgresStorage.delete("non-existent-pg-delete-test");
      expect(deleted).toBe(false);
    });

    test("should update an existing session (upsert)", async () => {
      if (!postgresAvailable) return;

      const session = createTestSession();
      await postgresStorage.set(session.id, session);

      const updatedSession = {
        ...session,
        answer: "PostgresUpdatedAnswer",
        seed: "pg-updated-seed",
      };
      await postgresStorage.set(session.id, updatedSession);

      const result = await postgresStorage.get(session.id);
      expect(result?.answer).toBe("PostgresUpdatedAnswer");
      expect(result?.seed).toBe("pg-updated-seed");

      await postgresStorage.delete(session.id);
    });
  });

  describe("expiration handling", () => {
    test("should not return expired sessions", async () => {
      if (!postgresAvailable) return;

      const session = createTestSession({
        expiresAt: Date.now() - 1000,
      });

      await postgresStorage.set(session.id, session);
      const result = await postgresStorage.get(session.id);

      // PostgreSQL filters out expired sessions on SELECT
      expect(result).toBeNull();

      await postgresStorage.delete(session.id);
    });

    test("should cleanup expired sessions", async () => {
      if (!postgresAvailable) return;

      const expiredSession = createTestSession({
        expiresAt: Date.now() - 1000,
      });

      const validSession = createTestSession();

      await postgresStorage.set(expiredSession.id, expiredSession);
      await postgresStorage.set(validSession.id, validSession);

      const deletedCount = await postgresStorage.cleanupExpired();

      expect(deletedCount).toBeGreaterThanOrEqual(1);

      const validResult = await postgresStorage.get(validSession.id);
      expect(validResult).not.toBeNull();

      await postgresStorage.delete(validSession.id);
    });
  });

  describe("concurrent operations", () => {
    test("should handle concurrent writes", async () => {
      if (!postgresAvailable) return;

      const sessions = Array.from({ length: 10 }, () => createTestSession());

      await Promise.all(sessions.map((s) => postgresStorage.set(s.id, s)));

      const results = await Promise.all(
        sessions.map((s) => postgresStorage.get(s.id))
      );

      expect(results.every((r) => r !== null)).toBe(true);

      await Promise.all(sessions.map((s) => postgresStorage.delete(s.id)));
    });
  });

  describe("data integrity", () => {
    test("should preserve special characters in session data", async () => {
      if (!postgresAvailable) return;

      const session = createTestSession({
        answer: "Test & Answer's \"Special\" <Characters>",
        seed: "seed-with-unicode-\u00e9\u00e8\u00ea",
      });

      await postgresStorage.set(session.id, session);
      const result = await postgresStorage.get(session.id);

      expect(result?.answer).toBe(session.answer);
      expect(result?.seed).toBe(session.seed);

      await postgresStorage.delete(session.id);
    });
  });
});

describe("MySQLStorage Integration", () => {
  describe("connection", () => {
    test("should connect successfully", async () => {
      if (!mysqlAvailable) return;
      // Already connected in beforeAll, just verify we can operate
      const session = createTestSession();
      await mysqlStorage.set(session.id, session);
      const result = await mysqlStorage.get(session.id);
      expect(result).not.toBeNull();
      await mysqlStorage.delete(session.id);
    });
  });

  describe("CRUD operations", () => {
    test("should store and retrieve a session", async () => {
      if (!mysqlAvailable) return;

      const session = createTestSession();
      await mysqlStorage.set(session.id, session);

      const result = await mysqlStorage.get(session.id);

      expect(result).not.toBeNull();
      expect(result?.answer).toBe(session.answer);
      expect(result?.challengeType).toBe(session.challengeType);
      expect(result?.seed).toBe(session.seed);

      await mysqlStorage.delete(session.id);
    });

    test("should return null for non-existent session", async () => {
      if (!mysqlAvailable) return;

      const result = await mysqlStorage.get("non-existent-mysql-id-12345");
      expect(result).toBeNull();
    });

    test("should delete a session", async () => {
      if (!mysqlAvailable) return;

      const session = createTestSession();
      await mysqlStorage.set(session.id, session);

      const deleted = await mysqlStorage.delete(session.id);
      expect(deleted).toBe(true);

      const result = await mysqlStorage.get(session.id);
      expect(result).toBeNull();
    });

    test("should return false when deleting non-existent session", async () => {
      if (!mysqlAvailable) return;

      const deleted = await mysqlStorage.delete("non-existent-mysql-delete-test");
      expect(deleted).toBe(false);
    });

    test("should update an existing session (ON DUPLICATE KEY UPDATE)", async () => {
      if (!mysqlAvailable) return;

      const session = createTestSession();
      await mysqlStorage.set(session.id, session);

      const updatedSession = {
        ...session,
        answer: "MySQLUpdatedAnswer",
        seed: "mysql-updated-seed",
      };
      await mysqlStorage.set(session.id, updatedSession);

      const result = await mysqlStorage.get(session.id);
      expect(result?.answer).toBe("MySQLUpdatedAnswer");
      expect(result?.seed).toBe("mysql-updated-seed");

      await mysqlStorage.delete(session.id);
    });
  });

  describe("expiration handling", () => {
    test("should not return expired sessions", async () => {
      if (!mysqlAvailable) return;

      const session = createTestSession({
        expiresAt: Date.now() - 1000,
      });

      await mysqlStorage.set(session.id, session);
      const result = await mysqlStorage.get(session.id);

      // MySQL filters out expired sessions on SELECT
      expect(result).toBeNull();

      await mysqlStorage.delete(session.id);
    });

    test("should cleanup expired sessions", async () => {
      if (!mysqlAvailable) return;

      const expiredSession = createTestSession({
        expiresAt: Date.now() - 1000,
      });

      const validSession = createTestSession();

      await mysqlStorage.set(expiredSession.id, expiredSession);
      await mysqlStorage.set(validSession.id, validSession);

      const deletedCount = await mysqlStorage.cleanupExpired();

      expect(deletedCount).toBeGreaterThanOrEqual(1);

      const validResult = await mysqlStorage.get(validSession.id);
      expect(validResult).not.toBeNull();

      await mysqlStorage.delete(validSession.id);
    });
  });

  describe("concurrent operations", () => {
    test("should handle concurrent writes", async () => {
      if (!mysqlAvailable) return;

      const sessions = Array.from({ length: 10 }, () => createTestSession());

      await Promise.all(sessions.map((s) => mysqlStorage.set(s.id, s)));

      const results = await Promise.all(
        sessions.map((s) => mysqlStorage.get(s.id))
      );

      expect(results.every((r) => r !== null)).toBe(true);

      await Promise.all(sessions.map((s) => mysqlStorage.delete(s.id)));
    });
  });

  describe("data integrity", () => {
    test("should preserve special characters in session data", async () => {
      if (!mysqlAvailable) return;

      const session = createTestSession({
        answer: "Test & Answer's \"Special\" <Characters>",
        seed: "seed-with-unicode-\u00e9\u00e8\u00ea",
      });

      await mysqlStorage.set(session.id, session);
      const result = await mysqlStorage.get(session.id);

      expect(result?.answer).toBe(session.answer);
      expect(result?.seed).toBe(session.seed);

      await mysqlStorage.delete(session.id);
    });
  });
});

describe("Cross-storage compatibility", () => {
  test("should have consistent behavior across all available storages", async () => {
    const availableStorages: { name: string; storage: RedisStorage | PostgresStorage | MySQLStorage }[] = [];

    if (redisAvailable) availableStorages.push({ name: "Redis", storage: redisStorage });
    if (postgresAvailable) availableStorages.push({ name: "PostgreSQL", storage: postgresStorage });
    if (mysqlAvailable) availableStorages.push({ name: "MySQL", storage: mysqlStorage });

    if (availableStorages.length < 2) return;

    const testSession = createTestSession();

    for (const { storage } of availableStorages) {
      // Set
      await storage.set(testSession.id, testSession);

      // Get
      const result = await storage.get(testSession.id);
      expect(result).not.toBeNull();
      expect(result?.answer).toBe(testSession.answer);
      expect(result?.challengeType).toBe(testSession.challengeType);
      expect(result?.seed).toBe(testSession.seed);

      // Delete
      const deleted = await storage.delete(testSession.id);
      expect(deleted).toBe(true);

      // Verify deletion
      const afterDelete = await storage.get(testSession.id);
      expect(afterDelete).toBeNull();
    }
  });

  test("should handle the same session ID pattern across storages", async () => {
    const availableStorages: { name: string; storage: RedisStorage | PostgresStorage | MySQLStorage }[] = [];

    if (redisAvailable) availableStorages.push({ name: "Redis", storage: redisStorage });
    if (postgresAvailable) availableStorages.push({ name: "PostgreSQL", storage: postgresStorage });
    if (mysqlAvailable) availableStorages.push({ name: "MySQL", storage: mysqlStorage });

    if (availableStorages.length < 2) return;

    const sessionId = nanoid();

    for (const { name, storage } of availableStorages) {
      const session = createTestSession({
        id: sessionId,
        answer: `Answer from ${name}`,
      });

      await storage.set(session.id, session);
      const result = await storage.get(session.id);

      expect(result?.answer).toBe(`Answer from ${name}`);

      await storage.delete(session.id);
    }
  });
});
