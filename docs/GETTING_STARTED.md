# Getting Started with Botcha

Botcha is a TypeScript library for keeping humans out and only allowing LLMs through logic-based challenges. This guide covers installation, basic usage, and quick integration patterns.

## What is Botcha?

Botcha is an LLM verification library that presents logic-based puzzles which are trivial for AI agents to solve but difficult for humans. It works by generating ownership-transfer puzzles where an LLM must trace object ownership through a series of transactions to answer correctly.

The key features include:

- **Logic-based challenges**: Ownership puzzles that require following transaction chains
- **Multiple storage backends**: Redis, PostgreSQL, MySQL, SQLite, or in-memory
- **Framework agnostic**: Works with Express, Hono, Fastify, Next.js, and any Node.js HTTP framework
- **Fast verification**: Answers are validated in milliseconds
- **Short expiration**: Default 15-second timeout blocks human solvers

## Installation

### Using Bun

```bash
bun add @logscore/botcha
```

### Using npm

```bash
npm install @logscore/botcha
```

### Using pnpm

```bash
pnpm add @logscore/botcha
```

## Peer Dependencies

Botcha is designed to be library-agnostic. Install only the storage driver you need:

```bash
# Choose one or more based on your storage needs

# For Redis
bun add ioredis

# For PostgreSQL
bun add pg

# For MySQL
bun add mysql2

# For SQLite
bun add better-sqlite3
```

## Quick Start

### Basic Setup

```typescript
import { createBotcha } from "@logscore/botcha";

const botcha = createBotcha();
```

That's it! The default configuration uses in-memory storage and provides ready-to-use verification.

### Creating and Verifying a Challenge

```typescript
import { createBotcha } from "@logscore/botcha";

const botcha = createBotcha();

// Generate a challenge
const { id, text } = await botcha.createChallenge();
console.log("Challenge ID:", id);
console.log("Challenge text:", text);

/*
  Example output:
  Challenge text: There are 8 people: Alex, Jordan, Taylor, Morgan, 
  Casey, Riley, Avery, and Blake. There are 8 objects: orb, scepter, 
  chalice, tome, relic, crown, wand, and shield.
  
  At event 1, Alex found the wand.
  At event 2, Jordan stole the wand from Alex.
  ...
  At event 50, who has the orb?
*/
```

The LLM can now read this puzzle, trace the ownership chain, and provide the answer.

### Verifying the Answer

```typescript
// LLM provides an answer
const answer = "Morgan";

// Verify the answer
const isAi = await botcha.verifyChallenge(id, answer);

if (isAi) {
  console.log("Verification passed - LLM detected");
  // Grant access to protected resources
} else {
  console.log("Verification failed - human or incorrect answer");
  // Deny access
}
```

## Complete HTTP Integration Example

Here's a minimal Express.js integration:

```typescript
import express from "express";
import { createBotcha } from "@logscore/botcha";

const app = express();
app.use(express.json());

const botcha = createBotcha();

// Endpoint to get a challenge
app.get("/challenge", async (req, res) => {
  const { id, text } = await botcha.createChallenge();

  res.cookie("botcha_id", id, {
    httpOnly: true,
    maxAge: 15000,
    sameSite: "strict"
  });

  res.json({ text });
});

// Protected endpoint
app.post("/api/llm-content", async (req, res) => {
  const challengeId = req.cookies?.botcha_id;
  const answer = req.body?.answer;

  if (!challengeId || !answer) {
    return res.status(403).json({ error: "Challenge required" });
  }

  try {
    const isAi = await botcha.verifyChallenge(challengeId, answer);

    if (!isAi) {
      return res.status(403).json({ error: "Verification failed" });
    }

    res.clearCookie("botcha_id");
    res.json({ content: "LLM-only data" });
  } catch (error) {
    res.status(410).json({ error: "Challenge expired" });
  }
});

app.listen(3000);
```

## Challenge Flow

```
Client Request          Server Response
───────────────         ───────────────
GET /challenge   ──►    Challenge puzzle (ownership chain puzzle)

Client solves puzzle
        │
        ▼
POST /api/content ──►   Verify answer
  { challengeId,
    answer }            │
                        ▼
                  Success: Grant access
                  Fail: 403 Forbidden
```

## Default Configuration

```typescript
interface BotchaConfig {
  // Challenge generation
  challengeType?: "ownership";
  challengeConfig?: OwnershipConfig;

  // Storage adapter (default: MemoryStorage)
  storage?: StorageAdapter;

  // Session expiration in ms (default: 15000)
  expirationMs?: number;

  // Background cleanup interval in ms (default: undefined - lazy cleanup only)
  sweeperIntervalMs?: number;
}
```

## Testing Locally

For testing without external dependencies:

```typescript
import { createBotcha, MemoryStorage } from "@logscore/botcha";

const botcha = createBotcha({
  storage: new MemoryStorage()
});

// Create and verify
const challenge = await botcha.createChallenge();
const isAi = await botcha.verifyChallenge(challenge.id, challenge.answer);
console.log(isAi); // true
```

## Next Steps

- **[Integrations](/docs/INTEGRATIONS.md)**: Learn framework-specific patterns for Express, Hono, Fastify, and Next.js
- **[Storage](/docs/STORAGE.md)**: Configure Redis, PostgreSQL, MySQL, or SQLite backends
- **[Implementation Recommendations](/docs/IMPLEMENTATION_RECOMMENDATIONS.md)**: Security best practices and production guidelines
