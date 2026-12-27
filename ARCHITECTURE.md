# Phase 1 architecture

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

Future REST and MCP handlers will call lib/domain. Genie will use the authenticated MCP client. Code will issue and consume approvals so the model cannot authorize its own checkout. Auth, runtime checks and the agent remain future work.
