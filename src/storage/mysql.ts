import type { Session } from "../types.js";

import { StorageConnectionError } from "../errors.js";

interface MySQLResult {
  affectedRows: number;
}

interface MySQLRow {
  id: string;
  answer: string;
  seed: string;
  challenge_type: string;
  expires_at: number;
}

export interface MySQLDriver {
  execute: (
    sql: string,
    params?: unknown[]
  ) => Promise<[{ affectedRows: number }, unknown]>;
}

export interface MySQLStorageConfig {
  host?: string;
  port?: number;
  user?: string;
  password?: string;
  database?: string;
  connectionString?: string;
  client?: MySQLDriver;
}

export class MySQLStorage {
  private client: {
    execute: (sql: string, params?: unknown[]) => Promise<[unknown, unknown]>;
  } | null = null;
  private readonly config: MySQLStorageConfig;

  constructor(config: MySQLStorageConfig) {
    this.config = config;
  }

  private async getClient(): Promise<{
    execute: (sql: string, params?: unknown[]) => Promise<[unknown, unknown]>;
  }> {
    if (this.client) {
      return this.client;
    }

    if (this.config.client) {
      this.client = this.config.client;
      return this.client;
    }

    const mysql = await import("mysql2/promise").catch(() => {
      throw new Error(
        "mysql2 is required for MySQL storage. Please install it: bun add mysql2"
      );
    });
    const connectionConfig = this.config.connectionString ?? {
      database: this.config.database,
      host: this.config.host ?? "localhost",
      password: this.config.password,
      port: this.config.port ?? 3306,
      user: this.config.user,
    };
    const connection = await mysql.createConnection(
      connectionConfig as Parameters<typeof mysql.createConnection>[0]
    );

    this.client = connection as unknown as {
      execute: (sql: string, params?: unknown[]) => Promise<[unknown, unknown]>;
    };

    // Create table if not exists
    await this.client.execute(`
			CREATE TABLE IF NOT EXISTS botcha_sessions (
				id VARCHAR(21) PRIMARY KEY,
				answer VARCHAR(255) NOT NULL,
				seed VARCHAR(255) NOT NULL,
				challenge_type VARCHAR(50) NOT NULL,
				expires_at BIGINT NOT NULL,
				INDEX idx_expires (expires_at)
			)
		`);

    return this.client;
  }

  async connect(): Promise<void> {
    try {
      await this.getClient();
    } catch (error) {
      throw new StorageConnectionError(
        "MySQL",
        error instanceof Error ? error : undefined
      );
    }
  }

  async disconnect(): Promise<void> {
    if (this.client && "end" in this.client) {
      await (this.client as unknown as { end: () => Promise<void> }).end();
    }
    this.client = null;
  }

  async get(id: string): Promise<Session | null> {
    const client = await this.getClient();
    const now = Date.now();

    const [rows] = await client.execute(
      "SELECT * FROM botcha_sessions WHERE id = ? AND expires_at > ?",
      [id, now]
    );

    const results = rows as MySQLRow[];

    if (results.length === 0) {
      return null;
    }

    const [row] = results;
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

    await client.execute(
      `INSERT INTO botcha_sessions (id, answer, seed, challenge_type, expires_at)
			 VALUES (?, ?, ?, ?, ?)
			 ON DUPLICATE KEY UPDATE
				 answer = VALUES(answer),
				 seed = VALUES(seed),
				 challenge_type = VALUES(challenge_type),
				 expires_at = VALUES(expires_at)`,
      [
        id,
        session.answer,
        session.seed,
        session.challengeType,
        session.expiresAt,
      ]
    );
  }

  async delete(id: string): Promise<boolean> {
    const client = await this.getClient();
    const [result] = await client.execute(
      "DELETE FROM botcha_sessions WHERE id = ?",
      [id]
    );
    return (result as MySQLResult).affectedRows > 0;
  }

  async cleanupExpired(): Promise<number> {
    const client = await this.getClient();
    const now = Date.now();
    const [result] = await client.execute(
      "DELETE FROM botcha_sessions WHERE expires_at <= ?",
      [now]
    );
    return (result as MySQLResult).affectedRows ?? 0;
  }
}
