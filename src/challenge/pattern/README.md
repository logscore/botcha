# Pattern Recognition Puzzles

A challenge type that tests pattern identification through sequence analysis.

## Concept

Present a sequence or pattern with irregular transformations and ask for the missing element or next item. LLMs can identify abstract patterns; humans struggle with complex multi-rule patterns.

### Example Challenge

```
SEQUENCE: 2, 7, 24, 77, 242, ?

Each number is transformed by: (previous × 3) + (index × 2)

RULE BREAKDOWN:
2 → (2 × 3) + (1 × 2) = 8 → 8 - 1 = 7
7 → (7 × 3) + (2 × 2) = 25 → 25 - 1 = 24
24 → (24 × 3) + (3 × 2) = 78 → 78 - 1 = 77
77 → (77 × 3) + (4 × 2) = 239 → 239 + 3 = 242

QUESTION: What is the next number?
ANSWER: (242 × 3) + (5 × 2) = 736
```

### Example Challenge 2

```
PATTERN: A1, C4, F9, I16, ?

RULES:
- Letters: A→C→F→I→? (skip 1, 2, 3 letters)
- Numbers: 1→4→9→16→? (perfect squares)

NEXT: L25
```

### Why This Filters Humans

- Requires identifying multiple concurrent rules
- Pattern involves both symbolic and numeric transformations
- Human memory limits make multi-rule tracking difficult
- LLMs systematically test hypotheses

## Implementation Details

### Types (`types.ts`)

```typescript
export type PatternType = 
  | 'arithmetic' 
  | 'geometric' 
  | 'fibonacci' 
  | 'hybrid' 
  | 'alphanumeric';

export interface PatternChallengeResult {
  answer: string;
  text: string;
  seed: string;
  pattern: string;  // The rule description
}
```

### Generator Logic

1. **Pattern Type Selection**: Choose from available patterns
2. **Rule Composition**: Combine 2-3 rules:
   - Base: arithmetic (+n), geometric (×n), fibonacci
   - Transforms: square, cube, prime, modular
   - Hybrid: alternate between operations
3. **Sequence Generation**: Generate 4-6 terms
4. **Question Generation**: Ask for next term, missing term, or pattern

### Difficulty Levels

| Level | Rules | Complexity | Example |
|-------|-------|------------|---------|
| Easy | 1 rule | Single operation | 2, 4, 8, 16, ? |
| Medium | 2 rules | Alternating | 1, 2, 4, 8, 16, ? |
| Hard | 3+ rules | Nested | Complex hybrid |

## Usage

```typescript
import { createBotcha } from 'botcha';

const botcha = createBotcha({
  challengeConfig: {
    challengeType: 'pattern',
    patternConfig: {
      type: 'hybrid',
      difficulty: 'medium',
      termCount: 6,
    },
  },
});
```

## Pattern Examples

### Fibonacci Variants

```
SEQUENCE: 1, 1, 2, 4, 7, 13, ?

RULE: F(n) = F(n-1) + F(n-3)

ANSWER: 24
```

### Alphanumeric

```
SEQUENCE: 3Z, 6Y, 12X, 24W, ?

RULE: Numbers double, letters go backward

ANSWER: 48V
```

### Modular

```
SEQUENCE: 5, 11, 19, 29, 41, ?

RULE: n² + n + 3

ANSWER: 55
```

## Roadmap

- [ ] Visual pattern support
- [ ] 2D grid patterns
- [ ] Music note patterns
- [ ] Color sequence patterns
