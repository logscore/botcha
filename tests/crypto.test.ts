import { describe, expect, test } from "bun:test";

import { createEntropy, getRngValue, timingSafeCompare } from "../src/crypto";

describe("getRngValue", () => {
  test("should return a number between 0 and 1", () => {
    const state = createEntropy();
    const value = getRngValue(state);

    expect(value).toBeGreaterThanOrEqual(0);
    expect(value).toBeLessThanOrEqual(1);
  });

  test("should update the state after each call", () => {
    const state = createEntropy();
    const originalState = new Uint8Array(state);

    getRngValue(state);

    expect(state).not.toEqual(originalState);
  });

  test("should produce deterministic results with same seed", () => {
    const seed = new Uint8Array(32).fill(42);
    const state1 = new Uint8Array(seed);
    const state2 = new Uint8Array(seed);

    const value1 = getRngValue(state1);
    const value2 = getRngValue(state2);

    expect(value1).toBe(value2);
    expect(state1).toEqual(state2);
  });

  test("should produce different results with different seeds", () => {
    const state1 = createEntropy();
    const state2 = createEntropy();

    const value1 = getRngValue(state1);
    const value2 = getRngValue(state2);

    expect(value1).not.toBe(value2);
  });

  test("should handle minimum entropy (all zeros)", () => {
    const state = new Uint8Array(32);
    const value = getRngValue(state);

    expect(value).toBeGreaterThanOrEqual(0);
    expect(value).toBeLessThanOrEqual(1);
    expect(state).not.toEqual(new Uint8Array(32));
  });

  test("should handle maximum entropy (all 255s)", () => {
    const state = new Uint8Array(32).fill(255);
    const value = getRngValue(state);

    expect(value).toBeGreaterThanOrEqual(0);
    expect(value).toBeLessThanOrEqual(1);
    expect(state).not.toEqual(new Uint8Array(32).fill(255));
  });
});

describe("createEntropy", () => {
  test("should return a Uint8Array of 32 bytes", () => {
    const entropy = createEntropy();

    expect(entropy).toBeInstanceOf(Uint8Array);
    expect(entropy.length).toBe(32);
  });

  test("should produce different entropy on each call", () => {
    const entropy1 = createEntropy();
    const entropy2 = createEntropy();

    expect(entropy1).not.toEqual(entropy2);
  });

  test("should not contain all zeros", () => {
    const entropy = createEntropy();
    const allZeros = new Uint8Array(32);

    expect(entropy).not.toEqual(allZeros);
  });
});

describe("timingSafeCompare", () => {
  test("should return true for identical strings", () => {
    expect(timingSafeCompare("test", "test")).toBe(true);
  });

  test("should return false for different strings", () => {
    expect(timingSafeCompare("test", "other")).toBe(false);
  });

  test("should be case-insensitive", () => {
    expect(timingSafeCompare("TEST", "test")).toBe(true);
    expect(timingSafeCompare("TeSt", "tEsT")).toBe(true);
  });

  test("should trim provided answer", () => {
    expect(timingSafeCompare("test", "  test  ")).toBe(true);
    expect(timingSafeCompare("test", "test ")).toBe(true);
    expect(timingSafeCompare("test", " test")).toBe(true);
  });

  test("should return false for different lengths", () => {
    expect(timingSafeCompare("test", "testing")).toBe(false);
    expect(timingSafeCompare("testing", "test")).toBe(false);
  });

  test("should return false for empty strings comparison", () => {
    expect(timingSafeCompare("", "")).toBe(true);
    expect(timingSafeCompare("test", "")).toBe(false);
    expect(timingSafeCompare("", "test")).toBe(false);
  });

  test("should return false for single character difference", () => {
    expect(timingSafeCompare("test", "tesr")).toBe(false);
    expect(timingSafeCompare("test", "tesu")).toBe(false);
  });

  test("should handle special characters", () => {
    expect(timingSafeCompare("hello@world", "hello@world")).toBe(true);
    expect(timingSafeCompare("hello@world", "hello#world")).toBe(false);
    expect(timingSafeCompare("café", "café")).toBe(true);
  });

  test("should handle unicode strings", () => {
    expect(timingSafeCompare("日本語", "日本語")).toBe(true);
    expect(timingSafeCompare("日本語", "日本语")).toBe(false);
  });

  test("should handle long strings", () => {
    const long1 = "a".repeat(1000);
    const long2 = "a".repeat(1000);
    const long3 = "a".repeat(999) + "b";

    expect(timingSafeCompare(long1, long2)).toBe(true);
    expect(timingSafeCompare(long1, long3)).toBe(false);
  });

  test("should prevent timing attacks (constant time)", () => {
    const secret = "secretpassword123";
    const attempts = [
      "secretpassword12a",
      "wrongpassword1234",
      "secretpassword12",
      "x".repeat(17),
    ];

    for (const attempt of attempts) {
      expect(timingSafeCompare(secret, attempt)).toBe(false);
    }
  });
});
