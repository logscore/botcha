import type { Session } from "../types.js";

export interface StorageAdapter {
  get(id: string): Promise<Session | null>;
  set(id: string, session: Session): Promise<void>;
  delete(id: string): Promise<boolean>;
  cleanupExpired(): Promise<number>;
  connect?(): Promise<void>;
  disconnect?(): Promise<void>;
}
