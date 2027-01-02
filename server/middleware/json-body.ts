import express, { type NextFunction, type Request, type Response } from "express";

// Büyük sınır yalnız sınav/anket içeriği kaydında ve yetki denetiminden sonra geçerlidir; diğer uçlar 100 KB'de kalır.
const CONTENT_SAVE_PATH = /\/api\/(?:quizzes|surveys)\/[^/]+\/content\/?$/i;
const defaultJson = express.json();

export function jsonBody(req: Request, res: Response, next: NextFunction) {
  if (req.method === "PUT" && CONTENT_SAVE_PATH.test(req.path)) return next();
  return defaultJson(req, res, next);
}

export const contentJsonBody = express.json({ limit: "1mb" });
