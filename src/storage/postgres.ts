import type { Session } from "../types.js";

import { StorageConnectionError } from "../errors.js";

export interface PostgresDriver {
  query: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }>;
}

export interface PostgresStorageConfig {
  connectionString?: string;
  client?: PostgresDriver;
}

export class PostgresStorage {
  private client: {
    query: (sql: string, params?: unknown[]) => Promise<unknown>;
  } | null = null;
  private readonly config: PostgresStorageConfig;

  constructor(config: PostgresStorageConfig) {
    this.config = config;
  }

  private async getClient(): Promise<{
    query: (sql: string, params?: unknown[]) => Promise<unknown>;
  }> {
    if (this.client) {
      return this.client;
    }

    if (this.config.client) {
      this.client = this.config.client;
      return this.client;
    }

    const { default: pg } = await import("pg");
    const pool = new pg.Pool({
      connectionString: this.config.connectionString,
    });
    this.client = pool;
    return pool;
  }

  async connect(): Promise<void> {
    try {
      const client = await this.getClient();
      await client.query("SELECT 1");
    } catch (error) {
      throw new StorageConnectionError(
        "PostgreSQL",
        error instanceof Error ? error : undefined
      );
    }
  }

  async disconnect(): Promise<void> {
    if (this.client && "end" in this.client) {
      await (this.client as { end: () => Promise<void> }).end();
    }
    this.client = null;
  }

  async get(id: string): Promise<Session | null> {
    const client = await this.getClient();
    const result = (await client.query(
      "SELECT * FROM botcha_sessions WHERE id = $1 AND expires_at > NOW()",
      [id]
    )) as {
      rows: {
        id: string;
        answer: string;
        seed: string;
        challenge_type: string;
        expires_at: Date;
      }[];
    };

    if (result.rows.length === 0) {
      return null;
    }

    const [row] = result.rows;
    return {
      answer: row.answer,
      challengeType: row.challenge_type,
      expiresAt: row.expires_at.getTime(),
      id: row.id,
      seed: row.seed,
    };
  }

  async set(id: string, session: Session): Promise<void> {
    const client = await this.getClient();
    const expiresAt = new Date(session.expiresAt);

    await client.query(
      `INSERT INTO botcha_sessions (id, answer, seed, challenge_type, expires_at)
			 VALUES ($1, $2, $3, $4, $5)
			 ON CONFLICT (id) DO UPDATE SET
				 answer = EXCLUDED.answer,
				 seed = EXCLUDED.seed,
				 challenge_type = EXCLUDED.challenge_type,
				 expires_at = EXCLUDED.expires_at`,
      [id, session.answer, session.seed, session.challengeType, expiresAt]
    );
  }

  async delete(id: string): Promise<boolean> {
    const client = await this.getClient();
    const result = (await client.query(
      "DELETE FROM botcha_sessions WHERE id = $1",
      [id]
    )) as { rowCount: number };
    return result.rowCount > 0;
  }

  async cleanupExpired(): Promise<number> {
    const client = await this.getClient();
    const result = (await client.query(
      "DELETE FROM botcha_sessions WHERE expires_at <= NOW()"
    )) as { rowCount: number };
    return result.rowCount ?? 0;
  }
}
