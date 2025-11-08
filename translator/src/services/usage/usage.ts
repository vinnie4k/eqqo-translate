import { usages } from "../../../../drizzle/schema";
import dbService from "../db/db";

/**
 * Service for tracking usage of the API.
 */
export class UsageService {
  /**
   * Inserts a usage record into the usages table.
   *
   * @param accountId - The account ID.
   * @param apiKeyId - The API key ID.
   * @param sourceLang - The source language code.
   * @param targetLang - The target language code.
   * @param glossaryCacheSegments - Number of segments retrieved from glossary cache.
   * @param globalCacheSegments - Number of segments retrieved from global cache.
   * @param llmSegments - Number of segments translated via LLM.
   * @returns The inserted usage record.
   */
  async trackUsage(
    accountId: string,
    apiKeyId: bigint,
    sourceLang: string,
    targetLang: string,
    glossaryCacheSegments: number,
    globalCacheSegments: number,
    llmSegments: number
  ) {
    const [usage] = await dbService.db
      .insert(usages)
      .values({
        accountId,
        apiKeyId,
        sourceLang,
        targetLang,
        glossaryCacheSegments,
        globalCacheSegments,
        llmSegments,
      })
      .returning();

    return usage;
  }
}
