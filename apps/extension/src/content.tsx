import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  BackgroundResponse,
  BackgroundToContentMessage,
  ContentToBackgroundMessage,
  DEFAULT_STATE,
  ExtensionState,
  OTS_EXTENSION_SOURCE,
  SOURCE_LANGUAGES,
  TARGET_LANGUAGES,
  TranslationSettings
} from "./contracts";

const ROOT_ID = "ots-live-translate-root";
const STYLE_ID = "ots-live-translate-style";

function mountOverlay(): void {
  if (document.getElementById(ROOT_ID)) {
    return;
  }

  const host = document.createElement("div");
  host.id = ROOT_ID;
  document.documentElement.appendChild(host);

  const shadow = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = styles;
  shadow.appendChild(style);

  const app = document.createElement("div");
  shadow.appendChild(app);
  createRoot(app).render(<Overlay />);
}

function Overlay(): JSX.Element {
  const [state, setState] = useState<ExtensionState>(DEFAULT_STATE);
  const [expanded, setExpanded] = useState(false);
  const busy = ["requesting-session", "capturing-tab", "connecting", "stopping"].includes(state.status);
  const statusLabel = useMemo(() => formatStatus(state), [state]);

  useEffect(() => {
    void sendMessage({ source: OTS_EXTENSION_SOURCE, type: "OTS_GET_STATE" }).then((response) => {
      if (response.ok) {
        setState(response.state);
      }
    });

    const listener = (message: BackgroundToContentMessage): void => {
      if (message.source === OTS_EXTENSION_SOURCE && message.type === "OTS_STATE_CHANGED") {
        setState(message.state);
      }
    };

    chrome.runtime.onMessage.addListener(listener);
    return () => chrome.runtime.onMessage.removeListener(listener);
  }, []);

  const updateSettings = (settings: TranslationSettings): void => {
    setState((current) => ({ ...current, settings }));
    void sendMessage({ source: OTS_EXTENSION_SOURCE, type: "OTS_UPDATE_SETTINGS", settings }).then((response) => {
      setState(response.state);
    });
  };

  const onStartStop = (): void => {
    const message: ContentToBackgroundMessage = state.active
      ? { source: OTS_EXTENSION_SOURCE, type: "OTS_STOP_TRANSLATION" as const }
      : { source: OTS_EXTENSION_SOURCE, type: "OTS_START_TRANSLATION" as const, settings: state.settings };

    void sendMessage(message).then((response) => {
      setState(response.state);
    });
  };

  return (
    <>
      <section
        aria-label="OTS Live Translate"
        className={expanded ? "ots-panel is-expanded" : "ots-panel"}
        onMouseEnter={() => setExpanded(true)}
        onMouseLeave={() => setExpanded(false)}
        onFocus={() => setExpanded(true)}
      >
        <div className="ots-topline">
          <div className="ots-title">
            <span className={`ots-dot ots-dot-${statusTone(state.status)}`} />
            <span>OTS Translate</span>
          </div>
          <button className={state.active ? "ots-button ots-button-stop" : "ots-button"} disabled={busy} onClick={onStartStop}>
            {state.active ? "Stop" : "Start"}
          </button>
        </div>

        <div className="ots-status" title={state.error}>
          {statusLabel}
        </div>

        <div className="ots-controls" aria-hidden={!expanded}>
          <label>
            <span>From</span>
            <select
              value={state.settings.sourceLanguage}
              onChange={(event) => updateSettings({ ...state.settings, sourceLanguage: event.target.value as TranslationSettings["sourceLanguage"] })}
            >
              {SOURCE_LANGUAGES.map((language) => (
                <option key={language.code} value={language.code}>
                  {language.label}
                </option>
              ))}
            </select>
          </label>

          <label>
            <span>To</span>
            <select
              value={state.settings.targetLanguage}
              onChange={(event) => updateSettings({ ...state.settings, targetLanguage: event.target.value as TranslationSettings["targetLanguage"] })}
            >
              {TARGET_LANGUAGES.map((language) => (
                <option key={language.code} value={language.code}>
                  {language.label}
                </option>
              ))}
            </select>
          </label>

          <ToggleControl
            label="Audio"
            checked={state.settings.audioEnabled}
            onChange={(audioEnabled) => updateSettings({ ...state.settings, audioEnabled })}
          />
          <ToggleControl
            label="Captions"
            checked={state.settings.captionsEnabled}
            onChange={(captionsEnabled) => updateSettings({ ...state.settings, captionsEnabled })}
          />

          <VolumeControl
            label="Original"
            value={state.settings.originalVolume}
            onChange={(originalVolume) => updateSettings({ ...state.settings, originalVolume })}
          />
          <VolumeControl
            label="Translated"
            value={state.settings.translatedVolume}
            disabled={!state.settings.audioEnabled}
            onChange={(translatedVolume) => updateSettings({ ...state.settings, translatedVolume })}
          />

          <label className="ots-mode">
            <span>Mode</span>
            <select
              value={state.settings.realtimeMode}
              onChange={(event) =>
                updateSettings({
                  ...state.settings,
                  realtimeMode: event.target.value as TranslationSettings["realtimeMode"]
                })
              }
            >
              <option value="live">Realtime</option>
              <option value="mock">Mock</option>
            </select>
          </label>

          <div className="ots-meta">
            <span>{state.mockMode ? "Mock mode" : "Realtime"}</span>
            <span>{state.capturedStreamId ? "Tab audio ready" : "No stream yet"}</span>
          </div>
        </div>
      </section>

      {state.active && state.settings.captionsEnabled && state.captionText ? (
        <div aria-live="polite" className="ots-caption">
          {state.captionText}
        </div>
      ) : null}
    </>
  );
}

function VolumeControl({
  label,
  value,
  disabled = false,
  onChange
}: {
  label: string;
  value: number;
  disabled?: boolean;
  onChange: (value: number) => void;
}): JSX.Element {
  return (
    <label className="ots-range">
      <span>{label}</span>
      <input disabled={disabled} min="0" max="100" type="range" value={value} onChange={(event) => onChange(Number(event.target.value))} />
      <output>{value}%</output>
    </label>
  );
}

function ToggleControl({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }): JSX.Element {
  return (
    <label className="ots-toggle">
      <span>{label}</span>
      <input checked={checked} type="checkbox" onChange={(event) => onChange(event.target.checked)} />
    </label>
  );
}

async function sendMessage(message: ContentToBackgroundMessage): Promise<BackgroundResponse> {
  return chrome.runtime.sendMessage(message);
}

function formatStatus(state: ExtensionState): string {
  if (state.status === "error") {
    return state.error ?? "Extension error";
  }

  return state.status
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function statusTone(status: ExtensionState["status"]): "idle" | "active" | "busy" | "error" {
  if (status === "error") {
    return "error";
  }
  if (["requesting-session", "capturing-tab", "connecting", "stopping"].includes(status)) {
    return "busy";
  }
  if (["connected", "translating"].includes(status)) {
    return "active";
  }
  return "idle";
}

const styles = `
:host {
  all: initial;
  color-scheme: dark;
  font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
}

*, *::before, *::after {
  box-sizing: border-box;
}

.ots-panel {
  position: fixed;
  top: 84px;
  right: 18px;
  z-index: 2147483647;
  width: 190px;
  max-width: calc(100vw - 32px);
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 8px;
  background: rgba(18, 20, 23, 0.94);
  box-shadow: 0 16px 42px rgba(0, 0, 0, 0.38);
  color: #f4f7fb;
  font-size: 12px;
  letter-spacing: 0;
  transition: width 140ms ease, border-color 140ms ease;
}

.ots-panel.is-expanded,
.ots-panel:focus-within {
  width: 286px;
  border-color: rgba(89, 191, 255, 0.42);
}

.ots-topline {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 9px;
}

.ots-title {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 7px;
  font-weight: 700;
  line-height: 1;
  white-space: nowrap;
}

.ots-dot {
  width: 8px;
  height: 8px;
  flex: 0 0 8px;
  border-radius: 999px;
  background: #828995;
}

.ots-dot-active { background: #38d17f; }
.ots-dot-busy { background: #f4b84f; }
.ots-dot-error { background: #ff5c70; }

.ots-button {
  min-width: 58px;
  height: 28px;
  border: 0;
  border-radius: 6px;
  background: #1d8cf8;
  color: #fff;
  cursor: pointer;
  font: inherit;
  font-weight: 700;
}

.ots-button:hover:not(:disabled) {
  background: #3aa1ff;
}

.ots-button:disabled {
  cursor: wait;
  opacity: 0.64;
}

.ots-button-stop {
  background: #d9475c;
}

.ots-button-stop:hover:not(:disabled) {
  background: #ef5c70;
}

.ots-status {
  padding: 0 9px 9px;
  color: #b8c1cc;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ots-controls {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 9px;
  max-height: 0;
  padding: 0 9px;
  opacity: 0;
  pointer-events: none;
  transition: max-height 150ms ease, opacity 120ms ease, padding 150ms ease;
}

.is-expanded .ots-controls,
.ots-panel:focus-within .ots-controls {
  max-height: 340px;
  padding: 0 9px 10px;
  opacity: 1;
  pointer-events: auto;
}

label {
  display: grid;
  gap: 4px;
  min-width: 0;
  color: #cdd5df;
  font-size: 11px;
  font-weight: 700;
}

select,
input[type="range"] {
  width: 100%;
}

select {
  height: 28px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: 6px;
  background: #242a31;
  color: #f4f7fb;
  font: inherit;
  font-weight: 600;
}

.ots-range {
  grid-column: 1 / -1;
  grid-template-columns: 72px 1fr 42px;
  align-items: center;
  gap: 8px;
}

.ots-range input:disabled {
  opacity: 0.45;
}

.ots-toggle {
  height: 30px;
  grid-template-columns: 1fr auto;
  align-items: center;
  gap: 8px;
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.06);
  padding: 6px 8px;
}

.ots-toggle input {
  width: 16px;
  height: 16px;
  margin: 0;
  accent-color: #2fbf87;
}

.ots-mode {
  grid-column: 1 / -1;
}

.ots-range input {
  accent-color: #2fbf87;
}

output {
  color: #eef2f7;
  font-variant-numeric: tabular-nums;
  text-align: right;
}

.ots-meta {
  grid-column: 1 / -1;
  display: flex;
  justify-content: space-between;
  gap: 8px;
  color: #8d98a7;
  font-size: 11px;
}

.ots-caption {
  position: fixed;
  display: -webkit-box;
  left: 50%;
  bottom: calc(env(safe-area-inset-bottom) + 72px);
  z-index: 2147483647;
  max-width: min(900px, calc(100vw - 48px));
  max-height: calc(22px * 1.35 * 3 + 16px);
  transform: translateX(-50%);
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  border-radius: 6px;
  background: rgba(0, 0, 0, 0.86);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.36);
  color: #fff;
  font-size: 22px;
  font-weight: 800;
  letter-spacing: 0;
  line-height: 1.35;
  overflow: hidden;
  padding: 8px 14px;
  pointer-events: none;
  text-align: center;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.9);
  white-space: pre-line;
}

@media (max-width: 640px) {
  .ots-caption {
    bottom: calc(env(safe-area-inset-bottom) + 54px);
    max-width: calc(100vw - 24px);
    max-height: calc(18px * 1.35 * 3 + 14px);
    font-size: 18px;
    padding: 7px 10px;
  }
}
`;

mountOverlay();
