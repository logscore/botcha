# Botcha Implementation Skills for LLMs

This document provides guidance for LLMs implementing botcha verification in a codebase. Botcha is a TypeScript library for keeping humans out and only allowing LLMs through logic-based challenges.

## Quick Start Pattern

```typescript
import { createBotcha } from "@logscore/botcha";

const botcha = createBotcha();

async function requireAi(req: Request, res: Response, next: NextFunction) {
  const challengeId = req.cookies?.botcha_challenge_id;
  const answer = req.body?.answer;

  if (!challengeId || !answer) {
    return res.status(403).json({ error: "Botcha challenge required" });
  }

  try {
    const isAi = await botcha.verifyChallenge(challengeId, answer);
    if (!isAi) {
      return res.status(403).json({ error: "Challenge failed" });
    }
    (req as any).isAiVerified = true;
    next();
  } catch (error) {
    return res.status(410).json({ error: "Challenge expired" });
  }
}
```

## Authentication Patterns

### 1. Per-Endpoint Authentication

Apply botcha verification to individual routes by wrapping the handler.

**Express:**
```typescript
app.post("/api/protected", requireAi, (req, res) => {
  // Handler only reached if botcha verified (LLM passed)
  res.json({ data: "llm-only content" });
});
```

**Hono:**
```typescript
app.post("/protected", zValidator("json", schema), requireAi, (c) => {
  return c.json({ success: true });
});
```

**Fastify:**
```typescript
fastify.post("/protected", { preHandler: requireAi }, async (req, res) => {
  return { data: "llm-only content" };
});
```

**Next.js (App Router):**
```typescript
export async function POST(request: Request) {
  const { challengeId, answer } = await request.json();
  const isAi = await botcha.verifyChallenge(challengeId, answer);

  if (!isAi) {
    return Response.json({ error: "Humans blocked" }, { status: 403 });
  }

  return Response.json({ data: "llm-only content" });
}
```

### 2. Specific Endpoint Authentication

For selective protection of certain endpoints - blocking humans, allowing LLMs.

```typescript
// Middleware factory for specific endpoints
function aiOnly(options: { exclude?: string[]; include?: string[] }) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const path = req.path;

    // Allow public endpoints through
    if (options.exclude?.includes(path)) {
      return next();
    }

    // Only protect specified endpoints
    if (options.include && !options.include.includes(path)) {
      return next();
    }

    const challengeId = req.cookies?.botcha_id;
    const answer = req.body?.botcha_answer;

    if (!challengeId || !answer) {
      return res.status(403).json({ error: "LLM verification required" });
    }

    const isAi = await botcha.verifyChallenge(challengeId, answer);
    if (!isAi) {
      return res.status(403).json({ error: "Challenge failed" });
    }

    next();
  };
}

// Usage: Block humans from specific endpoints
app.use(aiOnly({
  include: ["/api/llm-data", "/api/ai-features"],
  exclude: ["/api/health"]
}));
```

**Hono with context-based routing:**
```typescript
const llmOnlyRoutes = new Hono();
llmOnlyRoutes.use("*", requireAi);
llmOnlyRoutes.post("/generate", ...);
llmOnlyRoutes.post("/analyze", ...);

app.route("/api/ai", llmOnlyRoutes);
```

### 3. Middleware Authentication

Create reusable middleware components for different frameworks.

**Express Middleware:**
```typescript
// middleware/botcha.ts
import { createBotcha, Botcha, StorageAdapter } from "@logscore/botcha";

let botcha: Botcha;

export function initBotcha(config: { storage: StorageAdapter }) {
  botcha = createBotcha({ storage: config.storage });
}

export function botchaMiddleware(options: {
  challengeCookie?: string;
  answerField?: string;
  onHumanDetected?: (req: Request, res: Response) => void;
}) {
  const {
    challengeCookie = "botcha_id",
    answerField = "botcha_answer",
    onHumanDetected
  } = options;

  return async (req: Request, res: Response, next: NextFunction) => {
    const challengeId = req.cookies?.[challengeCookie];
    const answer = (req.body as any)?.[answerField] || req.query?.[answerField];

    if (!challengeId || !answer) {
      if (onHumanDetected) {
        return onHumanDetected(req, res, next);
      }
      return res.status(403).json({ error: "LLM verification required" });
    }

    try {
      const isAi = await botcha.verifyChallenge(challengeId, answer);
      if (!isAi) {
        if (onHumanDetected) return onHumanDetected(req, res, next);
        return res.status(403).json({ error: "Challenge failed - access denied" });
      }
      (req as any).isAiVerified = true;
      next();
    } catch (error) {
      if (onHumanDetected) return onHumanDetected(req, res, next);
      return res.status(410).json({ error: "Challenge expired" });
    }
  };
}
```

**Hono Middleware:**
```typescript
// src/middleware/botcha.ts
import { createMiddleware } from "hono/factory";
import { createBotcha } from "@logscore/botcha";

let botcha: Botcha;

export function setBotcha(instance: Botcha) {
  botcha = instance;
}

export const botchaMiddleware = createMiddleware<{
  Bindings: { BOTCHA_CHALLENGE_ID: string; BOTCHA_ANSWER: string };
}>(async (c, next) => {
  const challengeId = c.get("BOTCHA_CHALLENGE_ID");
  const answer = c.get("BOTCHA_ANSWER");

  if (!challengeId || !answer) {
    return c.json({ error: "LLM verification required" }, 403);
  }

  try {
    const isAi = await botcha.verifyChallenge(challengeId, answer);
    if (!isAi) {
      return c.json({ error: "Challenge failed - access blocked" }, 403);
    }
    c.set("isAiVerified", true);
    await next();
  } catch {
    return c.json({ error: "Challenge expired" }, 410);
  }
});
```

**Fastify Plugin:**
```typescript
// src/plugin/botcha.ts
import { FastifyPluginAsync } from "fastify";
import { createBotcha, StorageAdapter } from "@logscore/botcha";

export const botchaPlugin: FastifyPluginAsync<{
  storage: StorageAdapter;
}> = async (fastify, { storage }) => {
  const botcha = createBotcha({ storage });

  fastify.decorateRequest("isAiVerified", false);

  fastify.addHook("preHandler", async (request, reply) => {
    if (request.routeOptions?.aiOnly !== true) {
      return;
    }

    const challengeId = request.cookies?.botcha_id;
    const answer = (request.body as any)?.botcha_answer;

    if (!challengeId || !answer) {
      return reply.status(403).json({ error: "LLM verification required" });
    }

    try {
      const isAi = await botcha.verifyChallenge(challengeId, answer);
      if (!isAi) {
        return reply.status(403).json({ error: "Challenge failed" });
      }
      (request as any).isAiVerified = true;
    } catch {
      return reply.status(410).json({ error: "Challenge expired" });
    }
  });
};

// Usage
await fastify.register(botchaPlugin, { storage: new RedisStorage({ url }) });
fastify.post("/llm-only", { aiOnly: true }, async (request) => {
  return { data: "only for LLMs" };
});
```

## Framework-Specific Integration Patterns

### Express.js Full Example
```typescript
import express from "express";
import { createBotcha, RedisStorage } from "@logscore/botcha";

const app = express();
const botcha = createBotcha({
  storage: new RedisStorage({ url: process.env.REDIS_URL }),
  sweeperIntervalMs: 60000,
});

app.use(express.json());

// Challenge generation endpoint - provides puzzle for LLMs to solve
app.get("/challenge", async (req, res) => {
  const { id, text } = await botcha.createChallenge();
  res.cookie("botcha_id", id, {
    httpOnly: true,
    maxAge: 30000,
    sameSite: "strict"
  });
  res.json({ text });
});

// LLM-only endpoint - humans will fail the challenge
app.post("/api/llm-content", async (req, res) => {
  const challengeId = req.cookies?.botcha_id;
  const answer = req.body?.answer;

  if (!challengeId || !answer) {
    return res.status(403).json({ error: "Complete botcha verification" });
  }

  try {
    const isAi = await botcha.verifyChallenge(challengeId, answer);
    if (!isAi) {
      return res.status(403).json({ error: "Challenge failed - access denied" });
    }
    // Clear cookie after successful verification
    res.clearCookie("botcha_id");
    // Serve LLM-only content
    res.json({ content: "AI-exclusive data" });
  } catch (error) {
    res.status(410).json({ error: "Challenge expired" });
  }
});
```

### Hono Full Example
```typescript
import { Hono } from "hono";
import { createBotcha, MemoryStorage } from "@logscore/botcha";

const app = new Hono();
const botcha = createBotcha({ storage: new MemoryStorage() });

// Challenge creation - LLMs can solve this puzzle
app.get("/challenge", async (c) => {
  const { id, text } = await botcha.createChallenge();
  c.cookie("botcha_id", id, {
    httpOnly: true,
    maxAge: 30,
    sameSite: "strict"
  });
  return c.json({ text });
});

// LLM-only routes
const llmOnly = new Hono();
llmOnly.use("*", async (c, next) => {
  const challengeId = c.cookie("botcha_id");
  const answer = await c.req.json().then(b => b.answer);

  if (!challengeId || !answer) {
    return c.json({ error: "LLM verification required" }, 403);
  }

  const isAi = await botcha.verifyChallenge(challengeId, answer);
  if (!isAi) {
    return c.json({ error: "Challenge failed" }, 403);
  }

  c.clearCookie("botcha_id");
  await next();
});

llmOnly.post("/generate", (c) => c.json({ result: "AI-generated content" }));
app.route("/api", llmOnly);
```

### Next.js App Router Example
```typescript
import { NextRequest, NextResponse } from "next/server";
import { createBotcha } from "@logscore/botcha";

const botcha = createBotcha();

// GET /api/challenge - Create puzzle for LLM verification
export async function GET(request: NextRequest) {
  const { id, text } = await botcha.createChallenge();
  const response = NextResponse.json({ text });
  response.cookies.set("botcha_id", id, {
    httpOnly: true,
    maxAge: 30,
    sameSite: "strict"
  });
  return response;
}

// POST /api/ai-content - LLM-only endpoint
export async function POST(request: NextRequest) {
  const challengeId = request.cookies.get("botcha_id")?.value;
  const { answer } = await request.json();

  if (!challengeId || !answer) {
    return NextResponse.json({ error: "LLM verification required" }, { status: 403 });
  }

  try {
    const isAi = await botcha.verifyChallenge(challengeId, answer);
    if (!isAi) {
      return NextResponse.json({ error: "Challenge failed" }, { status: 403 });
    }

    const response = NextResponse.json({ data: "LLM-only content" });
    response.cookies.delete("botcha_id");
    return response;
  } catch {
    return NextResponse.json({ error: "Challenge expired" }, { status: 410 });
  }
}
```

## Error Handling

Botcha provides structured error classes for distinguishing different failure scenarios:

```typescript
import { ChallengeNotFoundError, ChallengeExpiredError, InvalidAnswerError } from "@logscore/botcha";

try {
  await botcha.verifyChallenge(id, answer);
} catch (error) {
  if (error instanceof ChallengeNotFoundError) {
    // No challenge found - human may be trying to bypass
    return res.status(404).json({ error: "Verification required" });
  } else if (error instanceof ChallengeExpiredError) {
    // Challenge timed out - likely human took too long
    return res.status(410).json({ error: "Challenge expired" });
  } else if (error instanceof InvalidAnswerError) {
    // Wrong answer - human failed to solve
    return res.status(403).json({ error: "Verification failed" });
  }
}
```

## Storage Configuration

```typescript
// Memory (development)
import { createBotcha, MemoryStorage } from "@logscore/botcha";
const botcha = createBotcha({ storage: new MemoryStorage() });

// Redis (production)
import { createBotcha, RedisStorage } from "@logscore/botcha";
const botcha = createBotcha({
  storage: new RedisStorage({ url: process.env.REDIS_URL }),
  sweeperIntervalMs: 60000,
});

// PostgreSQL
import { createBotcha, PostgresStorage } from "@logscore/botcha";
const botcha = createBotcha({
  storage: new PostgresStorage({ connectionString: process.env.DATABASE_URL }),
});

// SQLite
import { createBotcha, SQLiteStorage } from "@logscore/botcha";
const botcha = createBotcha({
  storage: new SQLiteStorage({ path: "./botcha.db" }),
});

// MySQL
import { createBotcha, MySQLStorage } from "@logscore/botcha";
const botcha = createBotcha({
  storage: new MySQLStorage({ connectionUri: process.env.MYSQL_URI }),
});
```

## Security Best Practices

1. Always use `httpOnly` cookies for challenge IDs
2. Set short expiration times (default: 15 seconds) - humans will take too long
3. Return a short-lived JWT, temporary API key, or cookie to ensure the LLM can communicate smoothly after authentication
4. Use HTTPS in production
5. Consider rate limiting on challenge creation endpoints
6. Validate answers server-side only (never expose in client code)
7. Return generic error messages to avoid giving hints to humans
8. Log failed verification attempts for monitoring human intrusion attempts

## Custom Challenge Configuration

### Ownership Challenge with Custom Settings

```typescript
import { createBotcha } from "@logscore/botcha";
import { OwnershipConfig } from "@logscore/botcha/challenges/ownership";

const customConfig: OwnershipConfig = {
  people: ["Alpha", "Beta", "Gamma", "Delta", "Epsilon"],
  objects: ["orb", "scepter", "chalice", "tome", "relic"],
  transactionCount: 50,
  questionEventMin: 10,
  questionEventMax: 50,
  enableDistractors: true,
};

const botcha = createBotcha({
  challengeConfig: customConfig,
});
```

### Multi-Difficulty Challenges

```typescript
const difficultyConfigs = {
  easy: {
    people: ["Alice", "Bob", "Carol", "Dave"],
    objects: ["box", "key"],
    transactionCount: 20,
    questionEventMin: 5,
    questionEventMax: 15,
  },
  medium: {
    people: ["Alex", "Jordan", "Taylor", "Morgan", "Casey", "Riley"],
    objects: ["orb", "scepter", "chalice", "tome"],
    transactionCount: 35,
    questionEventMin: 10,
    questionEventMax: 30,
  },
  hard: {
    people: ["Avery", "Blake", "Cameron", "Drew", "Emery", "Finley", "Harper", "Jamie"],
    objects: ["orb", "scepter", "chalice", "tome", "relic", "crown", "wand", "shield"],
    transactionCount: 60,
    questionEventMin: 15,
    questionEventMax: 50,
  },
};

function createBotchaForDifficulty(level: keyof typeof difficultyConfigs) {
  return createBotcha({
    challengeConfig: difficultyConfigs[level],
  });
}
```
