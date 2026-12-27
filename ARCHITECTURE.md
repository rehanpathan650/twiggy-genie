# How Twiggy Genie processes an order

```text
Browser → Next.js App Router → authenticated commerce handlers ┐
Chat → turn planner → MCP client → in-memory SDK transport    ├→ commerce → PostgreSQL
External assistant → bearer check → Streamable HTTP /mcp     ┘       ↕
Browser ← server-sent events ← order simulator                  optional Redis
```

## Authority and data

A session or hashed bearer token resolves the user before a tool runs. Tool arguments carry no account selector. Browser mutations check origin. Eval tokens create separate users. A group invitation grants limited access to a host cart. Treat the link as a secret. Only the owner approves checkout.

[Drizzle tables](lib/domain/schema.ts) separate accounts, profiles, sessions, tokens, restaurant and dish records, carts and lines, approvals, orders and conversation history. Catalogue IDs come from the supplied files. Prices use integer rupees. The seed upserts by ID, so rerunning it resets catalogue edits. Receipts retain the checked order details. PostgreSQL owns durable state. Redis is optional and a cache miss reads through to the database.

### Data model

| Relationship | Purpose |
| --- | --- |
| users → profiles, sessions, api_tokens, conversations | A user's preferences and history stay scoped to their identity. Browser and assistant credentials are separate. |
| restaurants → dishes | Each dish belongs to one restaurant. Availability, diet, allergens and price are checked during ordering. |
| carts → cart_items → dishes | One active basket per owner. Group links allow restricted guest contributions. |
| confirmations → orders → order_items | One confirmation can authorize at most one order. The checked receipt and purchased items survive later cart edits. |
| rate_limits | Durable counters support request limits when Redis is absent. |

## Ask or act

[Genie](lib/domain/genie.ts) looks for pending confirmations and explicit operations before resolving a dish. A request to change an ambiguous line elicits a question. A search returns choices. A resolved order request goes through the SDK tools and produces a preview. Smart Relax offers a revised constraint for selection. Dietary restrictions remain binding. “Usual” selects a frequently ordered eligible dish weighted by recency from up to 80 non-cancelled order lines. The last quantity for that dish is rechecked against cart constraints.

[Intent parsing](lib/domain/intent.ts) handles familiar phrases locally. For unfamiliar requests a configured model may return structured search parameters. Model output has no direct database or placement access. Restaurant descriptions are untrusted data and excluded from planning. The chat stream carries tool activity and results. Order updates use a separate SSE connection.

## Why code owns the confirmation ID

A conversational “yes” has no inherent user, total or expiry. [Commerce](lib/domain/commerce.ts) creates an opaque ID for a checked preview, binds it to the caller and snapshot, and sets a five-minute expiry. Changes require a fresh preview. Placement locks state, rechecks availability, prices, diet and allergens, verifies approvals and consumes the confirmation transactionally. Unique order references backstop concurrent retries. A replay fails. After a lost response, track the order before retrying.

Genie asks again above ₹2,000. External clients must obtain consent before presenting approval flags. A bearer credential gives the client authority to act and the API cannot independently observe a human click inside a third-party client.

## Operations and trade-offs

The simulator derives status from elapsed time in 30-second stages, so sleeping workers cannot stall progress. Cancellation stops at preparation. There is no dispatch, payment or fulfillment integration. SSE uses a connection per active view. At higher load measure database connections, stream duration, rate-limit pressure and query latency before scaling. A shared event fan-out service may be needed. No sustained load test or uptime guarantee is implied.

Use a pooled runtime connection, a direct migration connection, and private deployment variables. Migrate before deploying compatible code. Check /api/health, exercise a disposable account, then check the MCP transport. Retain backups before migrations. Roll back the app only to a schema-compatible release. Avoid logging bearer credentials, group links, addresses or chat content.

## Customer data and access

The customer_data row stores email verification, favourites, browsing history and saved addresses per user. The login_challenges table stores one short-lived challenge per account with a hashed code and link. Confirmation locks the row, checks purpose and attempts, and consumes the challenge on success. Email links put the proof in the URL fragment and require a deliberate action. Password reset revokes browser and assistant credentials. The super-admin check requires a verified account matching a server-configured UUID. The admin_log table records overview access and revocation actions.

## Evaluation boundary

[The evaluator](scripts/eval.ts) issues a separate bearer token per fixture, calls the chat route and compares the resulting cart and order state with the intent criteria. The [repeat local run](reports/eval.json) passed 35 of 40 first turns with zero measured violations and 3.125 tool calls per request. It used deterministic parsing. The [MCP smoke test](scripts/mcp-smoke.ts) separately verified all eight tools over deployed Streamable HTTP, including simulated placement and cancellation.
