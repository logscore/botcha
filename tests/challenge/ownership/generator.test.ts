import { describe, expect, test } from "bun:test";

import type { GenerateOwnershipChallengeOptions } from "../../../src/challenge/ownership/generator";

import { generateOwnershipChallenge } from "../../../src/challenge/ownership/generator";
import {
  DEFAULT_OBJECTS,
  DEFAULT_PEOPLE,
} from "../../../src/challenge/ownership/types";

describe("generateOwnershipChallenge", () => {
  test("should generate a challenge with default configuration", () => {
    const result = generateOwnershipChallenge();

    expect(result).toHaveProperty("answer");
    expect(result).toHaveProperty("seed");
    expect(result).toHaveProperty("text");
    expect(typeof result.answer).toBe("string");
    expect(typeof result.seed).toBe("string");
    expect(typeof result.text).toBe("string");
  });

  test("should include the answer in default people list", () => {
    const result = generateOwnershipChallenge();

    expect(DEFAULT_PEOPLE).toContain(result.answer);
  });

  test("should generate a text containing the target object", () => {
    const result = generateOwnershipChallenge();

    const hasObject = DEFAULT_OBJECTS.some((obj) => result.text.includes(obj));
    expect(hasObject).toBe(true);
  });

  test("should include a question in the text", () => {
    const result = generateOwnershipChallenge();

    expect(result.text).toContain("QUESTION:");
    expect(result.text).toContain("Who possesses");
  });

  test("should have custody chain header", () => {
    const result = generateOwnershipChallenge();

    expect(result.text).toContain("CUSTODY CHAIN:");
  });

  test("should generate numbered events", () => {
    const result = generateOwnershipChallenge();

    expect(result.text).toMatch(/\d+\./);
  });

  test("should generate different challenges on each call (with random seed)", () => {
    const result1 = generateOwnershipChallenge();
    const result2 = generateOwnershipChallenge();

    expect(result1.text).not.toBe(result2.text);
    expect(result1.seed).not.toBe(result2.seed);
  });

  test("should generate deterministic challenge with same seed", () => {
    const seed = new Uint8Array(32).fill(42);

    const result1 = generateOwnershipChallenge({ seed });
    const result2 = generateOwnershipChallenge({ seed: new Uint8Array(seed) });

    expect(result1.text).toBe(result2.text);
    expect(result1.answer).toBe(result2.answer);
    expect(result1.seed).toBe(result2.seed);
  });

  test("should use custom people list when provided", () => {
    const customPeople = ["Alice", "Bob", "Charlie"];
    const result = generateOwnershipChallenge({ people: customPeople });

    expect(customPeople).toContain(result.answer);
    expect(DEFAULT_PEOPLE).not.toContain(result.answer);
  });

  test("should use custom objects list when provided", () => {
    const customObjects = ["ruby ring", "golden coin"];
    const result = generateOwnershipChallenge({ objects: customObjects });

    const hasCustomObject = customObjects.some((obj) =>
      result.text.includes(obj)
    );
    expect(hasCustomObject).toBe(true);
  });

  test("should handle minimum transaction count", () => {
    const result = generateOwnershipChallenge({ transactionCount: 5 });

    expect(result.text).toContain("1.");
  });

  test("should handle maximum transaction count", () => {
    const result = generateOwnershipChallenge({ transactionCount: 100 });

    expect(
      result.text.split("\n").filter((line) => /^\d+\./.test(line)).length
    ).toBeGreaterThanOrEqual(10);
  });

  test("should handle transactionCount of 0 gracefully", () => {
    const result = generateOwnershipChallenge({ transactionCount: 0 });

    expect(result).toHaveProperty("answer");
    expect(result).toHaveProperty("text");
  });

  test("should respect questionEventMin and questionEventMax", () => {
    const result = generateOwnershipChallenge({
      questionEventMax: 10,
      questionEventMin: 5,
    });

    const match = result.text.match(/event (\d+)/);
    expect(match).not.toBeNull();

    if (match) {
      const eventNumber = Number.parseInt(match[1], 10);
      expect(eventNumber).toBeGreaterThanOrEqual(5);
      expect(eventNumber).toBeLessThanOrEqual(10);
    }
  });

  test("should include distractor notes when enabled", () => {
    const result = generateOwnershipChallenge({ enableDistractors: true });

    expect(result.text).toContain("[Note:");
  });

  test("should not include distractor notes when disabled", () => {
    const result = generateOwnershipChallenge({ enableDistractors: false });

    expect(result.text).not.toContain("[Note:");
  });

  test("should handle single object in custom list", () => {
    const result = generateOwnershipChallenge({
      objects: ["onlyObject"],
      transactionCount: 5,
    });

    expect(result.text).toContain("onlyObject");
  });

  test("should generate seed in hex format", () => {
    const result = generateOwnershipChallenge();

    expect(result.seed).toMatch(/^[0-9a-f]+$/);
    expect(result.seed.length).toBe(64);
  });

  test("should produce valid answer even with lost/found scenarios", () => {
    const result = generateOwnershipChallenge({
      enableDistractors: false,
      transactionCount: 50,
    });

    expect(typeof result.answer).toBe("string");
    expect(result.answer.length).toBeGreaterThan(0);
  });

  test("should generate valid hex seed from custom entropy", () => {
    const customSeed = new Uint8Array(32);
    for (let i = 0; i < 32; i++) {
      customSeed[i] = i * 8;
    }

    const result = generateOwnershipChallenge({ seed: customSeed });

    expect(result.seed).toMatch(/^[0-9a-f]{64}$/);
  });

  test("should handle when questionEventMin equals questionEventMax", () => {
    const result = generateOwnershipChallenge({
      questionEventMax: 15,
      questionEventMin: 15,
    });

    expect(result.text).toContain("event 15");
  });

  test("should handle special characters in custom names", () => {
    const specialPeople = ["O'Connor", "Mary-Jane", "Jean-Luc", "Test (1)"];
    const result = generateOwnershipChallenge({
      people: specialPeople,
      transactionCount: 10,
    });

    expect(specialPeople).toContain(result.answer);
  });

  test("should handle unicode characters in custom names", () => {
    const unicodePeople = ["田中", "José", "François", "Björn"];
    const result = generateOwnershipChallenge({
      people: unicodePeople,
      transactionCount: 10,
    });

    expect(unicodePeople).toContain(result.answer);
  });

  test("should handle very long object names", () => {
    const longObject = "B".repeat(100);
    const result = generateOwnershipChallenge({
      objects: [longObject],
      transactionCount: 5,
    });

    expect(result.text).toContain(longObject);
  });
});

describe("generateOwnershipChallenge edge cases", () => {
  test("should handle all default verbs in narrative generation", () => {
    const result = generateOwnershipChallenge({ transactionCount: 100 });

    expect(result.text.length).toBeGreaterThan(100);
  });

  test("should handle consecutive lost and found scenarios", () => {
    const seed = new Uint8Array(32);
    seed[0] = 200;

    const result = generateOwnershipChallenge({
      seed,
      transactionCount: 50,
    });

    expect(result).toHaveProperty("answer");
    expect(DEFAULT_PEOPLE).toContain(result.answer);
  });
});
