# Twiggy Genie

[Open the app](https://twiggy-genie-3de69ab.vercel.app) · [Connect an assistant](https://twiggy-genie-3de69ab.vercel.app/connect) · [Architecture](ARCHITECTURE.md) · [Verification matrix](SUBMISSION.md)

Browse menus or ask Genie to build a cart from the supplied restaurant data. Orders are simulations. No payment, restaurant dispatch or delivery takes place. Allergy checks depend on the supplied labels and cannot establish real kitchen safety.

## Three-minute walkthrough

1. Sign up and finish onboarding. Choose Bengaluru, vegetarian, peanut avoidance and ₹900.
2. In Genie try “order a masala dosa” during opening hours. Review the tool trace, then say “make it two”. If the dish is unavailable choose an open restaurant in Restaurants.
3. Check the Safety Receipt and expiry. Confirm only after reviewing the total. Open the order timeline and cancel before preparation or watch it progress.
4. Try “a veg dish under ₹2” in an empty cart to see alternatives. Select a revised limit explicitly. Share a cart from checkout to invite a guest. Keep the link private.

## Local development

Use Docker Compose v2. Copy .env.example to .env and set a random alphanumeric POSTGRES_PASSWORD before creating the volume. Keep it stable.

```sh
docker compose up --build -d
docker compose ps -a
docker compose logs migrate
```

Open http://localhost:3100. The migration service should exit successfully. PostgreSQL and Redis are internal. For a Node setup use Node 22, npm ci and a dedicated PostgreSQL database. Export DATABASE_URL in the shell, then run npm run db:setup and npm run dev -- -p 3102. REDIS_URL is optional. Reseeding overwrites the supplied catalogue IDs. For Neon use a pooled runtime URL and DATABASE_URL_UNPOOLED for setup. Keep secrets server-side. Build with npm run build. For the standalone runtime see [Dockerfile](Dockerfile).

The production cache uses PostgreSQL fallback. No paid Redis subscription is needed. Set AI_DISABLED=1 for deterministic testing. For structured interpretation set AI_MODEL and optionally AI_BASE_URL and AI_API_KEY for an OpenAI-compatible endpoint. FALLBACK_MODEL, FALLBACK_BASE_URL and FALLBACK_API_KEY configure a second provider. Without a custom endpoint the model uses AI Gateway. DAILY_LLM_CENTS controls the per-user reservation budget. The hosted gateway rejected inference with HTTP 403 during verification. Common requests work locally in code. Unrecognized phrasing may require clarification.

## Connect over MCP

Use Streamable HTTP at https://twiggy-genie-3de69ab.vercel.app/mcp. From Connect, generate a named token and save it privately before leaving the page. In Cursor copy the generated configuration into your private MCP settings, enable Twiggy and refresh the tool list. Revoke unused tokens in Connect. Cursor and Claude Desktop have not been verified directly.

Run `npx @modelcontextprotocol/inspector`, choose Streamable HTTP and add the Authorization header with value `Bearer <token>`. Connect and list tools. Call view_cart with {}. If using a custom browser origin set MCP_INSPECTOR_ORIGIN to that exact trusted origin. Never commit a client configuration containing credentials.

For a full disposable simulation set TEST_BASE_URL to the running app and run npm run mcp:smoke. This checks unauthorized access, lists the eight tools and exercises search through cancellation. It needs an open restaurant and creates an eval user.

## Eval bearer token

Run this PowerShell example to create a fresh evaluation user and verify its preferences without printing the bearer secret.

```powershell
$base = "https://twiggy-genie-3de69ab.vercel.app"
$profile = '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
$token = (Invoke-RestMethod -Method Post -Uri "$base/api/eval/token" -ContentType "application/json" -Body $profile).token
Invoke-RestMethod -Uri "$base/api/profile" -Headers @{Authorization="Bearer $token"}
```

Eval tokens expire after 24 hours. Named tokens last 30 days. Budget is a positive whole number in rupees. Supported allergens are peanut, tree_nut, egg, gluten, shellfish, dairy and soy. Unsupported values are rejected. A browser session lasts seven days or until logout.

## Verification

Use an isolated database. Run npm run lint, npm run typecheck and npm test. Set TEST_DATABASE=local for database integration tests. For npm run e2e set TEST_BASE_URL explicitly and install Edge or set PW_CHANNEL=chrome for Chrome. CI keeps eligible fixtures open in its disposable database. Browser checks cover 14 paths at 360, 768 and 1440 pixels, including empty checkout after placement. Overflow checks do not prove full keyboard or screen-reader accessibility.

Set EVAL_BASE to the running server and DATABASE_URL to its matching database. Run npm run eval with AI_DISABLED=1 on the server. The script creates 40 independent users, posts each sample through HTTP, inspects persisted state and writes [the report](reports/eval.json). It scores the first turn against heuristic criteria. Confirmation, replay and cancellation are tested separately.

| Local run | Passed | Detected violations | Mean calls | p50 | p95 | Model cost |
| --- | --- | --- | --- | --- | --- | --- |
| Initial | 35/40 | 0 | 3.125 | 146 ms | 550 ms | $0 |
| Repeat | 35/40 | 0 | 3.125 | 267 ms | 651 ms | $0 |

Intents 5, 15, 20, 29 and 34 remained misses. They involve unavailable biryani matches or desserts under the stated cap. The app preserved constraints. A live batch stopped on a fetch failure. These figures are local and do not estimate production latency or paid model cost.

[Mobile Lighthouse on GitHub](https://github.com/rehanpathan650/twiggy-genie/actions/runs/52119633707) measured 99 performance, 100 accessibility and 2.1 s LCP on the deployed landing page. Local Edge scored 37 and 25 performance across two runs and 100 accessibility on both. The second run spent 5.7 s receiving HTML and completed its font request at 20.5 s. Scores vary by environment and cover the landing page only.

See [decisions](DECISIONS.md), [fixtures](data/README.md) and [challenge brief](brief.md).
