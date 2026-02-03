# Framework Integrations

Botcha works with any Node.js HTTP framework. This guide covers integration patterns for popular frameworks including Express, Hono, Fastify, and Next.js.

## Express.js

### Basic Middleware Integration

Create a reusable middleware function for Express routes:

```typescript
// middleware/botcha.ts
import { Request, Response, NextFunction } from "express";
import { createBotcha, Botcha, StorageAdapter } from "@logscore/botcha";

let botcha: Botcha;

export function initBotcha(config: { storage: StorageAdapter }) {
  botcha = createBotcha({ storage: config.storage });
}

export function requireAi(options?: {
  challengeCookie?: string;
  answerField?: string;
}) {
  const {
    challengeCookie = "botcha_id",
    answerField = "answer"
  } = options || {};

  return async (req: Request, res: Response, next: NextFunction) => {
    const challengeId = req.cookies?.[challengeCookie];
    const answer = (req.body as any)?.[answerField] || req.query?.[answerField];

    if (!challengeId || !answer) {
      return res.status(403).json({ error: "LLM verification required" });
    }

    try {
      const isAi = await botcha.verifyChallenge(challengeId, answer);

      if (!isAi) {
        return res.status(403).json({ error: "Verification failed" });
      }

      (req as any).isAiVerified = true;
      next();
    } catch (error) {
      if (error instanceof Error && error.name === "ChallengeExpiredError") {
        return res.status(410).json({ error: "Challenge expired" });
      }
      return res.status(500).json({ error: "Verification error" });
    }
  };
}
```

### Express Application Setup

```typescript
// app.ts
import express from "express";
import { createBotcha, RedisStorage } from "@logscore/botcha";
import { initBotcha, requireAi } from "./middleware/botcha";

const app = express();
app.use(express.json());

// Initialize botcha with Redis storage
initBotcha({
  storage: new RedisStorage({ url: process.env.REDIS_URL })
});

// Challenge endpoint
app.get("/challenge", async (req, res) => {
  const { id, text } = await botcha.createChallenge();
  res.cookie("botcha_id", id, {
    httpOnly: true,
    maxAge: 15000,
    sameSite: "strict"
  });
  res.json({ text });
});

// Protect specific routes
app.post("/api/generate", requireAi(), async (req, res) => {
  res.json({ result: "AI-generated content" });
});

app.post("/api/analyze", requireAi(), async (req, res) => {
  res.json({ analysis: "AI analysis result" });
});

// Public routes
app.get("/health", (req, res) => {
  res.json({ status: "ok" });
});

app.listen(3000);
```

### Per-Route Protection

```typescript
// Apply middleware to specific routes only
app.post("/api/protected", requireAi(), (req, res) => {
  res.json({ data: "protected content" });
});

// Multiple middleware on one route
app.post("/api/admin",
  requireAi(),
  adminAuthMiddleware,
  (req, res) => {
    res.json({ adminData: "sensitive information" });
  }
);
```

## Hono

### Middleware Setup

```typescript
// src/middleware/botcha.ts
import { createMiddleware } from "hono/factory";
import { createBotcha, Botcha } from "@logscore/botcha";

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
      return c.json({ error: "Verification failed" }, 403);
    }

    c.set("isAiVerified", true);
    await next();
  } catch {
    return c.json({ error: "Challenge expired" }, 410);
  }
});
```

### Hono Application

```typescript
// src/index.ts
import { Hono } from "hono";
import { createBotcha, MemoryStorage } from "@logscore/botcha";
import { setBotcha, botchaMiddleware } from "./middleware/botcha";

const app = new Hono();
const botcha = createBotcha({ storage: new MemoryStorage() });

setBotcha(botcha);

// Challenge endpoint
app.get("/challenge", async (c) => {
  const { id, text } = await botcha.createChallenge();
  c.cookie("botcha_id", id, {
    httpOnly: true,
    maxAge: 15,
    sameSite: "strict"
  });
  return c.json({ text });
});

// Protected routes with middleware
const llmOnly = new Hono();
llmOnly.use("*", botchaMiddleware);
llmOnly.post("/generate", (c) => c.json({ result: "AI content" }));
llmOnly.post("/analyze", (c) => c.json({ analysis: "AI analysis" }));

// Mount protected routes
app.route("/api", llmOnly);

// Public routes
app.get("/health", (c) => c.json({ status: "ok" }));

export default app;
```

### Hono with Context-Based Routing

```typescript
// Protect specific routes only
const protectedRoutes = new Hono();
protectedRoutes.post("/generate", (c) => c.json({ result: "AI content" }));
protectedRoutes.post("/analyze", (c) => c.json({ result: "analysis" }));

// Apply middleware to all routes in the group
protectedRoutes.use("*", botchaMiddleware);

app.route("/api/ai", protectedRoutes);
```

## Fastify

### Plugin Setup

```typescript
// src/plugins/botcha.ts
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
        return reply.status(403).json({ error: "Verification failed" });
      }

      (request as any).isAiVerified = true;
    } catch {
      return reply.status(410).json({ error: "Challenge expired" });
    }
  });
};
```

### Fastify Application

```typescript
// src/app.ts
import Fastify from "fastify";
import { createBotcha, RedisStorage } from "@logscore/botcha";
import { botchaPlugin } from "./plugins/botcha";

const fastify = Fastify({ logger: true });

// Register botcha plugin
await fastify.register(botchaPlugin, {
  storage: new RedisStorage({ url: process.env.REDIS_URL })
});

// Challenge endpoint
fastify.get("/challenge", async (request, reply) => {
  const botcha = fastify.botcha; // Access via decorator
  const { id, text } = await botcha.createChallenge();

  reply.setCookie("botcha_id", id, {
    httpOnly: true,
    maxAge: 15,
    sameSite: "strict"
  });

  return { text };
});

// Protected route
fastify.post("/api/generate", { aiOnly: true }, async (request, reply) => {
  return { result: "AI-generated content" };
});

// Another protected route
fastify.post("/api/analyze", { aiOnly: true }, async (request, reply) => {
  return { analysis: "AI analysis result" };
});

// Public route
fastify.get("/health", async () => {
  return { status: "ok" };
});

start();
```

## Next.js (App Router)

### API Route Handlers

```typescript
// app/api/challenge/route.ts
import { NextRequest, NextResponse } from "next/server";
import { createBotcha } from "@logscore/botcha";

const botcha = createBotcha();

export async function GET(request: NextRequest) {
  const { id, text } = await botcha.createChallenge();

  const response = NextResponse.json({ text });
  response.cookies.set("botcha_id", id, {
    httpOnly: true,
    maxAge: 15,
    sameSite: "strict"
  });

  return response;
}
```

```typescript
// app/api/generate/route.ts
import { NextRequest, NextResponse } from "next/server";
import { createBotcha } from "@logscore/botcha";

const botcha = createBotcha();

export async function POST(request: NextRequest) {
  const challengeId = request.cookies.get("botcha_id")?.value;
  const { answer } = await request.json();

  if (!challengeId || !answer) {
    return NextResponse.json({ error: "LLM verification required" }, { status: 403 });
  }

  try {
    const isAi = await botcha.verifyChallenge(challengeId, answer);

    if (!isAi) {
      return NextResponse.json({ error: "Verification failed" }, { status: 403 });
    }

    const response = NextResponse.json({ result: "AI-generated content" });
    response.cookies.delete("botcha_id");
    return response;
  } catch {
    return NextResponse.json({ error: "Challenge expired" }, { status: 410 });
  }
}
```

### Middleware Protection

```typescript
// middleware.ts
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export function middleware(request: NextRequest) {
  const challengeId = request.cookies.get("botcha_id")?.value;

  // Allow challenge endpoint and public routes
  if (request.nextUrl.pathname === "/api/challenge" ||
      request.nextUrl.pathname === "/api/health") {
    return NextResponse.next();
  }

  // Check for botcha verification on protected routes
  if (request.nextUrl.pathname.startsWith("/api/llm/")) {
    if (!challengeId) {
      return NextResponse.json(
        { error: "LLM verification required" },
        { status: 403 }
      );
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/api/llm/:path*"],
};
```

## Cloudflare Workers

```typescript
// src/index.ts
import { createBotcha } from "@logscore/botcha";

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const botcha = createBotcha({ storage: new MemoryStorage() });

    if (url.pathname === "/challenge") {
      const { id, text } = await botcha.createChallenge();
      const response = new Response(JSON.stringify({ text }), {
        headers: { "Content-Type": "application/json" }
      });
      response.headers.set("Set-Cookie", `botcha_id=${id}; HttpOnly; Max-Age=15`);
      return response;
    }

    if (url.pathname.startsWith("/api/llm/")) {
      const challengeId = request.headers.get("Cookie")?.match(/botcha_id=([^;]+)/)?.[1];
      const answer = await request.json().then((b: any) => b.answer);

      if (!challengeId || !answer) {
        return new Response(JSON.stringify({ error: "LLM verification required" }), {
          status: 403,
          headers: { "Content-Type": "application/json" }
        });
      }

      const isAi = await botcha.verifyChallenge(challengeId, answer);
      if (!isAi) {
        return new Response(JSON.stringify({ error: "Verification failed" }), {
          status: 403,
          headers: { "Content-Type": "application/json" }
        });
      }

      return new Response(JSON.stringify({ result: "AI content" }), {
        headers: { "Content-Type": "application/json" }
      });
    }

    return new Response("Not Found", { status: 404 });
  },
};
```

## Custom Framework Integration

Botcha can work with any framework that supports middleware or request/response handling.

### Generic Handler Pattern

```typescript
async function botchaHandler(
  request: Request,
  getBotcha: () => Botcha
): Promise<Response> {
  const url = new URL(request.url);

  // Challenge creation
  if (url.pathname === "/challenge" && request.method === "GET") {
    const botcha = getBotcha();
    const { id, text } = await botcha.createChallenge();

    return new Response(JSON.stringify({ text }), {
      headers: {
        "Content-Type": "application/json",
        "Set-Cookie": `botcha_id=${id}; HttpOnly; Max-Age=15; SameSite=Strict`
      }
    });
  }

  // Protected endpoint
  if (url.pathname.startsWith("/api/")) {
    const challengeId = request.headers.get("Cookie")?.match(/botcha_id=([^;]+)/)?.[1];
    const body = await request.json();
    const answer = body?.answer;

    if (!challengeId || !answer) {
      return new Response(JSON.stringify({ error: "LLM verification required" }), {
        status: 403,
        headers: { "Content-Type": "application/json" }
      });
    }

    const botcha = getBotcha();
    const isAi = await botcha.verifyChallenge(challengeId, answer);

    if (!isAi) {
      return new Response(JSON.stringify({ error: "Verification failed" }), {
        status: 403,
        headers: { "Content-Type": "application/json" }
      });
    }

    return new Response(JSON.stringify({ success: true }), {
      headers: { "Content-Type": "application/json" }
    });
  }

  return new Response("Not Found", { status: 404 });
}
```

## Choosing the Right Pattern

| Framework | Recommended Pattern |
|-----------|---------------------|
| Express | Middleware factory |
| Hono | Context middleware / mounted routes |
| Fastify | Plugin with route options |
| Next.js | API routes + optional middleware |
| Cloudflare Workers | Request handler switch |

## Related Documentation

- **[Getting Started](/docs/GETTING_STARTED.md)**: Installation and basic usage
- **[Storage](/docs/STORAGE.md)**: Configure persistent storage backends
- **[Implementation Recommendations](/docs/IMPLEMENTATION_RECOMMENDATIONS.md)**: Security and best practices
