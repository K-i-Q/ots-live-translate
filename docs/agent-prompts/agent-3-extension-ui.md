# Agent 3 Prompt - Chrome Extension UI

You are Agent 3 for the OTS Live Translate local MVP.

Project root:

`<repo-root>`

Read first:

- `DEVELOPMENT_PLAN.md`
- `docs/agent-prompts/agent-1-scaffold.md`
- `docs/agent-prompts/agent-4-realtime-audio.md`

You are not alone in the codebase. Other agents may be editing separate areas at the same time. Do not revert, overwrite, or reformat files outside your ownership scope. Adjust your implementation to coexist with other agents' changes.

## Ownership Scope

You own:

- `apps/extension/**`

Coordinate by contract with:

- `packages/shared/**`
- `packages/realtime-client/**`

Avoid placing realtime implementation under `apps/extension/src/realtime/**`; Agent 4 owns the reusable realtime client package.

Do not implement:

- `apps/api/**`
- `packages/realtime-client/**`

## Objective

Create the Chrome Manifest V3 extension shell and YouTube overlay UI.

## Tasks

1. Create a Vite/React/TypeScript extension app in `apps/extension`.
2. Add Manifest V3 config for local unpacked loading.
3. Add permissions needed for active tab, tab capture, scripting, storage, and YouTube host access.
4. Add a background service worker.
5. Add a YouTube content script that mounts a small overlay.
6. Overlay controls:
   - start/stop,
   - source language,
   - target language,
   - original volume,
   - translated volume,
   - status indicator,
   - compact/expanded hover behavior.
7. Add message contracts between content script and background worker.
8. Prepare integration points for `packages/realtime-client`.
9. Include a mock/dev state so the overlay can be inspected before realtime is fully connected.
10. Keep UI dense, practical, and not marketing-style.

## Verification

Run extension build/typecheck if possible. If the realtime package is not ready yet, use a typed adapter/interface and document the integration assumption.

## Completion Marker

Before your final response, write `docs/agent-status/agent-3.md` with:

- Summary.
- Files changed.
- Commands run.
- Result of each command.
- Blockers or assumptions.
- Whether these files exist at the end of your run:
  - `docs/agent-status/agent-1.md`
  - `docs/agent-status/agent-2.md`
  - `docs/agent-status/agent-4.md`

If all three other parallel markers exist, state that Agent 5 is eligible to run. If not, state which markers are still missing.

In your final answer, list changed file paths only and any blockers.
