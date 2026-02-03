export interface Session {
  id: string;
  answer: string;
  seed: string;
  challengeType: string;
  expiresAt: number;
}

export interface ChallengeResponse {
  id: string;
  text: string;
}

export interface BotchaConfig {
  challengeType?: "ownership";
  challengeConfig?: OwnershipConfig;
  storage?: StorageAdapter;
  expirationMs?: number;
  sweeperIntervalMs?: number;
  entropySource?: () => Uint8Array;
}

export interface OwnershipConfig {
  people?: string[];
  objects?: string[];
  transactionCount?: number;
  questionEventMin?: number;
  questionEventMax?: number;
  enableDistractors?: boolean;
}

export type Person = string;
export type ChallengeObject = string;

export interface GeneratedChallenge {
  answer: Person;
  seed: string;
  text: string;
}

export interface StorageAdapter {
  get(id: string): Promise<Session | null>;
  set(id: string, session: Session): Promise<void>;
  delete(id: string): Promise<boolean>;
  cleanupExpired(): Promise<number>;
  connect?(): Promise<void>;
  disconnect?(): Promise<void>;
}
