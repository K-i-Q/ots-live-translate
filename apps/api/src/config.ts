import "dotenv/config";

export const DEFAULT_REALTIME_MODEL = "gpt-realtime-translate";
export const OPENAI_REALTIME_CLIENT_SECRET_URL =
  "https://api.openai.com/v1/realtime/translations/client_secrets";

export interface ApiConfig {
  port: number;
  openAiApiKey: string | undefined;
  realtimeModel: string;
  textModel: string;
  transcriptionModel: string;
  speechModel: string;
  clientSecretTtlSeconds: number;
  corsOrigins: string[];
}

const DEFAULT_CORS_ORIGINS = [
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "chrome-extension://*"
];

function parsePositiveInteger(value: string | undefined, fallback: number) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function parseTtl(value: string | undefined) {
  const parsed = parsePositiveInteger(value, 600);
  return Math.min(Math.max(parsed, 10), 7200);
}

function parseCorsOrigins(value: string | undefined) {
  if (!value) {
    return DEFAULT_CORS_ORIGINS;
  }

  const origins = value
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  return origins.length > 0 ? origins : DEFAULT_CORS_ORIGINS;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ApiConfig {
  return {
    port: parsePositiveInteger(env.API_PORT ?? env.PORT, 8787),
    openAiApiKey: env.OPENAI_API_KEY,
    realtimeModel: env.OPENAI_REALTIME_MODEL ?? DEFAULT_REALTIME_MODEL,
    textModel: env.OPENAI_TEXT_MODEL ?? "gpt-4o-mini",
    transcriptionModel: env.OPENAI_TRANSCRIPTION_MODEL ?? "whisper-1",
    speechModel: env.OPENAI_SPEECH_MODEL ?? "gpt-4o-mini-tts",
    clientSecretTtlSeconds: parseTtl(env.OPENAI_REALTIME_SECRET_TTL_SECONDS),
    corsOrigins: parseCorsOrigins(env.API_CORS_ORIGINS)
  };
}
