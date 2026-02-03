# Temporal Logic Puzzles

A challenge type that tests temporal reasoning through event ordering and time-based relationships.

## Concept

Present a series of events with timestamps and temporal relationships, then ask questions about the chronological order or time gaps between events. Designed to be tedious for humans but straightforward for systematic parsing.

### Example Challenge

```
EVENTS IN NO PARTICULAR ORDER:
- The package arrived 3 hours after the meeting.
- The meeting started at 2:00 PM.
- The call was scheduled for 30 minutes after the meeting ended.
- Email sent at 4:30 PM was read before the package arrived.
- The package required a signature collected by the courier at 5:15 PM.

TIMELINE (Not sent in the challenge):
1. Meeting started at 14:00
2. Meeting ended 90 minutes after it started
3. Call was scheduled 30 minutes after meeting ended
4. Call ended 45 minutes after it started
5. Email was sent at 16:30
6. Email was read 15 minutes after it was sent
7. Courier arrived at 17:15
8. Package was signed for and delivered at 17:15

QUESTION: At what time was the email read?
```

### Why This Filters Humans

- Requires reconstructing chronological order from scattered information
- Time calculations across hours/minutes
- Nested temporal references ("after X ended")
- Humans lose track; LLMs parse systematically

## Implementation Details

### Types (`types.ts`)

```typescript
export interface TemporalEvent {
  id: string;
  description: string;
  timestamp?: Date;
  offset?: number;      // Minutes from reference
  relativeTo?: string; // "after Event X"
}

export interface TemporalChallengeResult {
  answer: string;  // Time or event order
  text: string;
  seed: string;
  events: TemporalEvent[];
}
```

### Generator Logic

1. **Event Pool**: Generate 6-12 events
2. **Base Timeline**: Create ordered events with timestamps
3. **Relationship Generation**: Add relationships:
   - "X happened Y minutes after Z"
   - "X occurred before/after Y"
   - "X was the Nth event"
4. **Shuffle & Present**: Scramble the order in the puzzle text
5. **Question Types**:
   - "At what time did X happen?"
   - "What was the order of events?"
   - "How many minutes passed between X and Y?"

## Difficulty Levels

| Level | Events | Relationships | Time Math |
|-------|--------|---------------|-----------|
| Easy | 5 | Simple (before/after) | Hour boundaries only |
| Medium | 8 | Moderate | 30-minute intervals |
| Hard | 12 | Complex | Minute precision |

## Usage

```typescript
import { createBotcha } from 'botcha';

const botcha = createBotcha({
  challengeConfig: {
    challengeType: 'temporal',
    temporalConfig: {
      eventCount: 8,
      difficulty: 'medium',
      includeTimeMath: true,
    },
  },
});
```

## Roadmap

- [ ] Timezone awareness
- [ ] Multiple reference frames
- [ ] Date range puzzles
- [ ] Time-based constraints ("X must happen on weekday")
