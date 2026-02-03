import type {
  PostgresDriver,
  SQLiteDriver,
  MySQLDriver,
  RedisDriver,
} from "@logscore/botcha";

import {
  PostgresStorage,
  SQLiteStorage,
  MySQLStorage,
  RedisStorage,
} from "@logscore/botcha";
// ============================================================================
// EXAMPLE 1: Using postgres.js instead of pg
// ============================================================================
import postgres from "postgres";

// postgres.js has a slightly different API, so we wrap it
class PostgresJSWrapper implements PostgresDriver {
  private sql: ReturnType<typeof postgres>;

  constructor(connectionString: string) {
    this.sql = postgres(connectionString);
  }

  async query(sqlString: string, params?: unknown[]) {
    // postgres.js uses tagged template literals, but we can also use .unsafe()
    const rows = await this.sql.unsafe(
      sqlString,
      params as (string | number | boolean)[]
    );
    return { rows: rows as unknown[] };
  }
}

const postgresBotcha = createBotcha({
  storage: new PostgresStorage({
    client: new PostgresJSWrapper(process.env.DATABASE_URL!),
  }),
});

// ============================================================================
// EXAMPLE 2: Using @neondatabase/serverless (Edge-compatible PostgreSQL)
// ============================================================================

import { Client } from "@neondatabase/serverless";

class NeonServerlessWrapper implements PostgresDriver {
  private client: Client;

  constructor(connectionString: string) {
    this.client = new Client(connectionString);
  }

  async query(sqlString: string, params?: unknown[]) {
    const result = await this.client.query(sqlString, params);
    return { rows: result.rows as unknown[] };
  }
}

const neonBotcha = createBotcha({
  storage: new PostgresStorage({
    client: new NeonServerlessWrapper(process.env.NEON_CONNECTION_STRING!),
  }),
});

// ============================================================================
// EXAMPLE 3: Using @vercel/postgres
// ============================================================================

import { sql as vercelSql } from "@vercel/postgres";

class VercelPostgresWrapper implements PostgresDriver {
  async query(sqlString: string, params?: unknown[]) {
    const result = await vercelSql.query(sqlString, params);
    return { rows: result.rows as unknown[] };
  }
}

const vercelBotcha = createBotcha({
  storage: new PostgresStorage({
    client: new VercelPostgresWrapper(),
  }),
});

// ============================================================================
// EXAMPLE 4: Using bun:sqlite
// ============================================================================

import { Database } from "bun:sqlite";

class BunSQLiteWrapper implements SQLiteDriver {
  private db: Database;

  constructor(path: string) {
    this.db = new Database(path);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS botcha_sessions (
        id TEXT PRIMARY KEY,
        answer TEXT NOT NULL,
        seed TEXT NOT NULL,
        challenge_type TEXT NOT NULL,
        expires_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_expires ON botcha_sessions(expires_at);
    `);
  }

  prepare(sql: string) {
    const stmt = this.db.query(sql);

    return {
      all: (params?: unknown[]) => stmt.all(params || []) as unknown[],
      get: (params?: unknown[]) => stmt.get(params || []) as unknown | undefined,
      run: (params?: unknown[]) => {
        stmt.run(params || []);
        return { changes: this.db.changes };
      },
    };
  }

  exec(sql: string) {
    this.db.exec(sql);
  }
}

const bunSqliteBotcha = createBotcha({
  storage: new SQLiteStorage({
    client: new BunSQLiteWrapper("./botcha.db"),
  }),
});

// ============================================================================
// EXAMPLE 5: Using @planetscale/database (serverless MySQL)
// ============================================================================

import { Client as PlanetScaleClient } from "@planetscale/database";

class PlanetScaleWrapper implements MySQLDriver {
  private client: PlanetScaleClient;

  constructor(config: { host: string; username: string; password: string }) {
    this.client = new PlanetScaleClient(config);
  }

  async execute(sql: string, params?: unknown[]) {
    const result = await this.client.execute(sql, params);
    return [{ affectedRows: result.rowsAffected }, null];
  }
}

const planetscaleBotcha = createBotcha({
  storage: new MySQLStorage({
    client: new PlanetScaleWrapper({
      host: process.env.PLANETSCALE_HOST!,
      password: process.env.PLANETSCALE_PASSWORD!,
      username: process.env.PLANETSCALE_USERNAME!,
    }),
  }),
});

// ============================================================================
// EXAMPLE 6: Using @upstash/redis (serverless Redis)
// ============================================================================

import { Redis as UpstashRedis } from "@upstash/redis";

class UpstashRedisWrapper implements RedisDriver {
  private client: UpstashRedis;

  constructor(config: { url: string; token: string }) {
    this.client = new UpstashRedis(config);
  }

  async hgetall(key: string) {
    return (await this.client.hgetall(key)) || {};
  }

  async hset(key: string, data: Record<string, string>) {
    await this.client.hset(key, data);
  }

  async del(key: string) {
    return (await this.client.del(key)) ?? 0;
  }

  async expire(key: string, seconds: number) {
    await this.client.expire(key, seconds);
    return true;
  }

  async ttl(key: string) {
    return (await this.client.ttl(key)) ?? -1;
  }

  async scan(
    _cursor: string | number,
    _command: "MATCH",
    pattern: string,
    _command2: "COUNT",
    _count: number
  ) {
    // Upstash doesn't support SCAN directly, use KEYS (careful in production!)
    const keys = await this.client.keys(pattern);
    return ["0", keys] as [string, string[]];
  }

  async ping() {
    return "PONG";
  }

  async quit() {
    // Upstash is serverless, no connection to close
  }
}

const upstashBotcha = createBotcha({
  storage: new RedisStorage({
    client: new UpstashRedisWrapper({
      token: process.env.UPSTASH_REDIS_REST_TOKEN!,
      url: process.env.UPSTASH_REDIS_REST_URL!,
    }),
  }),
});

// ============================================================================
// EXAMPLE 7: Using Custom In-Memory Storage (for testing)
// ============================================================================

import type { StorageAdapter, Session } from "botcha/storage";

class CustomMemoryStorage implements StorageAdapter {
  private store = new Map<string, Session>();
  private name: string;

  constructor(name: string) {
    this.name = name;
  }

  async get(id: string): Promise<Session | null> {
    console.log(`[${this.name}] Getting session ${id}`);
    return this.store.get(id) || null;
  }

  async set(id: string, session: Session): Promise<void> {
    console.log(`[${this.name}] Setting session ${id}`);
    this.store.set(id, session);
  }

  async delete(id: string): Promise<boolean> {
    console.log(`[${this.name}] Deleting session ${id}`);
    return this.store.delete(id);
  }

  async cleanupExpired(): Promise<number> {
    const now = Date.now();
    let deleted = 0;
    for (const [id, session] of this.store.entries()) {
      if (now > session.expiresAt) {
        this.store.delete(id);
        deleted++;
      }
    }
    console.log(`[${this.name}] Cleaned up ${deleted} expired sessions`);
    return deleted;
  }
}

const customBotcha = createBotcha({
  storage: new CustomMemoryStorage("debug"),
});

// ============================================================================
// Usage Examples
// ============================================================================

async function examples() {
  // Create and verify a challenge with any driver
  const { id, text } = await postgresBotcha.createChallenge();
  console.log("Challenge:", text);

  // Simulate user answering (in real app, user would see the text and respond)
  const isHuman = await postgresBotcha.verifyChallenge(id, "Morgan");
  console.log("Is human:", isHuman);

  // Cleanup (run periodically in production)
  const deleted = await postgresBotcha.cleanupExpired();
  console.log(`Cleaned up ${deleted} expired sessions`);
}

export {
  postgresBotcha,
  neonBotcha,
  vercelBotcha,
  bunSqliteBotcha,
  planetscaleBotcha,
  upstashBotcha,
  customBotcha,
  examples,
};
