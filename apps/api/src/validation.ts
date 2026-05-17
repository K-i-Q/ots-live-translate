import {
  isSourceLanguage,
  isTargetLanguage,
  validateRealtimeSessionRequest,
  type RealtimeSessionRequest
} from "@ots-live-translate/shared";
import { z } from "zod";

export const SUPPORTED_VOICES = [
  "alloy",
  "ash",
  "ballad",
  "cedar",
  "coral",
  "echo",
  "marin",
  "sage",
  "shimmer",
  "verse"
] as const;

const realtimeSessionOptionsSchema = z.object({
  instructions: z.string().trim().min(1).max(2000).optional(),
  voice: z.enum(SUPPORTED_VOICES).optional(),
  model: z
    .string()
    .trim()
    .min(1)
    .max(128)
    .regex(/^gpt-[a-z0-9._:-]+$/i, "Model must be an OpenAI GPT model id")
    .optional()
});

export type RealtimeSessionOptions = z.infer<
  typeof realtimeSessionOptionsSchema
>;

export interface ValidatedRealtimeSessionRequest
  extends RealtimeSessionRequest,
    RealtimeSessionOptions {}

export function validateCreateSessionRequest(
  body: unknown
):
  | { ok: true; value: ValidatedRealtimeSessionRequest }
  | { ok: false; details: unknown } {
  const base = validateRealtimeSessionRequest(body);
  const options = realtimeSessionOptionsSchema.safeParse(body);

  if (!base.ok || !base.value || !options.success) {
    return {
      ok: false,
      details: {
        languageErrors: base.errors,
        optionErrors: options.success ? undefined : options.error.flatten()
      }
    };
  }

  return {
    ok: true,
    value: {
      ...base.value,
      ...options.data
    }
  };
}

const chunkTranslationSchema = z.object({
  sourceLanguage: z.custom<RealtimeSessionRequest["sourceLanguage"]>(isSourceLanguage),
  targetLanguage: z.custom<RealtimeSessionRequest["targetLanguage"]>(isTargetLanguage),
  audioBase64: z.string().min(1),
  mimeType: z.string().min(1).max(128),
  previousText: z.string().max(2000).optional()
});

export type ValidatedChunkTranslationRequest = z.infer<
  typeof chunkTranslationSchema
>;

export function validateChunkTranslationRequest(
  body: unknown
):
  | { ok: true; value: ValidatedChunkTranslationRequest }
  | { ok: false; details: unknown } {
  const parsed = chunkTranslationSchema.safeParse(body);

  if (!parsed.success) {
    return {
      ok: false,
      details: parsed.error.flatten()
    };
  }

  return {
    ok: true,
    value: parsed.data
  };
}
