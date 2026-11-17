# stridecheck

## Run locally

```sh
cp .env.example .env
docker compose up -d
pnpm install
```

## Tests

```sh
pnpm test        # unit, API (needs Postgres) and component tests
```

End-to-end (Playwright, Chromium). Needs Postgres running and the demo data seeded; the tests do not seed. Run `pnpm seed` before each run: the patient test submits SC-0001's check-in for today, so a second run without reseeding fails:

```sh
pnpm --filter @stridecheck/web exec playwright install chromium   # once
pnpm seed
pnpm --filter @stridecheck/web test:e2e
```

It reuses a running `pnpm dev`, or starts the API and web app itself.
