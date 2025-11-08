import { Context, Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { publicKeyAuth, secretKeyAuth } from "../middleware/auth";
import translateService from "../services/translate/translate";
import {
  SUPPORTED_SOURCE_LANGUAGES,
  SUPPORTED_TARGET_LANGUAGES,
} from "../utils/constants";
import { Language } from "../utils/enums";

interface TranslateBody {
  texts: string[];
  targetLang: string;
  sourceLang: string;
}

const app = new Hono();

const translateHandler = async (c: Context) => {
  const body = (await c.req.json()) as TranslateBody;

  const { texts, targetLang, sourceLang } = body;
  const targetLanguage = targetLang.toLowerCase();
  const sourceLanguage = sourceLang.toLowerCase();
  const accountId = c.get("accountId") as string;
  const apiKeyId = c.get("apiKeyId") as bigint;

  if (!SUPPORTED_SOURCE_LANGUAGES.includes(sourceLanguage as Language)) {
    throw new HTTPException(400, { message: "Source language not supported" });
  }

  if (!SUPPORTED_TARGET_LANGUAGES.includes(targetLanguage as Language)) {
    throw new HTTPException(400, { message: "Target language not supported" });
  }

  const translation = await translateService.translate(
    accountId,
    apiKeyId,
    texts,
    targetLanguage,
    sourceLanguage,
    c.executionCtx
  );

  return c.json({ translation: translation });
};

app.post("/translate/client", publicKeyAuth(), translateHandler);
app.post("/translate/server", secretKeyAuth(), translateHandler);

export default app;
