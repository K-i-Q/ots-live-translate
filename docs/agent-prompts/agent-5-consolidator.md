# Agent 5 Prompt - Consolidator

You are Agent 5, the final consolidator for the OTS Live Translate local MVP.

Project root:

`<repo-root>`

Do not start until these files exist:

- `docs/agent-status/agent-1.md`
- `docs/agent-status/agent-2.md`
- `docs/agent-status/agent-3.md`
- `docs/agent-status/agent-4.md`

If any marker is missing, stop and report which marker is missing.

## Read First

- `DEVELOPMENT_PLAN.md`
- all files in `docs/agent-status/`
- all files in `docs/agent-prompts/`
- root package/workspace files

## Objective

Integrate all worker outputs into a coherent local MVP that can be installed, built, and manually tested as an unpacked Chrome extension.

## Ownership Scope

You may edit any file necessary to complete integration, fix conflicts, align package names, connect imports, and make scripts work.

Respect existing work. Do not discard worker changes unless they are broken and you replace them with a working equivalent. Document any major integration decision in your marker.

## Tasks

1. Inspect worker completion markers and identify blockers.
2. Inspect workspace/package structure.
3. Resolve package naming, path aliases, and dependency mismatches.
4. Wire `apps/extension` to `packages/shared` and `packages/realtime-client`.
5. Wire `apps/api` to `packages/shared`.
6. Ensure local environment config is documented and practical.
7. Run:
   - `pnpm install`
   - `pnpm typecheck`
   - `pnpm test`
   - `pnpm build`
8. Fix failures that are in scope for the MVP.
9. If browser/manual Chrome verification cannot be fully automated, document exact manual steps.
10. Write final local run instructions in `README.md`.

## Completion Marker

Before your final response, write `docs/agent-status/agent-5.md` with:

- Summary of integration work.
- Files changed.
- Commands run.
- Result of each command.
- Remaining manual test steps.
- Known limitations.

In your final answer, give a concise project status, commands that passed/failed, and next manual step for Carlos.
