# Spatial Puzzles

A challenge type that tests spatial reasoning through directional relationships.

## Concept

Present a series of spatial relationships between entities, then ask a question about their final positions. The puzzles are designed to be tedious for humans to mentally track but straightforward for LLMs to parse and reason through.

### Example Challenge

```
ENTITIES: Alice, Bob, Carol, Dave, Eve

MOVEMENT SEQUENCE:
1. Alice moved NORTH 3 spaces.
2. Bob moved EAST 2 spaces from Alice's NEW position.
3. Carol moved WEST 4 spaces from Alice's ORIGINAL position.
4. Dave moved SOUTH 1 space from Bob's position.
5. Eve moved NORTH 2 spaces from Carol's NEW position.

QUESTION: Where is Eve relative to Alice's current position?
OPTIONS: (A) North 5 (B) South 3 (C) East 2 (D) West 1 (E) Same position
```

### Why This Filters Humans

- Requires tracking multiple entities simultaneously
- Nested references ("from Bob's position") add complexity
- Humans make errors in mental spatial transformations
- LLMs can systematically parse and compute coordinates

## Implementation Details

### Types (`types.ts`)

```typescript
export type Direction = 'NORTH' | 'SOUTH' | 'EAST' | 'WEST';

export interface Entity {
  id: string;
  name: string;
}

export interface Movement {
  entityId: string;
  direction: Direction;
  distance: number;
  reference?: string;  // "from Bob's position" etc.
}

export interface SpatialChallengeResult {
  answer: string;  // Direction + distance
  text: string;
  seed: string;
  entityPositions: Map<string, { x: number; y: number }>;
}
```

### Generator Logic

1. **Entity Selection**: 4-6 named entities
2. **Coordinate System**: 2D grid with (x, y) where:
   - NORTH = +y
   - SOUTH = -y
   - EAST = +x
   - WEST = -x
3. **Movement Chain**: Generate 8-15 movements with:
   - Mix of absolute (NORTH 3) and relative (EAST 2 from Alice) movements
4. **Question Generation**:
   - Final position of a specific entity
   - Relative position between two entities
   - Distance between entities

### Difficulty Levels

| Level | Entities | Movements | Relative References |
|-------|----------|-----------|---------------------|
| Easy | 3 | 5 | 0% |
| Medium | 4 | 10 | 50% |
| Hard | 6 | 15 | 100% |

## Usage

```typescript
import { createBotcha } from 'botcha';
import { SpatialStorage } from 'botcha/challenge/spatial';

const botcha = createBotcha({
  challengeConfig: {
    challengeType: 'spatial',
    spatialConfig: {
      entityCount: 5,
      movementCount: 10,
      difficulty: 'medium',
    },
  },
});

const { id, text } = await botcha.challenge.create();
// Display text to user/LLM
const isBot = await botcha.challenge.verify(id, 'NORTH 2');
```

## Roadmap

- [ ] Grid visualization for human-readable output
- [ ] 3D spatial support (up/down)
- [ ] Obstacle-based navigation
- [ ] Multiple coordinate reference frames
