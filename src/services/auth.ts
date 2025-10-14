import cacheService from "./cache";
import databaseService from "./database";

interface ApiKeyData {
  allowed_origins: string[];
  revoked: boolean;
  account_id: string;
}

interface CachedAuthData {
  account_id: string;
  allowed_origins: string[];
  revoked: boolean;
}

const AUTH_CACHE_TTL = 600; // 10 minutes

/**
 * Auth service for validating headers.
 */
class AuthService {
  /**
   * Hashes an API key using SHA-256 for secure cache key generation.
   */
  private async hashApiKey(apiKey: string): Promise<string> {
    const encoder = new TextEncoder();
    const data = encoder.encode(apiKey);
    const hashBuffer = await crypto.subtle.digest("SHA-256", data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
  }

  /**
   * Creates a cache key for an API key.
   */
  private async getCacheKey(apiKey: string): Promise<string> {
    const hash = await this.hashApiKey(apiKey);
    return `auth:${hash}`;
  }

  /**
   * Validates origin against allowed origins list.
   */
  private validateOrigin(
    origin: string | undefined,
    allowedOrigins: string[]
  ): boolean {
    if (!origin || !allowedOrigins || allowedOrigins.length === 0) {
      return false;
    }

    if (allowedOrigins.includes("*")) {
      return true;
    }

    return allowedOrigins.some((allowedOrigin) => {
      if (allowedOrigin === origin) {
        return true;
      }

      if (allowedOrigin.startsWith("*.")) {
        const domain = allowedOrigin.slice(2);
        return origin.endsWith(domain);
      }

      return false;
    });
  }

  /**
   * Validates a public key and an optional origin.
   *
   * The origin can be:
   * - A full domain (e.g., "example.com", "sub.example.com")
   * - A wildcard domain (e.g., "*.example.com" to match any subdomain)
   * - "*" to allow all origins
   * - undefined/null if no Origin/Referer header is present
   *
   * @param publicKey - The public key to validate.
   * @param origin - The origin to validate against the allowed origins list.
   * @returns Account ID if valid, null otherwise.
   */
  async validatePublicKey(
    publicKey: string,
    origin?: string
  ): Promise<string | null> {
    try {
      const cacheKey = await this.getCacheKey(publicKey);

      const cached = await cacheService.get<CachedAuthData>(cacheKey);
      if (cached) {
        if (cached.revoked) {
          return null;
        }

        if (
          !origin ||
          !cached.allowed_origins ||
          cached.allowed_origins.length === 0
        ) {
          return null;
        }

        const isValid = this.validateOrigin(origin, cached.allowed_origins);
        if (isValid) {
          await cacheService.expire(cacheKey, AUTH_CACHE_TTL);
          return cached.account_id;
        }

        return null;
      }

      const result = await databaseService.queryOne<ApiKeyData>`
        SELECT allowed_origins, account_id, revoked
        FROM api_keys 
        WHERE api_key = ${publicKey}
        AND key_type = 'public'
      `;

      if (!result) {
        return null;
      }

      const authData: CachedAuthData = {
        account_id: result.account_id,
        allowed_origins: result.allowed_origins || [],
        revoked: result.revoked,
      };

      await cacheService.set(cacheKey, authData, AUTH_CACHE_TTL);

      if (authData.revoked) {
        return null;
      }

      if (
        !origin ||
        !authData.allowed_origins ||
        authData.allowed_origins.length === 0
      ) {
        return null;
      }

      return this.validateOrigin(origin, authData.allowed_origins)
        ? authData.account_id
        : null;
    } catch (error) {
      console.error("[AuthService] Error validating public key:", error);
      return null;
    }
  }

  /**
   * Validates a secret key.
   *
   * @param secretKey - The secret key to validate.
   * @returns Account ID if valid, null otherwise.
   */
  async validateSecretKey(secretKey: string): Promise<string | null> {
    try {
      const cacheKey = await this.getCacheKey(secretKey);

      const cached = await cacheService.get<CachedAuthData>(cacheKey);
      if (cached) {
        if (cached.revoked) {
          return null;
        }

        await cacheService.expire(cacheKey, AUTH_CACHE_TTL);
        return cached.account_id;
      }

      const result = await databaseService.queryOne<{
        account_id: string;
        revoked: boolean;
      }>`
        SELECT account_id, revoked
        FROM api_keys 
        WHERE key_type = 'secret'
        AND crypt(${secretKey}, api_key) = api_key
      `;

      if (!result) {
        return null;
      }

      const authData: CachedAuthData = {
        account_id: result.account_id,
        allowed_origins: [],
        revoked: result.revoked,
      };

      await cacheService.set(cacheKey, authData, AUTH_CACHE_TTL);

      return authData.revoked ? null : authData.account_id;
    } catch (error) {
      console.error("[AuthService] Error validating secret key:", error);
      return null;
    }
  }

  /**
   * Invalidates the cache for a specific API key.
   * Use this when revoking keys or updating allowed origins.
   *
   * @param apiKey - The API key to invalidate.
   */
  async invalidateCache(apiKey: string): Promise<void> {
    try {
      const cacheKey = await this.getCacheKey(apiKey);
      await cacheService.del(cacheKey);
    } catch (error) {
      console.error("[AuthService] Error invalidating cache:", error);
    }
  }
}

export default new AuthService();
