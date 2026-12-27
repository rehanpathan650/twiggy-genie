# Engineering decisions

- One Next.js service shares [commerce](lib/domain/commerce.ts) across the website and both MCP transports. This keeps approval and dietary checks consistent.
- Validated JSON is the seed source. The original CSV files remain available for comparison. Catalogue changes require deliberate reseeding.
- PostgreSQL provides transactional placement and durable rate-limit fallback. Local Compose includes Redis. Hosted Redis is optional and disabled in this deployment.
- Deterministic parsing keeps common turns available without model credits. The trade-off is narrower language coverage. Explicit clarification is safer than guessing which line to change.
- Keep restaurant data out of instructions and expose structured results. All write paths revalidate constraints.
- The status simulator supports stateless hosting. An order represents a simulation and never charges a customer.
- The evaluation compares real first-turn cart state to supplied expectations. Missing dishes remain failures when the fixture expects an unavailable match. See [evidence](SUBMISSION.md).
