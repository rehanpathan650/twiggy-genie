# Twiggy Genie

Run with Node 22.19 or newer. From the repository root run `npm ci`, then `npm start`. Open http://localhost:3000 and choose a guest profile or register. Try “masala dosa”, “make it two”, then “yes”. Voice dictation depends on browser support and microphone permission. Orders are simulated.

## Connect an MCP client

In PowerShell run

```powershell
$base = 'http://localhost:3000'
$body = '{"diet":"veg","city":"Bengaluru","allergens":["peanut"],"budget":500}'
$token = (Invoke-RestMethod -Method Post -Uri "$base/api/eval/token" -ContentType 'application/json' -Body $body).token
"Bearer $token"
```

Use Streamable HTTP at `$base/mcp` with the returned string as the Authorization header. Each request for a token creates a new isolated profile. Tokens last 24 hours. Use HTTPS outside localhost.

Call search_restaurants with optional cuisine, query, min_rating, max_price, veg, jain, min_spice, max_spice, max_eta or exclude. Call get_menu with restaurant_id. Send dish_id and quantity to add_to_cart. Inspect view_cart or use clear_cart. Show preview_order to the user and wait for approval before sending confirmation_id to place_order. Above ₹2,000 ask twice and pass confirm_high_value=true. Use track_order or cancel_order with an optional order_id. The same operations accept POST JSON at /api/tools/{name}.

## Evaluation

Run `npm test` for a temporary in-memory server, official SDK client checks, chat edits and 40 supplied first-turn intents over HTTP. Local Node 22.19 run scored **35/40 (87.5%)**, 0 measured constraint violations, 3.125 calls and 5.85 ms mean chat latency, $0 model cost. Timing excludes token creation, verification and simulated typing. Several prompts repeat across cities. Checks cover profile diet, listed allergens, budget, premature ordering and selected task-specific outcomes. This is a heuristic score, not hidden-test performance.

Misses 15, 20, 29 and 34 returned no match for local biryani or dessert. Case 5 requested ten biryanis on ₹400. The budget cap prevented checkout before the second approval. A separate high-budget SDK test exercises the extra confirmation. Case 6 names a different kitchen than R007 in the file. The agent refused the unknown name. Descriptions are removed at ingestion.

## Hosting

Build with `docker build -t twiggy .` and run `docker run -p 3000:3000 -v twiggy-data:/data twiggy`. Use one always-on instance with a persistent writable /data volume, TLS and unbuffered streaming. PORT defaults to 3000. Set DB to change SQLite location. Add rate limits at the proxy for public signup, login and eval routes before public use. The bundled dataset is the supplied challenge fixture.

## Submission summary

Twiggy lets users find meals, edit a basket and confirm simulated orders through chat or MCP.  
Node, SQLite and the official MCP SDK share diet, allergen, budget and confirmation checks.  
Next I would expand language coverage and improve location-based delivery estimates.
