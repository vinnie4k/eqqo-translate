export interface ApiKeyData {
  allowed_origins: string[];
  revoked: boolean;
  account_id: string;
}

export interface CachedAuthData {
  account_id: string;
  allowed_origins: string[];
  revoked: boolean;
}
