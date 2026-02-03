import type { Session } from "../types.js";

import { StorageConnectionError } from "../errors.js";

export interface SQLiteDriver {
  prepare: (sql: string) => {
    run: (params?: unknown[]) => { changes: number };
    get: (params?: unknown[]) => unknown | undefined;
    all: (params?: unknown[]) => unknown[];
  };
  exec: (sql: string) => void;
}

export interface SQLiteStorageConfig {
  path?: string;
  client?: SQLiteDriver;
}

export class SQLiteStorage {
  private client: {
    prepare: (sql: string) => {
      run: (params?: unknown[]) => void;
      get: (params?: unknown[]) => unknown | undefined;
      all: (params?: unknown[]) => unknown[];
    };
  } | null = null;
  private readonly config: SQLiteStorageConfig;

  constructor(config: SQLiteStorageConfig) {
    this.config = config;
  }

  private async getClient(): Promise<{
    prepare: (sql: string) => {
      run: (params?: unknown[]) => void;
      get: (params?: unknown[]) => unknown | undefined;
      all: (params?: unknown[]) => unknown[];
    };
  }> {
    if (this.client) {
      return this.client;
    }

    if (this.config.client) {
      this.client = this.config.client;
      return this.client;
    }

    const Database = await import("better-sqlite3");
    const db = new Database.default(this.config.path ?? ":memory:");
    this.client = db as unknown as {
      prepare: (sql: string) => {
        run: (params?: unknown[]) => void;
        get: (params?: unknown[]) => unknown | undefined;
        all: (params?: unknown[]) => unknown[];
      };
    };

    // Create table if not exists
    db.exec(`
			CREATE TABLE IF NOT EXISTS botcha_sessions (
				id TEXT PRIMARY KEY,
				answer TEXT NOT NULL,
				seed TEXT NOT NULL,
				challenge_type TEXT NOT NULL,
				expires_at INTEGER NOT NULL
			);
			CREATE INDEX IF NOT EXISTS idx_expires ON botcha_sessions(expires_at);
		`);

    return this.client;
  }

  async connect(): Promise<void> {
    try {
      await this.getClient();
    } catch (error) {
      throw new StorageConnectionError(
        "SQLite",
        error instanceof Error ? error : undefined
      );
    }
  }

  disconnect(): Promise<void> {
    if (this.client && "close" in this.client) {
      (this.client as unknown as { close: () => void }).close();
    }
    this.client = null;
    return Promise.resolve();
  }

  async get(id: string): Promise<Session | null> {
    const client = await this.getClient();
    const now = Date.now();

    const row = client
      .prepare("SELECT * FROM botcha_sessions WHERE id = ? AND expires_at > ?")
      .get([id, now]) as
      | {
          id: string;
          answer: string;
          seed: string;
          challenge_type: string;
          expires_at: number;
        }
      | undefined;

    if (!row) {
      return null;
    }

    return {
      answer: row.answer,
      challengeType: row.challenge_type,
      expiresAt: row.expires_at,
      id: row.id,
      seed: row.seed,
    };
  }

  async set(id: string, session: Session): Promise<void> {
    const client = await this.getClient();

    client
      .prepare(
        `INSERT OR REPLACE INTO botcha_sessions (id, answer, seed, challenge_type, expires_at)
			 VALUES (?, ?, ?, ?, ?)`
      )
      .run([
        id,
        session.answer,
        session.seed,
        session.challengeType,
        session.expiresAt,
      ]);
  }

  async delete(id: string): Promise<boolean> {
    const client = await this.getClient();
    const statement = client.prepare(
      "DELETE FROM botcha_sessions WHERE id = ?"
    );
    const result = statement.run([id]) as unknown as { changes: number };
    return result.changes > 0;
  }

  async cleanupExpired(): Promise<number> {
    const client = await this.getClient();
    const now = Date.now();
    const statement = client.prepare(
      "DELETE FROM botcha_sessions WHERE expires_at <= ?"
    );
    const result = statement.run([now]) as unknown as { changes: number };
    return result.changes ?? 0;
  }
}
