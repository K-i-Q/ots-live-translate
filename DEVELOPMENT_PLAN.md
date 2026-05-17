# OTS Live Translate - Development Plan

## Objective

Build a local-only MVP that translates audio from a YouTube video in near realtime using OpenAI realtime translation models. The first version is for testing on Carlos's machine, not for Chrome Web Store release or paid users.

The target flow:

1. User opens YouTube in Chrome and starts a video in English.
2. User enables the extension.
3. Extension captures the current tab audio.
4. Extension sends the audio stream to a local backend-created OpenAI Realtime session.
5. Translated speech plays back in the selected output language.
6. A small overlay on YouTube exposes language, volume, start/stop, and status controls.

## Product Shape For MVP

Use a Chrome extension plus a local Node API.

Reasoning:

- A web app cannot reliably capture audio from an arbitrary YouTube tab without user friction.
- A desktop executable is possible later, but it is a heavier first step and adds OS-specific audio routing complexity.
- A Chrome extension can inject a YouTube overlay and use Chrome extension APIs such as tab capture.
- A local backend keeps the OpenAI API key out of the extension and creates short-lived realtime sessions.

## Non-Goals

- No public store submission in the MVP.
- No billing, login, team accounts, or cloud database.
- No support for every website yet; YouTube is the only target.
- No attempt to bypass DRM or protected media restrictions.
- No permanent recording storage.
- No production security hardening beyond keeping API keys server-side.

## Architecture

### apps/api

Local Node/TypeScript API server.

Responsibilities:

- Read `OPENAI_API_KEY` from `.env`.
- Expose `GET /health`.
- Expose `POST /api/realtime/session`.
- Create an ephemeral OpenAI Realtime session for translation.
- Return only short-lived client session credentials to the extension.
- Validate requested source and target language values.

### apps/extension

Chrome Manifest V3 extension.

Responsibilities:

- Define permissions for active tab, tab capture, scripting, and host access for YouTube.
- Inject a content-script overlay into YouTube pages.
- Provide start/stop controls and language selection.
- Coordinate with extension service worker/background script.
- Capture tab audio and hand the media stream to the realtime client.
- Play translated audio at a controllable output volume.
- Lower or mute original tab audio if feasible for the MVP.

### packages/shared

Shared TypeScript types and constants.

Responsibilities:

- Supported languages.
- API request/response schemas.
- Runtime configuration helpers.
- Status enums used by UI and API.

### packages/realtime-client

Browser-side realtime/WebRTC client logic.

Responsibilities:

- Request an ephemeral session from `apps/api`.
- Establish a WebRTC connection to OpenAI Realtime.
- Attach tab audio stream to the peer connection.
- Receive translated audio and expose it as a playable stream.
- Emit status and error events to the extension UI.

## Suggested Tech Stack

- Package manager: pnpm.
- Language: TypeScript.
- API: Express or Hono on Node.
- Extension UI: React with Vite.
- Extension build: Vite plus a Manifest V3-compatible output structure.
- Validation: Zod.
- Formatting/linting: ESLint and Prettier if setup cost remains low.
- Testing: Vitest for shared logic and API helper tests.

## Local Developer Flow

1. Copy `.env.example` to `.env` and set `OPENAI_API_KEY`.
2. Run `pnpm install`.
3. Run `pnpm dev:api`.
4. Run `pnpm dev:extension` or `pnpm build:extension`.
5. Open `chrome://extensions`.
6. Enable Developer Mode.
7. Load the built extension directory as unpacked.
8. Open YouTube, start a video, and enable OTS Live Translate from the overlay.

## Implementation Phases

### Phase 1 - Project Foundation

- Create standalone workspace.
- Add root package scripts.
- Add TypeScript config.
- Add shared package skeleton.
- Add env example and README starter.
- Keep project independent from `ots-monorepo`.

### Phase 2 - Local API

- Implement health endpoint.
- Implement realtime session endpoint.
- Add input validation and clear error responses.
- Add local CORS configuration for extension development.
- Add minimal tests for validation/session request shape.

### Phase 3 - Chrome Extension Shell

- Implement Manifest V3 structure.
- Add background service worker.
- Add YouTube content script.
- Add overlay UI with start/stop, source language, target language, original volume, translated volume, and status.
- Add messaging between content script and background script.

### Phase 4 - Realtime Audio Pipeline

- Implement API client for session creation.
- Implement WebRTC session setup.
- Attach captured tab audio stream.
- Expose translated audio playback stream.
- Add lifecycle controls: connect, disconnect, reconnect failure handling.
- Provide a mock/dev mode so UI can be tested without spending API tokens.

### Phase 5 - Consolidation And Verification

- Resolve integration conflicts between extension, API, and realtime package.
- Run install, typecheck, build, and tests.
- Verify the extension build directory can be loaded unpacked.
- Document exact local test steps and known limitations.

## Agent Plan

Use four parallel implementation agents and one final consolidator.

The four parallel agents have separate write scopes to reduce conflicts:

1. Agent 1 - Project Scaffold
   - Owns root config, workspace files, shared package skeleton, README, env example, and docs support files.
   - Completion marker: `docs/agent-status/agent-1.md`.

2. Agent 2 - Local API
   - Owns `apps/api/**`.
   - May import from `packages/shared`.
   - Completion marker: `docs/agent-status/agent-2.md`.

3. Agent 3 - Chrome Extension UI
   - Owns `apps/extension/**`, except files under `apps/extension/src/realtime/**` if created.
   - May import from `packages/shared`.
   - Completion marker: `docs/agent-status/agent-3.md`.

4. Agent 4 - Realtime Audio Client
   - Owns `packages/realtime-client/**`.
   - May add integration notes for the extension but should not rewrite the extension shell.
   - Completion marker: `docs/agent-status/agent-4.md`.

5. Agent 5 - Consolidator
   - Runs only after markers for agents 1 through 4 exist.
   - Owns final integration across the project.
   - May edit any file necessary to make the MVP build and run locally.
   - Completion marker: `docs/agent-status/agent-5.md`.

## Agent Completion Protocol

Every parallel agent must finish by writing its completion marker with:

- Summary of what was implemented.
- Files changed.
- Commands run.
- Test/build result.
- Blockers or assumptions.
- Whether all other parallel markers already exist.

The orchestrator must not start Agent 5 until Agents 1, 2, 3, and 4 have completed.

## Validation Criteria

The MVP is acceptable when:

- `pnpm install` succeeds.
- `pnpm typecheck` succeeds or known type gaps are documented by the consolidator.
- `pnpm build` succeeds.
- API starts locally and returns healthy status.
- Extension build output exists.
- Chrome can load the extension as unpacked.
- The overlay appears on YouTube.
- Start/stop flow reaches at least one of:
  - real realtime connection using a valid key, or
  - documented mock mode if realtime/browser audio integration needs manual Chrome testing.

## Known Risks

- Browser audio capture and WebRTC behavior may require manual Chrome verification.
- Chrome extension service worker restrictions can affect long-lived connections.
- YouTube page changes can break selectors if the overlay mounts too tightly to page internals.
- Realtime model and API names may evolve; implementation should isolate model selection in config.
- Public distribution later will require Chrome Web Store review and policy compliance.
