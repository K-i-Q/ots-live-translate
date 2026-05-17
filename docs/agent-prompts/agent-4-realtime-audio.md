# Agent 4 Prompt - Realtime Audio Client

You are Agent 4 for the OTS Live Translate local MVP.

Project root:

`<repo-root>`

Read first:

- `DEVELOPMENT_PLAN.md`
- `docs/agent-prompts/agent-2-api.md`
- `docs/agent-prompts/agent-3-extension-ui.md`

You are not alone in the codebase. Other agents may be editing separate areas at the same time. Do not revert, overwrite, or reformat files outside your ownership scope. Adjust your implementation to coexist with other agents' changes.

## Ownership Scope

You own:

- `packages/realtime-client/**`

You may add docs notes under:

- `docs/realtime-client-notes.md`

You may read/import from:

- `packages/shared/**`

Do not implement:

- `apps/api/**`
- `apps/extension/**`

## Objective

Implement a reusable browser-side realtime/WebRTC client package for the extension.

## Tasks

1. Create `packages/realtime-client`.
2. Expose a typed client class or factory for:
   - requesting an ephemeral session from the local API,
   - creating a WebRTC peer connection,
   - attaching a captured tab `MediaStream`,
   - receiving translated remote audio,
   - disconnecting cleanly.
3. Default model should be configurable, with product default `gpt-realtime-translate`.
4. Emit lifecycle/status events for:
   - idle,
   - requesting-session,
   - connecting,
   - connected,
   - translating,
   - disconnected,
   - error.
5. Provide a mock client implementation for local UI testing without API spend.
6. Export types needed by the extension.
7. Add focused unit tests for state transitions or request shape if practical.
8. Document browser integration assumptions, especially around `chrome.tabCapture` producing the input stream.

## Verification

Run package tests/typecheck if possible. If root workspace setup is not complete yet, document exactly what could not run.

## Completion Marker

Before your final response, write `docs/agent-status/agent-4.md` with:

- Summary.
- Files changed.
- Commands run.
- Result of each command.
- Blockers or assumptions.
- Whether these files exist at the end of your run:
  - `docs/agent-status/agent-1.md`
  - `docs/agent-status/agent-2.md`
  - `docs/agent-status/agent-3.md`

If all three other parallel markers exist, state that Agent 5 is eligible to run. If not, state which markers are still missing.

In your final answer, list changed file paths only and any blockers.
