# Twiggy Genie

[Live Twiggy Genie on Vercel](https://twiggy-genie-3de69ab.vercel.app)

Phase 2 supports accounts, editable delivery preferences and named assistant tokens. The restaurant catalogue remains read-only. Ordering, MCP transport and the AI agent arrive in later phases. No agent evaluations have run on this version.

## Local setup

Install Docker with Compose v2 or later. Copy .env.example to .env and choose a random alphanumeric POSTGRES_PASSWORD before first startup. Keep that value for the lifetime of the database volume.

```sh
docker compose up --build -d
docker compose ps -a
docker compose logs migrate
```

Open http://localhost:3100. The one-shot migration service should exit with code 0. PostgreSQL and Redis are internal services. To verify repeatability run

```sh
docker compose run --rm migrate
docker compose exec postgres psql -U twiggy -d twiggy -c "select count(*) from restaurants;"
docker compose exec postgres psql -U twiggy -d twiggy -c "select count(*) from dishes;"
```

Expect 120 restaurants and 3000 dishes. Stop with `docker compose down`. The database volume persists.

## Development

Use Node 22.19 or a newer Node 22 release. Run `npm ci`, then `npm run dev -- -p 3101`. The preview reads the validated JSON fixtures at build time, so it can run independently of Compose. Typecheck with `npm run typecheck`, test with `npm test` and build with `npm run build`.

Modify lib/domain/schema.ts and run `npm run db:generate` to generate a versioned SQL migration. Review it before committing. For a separate PostgreSQL database set DATABASE_URL privately and run `npm run db:setup`. For Neon use the direct TLS URL for migration and a pooled URL for runtime. Never expose either in NEXT_PUBLIC variables.

The seed upserts the supplied IDs in one transaction. Only run it against a dedicated Twiggy database. Reseeding overwrites catalogue changes on those IDs. It leaves unrelated rows intact.

See [architecture](ARCHITECTURE.md), [decisions](DECISIONS.md), [challenge brief](brief.md) and [fixture notes](data/README.md).

## Account verification

Visit /connect while signed out. Create an account, complete the four onboarding steps and check the return to /connect. Create a token and copy its private Cursor configuration before closing the panel. After reloading, only its name and expiry are visible. Revoke it to disable access. The /mcp transport is scheduled for Phase 4.

For browser testing, run the app against a dedicated local test database. In PowerShell set `$env:TEST_BASE_URL = "http://localhost:3100"` for Compose. Run `npm run e2e` with Edge installed. For bundled Chromium run `npx playwright install chromium` and set `$env:PW_CHANNEL = "chromium"`. Tests create disposable accounts. Avoid production for the full suite.

## Eval bearer token

Run this PowerShell example to create a fresh evaluation user and verify its preferences without printing the bearer secret.

```powershell
$base = "https://twiggy-genie-3de69ab.vercel.app"
$profile = '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
$token = (Invoke-RestMethod -Method Post -Uri "$base/api/eval/token" -ContentType "application/json" -Body $profile).token
Invoke-RestMethod -Uri "$base/api/profile" -Headers @{Authorization="Bearer $token"}
```

Eval tokens expire after 24 hours. Named tokens last 30 days. Budget is a positive whole number in rupees. Supported allergens are peanut, tree_nut, egg, gluten, shellfish, dairy and soy. Unsupported values are rejected. A browser session lasts seven days or until logout.

The static catalogue can render without a connection. Account pages need DATABASE_URL and both migrations. With Vercel and Neon, use the pooled production URL and provide DATABASE_URL_UNPOOLED for the setup script. No database credentials belong in Git.
