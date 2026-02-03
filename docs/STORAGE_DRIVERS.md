# Library-Agnostic Storage Adapters

Botcha supports **library-agnostic storage adapters**, allowing you to use any database driver you prefer. Instead of being locked into specific libraries like `pg`, `better-sqlite3`, or `ioredis`, you can use any driver that satisfies a simple interface.

## How It Works

Each storage adapter accepts a `client` parameter in its constructor. This client must satisfy a minimal interface that the adapter uses to perform database operations.

### Example: Using Any PostgreSQL Driver

```typescript
import { createBotcha, PostgresStorage } from "@logscore/botcha";
import { Client } from "pg"; // Official pg driver ✓
// import postgres from 'postgres';     // postgres.js driver ✓
// import { Pool } from '@neondatabase/serverless'; // Neon serverless ✓

const pgClient = new Client({ connectionString: process.env.DATABASE_URL });

const botcha = createBotcha({
  storage: new PostgresStorage({
    client: pgClient, // Any driver with .query() method
  }),
});
```

## Driver Interfaces

Each adapter expects a specific interface. You can wrap any driver to satisfy these interfaces.

### PostgreSQL Interface

```typescript
interface PostgresDriver {
  query(sql: string, params?: unknown[]): Promise<{ rows: unknown[] }>;
}
```

**Compatible drivers:**

- `pg` (node-postgres)
- `postgres` (postgres.js)
- `@neondatabase/serverless`
- `@vercel/postgres`
- Any driver with `.query(sql, params)` that returns `{ rows: [] }`

### SQLite Interface

```typescript
interface SQLiteDriver {
  prepare(sql: string): {
    run(params?: unknown[]): { changes: number };
    get(params?: unknown[]): unknown | undefined;
    all(params?: unknown[]): unknown[];
  };
  exec(sql: string): void;
}
```

**Compatible drivers:**

- `better-sqlite3` ✓
- `sqlite3` (with wrapper)
- `bun:sqlite` (with wrapper)
- Any synchronous SQLite driver

### MySQL Interface

```typescript
interface MySQLDriver {
  execute(
    sql: string,
    params?: unknown[]
  ): Promise<[{ affectedRows: number }, unknown]>;
}
```

**Compatible drivers:**

- `mysql2` ✓
- `mysql2/promise`
- `@planetscale/database` (with wrapper)
- Any driver with `.execute(sql, params)`

### Redis Interface

```typescript
interface RedisDriver {
  hgetall(key: string): Promise<Record<string, string>>;
  hset(key: string, data: Record<string, string>): Promise<void>;
  del(key: string): Promise<number>;
  expire(key: string, seconds: number): Promise<void>;
  ttl(key: string): Promise<number>;
  scan(
    cursor: string,
    command: "MATCH",
    pattern: string,
    command2: "COUNT",
    count: number
  ): Promise<[string, string[]]>;
  ping(): Promise<string>;
  quit(): Promise<void>;
}
```

**Compatible drivers:**

- `ioredis` ✓
- `redis` (with wrapper)
- `@upstash/redis` (with wrapper)
- Any Redis client with hash operations

## Wrapping Non-Compatible Drivers

If your preferred driver doesn't match the interface exactly, create a thin wrapper:

### Example: Wrapping sqlite3 (async) for SQLiteStorage

```typescript
import sqlite3 from "sqlite3";
import { SQLiteStorage } from "@logscore/botcha";

// Wrap async sqlite3 to match better-sqlite3's sync interface
class SQLite3Wrapper {
  private db: sqlite3.Database;

  constructor(path: string) {
    this.db = new sqlite3.Database(path);
  }

  prepare(sql: string) {
    const stmt = this.db.prepare(sql);

    return {
      run: (params?: unknown[]) => {
        return new Promise((resolve, reject) => {
          stmt.run(params || [], function (err) {
            if (err) reject(err);
            else resolve({ changes: this.changes });
          });
        });
      },
      get: (params?: unknown[]) => {
        return new Promise((resolve, reject) => {
          stmt.get(params || [], (err, row) => {
            if (err) reject(err);
            else resolve(row);
          });
        });
      },
      all: (params?: unknown[]) => {
        return new Promise((resolve, reject) => {
          stmt.all(params || [], (err, rows) => {
            if (err) reject(err);
            else resolve(rows);
          });
        });
      },
    };
  }

  exec(sql: string) {
    return new Promise((resolve, reject) => {
      this.db.exec(sql, (err) => {
        if (err) reject(err);
        else resolve(undefined);
      });
    });
  }
}

// Use the wrapper
const db = new SQLite3Wrapper("./myapp.db");
const botcha = createBotcha({
  storage: new SQLiteStorage({ client: db }),
});
```

### Example: Wrapping @planetscale/database for MySQLStorage

```typescript
import { Client } from "@planetscale/database";
import { MySQLStorage } from "@logscore/botcha";

class PlanetScaleWrapper {
  private client: Client;

  constructor(config: { host: string; username: string; password: string }) {
    this.client = new Client(config);
  }

  async execute(sql: string, params?: unknown[]) {
    const result = await this.client.execute(sql, params);
    return [
      {
        affectedRows: result.rowsAffected,
      },
      null,
    ];
  }
}

const botcha = createBotcha({
  storage: new MySQLStorage({
    client: new PlanetScaleWrapper({
      host: process.env.PLANETSCALE_HOST,
      username: process.env.PLANETSCALE_USERNAME,
      password: process.env.PLANETSCALE_PASSWORD,
    }),
  }),
});
```

### Example: Wrapping @upstash/redis for RedisStorage

```typescript
import { Redis } from "@upstash/redis";
import { RedisStorage } from "@logscore/botcha";

class UpstashRedisWrapper {
  private client: Redis;

  constructor(config: { url: string; token: string }) {
    this.client = new Redis(config);
  }

  async hgetall(key: string) {
    return this.client.hgetall(key);
  }

  async hset(key: string, data: Record<string, string>) {
    await this.client.hset(key, data);
  }

  async del(key: string) {
    return this.client.del(key);
  }

  async expire(key: string, seconds: number) {
    await this.client.expire(key, seconds);
  }

  async ttl(key: string) {
    return this.client.ttl(key);
  }

  async scan(
    cursor: string,
    _match: "MATCH",
    pattern: string,
    _count: "COUNT",
    count: number
  ) {
    // Upstash doesn't support scan directly, implement with keys()
    const keys = await this.client.keys(pattern);
    return ["0", keys] as [string, string[]];
  }

  async ping() {
    return "PONG";
  }

  async quit() {
    // Upstash is serverless, nothing to close
  }
}

const botcha = createBotcha({
  storage: new RedisStorage({
    client: new UpstashRedisWrapper({
      url: process.env.UPSTASH_REDIS_REST_URL,
      token: process.env.UPSTASH_REDIS_REST_TOKEN,
    }),
  }),
});
```

## Creating a Universal Adapter

If you have a custom database or want to support multiple drivers with one implementation, create a generic adapter:

```typescript
import { StorageAdapter, Session } from "botcha/storage";

interface GenericSQLDriver {
  query(sql: string, params?: unknown[]): Promise<{ rows: unknown[] }>;
  execute(sql: string, params?: unknown[]): Promise<{ affectedRows: number }>;
}

class GenericSQLStorage implements StorageAdapter {
  constructor(private driver: GenericSQLDriver) {}

  async get(id: string): Promise<Session | null> {
    const { rows } = await this.driver.query(
      "SELECT * FROM botcha_sessions WHERE id = ? AND expires_at > ?",
      [id, Date.now()]
    );
    // ... implementation
  }

  // ... other methods
}
```

## Zero-Dependency Mode

If you want to avoid all optional peer dependencies:

```json
// package.json
{
  "dependencies": {
    "@logscore/botcha": "^1.0.0"
  }
  // Don't install ioredis, pg, better-sqlite3, or mysql2
}
```

Then always provide your own clients:

```typescript
import { createBotcha, MemoryStorage } from "@logscore/botcha";

// Use memory storage (zero database dependencies)
const botcha = createBotcha({
  storage: new MemoryStorage(),
});
```

Or use your own custom storage adapter that works with your preferred driver.

## Benefits of Library-Agnostic Design

1. **Flexibility**: Use any driver - official, community, or custom
2. **Future-proof**: Switch drivers without changing business logic
3. **Serverless-friendly**: Works with edge-compatible drivers
4. **Testing**: Easy to mock any layer
5. **No lock-in**: Not tied to specific database versions or implementations

## Type-Safety

All driver interfaces are exported as TypeScript types:

```typescript
import type {
  PostgresDriver,
  SQLiteDriver,
  MySQLDriver,
  RedisDriver,
} from "botcha/storage";

// Ensure your wrapper satisfies the interface
class MyWrapper implements PostgresDriver {
  // TypeScript will enforce the interface
}
```
