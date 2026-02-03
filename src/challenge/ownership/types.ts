export type Person = string;

export type HolderValue = Person | "unknown";

export interface OwnershipChallengeResult {
  answer: Person;
  seed: string;
  text: string;
}

export interface TransferVerb {
  action: "gave" | "stole";
  text: (source: string, object: string, target: string) => string;
}

export interface SingleVerb {
  action: "placed" | "lost" | "found";
  text: (person: string, object: string) => string;
}

export type Verb = TransferVerb | SingleVerb;

export const DEFAULT_PEOPLE: readonly string[] = [
  "Morgan",
  "Riley",
  "Casey",
  "Quinn",
  "Avery",
  "Jordan",
  "Taylor",
  "Alex",
  "Jackson",
  "Evan",
  "Isaac",
  "Mason",
  "Luke",
  "Owen",
  "Carter",
  "Jayden",
  "Liam",
  "Noah",
  "William",
  "James",
  "Ethan",
  "Michael",
  "Daniel",
  "Anthony",
  "Elijah",
  "Christopher",
  "Andrew",
  "Joshua",
  "Wyatt",
  "Asher",
  "Hudson",
  "Ezra",
  "Levi",
  "Gavin",
  "Isaiah",
  "Mateo",
];

export const DEFAULT_OBJECTS: readonly string[] = [
  "silver locket",
  "encrypted drive",
  "amber key",
  "iron codex",
  "golden bracelet",
  "diamond necklace",
  "platinum ring",
  "emerald pendant",
  "ruby pendant",
];

export const TRANSFER_VERBS: readonly TransferVerb[] = [
  {
    action: "gave",
    text: (s, o, t) => `${s} handed the ${o} to ${t} in the warehouse.`,
  },
  {
    action: "gave",
    text: (s, _o, t) =>
      `According to logs, ${s} transferred possession to ${t}.`,
  },
  {
    action: "stole",
    text: (s, _object, t) =>
      `${t} took the ${_object} while ${s} was distracted.`,
  },
];

export const SINGLE_VERBS: readonly SingleVerb[] = [
  {
    action: "placed",
    text: (s, o) => `${s} left the ${o} in a secure container.`,
  },
  {
    action: "lost",
    text: (s, o) => `${s} reported the ${o} missing from their possession.`,
  },
  {
    action: "found",
    text: (s, o) => `${s} discovered the missing ${o} under a desk.`,
  },
];

export const ALL_VERBS: readonly Verb[] = [...TRANSFER_VERBS, ...SINGLE_VERBS];
