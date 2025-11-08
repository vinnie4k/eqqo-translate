/**
 * Interface for the result of a global cache lookup.
 */
export interface GlobalCacheResult {
  found: Record<string, string>;
  missing: string[];
}

/**
 * Interface for the result of a glossary cache lookup.
 */
export interface GlossaryCacheResult {
  found: Record<string, string>;
  missing: string[];
}

/**
 * Interface for the result of a LLM translation.
 */
export interface LLMResult {
  translations: Record<string, string>;
  errors?: Record<string, string>;
}

/**
 * Interface for a segment of text and its hash.
 */
export interface SegmentHash {
  text: string;
  hash: string;
}

/**
 * Interface for the execution context.
 */
export interface ExecutionContext {
  waitUntil(promise: Promise<any>): void;
}

/**
 * Parameters for executing background tasks after translation.
 */
export interface BackgroundTasksParams {
  executionCtx: ExecutionContext;
  accountId: string;
  apiKeyId: bigint;
  sourceLanguage: string;
  targetLanguage: string;
  glossaryCacheSegments: number;
  globalCacheSegments: number;
  llmSegments: number;
  llmTranslations: Record<string, string>;
  globalCacheOnly: Record<string, string>;
}
