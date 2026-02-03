import type { Session, StorageAdapter } from "../types.js";

export class MemoryStorage implements StorageAdapter {
  private readonly store = new Map<string, Session>();

  get(id: string): Promise<Session | null> {
    return Promise.resolve(this.store.get(id) ?? null);
  }

  set(id: string, session: Session): Promise<void> {
    this.store.set(id, session);
    return Promise.resolve();
  }

  delete(id: string): Promise<boolean> {
    return Promise.resolve(this.store.delete(id));
  }

  cleanupExpired(): Promise<number> {
    const now = Date.now();
    let deleted = 0;

    for (const [id, session] of this.store.entries()) {
      if (now > session.expiresAt) {
        this.store.delete(id);
        deleted += 1;
      }
    }

    return Promise.resolve(deleted);
  }
}
