/**
 * Interface for cached authentication data.
 */
export interface CachedAuthData {
  account_id: string;
  allowed_origins: string[];
  revoked: boolean;
  monthly_segment_limit: number;
}
