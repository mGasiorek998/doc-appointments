# vibe-spec-coding

pnpm workspace monorepo with two apps:

- `apps/web` — React + Vite + TypeScript + Tailwind v4 + shadcn + Tanstack Router
- `apps/api` — Hono + TypeScript + Drizzle ORM + Drizzle Kit + PostgreSQL

Schema validation: zod v4. Tests: vitest.

## Prerequisites

- Node.js >= 20
- pnpm (managed via `packageManager` field — corepack will pick it up)
- Docker (for local PostgreSQL)

## Quickstart

```bash
cp .env.example .env
cp apps/api/.env.example apps/api/.env

pnpm install
pnpm db:up          # starts PostgreSQL 18 alpine on :5432
pnpm db:generate    # generate migrations from drizzle schema
pnpm db:migrate     # apply migrations
pnpm dev            # runs api (3001) and web (5173) concurrently
```

## Scripts

- `pnpm dev` — run both apps concurrently
- `pnpm build` — build both apps
- `pnpm test` — run vitest in both apps
- `pnpm typecheck` — typecheck both apps
- `pnpm db:up` / `pnpm db:down` — start/stop local Postgres
- `pnpm db:generate` / `pnpm db:migrate` — drizzle-kit

## Seeded users

The API runs `seedUsers(db)` automatically at boot (from `apps/api/src/index.ts`),
before the HTTP server starts listening. Seeding is idempotent — it uses
`ON CONFLICT (email) DO NOTHING` semantics, so it is safe against an empty,
partial, or fully-seeded database. After a clean install you can authenticate
verbatim with any of the credentials below (all passwords are bcrypt-hashed
at cost factor 10 before insertion).

### Patients

| Email | Password |
| --- | --- |
| patient1@medbridge.local | patient1pass |
| patient2@medbridge.local | patient2pass |
| patient3@medbridge.local | patient3pass |
| patient4@medbridge.local | patient4pass |
| patient5@medbridge.local | patient5pass |

### Doctors

| Email | Password |
| --- | --- |
| doctor1@medbridge.local | doctor1pass |
| doctor2@medbridge.local | doctor2pass |
| doctor3@medbridge.local | doctor3pass |
