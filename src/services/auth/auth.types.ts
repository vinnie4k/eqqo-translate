/**
 * Interface for cached authentication data stored in Redis.
 * api_key_id is stored as string to avoid BigInt serialization issues.
 */
export interface CachedAuthData {
  account_id: string;
  api_key_id: string;
  allowed_origins: string[];
  revoked: boolean;
  monthly_segment_limit: number;
  reachedLimit: boolean;
}

/**
 * Interface for authentication validation result.
 */
export interface AuthResult {
  accountId: string;
  apiKeyId: bigint;
  reachedLimit: boolean;
}
