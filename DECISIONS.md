# Decisions

## Phase 1

- Preserve the earlier Express prototype in Git history, then use one Next.js app. This removes duplicate implementations while temporarily dropping ordering features during the rebuild.
- Keep the official JSON and CSV unchanged in data. Parse JSON with Zod and enforce the v1 cardinalities. New fixture versions will require an explicit validation update. Allow spice zero because 430 actual records use it.
- Render a read-only preview from the fixtures. Vercel can serve it before database credentials exist. It cannot reflect later database edits.
- Use standard PostgreSQL via pg and Drizzle with versioned migrations. Docker PostgreSQL and Neon use the same SQL. Migration connections require a suitable database URL.
- Batch upserts by stable IDs inside one transaction. Replays correct fixture drift but do not delete extra rows.
- Store rupees as integers and use unique cart ownership and confirmation references. Database constraints backstop domain actions but cannot validate every business rule.
- Use a separate one-shot migration service and a non-root standalone runtime. Two image targets share dependencies and the running web image excludes migration tooling.
- Bind local HTTP on 3100 to avoid a collision with the earlier server. Keep the database and cache off host ports.
- Use PGlite for repeatable schema tests and Compose for real service checks. Embedded tests alone cannot prove network or pool behavior.

## Phase 2

- Use dedicated session rows and hashed API tokens, enabling independent revocation at the cost of a database read on authentication.
- Use bcryptjs for Node portability with cost 12 and enforce its input byte limit. Login costs CPU even for unknown accounts.
- Use PostgreSQL upserts for shared rate limits until Redis arrives. This adds writes but works across serverless instances.
- Signup precedes onboarding. An interrupted signup can resume from login. Token creation requires a saved profile.
- Without an eval address, use an explicit centre point for each city. Browser users can enter coordinates or grant one-time location access. Coordinates are not geocoded from text.
- Start with the approved visual tokens on account screens. Navigation only exposes routes available in Phase 2. The complete redesign follows the updated Phase 9 plan.
- Provision the free Neon tier in Singapore and keep migration and pooled runtime URLs separate. Network and cold-start latency remain possible.
