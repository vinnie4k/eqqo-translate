import deeplService from "../llm/deepl/deepl";
import cacheService from "../redis/redis";
import { GlobalCacheResult, LLMResult, TextHash } from "./translate.types";

/**
 * Service that translates text from one language to another.
 */
class TranslateService {
  /**
   * Unified translation pipeline - orchestrates cache lookup and API fallback.
   *
   * @param accountId - The account ID.
   * @param texts - Array of texts to translate.
   * @param targetLanguage - The target language.
   * @param sourceLanguage - The source language.
   * @returns Object mapping source texts to translations.
   */
  async translate(
    accountId: string,
    texts: string[],
    targetLanguage: string,
    sourceLanguage: string
  ): Promise<Record<string, string>> {
    if (texts.length === 0) {
      return {};
    }

    // Remove duplicates and hash the texts
    const uniqueTexts = [...new Set(texts.map((t) => t.trim()))];
    const textHashes = await Promise.all(
      uniqueTexts.map(async (text) => ({
        text,
        hash: await this.computeHash(text),
      }))
    );

    // Check the global cache
    const globalCacheResult = await this.checkGlobalCache(
      textHashes,
      targetLanguage,
      sourceLanguage
    );

    const stillMissing = globalCacheResult.missing;
    if (stillMissing.length === 0) {
      return globalCacheResult.found;
    }

    // Translate the missing texts with LLMs
    const llmResult = await this.translateWithLLM(
      stillMissing,
      targetLanguage,
      sourceLanguage
    );

    return {
      ...globalCacheResult.found,
      ...llmResult.translations,
    };
  }

  /**
   * Computes SHA-256 hash of a string.
   *
   * @param text - The text to hash.
   * @returns The hex-encoded hash.
   */
  private async computeHash(text: string): Promise<string> {
    const encoder = new TextEncoder();
    const data = encoder.encode(text);
    const hashBuffer = await crypto.subtle.digest("SHA-256", data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
  }

  /**
   * Checks global translation cache.
   *
   * @param textHashes - Array of text hashes to look up.
   * @param targetLanguage - The target language.
   * @param sourceLanguage - The source language.
   * @returns Object with found translations and missing texts.
   */
  async checkGlobalCache(
    textHashes: TextHash[],
    targetLanguage: string,
    sourceLanguage: string
  ): Promise<GlobalCacheResult> {
    if (textHashes.length === 0) {
      return { found: {}, missing: [] };
    }

    try {
      const redisKeys = textHashes.map(
        ({ hash }) => `global:${sourceLanguage}:${targetLanguage}:${hash}`
      );

      let redisResults: (string | null)[] = [];
      try {
        redisResults = await cacheService.mget(redisKeys);
      } catch (redisError) {
        console.error("[TranslateService] Redis mget failed:", redisError);
      }

      const found: Record<string, string> = {};
      const missingTexts: string[] = [];

      textHashes.forEach(({ text }, index) => {
        const redisValue = redisResults[index];
        if (redisValue) {
          found[text] = redisValue;
        } else {
          missingTexts.push(text);
        }
      });

      return { found, missing: missingTexts };
    } catch (error) {
      console.error("[TranslateService] Global cache lookup failed:", error);
      return { found: {}, missing: textHashes.map(({ text }) => text) };
    }
  }

  /**
   * LLM API fallback - fetches translations from DeepL and rehydrates cache.
   *
   * @param texts - Array of texts to translate.
   * @param targetLanguage - The target language.
   * @param sourceLanguage - The source language.
   * @returns Object with translations and any errors.
   */
  async translateWithLLM(
    texts: string[],
    targetLanguage: string,
    sourceLanguage: string
  ): Promise<LLMResult> {
    if (texts.length === 0) {
      return { translations: {} };
    }

    const translations: Record<string, string> = {};
    const errors: Record<string, string> = {};
    const MAX_BATCH_SIZE = 50;

    try {
      for (let i = 0; i < texts.length; i += MAX_BATCH_SIZE) {
        const batch = texts.slice(i, i + MAX_BATCH_SIZE);

        try {
          const translatedTexts = await deeplService.translateTexts(
            batch,
            targetLanguage.toUpperCase() as any,
            sourceLanguage.toUpperCase() as any
          );

          batch.forEach((sourceText, index) => {
            if (translatedTexts[index]) {
              translations[sourceText] = translatedTexts[index];
            }
          });

          await this.populateGlobalCache(
            Object.fromEntries(
              batch.map((text, idx) => [text, translatedTexts[idx]])
            ),
            targetLanguage,
            sourceLanguage
          );
        } catch (batchError: any) {
          console.error(
            `[TranslateService] LLM batch translation failed for batch starting at index ${i}:`,
            batchError
          );

          batch.forEach((text) => {
            errors[text] = batchError?.message || "Translation failed";
          });
        }
      }

      return {
        translations,
        ...(Object.keys(errors).length > 0 ? { errors } : {}),
      };
    } catch (error: any) {
      console.error("[TranslateService] LLM API fallback failed:", error);

      texts.forEach((text) => {
        errors[text] = error?.message || "Translation service unavailable";
      });

      return { translations, errors };
    }
  }

  /**
   * Populates global cache with new translations.
   * Call this after receiving translations from the API.
   *
   * @param translations - Map of source text to translated text.
   * @param targetLanguage - The target language.
   * @param sourceLanguage - The source language.
   */
  async populateGlobalCache(
    translations: Record<string, string>,
    targetLanguage: string,
    sourceLanguage: string
  ): Promise<void> {
    try {
      const entries = Object.entries(translations);
      if (entries.length === 0) {
        return;
      }

      const cachePromises = entries.map(
        async ([sourceText, translatedText]) => {
          const trimmedSource = sourceText.trim();
          const hash = await this.computeHash(trimmedSource);
          const redisKey = `global:${sourceLanguage}:${targetLanguage}:${hash}`;

          return cacheService
            .set(redisKey, translatedText, 90 * 24 * 60 * 60) // 90 days
            .catch((err) =>
              console.error(
                `[TranslateService] Failed to populate global cache for "${trimmedSource}":`,
                err
              )
            );
        }
      );

      await Promise.all(cachePromises);
    } catch (error) {
      console.error(
        "[TranslateService] Failed to populate global cache:",
        error
      );
    }
  }
}

export default new TranslateService();
