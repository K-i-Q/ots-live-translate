# Realtime Client Integration Notes

`@ots-live-translate/realtime-client` is a browser-side package for the Chrome extension offscreen audio flow.

## Live Client

Use `OpenAIRealtimeAudioClient` with a captured tab `MediaStream`.

```ts
import { OpenAIRealtimeAudioClient } from "@ots-live-translate/realtime-client";

const client = new OpenAIRealtimeAudioClient({
  apiBaseUrl: "http://localhost:8787",
  sourceLanguage: "en",
  targetLanguage: "pt-BR",
});

client.on("status", ({ status }) => {
  // Send status to the overlay.
});

client.on("remote-stream", ({ stream }) => {
  // Attach to an HTMLAudioElement or route through Web Audio for volume control.
});

await client.connect({ inputStream: capturedTabStream });
```

The local API is expected to expose `POST /api/realtime/session` and return either an OpenAI-style response with `client_secret.value` or a normalized `{ clientSecret }` field. The permanent OpenAI API key must stay server-side.

## Chrome Audio Assumptions

- `chrome.tabCapture.getMediaStreamId` should produce a stream id for the active YouTube tab.
- The Manifest V3 service worker cannot own long-lived DOM/audio playback, so the extension creates `offscreen.html`.
- The offscreen document converts the tab stream id into a `MediaStream`, plays the captured original audio locally, and passes the stream to `client.connect({ inputStream })`.
- The client does not stop the original captured tracks by default on disconnect. Set `stopInputTracksOnDisconnect: true` if the extension wants the package to own track cleanup.
- Remote translated audio is emitted as a `MediaStream` through the `remote-stream` event. The extension owns playback, translated volume, and any original-tab muting/lowering behavior.

## Mock Client

Use `MockRealtimeAudioClient` when testing UI without API calls or OpenAI spend. It emits the same status sequence and returns an audio-only clone of the input stream.
