import deeplService from "../llm/deepl/deepl";
import cacheService from "../redis/redis";
import { UsageService } from "../usage/usage";
import { GLOBAL_CACHE_TTL } from "./translate.constants";
import {
  BackgroundTasksParams,
  ExecutionContext,
  GlobalCacheResult,
  GlossaryCacheResult,
  LLMResult,
  SegmentHash,
} from "./translate.types";
import { computeHash, getTTLUntilNextMonth } from "./translate.utils";

/**
 * Service that translates text from one language to another.
 */
class TranslateService {
  private usageService = new UsageService();

  /**
   * Unified translation pipeline that orchestrates multi-tier cache lookup and LLM fallback.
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
    // For debugging purposes, log the total number of words and characters in the array
    // const totalWords = segments.reduce((sum, segment) => {
    //   return sum + segment.trim().split(/\s+/).filter(Boolean).length;
    // }, 0);
    // const totalChars = segments.reduce(
    //   (sum, segment) => sum + segment.length,
    //   0
    // );
    // console.log(
    //   `Number of segments: ${segments.length}, Number of words: ${totalWords}, Number of characters: ${totalChars}`
    // );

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

    // Check the glossary cache and the global cache in parallel
    const [glossaryCacheResult, globalCacheResult] = await Promise.all([
      this.checkGlossaryCache(
        accountId,
        segmentHashes,
        targetLanguage,
        sourceLanguage
      ),
      this.checkGlobalCache(segmentHashes, targetLanguage, sourceLanguage),
    ]);

    // Prioritize glossary cache, then fill in with global cache (excluding overlaps)
    const glossaryCacheFoundSet = new Set(
      Object.keys(glossaryCacheResult.found)
    );
    const globalCacheOnly: Record<string, string> = {};

    Object.entries(globalCacheResult.found).forEach(([text, translation]) => {
      if (!glossaryCacheFoundSet.has(text)) {
        globalCacheOnly[text] = translation;
      }
    });

    // Segments missing from both caches
    const stillMissing = uniqueSegments.filter(
      (text) =>
        !glossaryCacheResult.found[text] && !globalCacheResult.found[text]
    );

    // Get translations from LLM if needed
    let llmTranslations: Record<string, string> = {};
    if (stillMissing.length > 0) {
      const llmResult = await this.translateWithLLM(
        stillMissing,
        targetLanguage,
        sourceLanguage
      );
      llmTranslations = llmResult.translations;
    }

    // Merge translations: glossary cache first, then global cache, then LLM
    const translations: Record<string, string> = {
      ...glossaryCacheResult.found,
      ...globalCacheOnly,
      ...llmTranslations,
    };

    // Calculate segment counts for usage tracking
    const glossaryCacheSegments = Object.keys(glossaryCacheResult.found).length;
    const globalCacheSegments = Object.keys(globalCacheOnly).length;
    const llmSegments = Object.keys(llmTranslations).length;

    // Background tasks: track usage and populate caches
    if (executionCtx) {
      this.executeBackgroundTasks({
        executionCtx,
        accountId,
        apiKeyId,
        sourceLanguage,
        targetLanguage,
        glossaryCacheSegments,
        globalCacheSegments,
        llmSegments,
        llmTranslations,
        globalCacheOnly,
      });
    }

    return translations;
  }

  /**
   * Executes background tasks: tracks usage and populates caches.
   *
   * @param params - Parameters for background tasks execution.
   */
  private executeBackgroundTasks(params: BackgroundTasksParams): void {
    const {
      executionCtx,
      accountId,
      apiKeyId,
      sourceLanguage,
      targetLanguage,
      glossaryCacheSegments,
      globalCacheSegments,
      llmSegments,
      llmTranslations,
      globalCacheOnly,
    } = params;

    // Track usage
    if (
      glossaryCacheSegments > 0 ||
      globalCacheSegments > 0 ||
      llmSegments > 0
    ) {
      executionCtx.waitUntil(
        this.usageService
          .trackUsage(
            accountId,
            apiKeyId,
            sourceLanguage,
            targetLanguage,
            glossaryCacheSegments,
            globalCacheSegments,
            llmSegments
          )
          .catch((error) => {
            console.error("[TranslateService] Failed to track usage:", error);
          })
      );
    }

    // Populate caches in the background
    const cachePromises: Promise<void>[] = [];

    // Populate glossary cache with LLM translations and global cache segments
    const segmentsToPopulateGlossary = {
      ...llmTranslations,
      ...globalCacheOnly,
    };
    if (Object.keys(segmentsToPopulateGlossary).length > 0) {
      cachePromises.push(
        this.populateGlossaryCache(
          accountId,
          segmentsToPopulateGlossary,
          targetLanguage,
          sourceLanguage
        )
      );
    }

    // Populate global cache with LLM translations
    if (llmSegments > 0) {
      cachePromises.push(
        this.populateGlobalCache(
          llmTranslations,
          targetLanguage,
          sourceLanguage
        )
      );
    }

    if (cachePromises.length > 0) {
      executionCtx.waitUntil(
        Promise.all(cachePromises).catch((error) => {
          console.error("[TranslateService] Failed to populate caches:", error);
        })
      );
    }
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

  /**
   * Checks glossary translation cache.
   *
   * @param accountId - The account ID.
   * @param segmentHashes - Array of segments to look up.
   * @param targetLanguage - The target language.
   * @param sourceLanguage - The source language.
   * @returns Object with found translations and missing texts.
   */
  private async checkGlossaryCache(
    accountId: string,
    segmentHashes: SegmentHash[],
    targetLanguage: string,
    sourceLanguage: string
  ): Promise<GlossaryCacheResult> {
    if (segmentHashes.length === 0) {
      return { found: {}, missing: [] };
    }

    try {
      const redisKeys = segmentHashes.map(
        ({ hash }) =>
          `glossary:${accountId}:${sourceLanguage}:${targetLanguage}:${hash}`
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
      console.error("[TranslateService] Glossary cache lookup failed:", error);
      return { found: {}, missing: segmentHashes.map(({ text }) => text) };
    }
  }

  /**
   * Populates glossary cache with new translations.
   * Call this after receiving translations from the API.
   *
   * @param accountId - The account ID.
   * @param translations - Map of source text to translated text.
   * @param targetLanguage - The target language.
   * @param sourceLanguage - The source language.
   */
  private async populateGlossaryCache(
    accountId: string,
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
          const redisKey = `glossary:${accountId}:${sourceLanguage}:${targetLanguage}:${hash}`;

          return cacheService
            .set(redisKey, translatedText, getTTLUntilNextMonth())
            .catch((err) =>
              console.error(
                `[TranslateService] Failed to populate glossary cache for "${trimmedSource}":`,
                err
              )
            );
        }
      );

      await Promise.all(cachePromises);
    } catch (error) {
      console.error(
        "[TranslateService] Failed to populate glossary cache:",
        error
      );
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
}

export default new TranslateService();
