@AGENTS.md

## StrideCheck web app

- The browser is same-origin: call relative `/api/v1/...` paths through the one fetch helper. Never hard-code a host. Server state goes through TanStack Query.
- Build to the accessibility requirements in SPEC §7 as you go: visible labels, `fieldset`/`legend` for grouped inputs, keyboard operation with visible focus, text alongside any colour or icon signal, a text summary for every chart.
- ESLint here is version 9 because `eslint-config-next` requires it; the other packages use 10. Leave both as they are.
