# Storage Backends

Botcha supports multiple storage backends for session persistence. Choose the one that best fits your application's architecture and requirements.

## Overview

Botcha sessions are short-lived (15 seconds by default) and contain minimal data. This makes almost any storage backend suitable for production use. The choice primarily depends on your existing infrastructure and performance requirements.

## Available Storage Adapters

| Storage | Use Case | Setup Complexity |
|---------|----------|-----------------|
| Memory | Development, testing | None |
| Redis | Production, high-traffic | Medium |
| PostgreSQL | Production, persistent | Medium |
| MySQL | Legacy systems, existing MySQL | Medium |
| SQLite | Low-traffic, simple deployments | Low |

## Memory Storage

Best for development, testing, and single-instance applications.

```typescript
import { createBotcha, MemoryStorage } from "@logscore/botcha";

const botcha = createBotcha({
  storage: new MemoryStorage()
});
```

**Characteristics:**
- Zero dependencies
- Fastest access time
- Data lost on restart
- Not suitable for multi-instance deployments

## Redis Storage

Recommended for production applications requiring fast access and automatic cleanup.

```typescript
import { createBotcha, RedisStorage } from "@logscore/botcha";

const botcha = createBotcha({
  storage: new RedisStorage({
    url: process.env.REDIS_URL
  }),
  sweeperIntervalMs: 60000 // Optional: periodic cleanup
});
```

**Setup:**

```bash
npm install ioredis
```

**Environment Variable:**
```
REDIS_URL=redis://localhost:6379
```

**Characteristics:**
- Automatic TTL support
- Excellent performance
- Suitable for distributed deployments
- Built-in cleanup with Redis TTL

**Manual Cleanup:**
```typescript
const deleted = await botcha.cleanupExpired();
console.log(`Removed ${deleted} expired sessions`);
```

## PostgreSQL Storage

For applications with existing PostgreSQL infrastructure.

```typescript
import { createBotcha, PostgresStorage } from "@logscore/botcha";

const botcha = createBotcha({
  storage: new PostgresStorage({
    connectionString: process.env.DATABASE_URL
  })
});
```

**Setup:**

```bash
npm install pg
```

**Environment Variable:**
```
DATABASE_URL=postgresql://user:password@localhost:5432/mydb
```

**Table Schema:**

```sql
CREATE TABLE botcha_sessions (
  id VARCHAR(21) PRIMARY KEY,
  answer VARCHAR(255) NOT NULL,
  seed VARCHAR(255) NOT NULL,
  challenge_type VARCHAR(50) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at TIMESTAMP NOT NULL
);

CREATE INDEX idx_botcha_expires ON botcha_sessions(expires_at);
```

## MySQL Storage

For applications using MySQL databases.

```typescript
import { createBotcha, MySQLStorage } from "@logscore/botcha";

const botcha = createBotcha({
  storage: new MySQLStorage({
    connectionUri: process.env.MYSQL_URI
  })
});
```

**Setup:**

```bash
npm install mysql2
```

**Environment Variable:**
```
MYSQL_URI=mysql://user:password@localhost:3306/mydb
```

**Table Schema:**

```sql
CREATE TABLE botcha_sessions (
  id VARCHAR(21) PRIMARY KEY,
  answer VARCHAR(255) NOT NULL,
  seed VARCHAR(255) NOT NULL,
  challenge_type VARCHAR(50) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at BIGINT NOT NULL,
  INDEX idx_expires (expires_at)
);
```

## SQLite Storage

For simple deployments or applications without external databases.

```typescript
import { createBotcha, SQLiteStorage } from "@logscore/botcha";

const botcha = createBotcha({
  storage: new SQLiteStorage({
    path: "./botcha.db"
  })
});
```

**Setup:**

```bash
npm install better-sqlite3
```

**Table Schema:**

```sql
CREATE TABLE botcha_sessions (
  id TEXT PRIMARY KEY,
  answer TEXT NOT NULL,
  seed TEXT NOT NULL,
  challenge_type TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now') * 1000),
  expires_at INTEGER NOT NULL
);

CREATE INDEX idx_expires ON botcha_sessions(expires_at);
```

## Driver-Agnostic Design

Botcha adapters accept any client that satisfies the required interface. This allows flexibility in driver choice.

### PostgreSQL Example with Alternative Drivers

```typescript
import { createBotcha, PostgresStorage } from "@logscore/botcha";

// Official pg driver
import { Client } from "pg";
const client = new Client({ connectionString: process.env.DATABASE_URL });

// Or use postgres.js
// import postgres from 'postgres';
// const client = postgres(process.env.DATABASE_URL);

// Or use Neon serverless
// import { Pool } from '@neondatabase/serverless';
// const client = new Pool({ connectionString: process.env.DATABASE_URL });

const botcha = createBotcha({
  storage: new PostgresStorage({ client })
});
```

### SQLite with bun:sqlite

```typescript
import { createBotcha, SQLiteStorage } from "@logscore/botcha";
import Database from "bun:sqlite";

class BunSQLiteWrapper {
  private db: Database;

  constructor(path: string) {
    this.db = new Database(path);
  }

  prepare(sql: string) {
    return this.db.prepare(sql);
  }

  exec(sql: string) {
    this.db.exec(sql);
  }
}

const botcha = createBotcha({
  storage: new SQLiteStorage({
    client: new BunSQLiteWrapper("./botcha.db")
  })
});
```

## Custom Storage Adapter

Implement the `StorageAdapter` interface for custom storage needs.

```typescript
import { StorageAdapter, Session } from "@logscore/botcha/storage";

interface Session {
  id: string;
  answer: string;
  seed: string;
  challengeType: string;
  expiresAt: number;
}

class CustomStorage implements StorageAdapter {
  async get(id: string): Promise<Session | null> {
    // Retrieve session from your storage
  }

  async set(id: string, session: Session): Promise<void> {
    // Store session
  }

  async delete(id: string): Promise<boolean> {
    // Delete session, return true if existed
  }

  async cleanupExpired(): Promise<number> {
    // Remove all expired sessions, return count deleted
  }

  async connect?(): Promise<void> {
    // Optional: establish connection
  }

  async disconnect?(): Promise<void> {
    // Optional: close connection
  }
}

const botcha = createBotcha({
  storage: new CustomStorage()
});
```

## Storage Selection Guide

### Development

Use `MemoryStorage` for fastest setup and iteration:

```typescript
const botcha = createBotcha({
  storage: new MemoryStorage()
});
```

### Production (Single Server)

SQLite works well for low-to-medium traffic single-server deployments:

```typescript
const botcha = createBotcha({
  storage: new SQLiteStorage({ path: "/var/data/botcha.db" })
});
```

### Production (Distributed)

Redis or PostgreSQL for multi-instance deployments:

```typescript
// Redis for high throughput
const botcha = createBotcha({
  storage: new RedisStorage({ url: process.env.REDIS_URL }),
  sweeperIntervalMs: 60000
});

// PostgreSQL for persistent storage
const botcha = createBotcha({
  storage: new PostgresStorage({
    connectionString: process.env.DATABASE_URL
  })
});
```

### Existing Infrastructure

Match your existing database:

```typescript
// MySQL already in use
const botcha = createBotcha({
  storage: new MySQLStorage({
    connectionUri: process.env.MYSQL_URI
  })
});
```

## Performance Considerations

### Connection Pooling

For SQL databases, use connection pooling in production:

```typescript
import { Pool } from "pg";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000
});

const botcha = createBotcha({
  storage: new PostgresStorage({ client: pool })
});
```

### Batch Cleanup

For high-traffic applications, schedule periodic cleanup:

```typescript
// Run cleanup every minute
setInterval(async () => {
  const removed = await botcha.cleanupExpired();
  if (removed > 0) {
    console.log(`Cleaned up ${removed} expired sessions`);
  }
}, 60000);
```

## Monitoring

Track storage health and performance:

```typescript
// Check if storage is healthy
async function checkStorageHealth(): Promise<boolean> {
  try {
    // Simple check - create and verify a challenge
    const challenge = await botcha.createChallenge();
    const isValid = await botcha.verifyChallenge(challenge.id, challenge.answer);
    return isValid;
  } catch {
    return false;
  }
}

// Log active session count periodically
setInterval(async () => {
  const health = await checkStorageHealth();
  console.log(`Storage healthy: ${health}`);
}, 60000);
```

## Migration Between Storage Backends

Migrating between storage types is straightforward since sessions are short-lived:

1. Deploy new storage configuration
2. Old sessions will expire naturally within 15 seconds
3. New sessions use the new storage backend

No manual migration required.

## Related Documentation

- **[Getting Started](/docs/GETTING_STARTED.md)**: Basic installation and usage
- **[Integrations](/docs/INTEGRATIONS.md)**: Framework-specific setup
- **[Implementation Recommendations](/docs/IMPLEMENTATION_RECOMMENDATIONS.md)**: Production guidelines
