import deeplService from "../llm/deepl/deepl";
import cacheService from "../redis/redis";
import { UsageService } from "../usage/usage";
import { GLOBAL_CACHE_TTL } from "./translate.constants";
import {
  ExecutionContext,
  GlobalCacheResult,
  LLMResult,
  SegmentHash,
} from "./translate.types";
import { computeHash } from "./translate.utils";

/**
 * Service that translates text from one language to another.
 */
class TranslateService {
  private usageService = new UsageService();

  /**
   * Unified translation pipeline - orchestrates cache lookup and API fallback.
   *
   * @param accountId - The account ID.
   * @param apiKeyId - The API key ID.
   * @param segments - Array of segments to translate.
   * @param targetLanguage - The target language.
   * @param sourceLanguage - The source language.
   * @param executionCtx - Cloudflare Workers execution context for background tasks.
   * @returns Object mapping source texts to translations.
   */
  async translate(
    accountId: string,
    apiKeyId: bigint,
    segments: string[],
    targetLanguage: string,
    sourceLanguage: string,
    executionCtx?: ExecutionContext
  ): Promise<Record<string, string>> {
    if (segments.length === 0) {
      return {};
    }

    // Remove duplicates and hash the texts
    const uniqueSegments = [...new Set(segments.map((t) => t.trim()))];
    const segmentHashes = await Promise.all(
      uniqueSegments.map(async (segment) => ({
        text: segment,
        hash: await computeHash(segment),
      }))
    );

    // Check the global cache
    const globalCacheResult = await this.checkGlobalCache(
      segmentHashes,
      targetLanguage,
      sourceLanguage
    );

    const stillMissing = globalCacheResult.missing;
    const cachedSegments = Object.keys(globalCacheResult.found).length;
    const llmSegments = stillMissing.length;

    let translations: Record<string, string>;

    if (stillMissing.length === 0) {
      translations = globalCacheResult.found;
    } else {
      // Translate the missing texts with LLMs
      const llmResult = await this.translateWithLLM(
        stillMissing,
        targetLanguage,
        sourceLanguage
      );

      translations = {
        ...globalCacheResult.found,
        ...llmResult.translations,
      };
    }

    // Track usage in the background using waitUntil
    if (executionCtx && (cachedSegments > 0 || llmSegments > 0)) {
      executionCtx.waitUntil(
        this.usageService
          .trackUsage(
            accountId,
            apiKeyId,
            sourceLanguage,
            targetLanguage,
            cachedSegments,
            llmSegments
          )
          .catch((error) => {
            console.error("[TranslateService] Failed to track usage:", error);
          })
      );
    }

    return translations;
  }

  /**
   * Checks global translation cache.
   *
   * @param segments - Array of segments to look up.
   * @param targetLanguage - The target language.
   * @param sourceLanguage - The source language.
   * @returns Object with found translations and missing texts.
   */
  private async checkGlobalCache(
    segmentHashes: SegmentHash[],
    targetLanguage: string,
    sourceLanguage: string
  ): Promise<GlobalCacheResult> {
    if (segmentHashes.length === 0) {
      return { found: {}, missing: [] };
    }

    try {
      const redisKeys = segmentHashes.map(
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

      segmentHashes.forEach(({ text }, index) => {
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
      return { found: {}, missing: segmentHashes.map(({ text }) => text) };
    }
  }

  /**
   * LLM API fallback - fetches translations from DeepL and rehydrates cache.
   *
   * @param segments - Array of segments to translate.
   * @param targetLanguage - The target language.
   * @param sourceLanguage - The source language.
   * @returns Object with translations and any errors.
   */
  private async translateWithLLM(
    segments: string[],
    targetLanguage: string,
    sourceLanguage: string
  ): Promise<LLMResult> {
    if (segments.length === 0) {
      return { translations: {} };
    }

    const translations: Record<string, string> = {};
    const errors: Record<string, string> = {};
    const MAX_BATCH_SIZE = 50;

    try {
      for (let i = 0; i < segments.length; i += MAX_BATCH_SIZE) {
        const batch = segments.slice(i, i + MAX_BATCH_SIZE);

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

          batch.forEach((segment) => {
            errors[segment] = batchError?.message || "Translation failed";
          });
        }
      }

      return {
        translations,
        ...(Object.keys(errors).length > 0 ? { errors } : {}),
      };
    } catch (error: any) {
      console.error("[TranslateService] LLM API fallback failed:", error);

      segments.forEach((segment) => {
        errors[segment] = error?.message || "Translation service unavailable";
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
  private async populateGlobalCache(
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
          const hash = await computeHash(trimmedSource);
          const redisKey = `global:${sourceLanguage}:${targetLanguage}:${hash}`;

          return cacheService
            .set(redisKey, translatedText, GLOBAL_CACHE_TTL)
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
