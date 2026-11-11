---
description: Pick up the next open task from docs/BACKLOG.md and plan it against docs/SPEC.md before any code is written.
argument-hint: "[task id]"
disable-model-invocation: true
---

1. Read `docs/BACKLOG.md`. Take task `$ARGUMENTS` if one was given; otherwise the first unticked task. If that task is marked "(human task)", say what the human needs to do, offer to explain each step, and stop.
2. Read only the sections of `docs/SPEC.md` the task names or clearly touches. Do not read the whole file.
3. Look at the code the task will change.
4. Report in under 25 lines:
   - the task id and title, and its Done condition
   - the files you will create or change
   - the SPEC §8 test numbers this task adds
   - the dependencies you will add
   - anything in the task that conflicts with the spec or with the code as it stands
   - what you will deliberately not do
5. Wait for approval before changing any file.
