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
