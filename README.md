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
