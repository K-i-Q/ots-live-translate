# OTS Live Translate

Open source local MVP for translating YouTube tab audio in near realtime with a Chrome Manifest V3 extension and a local Node API.

The extension captures audio from a YouTube tab, sends it to a local API that creates short-lived OpenAI Realtime sessions, and plays the translated audio back in the browser overlay. The long-lived OpenAI API key stays on your machine and is never bundled into the extension.

## Status

This is an experimental local prototype, not a hosted SaaS product and not a Chrome Web Store release. It is useful for local testing, demos, and further product development.

## Features

- Chrome Manifest V3 extension for YouTube pages.
- In-page overlay with translation controls.
- Tab audio capture through Chrome `tabCapture` and an offscreen document.
- Mock mode for testing audio capture without OpenAI usage.
- Realtime mode using short-lived OpenAI Realtime client secrets.
- Adjustable original and translated audio volumes.
- Local-only Node API so the OpenAI API key is not exposed to the browser extension.
- Shared TypeScript packages for contracts, language metadata, and realtime client behavior.

## Repository Layout

```text
apps/api                 Local Node API that creates OpenAI Realtime sessions
apps/extension           Chrome MV3 extension and YouTube overlay
packages/realtime-client Browser-side WebRTC/realtime client helpers
packages/shared          Shared contracts, status values, and language helpers
docs/                    Development notes, agent prompts, and status records
```

## Security Model

- Keep `.env` local. It is ignored by git.
- Never put `OPENAI_API_KEY` in extension code, content scripts, HTML, screenshots, docs, or commits.
- The extension talks only to the local API configured by `VITE_API_BASE_URL`.
- The local API creates short-lived Realtime client secrets and returns those to the extension.
- `.env.example` contains placeholders only.
- `node_modules`, build outputs, logs, coverage, and TypeScript build info are ignored.

Before publishing changes, run a secret scan such as:

```sh
rg -n --hidden --glob '!**/node_modules/**' --glob '!**/dist/**' --glob '!.git/**' --glob '!.env' --glob '!.env.*' "sk-|OPENAI_API_KEY=|Bearer |gho_" .
```

Only placeholder values should appear outside ignored `.env` files.

## Requirements

- macOS, Linux, or Windows
- Node.js 20 or newer
- pnpm
- Google Chrome
- OpenAI API key with Realtime API access

## Environment

Create a local environment file:

```sh
cp .env.example .env
```

Edit `.env`:

```sh
OPENAI_API_KEY=your_openai_api_key_here
API_PORT=8787
VITE_API_BASE_URL=http://localhost:8787
OPENAI_REALTIME_MODEL=gpt-realtime-translate
OPENAI_REALTIME_SECRET_TTL_SECONDS=600
```

| Variable | Purpose |
| --- | --- |
| `OPENAI_API_KEY` | Long-lived OpenAI API key used only by the local API. |
| `API_PORT` | Port for the local API. Defaults to `8787`. |
| `VITE_API_BASE_URL` | Local API URL compiled into the extension bundle. |
| `OPENAI_REALTIME_MODEL` | Realtime translation model requested by the API. |
| `OPENAI_REALTIME_SECRET_TTL_SECONDS` | Lifetime for short-lived client secrets. |

## Install

```sh
pnpm install
```

## Develop

Start the local API:

```sh
pnpm dev:api
```

In another terminal, build/watch the extension:

```sh
pnpm dev:extension
```

The extension output is generated in:

```text
apps/extension/dist
```

## Load The Extension In Chrome

1. Open `chrome://extensions`.
2. Enable **Developer mode**.
3. Click **Load unpacked**.
4. Select `apps/extension/dist`.
5. Open a YouTube video page.
6. Use the `OTS Live Translate` overlay to start/stop translation.

Reload the unpacked extension after rebuilding.

## Manual Verification

1. Confirm the API is running:

   ```sh
   curl http://localhost:8787/health
   ```

2. Open a YouTube video.
3. Confirm the overlay appears near the page edge.
4. Choose source and target languages.
5. Use `Mock` mode first to verify capture and playback without API usage.
6. Switch to `Realtime` mode.
7. Click **Start**.
8. Confirm the status moves through:

   ```text
   Requesting Session -> Capturing Tab -> Connecting -> Connected -> Translating
   ```

9. Adjust original and translated volume sliders.
10. Click **Stop** and confirm the status returns to disconnected.

## Commands

```sh
pnpm dev:api        # Start the local API in watch mode
pnpm dev:extension  # Build/watch the Chrome extension
pnpm build          # Build all workspace packages
pnpm typecheck      # Typecheck all packages
pnpm test           # Run tests
```

## Troubleshooting

### The overlay does not appear

- Confirm the extension was loaded from `apps/extension/dist`.
- Confirm the active tab URL is `https://www.youtube.com/...` or `https://youtube.com/...`.
- Reload the unpacked extension after rebuilding.
- Refresh the YouTube tab.

### Realtime mode fails

- Confirm `.env` exists.
- Confirm `OPENAI_API_KEY` is set in `.env`.
- Confirm the local API is running on `VITE_API_BASE_URL`.
- Rebuild the extension after changing `VITE_API_BASE_URL`.
- Check the API terminal for OpenAI or CORS errors.

### Mock mode works but Realtime has no audio

- Check microphone/tab audio permissions in Chrome.
- Confirm the local API returned a Realtime client secret.
- Confirm the selected model has Realtime translation access.

### The extension cannot reach the local API

- Confirm `curl http://localhost:8787/health` works.
- Confirm `VITE_API_BASE_URL` points to the same origin.
- Rebuild and reload the extension.

## Open Source Notes

This repository is public and MIT licensed. The workspace packages are still marked private where appropriate to prevent accidental npm publishing; that does not affect the GitHub repository visibility or license.

## License

MIT. See [LICENSE](./LICENSE).
