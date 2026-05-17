import {
  BackgroundResponse,
  BackgroundToContentMessage,
  BackgroundToOffscreenMessage,
  ContentToBackgroundMessage,
  DEFAULT_SETTINGS,
  DEFAULT_STATE,
  ExtensionState,
  OffscreenToBackgroundMessage,
  OTS_EXTENSION_SOURCE,
  TranslationSettings
} from "./contracts";

const OFFSCREEN_DOCUMENT_PATH = "offscreen.html";
const SETTINGS_STORAGE_KEY = "ots-live-translate-settings";

const sessionStateByTab = new Map<number, ExtensionState>();
let settingsCache: TranslationSettings | null = null;
let settingsLoadPromise: Promise<TranslationSettings> | null = null;

chrome.action.onClicked.addListener((tab) => {
  const tabId = tab.id;
  if (tabId === undefined) {
    return;
  }

  void toggleTranslationFromAction(tabId).catch((error: unknown) => {
    const messageText = error instanceof Error ? error.message : "Unexpected extension action error.";
    updateState(tabId, { status: "error", active: false, error: messageText });
  });
});

chrome.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
  if (isOffscreenMessage(message)) {
    handleOffscreenState(message);
    return false;
  }

  if (!isContentMessage(message)) {
    return false;
  }

  const tabId = sender.tab?.id;
  if (tabId === undefined) {
    sendResponse(toErrorResponse("Unable to resolve the active YouTube tab.", getState(-1)));
    return false;
  }

  void handleContentMessage(tabId, message)
    .then((state) => sendResponse({ ok: true, state } satisfies BackgroundResponse))
    .catch((error: unknown) => {
      const messageText = error instanceof Error ? error.message : "Unexpected extension error.";
      const state = updateState(tabId, { status: "error", active: false, error: messageText });
      sendResponse(toErrorResponse(messageText, state));
    });

  return true;
});

chrome.tabs.onRemoved.addListener((tabId) => {
  void stopOffscreenSession(tabId);
  sessionStateByTab.delete(tabId);
});

async function handleContentMessage(tabId: number, message: ContentToBackgroundMessage): Promise<ExtensionState> {
  switch (message.type) {
    case "OTS_GET_STATE":
      return getHydratedState(tabId);
    case "OTS_UPDATE_SETTINGS": {
      const settings = clampSettings(message.settings);
      await persistSettings(settings);
      const state = updateState(tabId, {
        settings,
        mockMode: settings.realtimeMode === "mock"
      });
      if (state.active) {
        await sendOffscreenMessage({
          source: OTS_EXTENSION_SOURCE,
          type: "OTS_OFFSCREEN_UPDATE_SETTINGS",
          tabId,
          settings
        });
      }
      return state;
    }
    case "OTS_START_TRANSLATION":
      return startTranslation(tabId, message.settings);
    case "OTS_STOP_TRANSLATION":
      return stopTranslation(tabId);
  }
}

async function toggleTranslationFromAction(tabId: number): Promise<ExtensionState> {
  const current = await getHydratedState(tabId);
  if (current.active) {
    return stopTranslation(tabId);
  }

  return startTranslation(tabId, current.settings);
}

async function startTranslation(tabId: number, settingsInput: TranslationSettings): Promise<ExtensionState> {
  const settings = clampSettings(settingsInput);
  await persistSettings(settings);
  updateState(tabId, {
    active: true,
    captionText: undefined,
    capturedStreamId: undefined,
    error: undefined,
    settings,
    mockMode: settings.realtimeMode === "mock",
    status: "requesting-session"
  });

  const streamId = await requestTabStreamId(tabId);
  updateState(tabId, { capturedStreamId: streamId, status: "capturing-tab" });

  await ensureOffscreenDocument();
  await sendOffscreenMessage({
    source: OTS_EXTENSION_SOURCE,
    type: "OTS_OFFSCREEN_START",
    tabId,
    streamId,
    settings
  });

  return getState(tabId);
}

async function stopTranslation(tabId: number): Promise<ExtensionState> {
  updateState(tabId, { status: "stopping" });
  await stopOffscreenSession(tabId);
  return updateState(tabId, {
    active: false,
    captionText: undefined,
    capturedStreamId: undefined,
    error: undefined,
    status: "disconnected"
  });
}

async function stopOffscreenSession(tabId: number): Promise<void> {
  await sendOffscreenMessage({
    source: OTS_EXTENSION_SOURCE,
    type: "OTS_OFFSCREEN_STOP",
    tabId
  }).catch(() => undefined);
}

function handleOffscreenState(message: OffscreenToBackgroundMessage): void {
  updateState(message.tabId, message.state);
}

function getState(tabId: number): ExtensionState {
  return sessionStateByTab.get(tabId) ?? { ...DEFAULT_STATE, settings: { ...(settingsCache ?? DEFAULT_STATE.settings) } };
}

async function getHydratedState(tabId: number): Promise<ExtensionState> {
  const existing = sessionStateByTab.get(tabId);
  if (existing) {
    return existing;
  }

  const settings = await readPersistedSettings();
  return updateState(tabId, {
    settings,
    mockMode: settings.realtimeMode === "mock"
  });
}

function updateState(tabId: number, patch: Partial<ExtensionState>): ExtensionState {
  const previous = getState(tabId);
  const next = {
    ...previous,
    ...patch,
    settings: patch.settings ? { ...patch.settings } : previous.settings
  };

  sessionStateByTab.set(tabId, next);
  notifyTab(tabId, next);
  return next;
}

async function requestTabStreamId(tabId: number): Promise<string> {
  if (!chrome.tabCapture?.getMediaStreamId) {
    throw new Error("Chrome tabCapture.getMediaStreamId is unavailable.");
  }

  return new Promise((resolve, reject) => {
    chrome.tabCapture.getMediaStreamId({ targetTabId: tabId }, (streamId) => {
      const lastError = chrome.runtime.lastError;
      if (lastError) {
        reject(new Error(lastError.message));
        return;
      }

      if (!streamId) {
        reject(new Error("Chrome did not return a tab audio stream id."));
        return;
      }

      resolve(streamId);
    });
  });
}

async function ensureOffscreenDocument(): Promise<void> {
  if (!chrome.offscreen?.createDocument) {
    throw new Error("Chrome offscreen documents are unavailable.");
  }

  if (chrome.offscreen.hasDocument && (await chrome.offscreen.hasDocument())) {
    return;
  }

  await chrome.offscreen.createDocument({
    url: OFFSCREEN_DOCUMENT_PATH,
    reasons: [chrome.offscreen.Reason.USER_MEDIA],
    justification: "Capture YouTube tab audio, connect it to OpenAI Realtime, and play translated audio."
  });
}

async function sendOffscreenMessage(message: BackgroundToOffscreenMessage): Promise<void> {
  await chrome.runtime.sendMessage(message);
}

function notifyTab(tabId: number, state: ExtensionState): void {
  const message: BackgroundToContentMessage = {
    source: OTS_EXTENSION_SOURCE,
    type: "OTS_STATE_CHANGED",
    state
  };

  chrome.tabs.sendMessage(tabId, message).catch(() => undefined);
}

function clampSettings(settings: TranslationSettings): TranslationSettings {
  return {
    sourceLanguage: settings.sourceLanguage,
    targetLanguage: settings.targetLanguage,
    originalVolume: clampPercent(settings.originalVolume),
    translatedVolume: clampPercent(settings.translatedVolume),
    audioEnabled: settings.audioEnabled,
    captionsEnabled: settings.captionsEnabled,
    realtimeMode: settings.realtimeMode
  };
}

function normalizeSettings(settings: Partial<TranslationSettings> | undefined): TranslationSettings {
  return clampSettings({
    ...DEFAULT_SETTINGS,
    ...(settings ?? {})
  });
}

async function readPersistedSettings(): Promise<TranslationSettings> {
  if (settingsCache) {
    return settingsCache;
  }

  settingsLoadPromise ??= chrome.storage.local
    .get(SETTINGS_STORAGE_KEY)
    .then((items: Record<string, unknown>) => {
      const rawSettings = items[SETTINGS_STORAGE_KEY];
      settingsCache = normalizeSettings(isSettingsObject(rawSettings) ? rawSettings : undefined);
      return settingsCache;
    })
    .catch(() => {
      settingsCache = { ...DEFAULT_SETTINGS };
      return settingsCache;
    });

  return settingsLoadPromise;
}

async function persistSettings(settings: TranslationSettings): Promise<void> {
  settingsCache = { ...settings };
  settingsLoadPromise = Promise.resolve(settingsCache);
  await chrome.storage.local.set({ [SETTINGS_STORAGE_KEY]: settingsCache }).catch(() => undefined);
}

function isSettingsObject(value: unknown): value is Partial<TranslationSettings> {
  return Boolean(value && typeof value === "object");
}

function clampPercent(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function isContentMessage(message: unknown): message is ContentToBackgroundMessage {
  return Boolean(
    message &&
      typeof message === "object" &&
      "source" in message &&
      message.source === OTS_EXTENSION_SOURCE &&
      "type" in message &&
      typeof message.type === "string" &&
      message.type.startsWith("OTS_") &&
      !message.type.startsWith("OTS_OFFSCREEN_")
  );
}

function isOffscreenMessage(message: unknown): message is OffscreenToBackgroundMessage {
  return Boolean(
    message &&
      typeof message === "object" &&
      "source" in message &&
      message.source === OTS_EXTENSION_SOURCE &&
      "type" in message &&
      message.type === "OTS_OFFSCREEN_STATE"
  );
}

function toErrorResponse(error: string, state: ExtensionState): BackgroundResponse {
  return { ok: false, error, state };
}
