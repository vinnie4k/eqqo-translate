import cacheService from "./cache";
import databaseService from "./database";
import deeplService from "./deepl";

interface Tier1Result {
  found: Record<string, string>;
  missing: string[];
}

interface Tier3Result {
  translations: Record<string, string>;
  errors?: Record<string, string>;
}

interface TextHash {
  text: string;
  hash: string;
}

/**
 * Service that translates text from one language to another.
 */
class TranslateService {
  /**
   * Unified translation pipeline - orchestrates all three tiers.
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

    const uniqueTexts = [...new Set(texts.map((t) => t.trim()))];

    const textHashes = await Promise.all(
      uniqueTexts.map(async (text) => ({
        text,
        hash: await this.computeHash(text),
      }))
    );

    // Run tiers 1 and 2 in parallel with pre-computed hashes
    const [tier1Result, tier2Result] = await Promise.all([
      this.tier1(
        accountId,
        uniqueTexts,
        targetLanguage,
        sourceLanguage,
        textHashes
      ),
      this.tier2(uniqueTexts, targetLanguage, sourceLanguage, textHashes),
    ]);

    const combinedResults = {
      ...tier2Result.found,
      ...tier1Result.found,
    };

    const textsFoundInEitherTier = new Set([
      ...Object.keys(tier1Result.found),
      ...Object.keys(tier2Result.found),
    ]);
    const stillMissing = uniqueTexts.filter(
      (text) => !textsFoundInEitherTier.has(text)
    );

    if (stillMissing.length === 0) {
      return combinedResults;
    }

    const tier3Result = await this.tier3(
      stillMissing,
      targetLanguage,
      sourceLanguage
    );

    return {
      ...combinedResults,
      ...tier3Result.translations,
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
   * Tier 1 cache lookup - checks account-specific glossary.
   *
   * @param accountId - The account ID.
   * @param texts - Array of texts to look up.
   * @param targetLanguage - The target language.
   * @param sourceLanguage - The source language.
   * @param preComputedHashes - Optional pre-computed hashes to avoid recomputation.
   * @returns Object with found translations and missing texts.
   */
  async tier1(
    accountId: string,
    texts: string[],
    targetLanguage: string,
    sourceLanguage: string,
    preComputedHashes?: TextHash[]
  ): Promise<Tier1Result> {
    if (texts.length === 0) {
      return { found: {}, missing: [] };
    }

    try {
      const textHashes =
        preComputedHashes ||
        (await Promise.all(
          texts.map(async (text) => ({
            text: text.trim(),
            hash: await this.computeHash(text.trim()),
          }))
        ));

      const redisKeys = textHashes.map(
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
      const missingHashes: string[] = [];

      textHashes.forEach(({ text, hash }, index) => {
        const redisValue = redisResults[index];
        if (redisValue) {
          found[text] = redisValue;
        } else {
          missingTexts.push(text);
          missingHashes.push(hash);
        }
      });

      if (missingHashes.length > 0) {
        try {
          const pgResults = await databaseService.query<{
            source_text: string;
            translated_text: string;
            hash: string;
          }>`
            SELECT source_text, translated_text, hash
            FROM customer_glossary
            WHERE account_id = ${accountId}
              AND source_lang = ${sourceLanguage}
              AND target_lang = ${targetLanguage}
              AND hash = ANY(${missingHashes})
          `;

          for (const row of pgResults) {
            const trimmedSource = row.source_text.trim();
            found[trimmedSource] = row.translated_text;

            const indexInMissing = missingTexts.indexOf(trimmedSource);
            if (indexInMissing !== -1) {
              missingTexts.splice(indexInMissing, 1);
            }

            const redisKey = `glossary:${accountId}:${sourceLanguage}:${targetLanguage}:${row.hash}`;
            cacheService
              .set(redisKey, row.translated_text, 30 * 24 * 60 * 60) // 30 days
              .catch((err) =>
                console.error(
                  "[TranslateService] Failed to rehydrate Redis:",
                  err
                )
              );
          }
        } catch (pgError) {
          console.error(
            "[TranslateService] Postgres fallback failed:",
            pgError
          );
        }
      }

      return { found, missing: missingTexts };
    } catch (error) {
      console.error("[TranslateService] Tier 1 cache lookup failed:", error);
      return { found: {}, missing: texts };
    }
  }

  /**
   * Tier 2 cache lookup - checks global translation cache.
   *
   * @param texts - Array of texts to look up.
   * @param targetLanguage - The target language.
   * @param sourceLanguage - The source language.
   * @param preComputedHashes - Optional pre-computed hashes to avoid recomputation.
   * @returns Object with found translations and missing texts.
   */
  async tier2(
    texts: string[],
    targetLanguage: string,
    sourceLanguage: string,
    preComputedHashes?: TextHash[]
  ): Promise<Tier1Result> {
    if (texts.length === 0) {
      return { found: {}, missing: [] };
    }

    try {
      const textHashes =
        preComputedHashes ||
        (await Promise.all(
          texts.map(async (text) => ({
            text: text.trim(),
            hash: await this.computeHash(text.trim()),
          }))
        ));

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
      const missingHashes: string[] = [];

      textHashes.forEach(({ text, hash }, index) => {
        const redisValue = redisResults[index];
        if (redisValue) {
          found[text] = redisValue;
        } else {
          missingTexts.push(text);
          missingHashes.push(hash);
        }
      });

      if (missingHashes.length > 0) {
        try {
          const pgResults = await databaseService.query<{
            source_text: string;
            translated_text: string;
            hash: string;
          }>`
            SELECT source_text, translated_text, hash
            FROM global_cache
            WHERE source_lang = ${sourceLanguage}
              AND target_lang = ${targetLanguage}
              AND hash = ANY(${missingHashes})
          `;

          for (const row of pgResults) {
            const trimmedSource = row.source_text.trim();
            found[trimmedSource] = row.translated_text;

            const indexInMissing = missingTexts.indexOf(trimmedSource);
            if (indexInMissing !== -1) {
              missingTexts.splice(indexInMissing, 1);
            }

            const redisKey = `global:${sourceLanguage}:${targetLanguage}:${row.hash}`;
            cacheService
              .set(redisKey, row.translated_text, 90 * 24 * 60 * 60) // 90 days
              .catch((err) =>
                console.error(
                  "[TranslateService] Failed to rehydrate Redis:",
                  err
                )
              );
          }
        } catch (pgError) {
          console.error(
            "[TranslateService] Postgres fallback failed:",
            pgError
          );
        }
      }

      return { found, missing: missingTexts };
    } catch (error) {
      console.error("[TranslateService] Tier 2 cache lookup failed:", error);
      return { found: {}, missing: texts };
    }
  }

  /**
   * Tier 3 API fallback - fetches translations from DeepL and rehydrates cache.
   *
   * @param texts - Array of texts to translate.
   * @param targetLanguage - The target language.
   * @param sourceLanguage - The source language.
   * @returns Object with translations and any errors.
   */
  async tier3(
    texts: string[],
    targetLanguage: string,
    sourceLanguage: string
  ): Promise<Tier3Result> {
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
            `[TranslateService] Tier 3 batch translation failed for batch starting at index ${i}:`,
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
      console.error("[TranslateService] Tier 3 API fallback failed:", error);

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
