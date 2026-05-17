import type { Response } from "express";

export type ApiErrorCode =
  | "missing_openai_api_key"
  | "invalid_request"
  | "openai_request_failed"
  | "not_found";

export function sendJsonError(
  res: Response,
  status: number,
  code: ApiErrorCode,
  message: string,
  details?: unknown
) {
  return res.status(status).json({
    error: {
      code,
      message,
      ...(details === undefined ? {} : { details })
    }
  });
}
