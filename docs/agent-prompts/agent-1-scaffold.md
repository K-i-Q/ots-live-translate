# Agent 1 Prompt - Project Scaffold

You are Agent 1 for the OTS Live Translate local MVP.

Project root:

`<repo-root>`

Read first:

- `DEVELOPMENT_PLAN.md`

You are not alone in the codebase. Other agents may be editing separate areas at the same time. Do not revert, overwrite, or reformat files outside your ownership scope. Adjust your implementation to coexist with other agents' changes.

## Ownership Scope

You own:

- Root workspace/config files.
- `README.md`
- `.env.example`
- `package.json`
- `pnpm-workspace.yaml`
- root `tsconfig*.json`
- root lint/format/test config if needed.
- `packages/shared/**`
- lightweight docs support files if needed.

Do not implement:

- `apps/api/**`
- `apps/extension/**`
- `packages/realtime-client/**`

## Objective

Create the standalone TypeScript workspace foundation for the local MVP.

## Tasks

1. Initialize a pnpm workspace layout.
2. Add root scripts for:
   - `dev:api`
   - `dev:extension`
   - `build`
   - `typecheck`
   - `test`
3. Add `.env.example` with `OPENAI_API_KEY`, local API port, and extension-facing API base URL.
4. Create `packages/shared` with:
   - supported source/target language constants,
   - shared request/response types,
   - status types,
   - simple validation helpers that can be used by API and extension.
5. Add a concise README with local setup steps and MVP constraints.
6. Keep all implementation independent from `ots-monorepo`.

## Verification

Run whatever commands are available after your changes. If dependencies are not installed yet, document that clearly.

## Completion Marker

Before your final response, write `docs/agent-status/agent-1.md` with:

- Summary.
- Files changed.
- Commands run.
- Result of each command.
- Blockers or assumptions.
- Whether these files exist at the end of your run:
  - `docs/agent-status/agent-2.md`
  - `docs/agent-status/agent-3.md`
  - `docs/agent-status/agent-4.md`

If all three other parallel markers exist, state that Agent 5 is eligible to run. If not, state which markers are still missing.

In your final answer, list changed file paths only and any blockers.
