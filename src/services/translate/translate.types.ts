export interface GlobalCacheResult {
  found: Record<string, string>;
  missing: string[];
}

export interface LLMResult {
  translations: Record<string, string>;
  errors?: Record<string, string>;
}

export interface TextHash {
  text: string;
  hash: string;
}
