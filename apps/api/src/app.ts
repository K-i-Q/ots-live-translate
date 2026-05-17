import cors from "cors";
import express from "express";
import type { ApiConfig } from "./config.js";
import { sendJsonError } from "./errors.js";
import {
  createRealtimeClientSecret,
  OpenAiRequestError,
  translateSpeechChunk
} from "./openai.js";
import {
  validateChunkTranslationRequest,
  validateCreateSessionRequest
} from "./validation.js";

function isAllowedOrigin(origin: string | undefined, allowedOrigins: string[]) {
  if (!origin) {
    return true;
  }

  return allowedOrigins.some((allowedOrigin) => {
    if (allowedOrigin === "*") {
      return true;
    }

    if (allowedOrigin.endsWith("://*")) {
      return origin.startsWith(allowedOrigin.slice(0, -1));
    }

    return origin === allowedOrigin;
  });
}

export function createApp(config: ApiConfig): express.Application {
  const app = express();

  app.use(
    cors({
      origin(origin, callback) {
        if (isAllowedOrigin(origin, config.corsOrigins)) {
          callback(null, true);
          return;
        }

        callback(new Error(`CORS origin denied: ${origin}`));
      }
    })
  );
  app.use(express.json({ limit: "12mb" }));

  app.get("/health", (_req, res) => {
    res.json({
      ok: true,
      service: "ots-live-translate-api",
      timestamp: new Date().toISOString()
    });
  });

  app.post("/api/realtime/session", async (req, res, next) => {
    if (!config.openAiApiKey) {
      return sendJsonError(
        res,
        500,
        "missing_openai_api_key",
        "OPENAI_API_KEY is not configured on the local API server."
      );
    }

    const parsed = validateCreateSessionRequest(req.body);
    if (!parsed.ok) {
      return sendJsonError(
        res,
        400,
        "invalid_request",
        "Invalid realtime session request.",
        parsed.details
      );
    }

    try {
      const clientSecret = await createRealtimeClientSecret(
        parsed.value,
        config
      );
      return res.json(clientSecret);
    } catch (error) {
      if (error instanceof OpenAiRequestError) {
        return sendJsonError(
          res,
          error.status === 500 ? 500 : 502,
          error.status === 500
            ? "missing_openai_api_key"
            : "openai_request_failed",
          error.message,
          error.details
        );
      }

      return next(error);
    }
  });

  app.post("/api/chunk/translate-speech", async (req, res, next) => {
    if (!config.openAiApiKey) {
      return sendJsonError(
        res,
        500,
        "missing_openai_api_key",
        "OPENAI_API_KEY is not configured on the local API server."
      );
    }

    const parsed = validateChunkTranslationRequest(req.body);
    if (!parsed.ok) {
      return sendJsonError(
        res,
        400,
        "invalid_request",
        "Invalid chunk translation request.",
        parsed.details
      );
    }

    try {
      const result = await translateSpeechChunk(parsed.value, config);
      return res.json(result);
    } catch (error) {
      if (error instanceof OpenAiRequestError) {
        return sendJsonError(
          res,
          error.status === 500 ? 500 : 502,
          error.status === 500
            ? "missing_openai_api_key"
            : "openai_request_failed",
          error.message,
          error.details
        );
      }

      return next(error);
    }
  });

  app.use((_req, res) => {
    sendJsonError(res, 404, "not_found", "Route not found.");
  });

  app.use(
    (
      error: Error,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      if (error instanceof SyntaxError) {
        sendJsonError(res, 400, "invalid_request", "Invalid JSON body.");
        return;
      }

      sendJsonError(res, 500, "openai_request_failed", error.message);
    }
  );

  return app;
}
