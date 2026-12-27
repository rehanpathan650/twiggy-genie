# Twiggy Genie architecture

```text
data/*.json → Zod catalogue validation → Next.js static page → city selector
                      ↓
             transactional upserts → PostgreSQL 17
                                      ↑
lib/domain/schema.ts → Drizzle Kit → versioned SQL
```

The server component projects only city, restaurant ID, name, cuisine, rating and dish count into the interactive selector. Descriptions remain untrusted and never reach this page. The preview lists the complete fixture without claiming live availability.

Compose waits for PostgreSQL readiness before migration. The runtime waits for migration success and Redis readiness. The container healthcheck only tests HTTP liveness. Dependency health reporting belongs to Phase 7.

## Stored relationships

- A user may have one profile, many hashed API tokens and one active cart. Eval accounts can omit both credentials.
- Restaurants own dishes. The cart references one restaurant. Cart items use a composite cart and dish key.
- Confirmations carry user, cart hash, total, expiry and consumption time. Orders reference a unique confirmation and preserve address, total and ETA. Order lines snapshot name, unit price and quantity.
- The schema alone does not authorize a purchase. Phase 3 must check ownership, restaurant consistency, current safety rules and freshness inside a transaction. The unique confirmation reference prevents duplicate orders even if concurrent requests race.

Future REST and MCP handlers will call lib/domain. Genie will use the authenticated MCP client. Code will issue and consume approvals so the model cannot authorize its own checkout. Runtime order checks and the agent remain future work.

## Accounts

The Next.js JSON route app/api/[...action]/route.ts validates the body, enforces same-origin writes for browser operations and delegates to lib/domain/accounts.ts. Input is capped at 8 KiB. The browser gets a random opaque HttpOnly SameSite=Lax cookie. HTTPS deployments set Secure. Session lookup checks its digest and expiry in PostgreSQL. Logout deletes that session.

Passwords use bcrypt cost 12. Inputs exceeding 72 UTF-8 bytes are rejected before hashing. The login path compares a fixed dummy hash for unknown email addresses and uses the same error for incorrect credentials. Signup creates the user and session atomically. A missing profile leads to onboarding.

Bearer secrets and sessions use separate tables. GET /api/profile returns preferences to a bearer client and the complete profile to the browser session. Token revocation matches both the session owner and token ID. Tokens are generated with 32 random bytes. Only SHA-256 digests persist. No tool or client body selects the acting user.

Atomic PostgreSQL counters currently limit login to 20 attempts per source and eight per email per minute. Signup gets 12 per source, evaluation gets 120, and assistant token creation gets ten per user. Local clients share a source bucket. Expired sessions and counters are periodically removed. Production uses the Vercel source header. Redis integration is planned in Phase 7.
