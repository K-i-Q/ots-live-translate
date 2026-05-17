export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number]["code"];
export type SourceLanguage = SupportedLanguage | "auto";
export type TargetLanguage = SupportedLanguage;

export const SUPPORTED_LANGUAGES = [
  { code: "en", label: "English" },
  { code: "pt-BR", label: "Portuguese (Brazil)" },
  { code: "es", label: "Spanish" },
  { code: "fr", label: "French" },
  { code: "de", label: "German" },
  { code: "it", label: "Italian" },
  { code: "ja", label: "Japanese" },
  { code: "ko", label: "Korean" }
] as const;

export const SOURCE_LANGUAGES = [
  { code: "auto", label: "Auto detect" },
  ...SUPPORTED_LANGUAGES
] as const;

export const DEFAULT_SOURCE_LANGUAGE: SourceLanguage = "en";
export const DEFAULT_TARGET_LANGUAGE: TargetLanguage = "pt-BR";

export const TRANSLATION_STATUSES = [
  "idle",
  "starting",
  "capturing",
  "connecting",
  "translating",
  "stopping",
  "error"
] as const;

export type TranslationStatus = (typeof TRANSLATION_STATUSES)[number];

export interface RealtimeSessionRequest {
  sourceLanguage: SourceLanguage;
  targetLanguage: TargetLanguage;
}

export interface RealtimeSessionResponse {
  clientSecret: string;
  expiresAt: string;
  model: string;
  sourceLanguage: SourceLanguage;
  targetLanguage: TargetLanguage;
}

export interface ApiErrorResponse {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface HealthResponse {
  ok: true;
  service: "ots-live-translate-api";
  timestamp: string;
}

export interface ValidationResult<T> {
  ok: boolean;
  value?: T;
  errors?: string[];
}

export function isSupportedLanguage(value: unknown): value is SupportedLanguage {
  return typeof value === "string" && SUPPORTED_LANGUAGES.some((language) => language.code === value);
}

export function isSourceLanguage(value: unknown): value is SourceLanguage {
  return value === "auto" || isSupportedLanguage(value);
}

export function isTargetLanguage(value: unknown): value is TargetLanguage {
  return isSupportedLanguage(value);
}

export function isTranslationStatus(value: unknown): value is TranslationStatus {
  return typeof value === "string" && TRANSLATION_STATUSES.includes(value as TranslationStatus);
}

export function validateRealtimeSessionRequest(value: unknown): ValidationResult<RealtimeSessionRequest> {
  if (!isRecord(value)) {
    return { ok: false, errors: ["Request body must be an object."] };
  }

  const errors: string[] = [];
  const sourceLanguage = value.sourceLanguage;
  const targetLanguage = value.targetLanguage;

  if (!isSourceLanguage(sourceLanguage)) {
    errors.push("sourceLanguage must be one of SOURCE_LANGUAGES.");
  }

  if (!isTargetLanguage(targetLanguage)) {
    errors.push("targetLanguage must be one of SUPPORTED_LANGUAGES.");
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const validSourceLanguage = sourceLanguage as SourceLanguage;
  const validTargetLanguage = targetLanguage as TargetLanguage;

  return {
    ok: true,
    value: {
      sourceLanguage: validSourceLanguage,
      targetLanguage: validTargetLanguage
    }
  };
}

export function getLanguageLabel(code: SourceLanguage | TargetLanguage): string {
  return SOURCE_LANGUAGES.find((language) => language.code === code)?.label ?? code;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
