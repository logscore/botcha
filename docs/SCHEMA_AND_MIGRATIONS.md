# Database Schema and Migrations Guide

## Schema Design Philosophy

Botcha uses a minimal, single-table schema designed for simplicity and portability across different database systems.

## Core Schema

### Table: `botcha_sessions`

```sql
CREATE TABLE botcha_sessions (
  id VARCHAR(21) PRIMARY KEY,           -- nanoid (21 chars)
  answer VARCHAR(255) NOT NULL,       -- Plaintext answer (e.g., "Morgan")
  seed VARCHAR(255) NOT NULL,           -- RNG seed for reproducibility
  challenge_type VARCHAR(50) NOT NULL,-- Challenge type (e.g., "ownership")
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at TIMESTAMP NOT NULL         -- Expiration timestamp
);

-- Index for efficient cleanup
CREATE INDEX idx_botcha_expires ON botcha_sessions(expires_at);
```

### Schema Variations by Database

#### PostgreSQL

```sql
CREATE TABLE botcha_sessions (
  id VARCHAR(21) PRIMARY KEY,
  answer VARCHAR(255) NOT NULL,
  seed VARCHAR(255) NOT NULL,
  challenge_type VARCHAR(50) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at TIMESTAMP NOT NULL
);

CREATE INDEX idx_expires ON botcha_sessions(expires_at);
```

#### SQLite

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

#### MySQL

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

#### Redis

Redis uses a hash structure with automatic TTL:

```
HSET botcha:session:<id>
  answer <answer>
  seed <seed>
  challenge_type <type>
  expires_at <timestamp>

EXPIRE botcha:session:<id> <ttl_seconds>
```

## Migration Strategy

### Option 1: Automatic Schema Creation (Default)

By default, storage adapters automatically create tables on first connection. This is suitable for:

- Development environments
- Simple deployments
- Applications without strict schema management

**Pros:**

- Zero configuration
- Works out of the box
- No migration files to manage

**Cons:**

- Limited control over schema
- Potential conflicts with existing tables
- No versioning

### Option 2: Manual Schema Management (Recommended for Production)

For production applications, we recommend managing schema separately using your preferred migration tool.

#### Using Drizzle ORM

```typescript
// schema.ts
import { pgTable, varchar, timestamp } from "drizzle-orm/pg-core";

export const botchaSessions = pgTable("botcha_sessions", {
  id: varchar("id", { length: 21 }).primaryKey(),
  answer: varchar("answer", { length: 255 }).notNull(),
  seed: varchar("seed", { length: 255 }).notNull(),
  challengeType: varchar("challenge_type", { length: 50 }).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  expiresAt: timestamp("expires_at").notNull(),
});
```

#### Using Prisma

```prisma
// schema.prisma
model BotchaSession {
  id              String   @id @db.VarChar(21)
  answer          String   @db.VarChar(255)
  seed            String   @db.VarChar(255)
  challengeType   String   @map("challenge_type") @db.VarChar(50)
  createdAt       DateTime @default(now()) @map("created_at")
  expiresAt       DateTime @map("expires_at")

  @@index([expiresAt])
  @@map("botcha_sessions")
}
```

#### Using Knex.js

```typescript
// migrations/001_create_botcha_sessions.ts
export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable("botcha_sessions", (table) => {
    table.string("id", 21).primary();
    table.string("answer", 255).notNullable();
    table.string("seed", 255).notNullable();
    table.string("challenge_type", 50).notNullable();
    table.timestamp("created_at").defaultTo(knex.fn.now());
    table.bigint("expires_at").notNullable();
    table.index("expires_at", "idx_expires");
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTable("botcha_sessions");
}
```

### Option 3: Disable Auto-Creation

If you're managing schema externally, disable auto-creation in the adapter:

```typescript
// Pass existing client with your managed schema
const botcha = createBotcha({
  storage: new PostgresStorage({
    client: yourManagedPool, // Your pool with pre-created table
  }),
});
```

## Best Practices

### 1. Session Cleanup

Even with TTL/expiration, periodically clean up expired sessions:

```typescript
// Daily cleanup job
setInterval(
  async () => {
    const deleted = await botcha.cleanupExpired();
    console.log(`Cleaned up ${deleted} expired sessions`);
  },
  24 * 60 * 60 * 1000
);
```

### 2. Storage Selection

| Environment             | Recommended Storage | Reason                        |
| ----------------------- | ------------------- | ----------------------------- |
| Development             | MemoryStorage       | Fast, no setup                |
| Testing                 | MemoryStorage       | Isolated, reset between tests |
| Low-traffic Production  | SQLite              | Simple, single file           |
| High-traffic Production | Redis               | Fast, automatic TTL           |
| Distributed             | PostgreSQL          | Consistent, reliable          |
| Legacy systems          | MySQL               | Existing infrastructure       |

### 3. Backup Considerations

Session data is transient by design (30-second default expiration). However, if you need backups:

```bash
# PostgreSQL
pg_dump --table=botcha_sessions your_db > botcha_backup.sql

# SQLite
sqlite3 botcha.db ".backup backup.db"
```

### 4. Security

- **Never store challenge answers in plain text** in untrusted storage
- Use encrypted connections to your database
- Consider hashing answers with a pepper key for extra security:

```typescript
import { createHash } from "crypto";

const hashAnswer = (answer: string, pepper: string): string => {
  return createHash("sha256")
    .update(answer.toLowerCase() + pepper)
    .digest("hex");
};
```

### 5. Monitoring

Track storage metrics:

```typescript
const stats = {
  activeSessions: await storage.getStoreSize?.(),
  cleanupRate: 0,
  errorRate: 0,
};
```

## Migration Examples

### Adding a Column

If you need to add metadata (e.g., IP address, user agent):

```sql
-- PostgreSQL/SQLite/MySQL
ALTER TABLE botcha_sessions
ADD COLUMN metadata JSONB NULL; -- PostgreSQL
-- ADD COLUMN metadata TEXT NULL; -- SQLite
-- ADD COLUMN metadata JSON NULL; -- MySQL
```

Then use a custom storage adapter:

```typescript
class ExtendedPostgresStorage extends PostgresStorage {
  async set(
    id: string,
    session: Session & { metadata?: object }
  ): Promise<void> {
    // Your custom insert with metadata
  }
}
```

## Troubleshooting

### Table Already Exists

If you see "table already exists" errors:

1. Use `IF NOT EXISTS` in your schema (default adapters do this)
2. Or manage schema externally and pass existing clients

### Index Not Used

If cleanup is slow:

1. Verify index exists: `\d botcha_sessions` (PostgreSQL)
2. Check query plan: `EXPLAIN DELETE FROM botcha_sessions WHERE expires_at <= ?`

### Connection Pool Exhaustion

For high traffic:

1. Use connection pooling (pg, mysql2 support this)
2. Implement connection limits
3. Consider Redis for high-throughput scenarios
