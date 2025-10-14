import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import translateService from "../services/translate";
import {
  SUPPORTED_SOURCE_LANGUAGES,
  SUPPORTED_TARGET_LANGUAGES,
} from "../utils/constants";

const app = new Hono();

app.post("/translate", async (c) => {
  const body = await c.req.json();

  const texts = body.texts;
  const targetLanguage = body.targetLanguage.toLowerCase();
  const sourceLanguage = body.sourceLanguage.toLowerCase();

  if (!Array.isArray(texts) || texts.length === 0) {
    throw new HTTPException(400, {
      message: "Texts must be a non-empty array of strings",
    });
  }

  if (!SUPPORTED_SOURCE_LANGUAGES.includes(sourceLanguage)) {
    throw new HTTPException(400, { message: "Source language not supported" });
  }

  if (!SUPPORTED_TARGET_LANGUAGES.includes(targetLanguage)) {
    throw new HTTPException(400, { message: "Target language not supported" });
  }

  const translation = await translateService.translate(
    texts,
    targetLanguage,
    sourceLanguage
  );

  return c.json({ translation: translation });
});

export default app;
