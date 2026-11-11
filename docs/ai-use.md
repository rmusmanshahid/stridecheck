# AI use log

This project is built with Claude Code doing most of the typing and a human reviewing every change. This file records, task by task, what was asked, what was produced, and what the human checked, changed or rejected. The specification and the task list were also drafted with an AI assistant and reviewed before use.

How to read an entry: **Asked**, **Produced** and **Verify before trusting** are drafted by the assistant at the end of a task. **Human review** is written by the human and is the part that matters.

---

## 2026-11-07 · S0.1 Repository and workspace
**Asked:** an empty pnpm workspace with `apps/api`, `apps/web` and `packages/shared`, strict TypeScript, ESLint and Vitest in each, and root scripts.
**Produced:** workspace files, three packages, root `tsconfig.base.json`, `.gitignore`, `.nvmrc`. Decisions not in the task: the API runs TypeScript directly with Node's type stripping (`node --watch src/index.ts`) instead of a build step; `concurrently` for `pnpm dev`, with a `minimumReleaseAgeExclude` entry for it in `pnpm-workspace.yaml`.
**Verify before trusting:** `pnpm install`, `pnpm -r typecheck`, `pnpm -r lint` pass; no dependency beyond those asked for; both apps resolve `@stridecheck/shared`.
**Human review:** TODO (your words: what you checked, anything you removed or changed. Decide whether to keep the `concurrently` release-age exemption or pin an older version instead.)

## 2026-11-08 · S0.2 Local database
**Asked:** Docker Compose Postgres with a second database for tests, and `.env.example`.
**Produced:** `docker-compose.yml`, `docker/postgres/init/01-create-test-database.sql`, `.env.example`, a "Run locally" section in the README.
**Verify before trusting:** both databases exist after `docker compose up -d`; `.env` is git-ignored; `.env.example` contains placeholders only.
**Human review:** TODO

## 2026-11-10 · S0.3 Full Prisma schema and first migration
**Asked:** the eight models in SPEC §3 exactly, with their constraints and indexes, and the first migration.
**Produced:** `apps/api/prisma/schema.prisma`, the `init` migration, `apps/api/prisma.config.ts`, a `postinstall` that runs `prisma generate`. Decisions not in the task: Prisma 7.10.1 (stable) instead of the 8.0 release candidate that npm's `latest` tag pointed at; install scripts approved only for `prisma` and `@prisma/engines`; generated client written to `apps/api/src/generated/prisma` and kept out of git; no `onDelete` rules (Prisma defaults). Flagged, not added: `@prisma/adapter-pg` and `pg`, needed once application code creates a client.
**Verify before trusting:** the migration SQL has six unique indexes and three plain indexes; `checkInDate` is a `DATE` column; `prisma migrate status` reports the database up to date.
**Human review:** TODO (your words). Two things worth recording because they happened before the prompt was run: (1) the schema prompt, drafted with an AI assistant, was checked against the spec before use, which found an extra `createdAt` on `Questionnaire`, a missing unique constraint on `patientRef`, and, from asking why only two tables had indexes, a missing index on `PatientProfile.clinicianUserId` for the clinician list query; all three were corrected in the spec and the prompt. (2) The assistant then advised pinning Node 24; Node 26 is the current LTS and was already pinned in the repo, so that advice was rejected.

## 2026-11-11 · S0.4 Working agreements for Claude Code
**Asked:** the Claude Code working agreements: root and web `CLAUDE.md`, deny rules and a Stop hook in `.claude/settings.json`, the `next-task` and `finish-task` skills, and the three docs.
**Produced:** `CLAUDE.md`, `apps/web/CLAUDE.md` (imports `@AGENTS.md`), `.claude/settings.json`, `.claude/hooks/check.sh`, `.claude/skills/next-task/SKILL.md`, `.claude/skills/finish-task/SKILL.md`, `docs/SPEC.md`, `docs/BACKLOG.md`, `docs/ai-use.md`. All were already in the working tree, untracked, when this check began; this session verified them and did not write them. Decisions not in the task: the hook logic lives in a separate script that checks only `apps/` and `packages/`, skips when they match `HEAD` or when a fingerprint of the changes matches the last passing run (cached in `node_modules/.cache/stridecheck-last-check`), and lets the turn end once it has already sent Claude back, so it cannot loop; seven deny rules (reading `.env` and `.env.local`; editing `docs/SPEC.md`, the Prisma schema and the migrations; `git commit` and `git push`); `finish-task` can be run only by the human (`disable-model-invocation`); `apps/web/CLAUDE.md` adds three web rules beyond the import (same-origin fetch helper, SPEC §7 built as you go, ESLint 9 in web and 10 elsewhere). The Stop hook was tested by adding `const x: number = "a"` to `packages/shared/src/index.ts`: it reported TS2322 and kept the turn open, let the turn end on the second stop, and the line was then removed. The Done clause "`/next-task` reports S0.5 or S1.1" can hold only after this box is ticked, because `/next-task` takes the first unticked task.
**Verify before trusting:** whether the deny rules also stop shell commands (`cat .env`, `sed -i` on the schema or migrations); the assistant believes they cover only the Read and Edit tools, so decide whether Bash patterns or a PreToolUse hook are needed. That `/permissions` lists all seven deny rules: you saw that dialog, the assistant did not. `.claude/settings.local.json` is ignored only by your global git ignore, not by the repo's `.gitignore`.
**Human review:**
