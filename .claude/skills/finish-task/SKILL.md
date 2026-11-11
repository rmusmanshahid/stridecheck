---
description: Verify a finished task against its Done condition and docs/SPEC.md, then log it in docs/ai-use.md and tick it in docs/BACKLOG.md.
argument-hint: "<task id>"
disable-model-invocation: true
allowed-tools: Bash(pnpm typecheck) Bash(pnpm lint) Bash(pnpm test) Bash(git status *) Bash(git diff *)
---

## Working tree

!`git status --short`

!`git diff --stat HEAD`

## Steps

1. Read task `$ARGUMENTS` in `docs/BACKLOG.md` and the `docs/SPEC.md` sections it names.
2. Run `pnpm typecheck`, `pnpm lint` and `pnpm test`, then the task's Done condition. Show each command and its result. Never report a failure or a skipped check as a pass.
3. Compare the diff with the task and the spec. List: anything the task asked for that is missing; anything built that the task did not ask for; any rule in SPEC §6 (security) or §7 (accessibility) the change touches and does not meet.
4. If step 2 or 3 found a problem, report it and stop. Do not log and do not tick.
5. Otherwise append this entry to the end of `docs/ai-use.md`, then tick the task's box in `docs/BACKLOG.md`:

   ```
   ## YYYY-MM-DD · <task id> <task title>
   **Asked:** one sentence.
   **Produced:** the files created or changed, and every decision you made that the task did not specify.
   **Verify before trusting:** the two or three things most worth checking by hand.
   **Human review:**
   ```

   Leave "Human review" empty; the human writes it.
6. End with, for each test added in this task, the one-line change to the code that should make that test fail, so the human can check the test is real.
