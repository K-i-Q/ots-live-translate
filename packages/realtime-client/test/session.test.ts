import { describe, expect, it } from "vitest";
import {
  DEFAULT_REALTIME_MODEL,
  createRealtimeSessionRequest,
  parseRealtimeSessionCredentials,
} from "../src";

describe("createRealtimeSessionRequest", () => {
  it("applies the product default model", () => {
    expect(
      createRealtimeSessionRequest({
        sourceLanguage: "en",
        targetLanguage: "pt-BR",
      }),
    ).toEqual({
      sourceLanguage: "en",
      targetLanguage: "pt-BR",
      model: DEFAULT_REALTIME_MODEL,
    });
  });

  it("preserves voice and model overrides", () => {
    expect(
      createRealtimeSessionRequest({
        sourceLanguage: "en",
        targetLanguage: "es",
        voice: "alloy",
        model: "custom-model",
      }),
    ).toEqual({
      sourceLanguage: "en",
      targetLanguage: "es",
      voice: "alloy",
      model: "custom-model",
    });
  });
});

describe("parseRealtimeSessionCredentials", () => {
  it("accepts OpenAI-style nested client secret responses", () => {
    expect(
      parseRealtimeSessionCredentials({
        model: "gpt-realtime-translate",
        client_secret: {
          value: "ek_test",
          expires_at: 123,
        },
      }),
    ).toEqual({
      clientSecret: "ek_test",
      expiresAt: 123,
      model: "gpt-realtime-translate",
    });
  });

  it("accepts API-normalized camelCase responses", () => {
    expect(parseRealtimeSessionCredentials({ clientSecret: "ek_test" })).toEqual({
      clientSecret: "ek_test",
      expiresAt: undefined,
      model: undefined,
    });
  });

  it("rejects responses without a client secret", () => {
    expect(() => parseRealtimeSessionCredentials({})).toThrow(/client secret/);
  });
});
