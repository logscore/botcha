# Implementation Recommendations

This guide covers best practices for implementing botcha in production, including security considerations, performance optimization, and operational guidelines.

## Security Best Practices

### Cookie Configuration

Always use secure cookie settings for challenge IDs:

```typescript
res.cookie("botcha_id", id, {
  httpOnly: true,      // Prevents JavaScript access
  secure: process.env.NODE_ENV === "production", // HTTPS only in production
  sameSite: "strict",   // CSRF protection
  maxAge: 15000,        // Short lifetime matches challenge expiry
  domain: ".yourapp.com" // Subdomain sharing if needed
});
```

### Short Expiration Times

The default 15-second expiration is intentional. It blocks human solvers while allowing LLMs to complete verification:

```typescript
const botcha = createBotcha({
  expirationMs: 15000 // 15 seconds
});
```

Do not increase this significantly, as it defeats the purpose of blocking humans.

### HTTPS Enforcement

Always use HTTPS in production to prevent interception:

```typescript
// Express example with Helmet
import helmet from "helmet";

app.use(helmet.hsts({
  maxAge: 31536000, // 1 year
  includeSubDomains: true,
  preload: true
}));
```

### Answer Validation

Validate answers server-side only. Never expose verification logic in client code:

```typescript
// BAD: Exposing verification to client
app.post("/verify", (req, res) => {
  res.json({ answer: challenge.answer }); // Leaks the answer!
});

// GOOD: Server-side verification
app.post("/verify", async (req, res) => {
  const isValid = await botcha.verifyChallenge(id, answer);
  res.json({ success: isValid });
});
```

### Generic Error Messages

Return consistent, generic error messages to avoid giving hints:

```typescript
async function handleVerification(req: Request, res: Response) {
  try {
    const isAi = await botcha.verifyChallenge(id, answer);
    if (!isAi) {
      return res.status(403).json({ error: "Verification failed" });
    }
  } catch (error) {
    // Don't expose specific error details
    return res.status(410).json({ error: "Challenge expired or invalid" });
  }
}
```

## Post-Verification Authentication

After successful botcha verification, grant the LLM access through a short-lived token:

```typescript
import jwt from "jsonwebtoken";

app.post("/api/llm-content", async (req, res) => {
  const challengeId = req.cookies?.botcha_id;
  const answer = req.body?.answer;

  if (!challengeId || !answer) {
    return res.status(403).json({ error: "Verification required" });
  }

  const isAi = await botcha.verifyChallenge(challengeId, answer);
  if (!isAi) {
    return res.status(403).json({ error: "Verification failed" });
  }

  res.clearCookie("botcha_id");

  // Issue a short-lived JWT for subsequent requests
  const token = jwt.sign(
    { verified: true, timestamp: Date.now() },
    process.env.JWT_SECRET!,
    { expiresIn: "5m" }
  );

  res.json({ token });
});

// Use the token for subsequent LLM requests
app.get("/api/protected-data", async (req, res) => {
  const token = req.headers.authorization?.replace("Bearer ", "");

  if (!token) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET!) as { verified: boolean };
    if (!decoded.verified) {
      return res.status(403).json({ error: "Botcha verification required" });
    }
    // Serve protected data
  } catch {
    return res.status(401).json({ error: "Invalid token" });
  }
});
```

## Rate Limiting

Implement rate limiting on challenge creation to prevent abuse:

```typescript
import { RateLimiterMemory } from "rate-limiter-flexible";

const challengeLimiter = new RateLimiterMemory({
  points: 10,        // 10 requests
  duration: 60,       // per 60 seconds
  blockDuration: 60   // block for 60 seconds
});

app.get("/challenge", async (req, res, next) => {
  try {
    await challengeLimiter.consume(req.ip);
  } catch {
    return res.status(429).json({ error: "Too many challenge requests" });
  }

  const { id, text } = await botcha.createChallenge();
  res.json({ text });
});
```

### Sliding Window for Verification

```typescript
const verifyLimiter = new RateLimiterMemory({
  points: 100,       // 100 verifications
  duration: 60,       // per 60 seconds
  blockDuration: 60
});

app.post("/api/verify", async (req, res) => {
  try {
    await verifyLimiter.consume(req.ip);
  } catch {
    return res.status(429).json({ error: "Rate limit exceeded" });
  }

  // Verification logic...
});
```

## Monitoring and Logging

### Structured Logging

Log verification events for monitoring:

```typescript
import pino from "pino";

const logger = pino({ level: "info" });

async function loggedVerify(id: string, answer: string): Promise<boolean> {
  const start = Date.now();

  try {
    const result = await botcha.verifyChallenge(id, answer);
    const duration = Date.now() - start;

    logger.info({
      event: "verification",
      challengeId: id,
      success: result,
      durationMs: duration,
      timestamp: new Date().toISOString()
    });

    if (!result) {
      logger.warn({
        event: "human_detected",
        challengeId: id,
        timestamp: new Date().toISOString()
      });
    }

    return result;
  } catch (error) {
    logger.error({
      event: "verification_error",
      challengeId: id,
      error: error instanceof Error ? error.message : "Unknown",
      timestamp: new Date().toISOString()
    });
    throw error;
  }
}
```

### Prometheus Metrics

Track metrics for observability:

```typescript
import { Registry, Counter, Histogram } from "prom-client";

const registry = new Registry();

const challengeCounter = new Counter({
  name: "botcha_challenges_created_total",
  help: "Total challenges created",
  registers: [registry]
});

const verificationCounter = new Counter({
  name: "botcha_verifications_total",
  help: "Total verification attempts",
  labelNames: ["result"],
  registers: [registry]
});

const verificationDuration = new Histogram({
  name: "botcha_verification_duration_ms",
  help: "Verification duration in ms",
  buckets: [1, 5, 10, 25, 50],
  registers: [registry]
});

// Metrics endpoint
app.get("/metrics", async (req, res) => {
  res.set("Content-Type", registry.contentType);
  res.send(await registry.metrics());
});
```

## Graceful Degradation

### Development Mode Bypass

Disable botcha in development to ease testing:

```typescript
const botcha = createBotcha({
  storage: new MemoryStorage(),
  enabled: process.env.NODE_ENV === "production"
});

app.use("/api/llm", async (req, res, next) => {
  if (!botcha.config.enabled) {
    (req as any).isAiVerified = true;
    return next();
  }

  // Normal verification...
});
```

### Circuit Breaker

Handle storage failures gracefully:

```typescript
class BotchaCircuitBreaker {
  private failures = 0;
  private lastFailure = 0;
  private readonly threshold = 5;
  private readonly timeout = 30000;

  constructor(private botcha: Botcha) {}

  async verify(id: string, answer: string): Promise<boolean> {
    if (this.isOpen()) {
      throw new Error("Botcha unavailable - circuit breaker open");
    }

    try {
      const result = await this.botcha.verifyChallenge(id, answer);
      this.failures = 0;
      return result;
    } catch (error) {
      this.failures++;
      this.lastFailure = Date.now();

      if (this.failures >= this.threshold) {
        console.warn("Botcha circuit breaker opened");
      }

      throw error;
    }
  }

  private isOpen(): boolean {
    return this.failures >= this.threshold &&
           Date.now() - this.lastFailure < this.timeout;
  }
}
```

## Challenge Configuration

### Difficulty Levels

Configure challenge difficulty based on your needs:

```typescript
const difficultyConfigs = {
  easy: {
    people: ["Alice", "Bob", "Carol", "Dave"],
    objects: ["box", "key"],
    transactionCount: 20,
    questionEventMin: 5,
    questionEventMax: 15
  },
  medium: {
    people: ["Alex", "Jordan", "Taylor", "Morgan", "Casey", "Riley"],
    objects: ["orb", "scepter", "chalice", "tome"],
    transactionCount: 35,
    questionEventMin: 10,
    questionEventMax: 30
  },
  hard: {
    people: ["Avery", "Blake", "Cameron", "Drew", "Emery", "Finley", "Harper", "Jamie"],
    objects: ["orb", "scepter", "chalice", "tome", "relic", "crown", "wand", "shield"],
    transactionCount: 60,
    questionEventMin: 15,
    questionEventMax: 50
  }
};

const botcha = createBotcha({
  challengeConfig: difficultyConfigs.medium
});
```

### Custom Entities

Define custom people and objects for your domain:

```typescript
const botcha = createBotcha({
  challengeConfig: {
    people: ["Server1", "Server2", "Server3", "LoadBalancer", "Database"],
    objects: ["connection", "session", "token", "cache", "lock"],
    transactionCount: 30,
    questionEventMin: 10,
    questionEventMax: 25,
    enableDistractors: true
  }
});
```

## Production Checklist

- [ ] Use HTTPS in production
- [ ] Configure secure cookie settings
- [ ] Set up rate limiting on challenge endpoints
- [ ] Implement post-verification authentication token
- [ ] Add structured logging for verification events
- [ ] Set up monitoring and alerting
- [ ] Configure appropriate storage backend
- [ ] Test failure scenarios (storage unavailable, network issues)
- [ ] Document incident response procedures
- [ ] Review and test regularly

## Common Patterns

### API Gateway Integration

Deploy botcha at the API gateway level:

```typescript
// Kong, Traefik, or similar gateway middleware
async function botchaGatewayMiddleware(request) {
  const challengeId = request.headers["x-botcha-id"];
  const answer = request.headers["x-botcha-answer"];

  if (!challengeId || !answer) {
    return new Response(null, { status: 403 });
  }

  const isAi = await botcha.verifyChallenge(challengeId, answer);
  if (!isAi) {
    return new Response(null, { status: 403 });
  }

  return null; // Allow request through
}
```

### Multi-Region Deployment

For global applications, use Redis with Redis Cluster or Redis Enterprise:

```typescript
const botcha = createBotcha({
  storage: new RedisStorage({
    nodes: [
      { host: "redis-east.example.com", port: 6379 },
      { host: "redis-west.example.com", port: 6379 },
      { host: "redis-eu.example.com", port: 6379 }
    ],
    scaleReads: "slave"
  })
});
```

## Related Documentation

- **[Getting Started](/docs/GETTING_STARTED.md)**: Installation and basic usage
- **[Integrations](/docs/INTEGRATIONS.md)**: Framework-specific patterns
- **[Storage](/docs/STORAGE.md)**: Storage backend options
