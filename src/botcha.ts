import { nanoid } from "nanoid";

import type {
  BotchaConfig,
  ChallengeResponse,
  Session,
  StorageAdapter,
} from "./types.js";

import { generateOwnershipChallenge } from "./challenge/ownership/generator.js";
import { timingSafeCompare } from "./crypto.js";
import {
  ChallengeExpiredError,
  ChallengeNotFoundError,
  ConfigurationError,
  InvalidAnswerError,
} from "./errors.js";
import { MemoryStorage } from "./storage/memory.js";

const DEFAULT_EXPIRATION_MS = 10_000;

/**
 * Challenge API for creating and verifying challenges
 */
export interface BotchaChallengeAPI {
  create: () => Promise<ChallengeResponse>;
  verify: (id: string, answer: string) => Promise<boolean>;
  delete: (id: string) => Promise<boolean>;
  get: (id: string) => Promise<Session | null>;
}

/**
 * Main Botcha API interface
 */
export interface BotchaAPI {
  challenge: BotchaChallengeAPI;
  cleanup: () => Promise<number>;
  stopSweeper: () => void;
}

/**
 * Creates a Botcha instance with a functional API
 *
 * @example
 * ```typescript
 * import { createBotcha, RedisStorage } from 'botcha';
 *
 * const botcha = createBotcha({ storage: new RedisStorage() });
 *
 * // Create a challenge
 * const { id, text } = await botcha.challenge.create();
 *
 * // Verify an answer
 * const isHuman = await botcha.challenge.verify(id, answer);
 *
 * // Cleanup expired challenges
 * await botcha.cleanup();
 * ```
 */
export function createBotcha(config: BotchaConfig = {}): BotchaAPI {
  const storage: StorageAdapter = config.storage ?? new MemoryStorage();
  const challengeConfig = config.challengeConfig;
  const expirationMs = config.expirationMs ?? DEFAULT_EXPIRATION_MS;

  if (expirationMs < 1000) {
    throw new ConfigurationError(
      "Expiration must be at least 1000ms (1 second)"
    );
  }

  let sweeperInterval: ReturnType<typeof setInterval> | null = null;

  const startSweeper = (intervalMs: number): void => {
    if (sweeperInterval) {
      clearInterval(sweeperInterval);
    }

    sweeperInterval = setInterval(async () => {
      try {
        await storage.cleanupExpired();
      } catch {
        // Silently fail - lazy cleanup will handle it on next access
      }
    }, intervalMs);

    sweeperInterval.unref?.();
  };

  if (config.sweeperIntervalMs) {
    startSweeper(config.sweeperIntervalMs);
  }

  const createChallenge = async (): Promise<ChallengeResponse> => {
    const { text, answer, seed } = generateOwnershipChallenge(challengeConfig);

    const id = nanoid();
    const expiresAt = Date.now() + expirationMs;

    const session: Session = {
      answer,
      challengeType: "ownership",
      expiresAt,
      id,
      seed,
    };

    await storage.set(id, session);

    return { id, text };
  };

  const verifyChallenge = async (
    id: string,
    answer: string
  ): Promise<boolean> => {
    const session = await storage.get(id);

    if (!session) {
      throw new ChallengeNotFoundError(id);
    }

    if (Date.now() > session.expiresAt) {
      await storage.delete(id);
      throw new ChallengeExpiredError();
    }

    const isValid = timingSafeCompare(session.answer, answer);

    if (isValid) {
      await storage.delete(id);
      return true;
    }

    throw new InvalidAnswerError();
  };

  const getSession = async (id: string): Promise<Session | null> => {
    const session = await storage.get(id);

    if (!session) {
      return null;
    }

    if (Date.now() > session.expiresAt) {
      await storage.delete(id);
      return null;
    }

    return session;
  };

  const deleteChallenge = (id: string): Promise<boolean> => {
    return storage.delete(id);
  };

  const cleanupExpired = (): Promise<number> => {
    return storage.cleanupExpired();
  };

  const stopSweeperFn = (): void => {
    if (sweeperInterval) {
      clearInterval(sweeperInterval);
      sweeperInterval = null;
    }
  };

  return {
    challenge: {
      create: createChallenge,
      delete: deleteChallenge,
      get: getSession,
      verify: verifyChallenge,
    },
    cleanup: cleanupExpired,
    stopSweeper: stopSweeperFn,
  };
}
