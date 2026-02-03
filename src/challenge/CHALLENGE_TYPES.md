# Challenge Types Architecture

Botcha supports multiple challenge types, each designed to filter humans by presenting puzzles that are tedious for humans but straightforward for LLMs.

## Challenge Types Overview

| Type | Status | Description | Filtering Mechanism |
|------|--------|-------------|-------------------|
| **Ownership** | ✅ Implemented | Custody chain tracking | Multi-step narrative tracking |
| **Spatial** | 📋 Planned | Directional reasoning | Coordinate transformations |
| **Temporal** | 📋 Planned | Event ordering puzzles | Chronological reconstruction |
| **Code** | 📋 Planned | Code execution prediction | Language comprehension |
| **Pattern** | 📋 Planned | Sequence analysis | Multi-rule pattern recognition |
| **Math** | 📋 Planned | Multi-step calculations | Precision arithmetic |

## Folder Structure

```
botcha/src/challenge/
├── ownership/           # ✅ Implemented
│   ├── index.ts
│   ├── types.ts
│   ├── generator.ts
│   └── README.md
├── spatial/            # 📋 Planned
│   ├── index.ts
│   ├── types.ts
│   ├── generator.ts
│   └── README.md
├── temporal/           # 📋 Planned
│   ├── index.ts
│   ├── types.ts
│   ├── generator.ts
│   └── README.md
├── code/               # 📋 Planned
│   ├── index.ts
│   ├── types.ts
│   ├── generator.ts
│   └── README.md
├── pattern/            # 📋 Planned
│   ├── index.ts
│   ├── types.ts
│   ├── generator.ts
│   └── README.md
├── math/               # 📋 Planned
│   ├── index.ts
│   ├── types.ts
│   ├── generator.ts
│   └── README.md
└── index.ts           # Unified exports
```

## Usage

### Current (Ownership Only)

```typescript
import { createBotcha } from 'botcha';

const botcha = createBotcha();
const { id, text } = await botcha.challenge.create();
const isBot = await botcha.challenge.verify(id, 'Morgan');
```

### Future (Multiple Types)

```typescript
import { createBotcha } from 'botcha';

const botcha = createBotcha({
  challengeConfig: {
    challengeType: 'ownership', // or 'spatial', 'temporal', etc.
    ownershipConfig: { /* options */ },
    spatialConfig: { /* options */ },
    temporalConfig: { /* options */ },
    codeConfig: { /* options */ },
    patternConfig: { /* options */ },
    mathConfig: { /* options */ },
  },
});

const { id, text } = await botcha.challenge.create();
const isBot = await botcha.challenge.verify(id, 'answer');
```

## Challenge Type Details

### Ownership (Implemented)

**Purpose:** Track possession of objects through a series of custody transfers.

**Example:**
```
CUSTODY CHAIN: SILVER LOCKET
1. Morgan left the silver locket in a secure container.
2. Quinn discovered the missing silver locket under a desk.
...

QUESTION: Who possesses the silver locket at event 23?
```

**Filtering:** Requires tracking 50+ events with distractors.

### Spatial (Planned)

**Purpose:** Track entity positions through directional movements.

**Example:**
```
Alice moved NORTH 3 spaces.
Bob moved EAST 2 spaces from Alice's NEW position.
...

QUESTION: Where is Bob relative to Alice?
```

**Filtering:** Requires maintaining coordinate state across entities.

### Temporal (Planned)

**Purpose:** Reconstruct event chronology from scattered information.

**Example:**
```
- Meeting started at 2:00 PM
- Call was 30 minutes after meeting ended
- Email sent at 4:30 PM was read before package arrived

QUESTION: At what time was the email read?
```

**Filtering:** Requires temporal reasoning across multiple references.

### Code (Planned)

**Purpose:** Predict code execution output.

**Example:**
```javascript
const result = [1, 2, 3, 4, 5]
  .filter(n => n > 2)
  .map(n => n * 2)
  .reduce((a, b) => a + b);

QUESTION: What is the value of result?
```

**Filtering:** Requires code comprehension and execution tracing.

### Pattern (Planned)

**Purpose:** Identify patterns in sequences.

**Example:**
```
SEQUENCE: 2, 7, 24, 77, 242, ?
RULE: (previous × 3) + (index × 2) - 1

QUESTION: What is the next number?
```

**Filtering:** Requires identifying multi-rule transformations.

### Math (Planned)

**Purpose:** Multi-step mathematical calculations.

**Example:**
```
Shipment increases 12% weekly, reduced by 20 units before storage.
5% of arriving units are discarded.

QUESTION: Units stored after Week 3?
```

**Filtering:** Requires precision across multiple operations.

## Adding a New Challenge Type

1. Create folder: `src/challenge/<type>/`
2. Create files:
   - `types.ts` - TypeScript interfaces
   - `generator.ts` - Challenge generation logic
   - `index.ts` - Exports
3. Add README.md with documentation
4. Update `src/challenge/index.ts` with exports
5. Update `src/types.ts` with config types
6. Update `src/botcha.ts` to support the new type

## Configuration Types

```typescript
interface BotchaConfig {
  challengeType?: 'ownership' | 'spatial' | 'temporal' | 'code' | 'pattern' | 'math';
  
  // Ownership
  ownershipConfig?: {
    people?: string[];
    objects?: string[];
    transactionCount?: number;
    questionEventMin?: number;
    questionEventMax?: number;
    enableDistractors?: boolean;
  };
  
  // Spatial
  spatialConfig?: {
    entityCount?: number;
    movementCount?: number;
    gridSize?: number;
    includeRelative?: boolean;
  };
  
  // Temporal
  temporalConfig?: {
    eventCount?: number;
    timeMath?: boolean;
    difficulty?: 'easy' | 'medium' | 'hard';
  };
  
  // Code
  codeConfig?: {
    language?: 'python' | 'javascript' | 'typescript';
    difficulty?: 'easy' | 'medium' | 'hard';
  };
  
  // Pattern
  patternConfig?: {
    type?: 'arithmetic' | 'geometric' | 'hybrid' | 'alphanumeric';
    termCount?: number;
    difficulty?: 'easy' | 'medium' | 'hard';
  };
  
  // Math
  mathConfig?: {
    operation?: 'algebra' | 'percentage' | 'geometry' | 'probability';
    showWork?: boolean;
    difficulty?: 'easy' | 'medium' | 'hard';
  };
  
  // Common
  storage?: StorageAdapter;
  expirationMs?: number;
  sweeperIntervalMs?: number;
}
```

## Roadmap Priority

1. **Spatial** - High value, similar complexity to ownership
2. **Temporal** - Medium value, similar complexity
3. **Code** - High value for technical applications
4. **Pattern** - Medium value, template-based generation
5. **Math** - Lower priority, common patterns already exist

## Contributing

See [CONTRIBUTING.md](../../../../docs/CONTRIBUTING.md) for guidelines on implementing new challenge types.
