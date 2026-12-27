# How Twiggy works

The browser sends text to POST /api/chat and receives newline-delimited JSON with a tool trace followed by words. The deterministic parser in agent.mjs recognizes a limited English and Hinglish vocabulary. It asks for a dish when a request lacks a useful search term or an edit lacks a single target. It ranks matching kitchens and dishes by rating. “My usual” selects the first dish of the latest order. Unsupported phrasing can be missed. No external model receives account or catalogue data.

The chat calls the same Zod-validated execute function as the REST and stateless Streamable HTTP MCP transports. Only MCP clients traverse the SDK transport. Restaurant descriptions never reach the tools. The dataset is authoritative for is_open and nutrition labels, with some extra ingredient checks from dish names. No cross-contact information is available. ETA uses the longest prep plus travel at 20 km/h. Enter latitude,longitude in the address field for a precise destination. Free text uses the city restaurant centroid.

SQLite stores email, salted scrypt password hashes and a private JSON document per user. Sessions map SHA-256 token digests to user IDs. Each operation reads and writes one user's state synchronously on a single Node event loop. Multiple writers would require transactional updates. Sign-out drops the browser token, which remains valid on the server until expiry. Guest data has no automated cleanup.

A preview creates a random five-minute capability in that user's document. Editing the cart or profile invalidates it. Placement checks the ID, expiration, high-value flag and cart rules again, consumes the preview and saves the order. This keeps checkout authority in code. Chat requires a fresh affirmative turn and a second one over ₹2,000. External clients must collect consent themselves. The server cannot verify a human actually answered.

Order status is computed from elapsed time at 15-second intervals. POST /api/events checks the latest order every two seconds and pushes changes via SSE. Cancellation is possible until preparation. No charge or restaurant dispatch occurs.
