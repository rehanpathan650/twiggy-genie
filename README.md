# Twiggy Genie

[Live catalogue on Vercel](https://twiggy-genie-3de69ab.vercel.app)

Phase 1 is a read-only catalogue preview. Select a city to explore restaurant names, ratings and menu sizes. No account, checkout, MCP or model is active yet. No agent evaluation has run on this version.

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
