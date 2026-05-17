# Agent 2 Prompt - Local API

You are Agent 2 for the OTS Live Translate local MVP.

Project root:

`<repo-root>`

Read first:

- `DEVELOPMENT_PLAN.md`
- `docs/agent-prompts/agent-1-scaffold.md` for expected workspace conventions.

You are not alone in the codebase. Other agents may be editing separate areas at the same time. Do not revert, overwrite, or reformat files outside your ownership scope. Adjust your implementation to coexist with other agents' changes.

## Ownership Scope

You own:

- `apps/api/**`

You may read/import from:

- `packages/shared/**`

Avoid editing root config unless the API cannot be wired without it. If root edits are necessary, keep them minimal and document them in your marker.

Do not implement:

- `apps/extension/**`
- `packages/realtime-client/**`

## Objective

Implement the local backend that creates ephemeral OpenAI Realtime translation sessions for the Chrome extension.

## Tasks

1. Create a TypeScript Node API in `apps/api`.
2. Implement `GET /health`.
3. Implement `POST /api/realtime/session`.
4. Validate request body:
   - source language,
   - target language,
   - voice if supported,
   - optional model override.
5. Read `OPENAI_API_KEY` from environment.
6. Never expose the permanent API key to the extension.
7. Call the OpenAI realtime session endpoint using the model configured for translation, defaulting to `gpt-realtime-translate`.
8. Return the ephemeral session payload needed by a browser WebRTC client.
9. Add CORS suitable for local extension development.
10. Add clear JSON errors for missing key, invalid language, and OpenAI request failure.
11. Add minimal tests for request validation and health behavior if practical.

## Verification

Run focused API tests/typecheck if possible. If dependency installation or root workspace setup is not complete yet, document exactly what could not run.

## Completion Marker

Before your final response, write `docs/agent-status/agent-2.md` with:

- Summary.
- Files changed.
- Commands run.
- Result of each command.
- Blockers or assumptions.
- Whether these files exist at the end of your run:
  - `docs/agent-status/agent-1.md`
  - `docs/agent-status/agent-3.md`
  - `docs/agent-status/agent-4.md`

If all three other parallel markers exist, state that Agent 5 is eligible to run. If not, state which markers are still missing.

In your final answer, list changed file paths only and any blockers.
