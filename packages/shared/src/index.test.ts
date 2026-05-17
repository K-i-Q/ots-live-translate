import { describe, expect, it } from "vitest";

import {
  DEFAULT_TARGET_LANGUAGE,
  isSourceLanguage,
  isTargetLanguage,
  validateRealtimeSessionRequest
} from "./index";

describe("shared validation helpers", () => {
  it("accepts supported source and target language values", () => {
    expect(isSourceLanguage("auto")).toBe(true);
    expect(isSourceLanguage("en")).toBe(true);
    expect(isTargetLanguage(DEFAULT_TARGET_LANGUAGE)).toBe(true);
  });

  it("rejects invalid realtime session request payloads", () => {
    const result = validateRealtimeSessionRequest({
      sourceLanguage: "bad-source",
      targetLanguage: "bad-target"
    });

    expect(result.ok).toBe(false);
    expect(result.errors).toHaveLength(2);
  });

  it("returns a typed realtime session request for valid payloads", () => {
    const result = validateRealtimeSessionRequest({
      sourceLanguage: "en",
      targetLanguage: "pt-BR"
    });

    expect(result).toEqual({
      ok: true,
      value: {
        sourceLanguage: "en",
        targetLanguage: "pt-BR"
      }
    });
  });
});
