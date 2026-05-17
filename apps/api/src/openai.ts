import {
  getLanguageLabel,
  type RealtimeSessionResponse
} from "@ots-live-translate/shared";
import { OPENAI_REALTIME_CLIENT_SECRET_URL, type ApiConfig } from "./config.js";
import type {
  ValidatedChunkTranslationRequest,
  ValidatedRealtimeSessionRequest
} from "./validation.js";

export class OpenAiRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly details?: unknown
  ) {
    super(message);
    this.name = "OpenAiRequestError";
  }
}

const OPENAI_FETCH_ATTEMPTS = 3;

interface OpenAiClientSecretResponse {
  value?: string;
  expires_at?: number;
  client_secret?: {
    value?: string;
    expires_at?: number;
  };
  session?: {
    model?: string;
  };
}

interface OpenAiTranscriptionResponse {
  text?: string;
}

interface OpenAiChatCompletionResponse {
  choices?: Array<{
    message?: {
      content?: string | null;
    };
  }>;
}

interface OpenAiErrorResponse {
  error?: {
    message?: string;
    type?: string;
    code?: string;
  };
}

function toRealtimeTranslationLanguage(language: string): string {
  return language.split("-")[0] ?? language;
}

export function buildRealtimeClientSecretPayload(
  input: ValidatedRealtimeSessionRequest,
  config: Pick<ApiConfig, "realtimeModel" | "clientSecretTtlSeconds">
) {
  return {
    expires_after: {
      anchor: "created_at",
      seconds: config.clientSecretTtlSeconds
    },
    session: {
      model: input.model ?? config.realtimeModel,
      audio: {
        output: {
          language: toRealtimeTranslationLanguage(input.targetLanguage)
        }
      }
    }
  };
}

function normalizeClientSecretResponse(
  data: OpenAiClientSecretResponse,
  request: ValidatedRealtimeSessionRequest,
  model: string
): RealtimeSessionResponse {
  const clientSecret = data.value ?? data.client_secret?.value;
  const expiresAtSeconds = data.expires_at ?? data.client_secret?.expires_at;

  if (!clientSecret || !expiresAtSeconds) {
    throw new OpenAiRequestError(
      "OpenAI response did not include a usable realtime client secret.",
      502,
      data
    );
  }

  return {
    clientSecret,
    expiresAt: new Date(expiresAtSeconds * 1000).toISOString(),
    model: data.session?.model ?? model,
    sourceLanguage: request.sourceLanguage,
    targetLanguage: request.targetLanguage
  };
}

export async function createRealtimeClientSecret(
  input: ValidatedRealtimeSessionRequest,
  config: ApiConfig
): Promise<RealtimeSessionResponse> {
  if (!config.openAiApiKey) {
    throw new OpenAiRequestError("OPENAI_API_KEY is not configured.", 500);
  }

  const model = input.model ?? config.realtimeModel;
  const response = await openAiFetch(OPENAI_REALTIME_CLIENT_SECRET_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.openAiApiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(buildRealtimeClientSecretPayload(input, config))
  });

  const data = (await response.json().catch(() => undefined)) as
    | OpenAiClientSecretResponse
    | undefined;

  if (!response.ok) {
    throw new OpenAiRequestError(
      "OpenAI realtime client secret request failed.",
      response.status,
      data
    );
  }

  if (!data) {
    throw new OpenAiRequestError("OpenAI returned an empty response.", 502);
  }

  return normalizeClientSecretResponse(data, input, model);
}

export interface ChunkTranslationResponse {
  sourceText: string;
  translatedText: string;
  audioBase64?: string;
  mimeType?: string;
}

export async function translateSpeechChunk(
  input: ValidatedChunkTranslationRequest,
  config: ApiConfig
): Promise<ChunkTranslationResponse> {
  if (!config.openAiApiKey) {
    throw new OpenAiRequestError("OPENAI_API_KEY is not configured.", 500);
  }

  const sourceText = await transcribeChunk(input, config);
  if (!sourceText || sourceText.length < 2) {
    return {
      sourceText: "",
      translatedText: ""
    };
  }

  const translatedText = await translateText(sourceText, input, config);
  if (!translatedText) {
    return {
      sourceText,
      translatedText: ""
    };
  }

  const audio = await synthesizeSpeech(translatedText, config);
  return {
    sourceText,
    translatedText,
    audioBase64: audio.toString("base64"),
    mimeType: "audio/mpeg"
  };
}

async function transcribeChunk(
  input: ValidatedChunkTranslationRequest,
  config: ApiConfig
): Promise<string> {
  const formData = new FormData();
  const buffer = Buffer.from(input.audioBase64, "base64");
  const blob = new Blob([buffer], { type: input.mimeType });
  formData.append("file", blob, "chunk.webm");
  formData.append("model", config.transcriptionModel);
  if (input.sourceLanguage !== "auto") {
    formData.append("language", input.sourceLanguage.split("-")[0]);
  }
  if (input.previousText) {
    formData.append("prompt", input.previousText.slice(-1000));
  }

  const response = await openAiFetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.openAiApiKey}`
    },
    body: formData
  });

  const data = (await response.json().catch(() => undefined)) as
    | OpenAiTranscriptionResponse
    | undefined;

  if (!response.ok) {
    const detailMessage = getOpenAiErrorMessage(data);
    if (response.status === 400) {
      console.warn(
        `Skipping untranscribable audio chunk${detailMessage ? `: ${detailMessage}` : "."}`
      );
      return "";
    }

    throw new OpenAiRequestError(
      `OpenAI transcription request failed (${response.status}${detailMessage ? `: ${detailMessage}` : ""}).`,
      response.status,
      data
    );
  }

  return data?.text?.trim() ?? "";
}

function getOpenAiErrorMessage(data: unknown): string | undefined {
  if (!data || typeof data !== "object" || !("error" in data)) {
    return undefined;
  }

  const error = (data as OpenAiErrorResponse).error;
  return typeof error?.message === "string" ? error.message : undefined;
}

async function translateText(
  sourceText: string,
  input: ValidatedChunkTranslationRequest,
  config: ApiConfig
): Promise<string> {
  const target = getLanguageLabel(input.targetLanguage);
  const source =
    input.sourceLanguage === "auto"
      ? "the detected spoken language"
      : getLanguageLabel(input.sourceLanguage);

  const response = await openAiFetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.openAiApiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: config.textModel,
      temperature: 0.2,
      messages: [
        {
          role: "system",
          content: [
            `Translate from ${source} to ${target}.`,
            "Return only the translated sentence fragment.",
            "Keep names, product names, and technical terms natural.",
            "Do not explain or add commentary."
          ].join(" ")
        },
        {
          role: "user",
          content: sourceText
        }
      ]
    })
  });

  const data = (await response.json().catch(() => undefined)) as
    | OpenAiChatCompletionResponse
    | undefined;

  if (!response.ok) {
    throw new OpenAiRequestError(
      "OpenAI translation request failed.",
      response.status,
      data
    );
  }

  return data?.choices?.[0]?.message?.content?.trim() ?? "";
}

async function synthesizeSpeech(text: string, config: ApiConfig): Promise<Buffer> {
  const response = await openAiFetch("https://api.openai.com/v1/audio/speech", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.openAiApiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: config.speechModel,
      voice: "marin",
      input: text.slice(0, 1800),
      response_format: "mp3",
      speed: 1.08,
      instructions: "Speak clearly in Brazilian Portuguese with a natural narrator tone."
    })
  });

  if (!response.ok) {
    const details = await response.json().catch(() => undefined);
    throw new OpenAiRequestError(
      "OpenAI speech request failed.",
      response.status,
      details
    );
  }

  return Buffer.from(await response.arrayBuffer());
}

async function openAiFetch(url: string, init: RequestInit): Promise<Response> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= OPENAI_FETCH_ATTEMPTS; attempt += 1) {
    try {
      return await fetch(url, init);
    } catch (error) {
      lastError = error;
      console.warn(
        `OpenAI fetch failed on attempt ${attempt}/${OPENAI_FETCH_ATTEMPTS}.`,
        error
      );

      if (attempt < OPENAI_FETCH_ATTEMPTS) {
        await wait(350 * attempt);
      }
    }
  }

  throw lastError;
}

function wait(delayMs: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, delayMs));
}
