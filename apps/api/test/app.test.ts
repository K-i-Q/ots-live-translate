import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import type { ApiConfig } from "../src/config.js";

function testConfig(overrides: Partial<ApiConfig> = {}): ApiConfig {
  return {
    port: 8787,
    openAiApiKey: "test-key",
    realtimeModel: "gpt-realtime-translate",
    textModel: "gpt-4o-mini",
    transcriptionModel: "whisper-1",
    speechModel: "gpt-4o-mini-tts",
    clientSecretTtlSeconds: 600,
    corsOrigins: ["*"],
    ...overrides
  };
}

describe("api app", () => {
  it("returns health status", async () => {
    const response = await request(createApp(testConfig())).get("/health");

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      ok: true,
      service: "ots-live-translate-api"
    });
    expect(response.body.timestamp).toEqual(expect.any(String));
  });

  it("rejects invalid realtime session languages", async () => {
    const response = await request(createApp(testConfig()))
      .post("/api/realtime/session")
      .send({
        sourceLanguage: "xx",
        targetLanguage: "pt-BR"
      });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("invalid_request");
  });

  it("rejects requests when OPENAI_API_KEY is missing", async () => {
    const response = await request(
      createApp(testConfig({ openAiApiKey: undefined }))
    )
      .post("/api/realtime/session")
      .send({
        sourceLanguage: "en",
        targetLanguage: "pt-BR"
      });

    expect(response.status).toBe(500);
    expect(response.body.error.code).toBe("missing_openai_api_key");
  });

  it("returns a normalized OpenAI client secret without exposing the permanent key", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            value: "ek_test",
            expires_at: 1_700_000_000,
            session: { model: "gpt-realtime-translate" }
          }),
          { status: 200 }
        )
      );

    const response = await request(createApp(testConfig()))
      .post("/api/realtime/session")
      .send({
        sourceLanguage: "en",
        targetLanguage: "pt-BR",
        voice: "marin"
      });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      clientSecret: "ek_test",
      expiresAt: "2023-11-14T22:13:20.000Z",
      model: "gpt-realtime-translate",
      sourceLanguage: "en",
      targetLanguage: "pt-BR"
    });
    expect(JSON.stringify(response.body)).not.toContain("test-key");
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.openai.com/v1/realtime/translations/client_secrets",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          Authorization: "Bearer test-key"
        }),
        body: expect.stringContaining('"language":"pt"')
      })
    );

    fetchMock.mockRestore();
  });
});
