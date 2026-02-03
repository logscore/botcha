export { createBotcha } from "./botcha.js";
export type { BotchaAPI, BotchaChallengeAPI } from "./botcha.js";
export type {
  BotchaConfig,
  ChallengeResponse,
  OwnershipConfig,
  Session,
  StorageAdapter,
  Person,
  ChallengeObject,
} from "./types.js";
export {
  BotchaError,
  ChallengeNotFoundError,
  ChallengeExpiredError,
  InvalidAnswerError,
  StorageConnectionError,
  ConfigurationError,
} from "./errors.js";

// Advanced API for custom flows
export { generateOwnershipChallenge } from "./challenge/ownership/generator.js";
export type {
  OwnershipChallengeResult,
  Person as OwnershipPerson,
} from "./challenge/ownership/generator.js";

// Storage adapters
export {
  MemoryStorage,
  RedisStorage,
  PostgresStorage,
  SQLiteStorage,
  MySQLStorage,
} from "./storage/index.js";
export type {
  RedisStorageConfig,
  PostgresStorageConfig,
  SQLiteStorageConfig,
  MySQLStorageConfig,
  PostgresDriver,
  SQLiteDriver,
  MySQLDriver,
  RedisDriver,
} from "./storage/index.js";
