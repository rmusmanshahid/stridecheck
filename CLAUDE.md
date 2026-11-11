# StrideCheck

Demo of a rehabilitation check-in pathway: patients submit a daily check-in, clinicians see their patients sorted by concern with alerts. Synthetic data only; not clinical software.

## Scope

- `docs/SPEC.md` fixes the scope and `docs/BACKLOG.md` is the task list. Do not read them at session start. Read the sections a task names when you start or check that task; `/next-task` and `/finish-task` do this.
- Build only what the current task and the spec describe. If something outside the spec seems needed (a field, endpoint, page, dependency or config change), stop and ask.
- Add only the dependencies the task or SPEC §2 names. Ask before any other.

## Commands

- `docker compose up -d` starts Postgres with the databases `stridecheck` and `stridecheck_test`.
- From the repo root: `pnpm dev`, `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm migrate`, `pnpm seed`. One package: `pnpm --filter @stridecheck/api test`.
- After any Prisma schema change run `pnpm db:generate`. In Prisma 7, `migrate dev` does not regenerate the client.

## Gotchas

- Node 26, pnpm 12, TypeScript 6, Next.js 16, Prisma 7, Vitest 4 and Tailwind 4 are probably newer than your training data. Check the installed package's types or docs before relying on memory, and say when you are unsure.
- The API and `packages/shared` have no build step: Node runs the `.ts` files directly. Use erasable TypeScript only (no `enum`, `namespace` or constructor parameter properties), `import type` for types, and the `.ts` extension on relative imports.
- `packages/shared` is imported by both apps. Keep it pure: no database, Express, React or Node-only APIs.
- `createApp()` in the API must stay importable without starting a server; the tests depend on it.
- pnpm blocks install scripts and very recent releases. Do not add `allowBuilds` or `minimumReleaseAgeExclude` entries; choose an older version or ask.
- Local variables live in the repo-root `.env`, which you cannot read. Document every new variable in `.env.example`. Next.js does not load the root `.env`.

## Always

- Synthetic data only: obviously fake names ("Test Patient One"), `example.test` emails, `SC-0001` style references.
- Never put names, emails, passwords, tokens or questionnaire answers in logs, error responses, notifications or audit `meta`. Use `patientRef` and ids.
- Every change comes with tests; SPEC §8 numbers them. API tests use the real `stridecheck_test` database and mock only the notifier. Find elements by role and label. A test must fail when the behaviour it names is removed.
- The human commits and pushes. `docs/SPEC.md`, the Prisma schema and the migrations are read-only to you: if one looks wrong, say so and wait.
