import {
  DEFAULT_SOURCE_LANGUAGE,
  DEFAULT_TARGET_LANGUAGE,
  SOURCE_LANGUAGES as SHARED_SOURCE_LANGUAGES,
  SUPPORTED_LANGUAGES,
  type SourceLanguage,
  type TargetLanguage
} from "@ots-live-translate/shared";

export const OTS_EXTENSION_SOURCE = "ots-live-translate-extension";

export type TranslationStatus =
  | "idle"
  | "requesting-session"
  | "capturing-tab"
  | "connecting"
  | "connected"
  | "translating"
  | "stopping"
  | "disconnected"
  | "error";

export interface LanguageOption {
  code: SourceLanguage | TargetLanguage;
  label: string;
}

export const SOURCE_LANGUAGES: LanguageOption[] = SHARED_SOURCE_LANGUAGES.map((language) => ({ ...language }));

export const TARGET_LANGUAGES: Array<{ code: TargetLanguage; label: string }> = SUPPORTED_LANGUAGES.map((language) => ({ ...language }));

export interface TranslationSettings {
  sourceLanguage: SourceLanguage;
  targetLanguage: TargetLanguage;
  originalVolume: number;
  translatedVolume: number;
  audioEnabled: boolean;
  captionsEnabled: boolean;
  realtimeMode: "live" | "mock";
}

export interface ExtensionState {
  settings: TranslationSettings;
  status: TranslationStatus;
  active: boolean;
  error?: string | undefined;
  mockMode: boolean;
  capturedStreamId?: string | undefined;
  captionText?: string | undefined;
}

export type ContentToBackgroundMessage =
  | {
      source: typeof OTS_EXTENSION_SOURCE;
      type: "OTS_GET_STATE";
    }
  | {
      source: typeof OTS_EXTENSION_SOURCE;
      type: "OTS_START_TRANSLATION";
      settings: TranslationSettings;
    }
  | {
      source: typeof OTS_EXTENSION_SOURCE;
      type: "OTS_STOP_TRANSLATION";
    }
  | {
      source: typeof OTS_EXTENSION_SOURCE;
      type: "OTS_UPDATE_SETTINGS";
      settings: TranslationSettings;
    };

export type BackgroundToContentMessage = {
  source: typeof OTS_EXTENSION_SOURCE;
  type: "OTS_STATE_CHANGED";
  state: ExtensionState;
};

export type BackgroundToOffscreenMessage =
  | {
      source: typeof OTS_EXTENSION_SOURCE;
      type: "OTS_OFFSCREEN_START";
      tabId: number;
      streamId: string;
      settings: TranslationSettings;
    }
  | {
      source: typeof OTS_EXTENSION_SOURCE;
      type: "OTS_OFFSCREEN_STOP";
      tabId: number;
    }
  | {
      source: typeof OTS_EXTENSION_SOURCE;
      type: "OTS_OFFSCREEN_UPDATE_SETTINGS";
      tabId: number;
      settings: TranslationSettings;
    };

export type OffscreenToBackgroundMessage = {
  source: typeof OTS_EXTENSION_SOURCE;
  type: "OTS_OFFSCREEN_STATE";
  tabId: number;
  state: Pick<ExtensionState, "active" | "error" | "mockMode" | "status"> & Pick<Partial<ExtensionState>, "captionText">;
};

export type BackgroundResponse =
  | { ok: true; state: ExtensionState }
  | { ok: false; error: string; state: ExtensionState };

export const DEFAULT_SETTINGS: TranslationSettings = {
  sourceLanguage: DEFAULT_SOURCE_LANGUAGE,
  targetLanguage: DEFAULT_TARGET_LANGUAGE,
  originalVolume: 0,
  translatedVolume: 100,
  audioEnabled: true,
  captionsEnabled: true,
  realtimeMode: "live"
};

export const DEFAULT_STATE: ExtensionState = {
  settings: DEFAULT_SETTINGS,
  status: "idle",
  active: false,
  mockMode: true
};
