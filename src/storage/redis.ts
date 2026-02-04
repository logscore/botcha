import type { Session } from "../types.js";

import { StorageConnectionError } from "../errors.js";

export interface RedisDriver {
  hgetall(key: string): Promise<Record<string, string>>;
  hset(key: string, data: Record<string, string>): Promise<number | void>;
  del(key: string): Promise<number>;
  expire(key: string, seconds: number): Promise<number | boolean>;
  ttl(key: string): Promise<number>;
  scan(
    cursor: string | number,
    command: "MATCH",
    pattern: string,
    command2: "COUNT",
    count: number
  ): Promise<[string, string[]]>;
  ping(): Promise<string>;
  quit(): Promise<void>;
}

export interface RedisStorageConfig {
  url?: string;
  client?: RedisDriver;
  keyPrefix?: string;
}

async function getRedisClass(): Promise<new (...args: unknown[]) => RedisDriver> {
  const redisModule = await import("ioredis");
  return redisModule.default as unknown as new (...args: unknown[]) => RedisDriver;
}

export class RedisStorage {
  private client: RedisDriver | null = null;
  private readonly keyPrefix: string;
  private readonly config: RedisStorageConfig;

  constructor(config: RedisStorageConfig) {
    this.config = config;
    this.keyPrefix = config.keyPrefix ?? "botcha:session:";
  }

  private async getClient(): Promise<RedisDriver> {
    if (this.client) {
      return this.client;
    }

    if (this.config.client) {
      this.client = this.config.client;
      return this.client;
    }

    const Redis = await getRedisClass();
    this.client = this.config.url
      ? new Redis(this.config.url)
      : new Redis();
    return this.client;
  }

  private getKey(id: string): string {
    return `${this.keyPrefix}${id}`;
  }

  async connect(): Promise<void> {
    try {
      const client = await this.getClient();
      await client.ping();
    } catch (error) {
      throw new StorageConnectionError(
        "Redis",
        error instanceof Error ? error : undefined
      );
    }
  }

  async disconnect(): Promise<void> {
    if (this.client) {
      await this.client.quit();
      this.client = null;
    }
  }

  async get(id: string): Promise<Session | null> {
    const client = await this.getClient();
    const key = this.getKey(id);
    const data = await client.hgetall(key);

    if (!data || Object.keys(data).length === 0) {
      return null;
    }

    return {
      answer: data.answer,
      challengeType: data.challengeType,
      expiresAt: Number.parseInt(data.expiresAt, 10),
      id,
      seed: data.seed,
    };
  }

  async set(id: string, session: Session): Promise<void> {
    const client = await this.getClient();
    const key = this.getKey(id);
    const ttlMs = session.expiresAt - Date.now();

    if (ttlMs <= 0) {
      return;
    }

    const ttlSeconds = Math.ceil(ttlMs / 1000);

    await client.hset(key, {
      answer: session.answer,
      challengeType: session.challengeType,
      expiresAt: session.expiresAt.toString(),
      seed: session.seed,
    });

    await client.expire(key, ttlSeconds);
  }

  async delete(id: string): Promise<boolean> {
    const client = await this.getClient();
    const key = this.getKey(id);
    const result = await client.del(key);
    return result > 0;
  }

  async cleanupExpired(): Promise<number> {
    const client = await this.getClient();
    let cursor = "0";
    let deleted = 0;

    do {
      const result = await client.scan(
        cursor,
        "MATCH",
        `${this.keyPrefix}*`,
        "COUNT",
        100
      );
      const [newCursor, keys] = result;
      cursor = newCursor;

      for (const key of keys) {
        const ttl = await client.ttl(key);
        if (ttl <= 0) {
          await client.del(key);
          deleted += 1;
        }
      }
    } while (cursor !== "0");

    return deleted;
  }
}
