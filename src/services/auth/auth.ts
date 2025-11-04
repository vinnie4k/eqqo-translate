import bcrypt from "bcryptjs";
import databaseService from "../database/database";
import cacheService from "../redis/redis";
import { AUTH_CACHE_TTL } from "./auth.constants";
import { ApiKeyData, CachedAuthData } from "./auth.types";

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

      let allowedOrigins: string[] = [];
      if (result.allowed_origins) {
        if (typeof result.allowed_origins === "string") {
          try {
            allowedOrigins = JSON.parse(result.allowed_origins);
          } catch (e) {
            console.error("Failed to parse allowed_origins as JSON:", e);
            allowedOrigins = [];
          }
        } else if (Array.isArray(result.allowed_origins)) {
          allowedOrigins = result.allowed_origins;
        }
      }

      const authData: CachedAuthData = {
        account_id: result.account_id,
        allowed_origins: allowedOrigins,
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

      const isValid = this.validateOrigin(origin, authData.allowed_origins);
      return isValid ? authData.account_id : null;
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

        return cached.account_id;
      }

      const candidates = await databaseService.query<{
        account_id: string;
        revoked: boolean;
        api_key: string;
      }>`
        SELECT account_id, revoked, api_key
        FROM api_keys 
        WHERE key_type = 'secret'
        AND revoked = false
        LIMIT 100
      `;

      for (const candidate of candidates) {
        const isValid = bcrypt.compareSync(secretKey, candidate.api_key);
        if (isValid) {
          const authData: CachedAuthData = {
            account_id: candidate.account_id,
            allowed_origins: [],
            revoked: candidate.revoked,
          };

          await cacheService.set(cacheKey, authData, AUTH_CACHE_TTL);

          return candidate.revoked ? null : candidate.account_id;
        }
      }

      return null;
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
