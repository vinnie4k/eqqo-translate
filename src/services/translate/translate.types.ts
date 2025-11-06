/**
 * Interface for the result of a global cache lookup.
 */
export interface GlobalCacheResult {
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
 * Interface for a text and its hash.
 */
export interface TextHash {
  text: string;
  hash: string;
}
