# Mathematical Puzzles

A challenge type that tests mathematical reasoning through multi-step calculations.

## Concept

Present a mathematical word problem requiring multiple operations and intermediate calculations. The complexity lies in maintaining accuracy through several steps.

### Example Challenge

```
PROBLEM:
A warehouse receives shipments according to this schedule:
- Week 1: 150 units
- Each week, shipments increase by 12% over the previous week
- Shipments are reduced by 20 units before storage
- 5% of arriving units are damaged and discarded

QUESTIONS (Only one sent per challenge):
1. How many units are stored after Week 3?
2. What is the total stored across all weeks?

SHOW YOUR WORK (Not sent for verification):
Week 1: 150 × 1.12 = 168 → 168 - 20 = 148 → 148 × 0.95 = 140.6
Week 2: 140.6 × 1.12 = 157.47 → 157.47 - 20 = 137.47 → 137.47 × 0.95 = 130.6
Week 3: 130.6 × 1.12 = 146.27 → 146.27 - 20 = 126.27 → 126.27 × 0.95 = 119.96

ANSWER: 120
```

### Example Challenge 2

```
EQUATION: 2x + 15 = 47 - 3x

Solve for x, then calculate (x² + 10) ÷ 7

SOLUTION:
2x + 3x = 47 - 15
5x = 32
x = 6.4
(x² + 10) ÷ 7 = (40.96 + 10) ÷ 7 = 7.28

ANSWER: 7.28
```

### Why This Filters Humans

- Multiple calculation steps accumulate rounding errors
- Order of operations must be maintained
- Percentage calculations with chain effects
- Humans make arithmetic errors; LLMs compute accurately
- Scripting is difficult, and requires a lot of work

## Implementation Details

### Types (`types.ts`)

```typescript
export type MathOperation = 
  | 'algebra' 
  | 'percentage' 
  | 'sequence' 
  | 'geometry'
  | 'probability';

export interface MathChallengeResult {
  answer: string;  // The final answer
  text: string;
  seed: string;
  steps?: string[];  // Optional work breakdown
}
```

### Generator Logic

1. **Problem Template Selection**: Choose from:
   - Algebraic equations (solve for x)
   - Percentage chains (successive increases/decreases)
   - Geometric calculations (area, volume)
   - Probability scenarios
   - Financial math (compound interest, etc.)
2. **Parameter Injection**: Insert random but solvable values
3. **Work Breakdown**: Generate intermediate steps for verification
4. **Answer Generation**: Calculate final result with precision handling

### Difficulty Levels

| Level | Operations | Steps | Precision |
|-------|-----------|-------|-----------|
| Easy | 2-3 | 3-4 | Integer answers |
| Medium | 4-5 | 5-6 | 2 decimal places |
| Hard | 6+ | 7+ | 4 decimal places |

## Usage

```typescript
import { createBotcha } from 'botcha';

const botcha = createBotcha({
  challengeConfig: {
    challengeType: 'math',
    mathConfig: {
      operation: 'percentage',
      difficulty: 'medium',
      showWork: true,
    },
  },
});
```

## Problem Templates

### Compound Interest

```
INVESTMENT: $10,000 invested at 7% annual interest
WITHDRAWALS: $500 withdrawn each year
TAX: 25% tax on gains only

How much remains after 5 years?
```

### Probability

```
BOXES: 3 red, 5 blue, 2 green balls
DRAW: 4 balls drawn without replacement
QUESTION: What is the probability of exactly 2 red balls?

ANSWER: C(3,2) × C(7,2) / C(10,4)
```

### Geometry

```
RECTANGLE: length = 2x + 5, width = x - 3
AREA: 72 square units
QUESTIONS:
1. Find x
2. Calculate the perimeter
```

## Roadmap

- [ ] Word problem generation
- [ ] Statistical calculations
- [ ] Financial math templates
- [ ] Matrix operations
- [ ] Cryptarithmetic puzzles (SEND + MORE = MONEY)
