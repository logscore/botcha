import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

export const getRngValue = (state: Uint8Array): number => {
  const newState = createHash("sha256").update(state).digest();
  state.set(newState, 0);
  return newState.readUInt32BE(0) / 4_294_967_295;
};

export const createEntropy = (): Uint8Array => randomBytes(32);

export const timingSafeCompare = (
  expected: string,
  provided: string
): boolean => {
  const expectedBuffer = Buffer.from(expected.toLowerCase());
  const providedBuffer = Buffer.from(provided.trim().toLowerCase());

  if (expectedBuffer.length !== providedBuffer.length) {
    return false;
  }

  return timingSafeEqual(expectedBuffer, providedBuffer);
};
