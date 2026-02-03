import type { OwnershipConfig } from "../../types.js";
import type {
  HolderValue,
  OwnershipChallengeResult,
  Person,
  TransferVerb,
  Verb,
} from "./types.js";

import { createEntropy, getRngValue } from "../../crypto.js";
import { ALL_VERBS, DEFAULT_OBJECTS, DEFAULT_PEOPLE } from "./types.js";

const pick = <T>(arr: readonly T[], rngVal: number): T =>
  arr[Math.floor(rngVal * arr.length)];

const pickNot = <T>(arr: readonly T[], exclude: T, rngVal: number): T => {
  const filtered = arr.filter((x) => x !== exclude);
  return pick(filtered, rngVal);
};

const isTransferVerb = (verb: Verb): verb is TransferVerb =>
  verb.action === "gave" || verb.action === "stole";

const buildNarrativeHeader = (targetObject: string): string =>
  `CUSTODY CHAIN: ${targetObject.toUpperCase()}\n` +
  `Track possession of the ${targetObject} through the following sequence.\n\n`;

const buildNarrativeFooter = (
  targetObject: string,
  questionEvent: number
): string =>
  `\n\nQUESTION: Who possesses the ${targetObject} at the conclusion of event ${questionEvent}?`;

const buildNarrativeText = (
  transactions: readonly string[],
  targetObject: string,
  questionEvent: number
): string =>
  `${buildNarrativeHeader(targetObject)}${transactions.join("\n")}${buildNarrativeFooter(targetObject, questionEvent)}`;

const addDistractorNote = (transactions: string[]): void => {
  transactions.push(
    "   [Note: Weather conditions normal. No surveillance footage available.]"
  );
};

const handleUnknownHolder = (
  holder: { current: HolderValue },
  targetObject: string,
  people: readonly string[],
  rngVal: number
): string => {
  const finder = pick(people, rngVal);
  holder.current = finder;
  return `${finder} discovered the missing ${targetObject} under a desk.`;
};

const generateTransactionLine = (
  verb: Verb,
  holder: { current: HolderValue },
  targetObject: string,
  people: readonly string[],
  state: Uint8Array
): string => {
  const rngVal = getRngValue(state);

  if (holder.current === "unknown" && verb.action !== "found") {
    return handleUnknownHolder(holder, targetObject, people, rngVal);
  }

  if (isTransferVerb(verb)) {
    const source = holder.current as Person;
    const target = pickNot(people, source, rngVal);
    holder.current = target;
    return verb.text(source, targetObject, target);
  }

  if (verb.action === "found") {
    const finder = pick(people, rngVal);
    holder.current = finder;
    return verb.text(finder, targetObject);
  }

  if (verb.action === "lost") {
    const person =
      holder.current === "unknown"
        ? pick(people, rngVal)
        : (holder.current as Person);
    holder.current = "unknown";
    return verb.text(person, targetObject);
  }

  return verb.text(holder.current as string, targetObject);
};

const captureHolderAtQuestion = (
  holder: { current: HolderValue },
  people: readonly string[],
  state: Uint8Array
): Person => {
  if (holder.current === "unknown") {
    const rngVal = getRngValue(state);
    return pick(people, rngVal);
  }
  return holder.current as Person;
};

export interface GenerateOwnershipChallengeOptions extends OwnershipConfig {
  seed?: Uint8Array;
}

export type { Person, OwnershipChallengeResult };

export const generateOwnershipChallenge = (
  options: GenerateOwnershipChallengeOptions = {}
): OwnershipChallengeResult => {
  const people = options.people ?? [...DEFAULT_PEOPLE];
  const objects = options.objects ?? [...DEFAULT_OBJECTS];
  const transactionCount = options.transactionCount ?? 50;
  const questionEventMin = options.questionEventMin ?? 10;
  const questionEventMax = options.questionEventMax ?? 50;
  const enableDistractors = options.enableDistractors ?? true;

  const workingState = options.seed
    ? Uint8Array.from(options.seed)
    : createEntropy();

  const targetObject = pick(objects, getRngValue(workingState));
  const holder: { current: HolderValue } = {
    current: pick(people, getRngValue(workingState)),
  };

  const questionEvent =
    Math.floor(
      getRngValue(workingState) * (questionEventMax - questionEventMin)
    ) + questionEventMin;

  const transactions: string[] = [];
  let holderAtQuestion: Person | null = null;

  for (let i = 0; i < transactionCount; i += 1) {
    const verb = pick(ALL_VERBS, getRngValue(workingState));
    const line = generateTransactionLine(
      verb,
      holder,
      targetObject,
      people,
      workingState
    );
    transactions.push(`${i + 1}. ${line}`);

    if (enableDistractors && i % 3 === 0) {
      addDistractorNote(transactions);
    }

    if (i + 1 === questionEvent) {
      holderAtQuestion = captureHolderAtQuestion(holder, people, workingState);
    }
  }

  const text = buildNarrativeText(transactions, targetObject, questionEvent);

  return {
    answer:
      holderAtQuestion ?? captureHolderAtQuestion(holder, people, workingState),
    seed: Buffer.from(workingState).toString("hex"),
    text,
  };
};
