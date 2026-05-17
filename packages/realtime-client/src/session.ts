import type {
  RealtimeSessionCredentials,
  RealtimeSessionRequest,
  RealtimeSessionResponse,
} from "./types";
import { DEFAULT_REALTIME_MODEL } from "./types";

export function createRealtimeSessionRequest(
  request: RealtimeSessionRequest,
): Required<Pick<RealtimeSessionRequest, "sourceLanguage" | "targetLanguage" | "model">> &
  Pick<RealtimeSessionRequest, "instructions" | "voice"> {
  return {
    sourceLanguage: request.sourceLanguage,
    targetLanguage: request.targetLanguage,
    model: request.model ?? DEFAULT_REALTIME_MODEL,
    ...(request.instructions ? { instructions: request.instructions } : {}),
    ...(request.voice ? { voice: request.voice } : {}),
  };
}

export async function requestRealtimeSession(
  apiBaseUrl: string,
  request: RealtimeSessionRequest,
  fetchImpl: typeof fetch = fetch,
): Promise<RealtimeSessionResponse> {
  const response = await fetchImpl(joinUrl(apiBaseUrl, "/api/realtime/session"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(createRealtimeSessionRequest(request)),
  });

  if (!response.ok) {
    throw new Error(`Realtime session request failed with ${response.status}`);
  }

  const raw: unknown = await response.json();
  const credentials = parseRealtimeSessionCredentials(raw);

  return {
    ...credentials,
    raw,
  };
}

export function parseRealtimeSessionCredentials(raw: unknown): RealtimeSessionCredentials {
  if (!isRecord(raw)) {
    throw new Error("Realtime session response was not an object");
  }

  const directSecret = raw.clientSecret;
  const snakeSecret = raw.client_secret;
  const nestedSecret = isRecord(raw.client_secret) ? raw.client_secret.value : undefined;
  const nestedCamelSecret = isRecord(raw.clientSecret) ? raw.clientSecret.value : undefined;
  const clientSecret = firstString(directSecret, snakeSecret, nestedSecret, nestedCamelSecret);

  if (!clientSecret) {
    throw new Error("Realtime session response did not include a client secret");
  }

  const expiresAt =
    firstNumber(
      raw.expiresAt,
      raw.expires_at,
      isRecord(raw.client_secret) ? raw.client_secret.expires_at : undefined,
      isRecord(raw.clientSecret) ? raw.clientSecret.expiresAt : undefined,
    ) ?? undefined;

  return {
    clientSecret,
    ...(expiresAt === undefined ? {} : { expiresAt }),
    ...optionalStringProperty("model", firstString(raw.model)),
  };
}

function joinUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/+$/, "")}/${path.replace(/^\/+/, "")}`;
}

function firstString(...values: unknown[]): string | undefined {
  return values.find((value): value is string => typeof value === "string" && value.length > 0);
}

function firstNumber(...values: unknown[]): number | undefined {
  return values.find((value): value is number => typeof value === "number" && Number.isFinite(value));
}

function optionalStringProperty<TKey extends string>(
  key: TKey,
  value: string | undefined,
): Partial<Record<TKey, string>> {
  return value === undefined ? {} : { [key]: value } as Record<TKey, string>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
