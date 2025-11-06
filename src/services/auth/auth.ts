import bcrypt from "bcryptjs";
import { and, eq, sql } from "drizzle-orm";
import { accounts, apiKeys, usages } from "../../../drizzle/schema";
import dbService from "../db/db";
import cacheService from "../redis/redis";
import { AUTH_CACHE_TTL } from "./auth.constants";
import { CachedAuthData } from "./auth.types";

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
   * @returns Auth result with account ID, API key ID, and reachedLimit if valid, null otherwise.
   */
  async validatePublicKey(
    publicKey: string,
    origin?: string
  ): Promise<{
    accountId: string;
    apiKeyId: bigint;
    reachedLimit: boolean;
  } | null> {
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
          return {
            accountId: cached.account_id,
            apiKeyId: BigInt(cached.api_key_id),
            reachedLimit: cached.reachedLimit,
          };
        }

        return null;
      }

      const results = await dbService.db
        .select({
          id: apiKeys.id,
          allowedOrigins: apiKeys.allowedOrigins,
          accountId: apiKeys.accountId,
          revoked: apiKeys.revoked,
          monthlySegmentLimit: accounts.monthlySegmentLimit,
          currentPeriodStart: accounts.currentPeriodStart,
          currentPeriodEnd: accounts.currentPeriodEnd,
          // Aggregates total LLM segments used in the current billing period
          // by summing llm_segments from usages table where:
          // - account_id matches the account
          // - created_at falls within the current period (start to end)
          // Returns 0 if no usage records exist (COALESCE)
          totalSegments: sql<number>`COALESCE((
            SELECT SUM(${usages.llmSegments})::integer
            FROM ${usages}
            WHERE ${usages.accountId} = ${accounts.id}
              AND ${usages.createdAt} >= ${accounts.currentPeriodStart}
              AND ${usages.createdAt} <= ${accounts.currentPeriodEnd}
          ), 0)`,
        })
        .from(apiKeys)
        .innerJoin(accounts, eq(apiKeys.accountId, accounts.id))
        .where(
          and(eq(apiKeys.apiKey, publicKey), eq(apiKeys.keyType, "public"))
        )
        .limit(1);

      if (results.length === 0) {
        return null;
      }

      const result = results[0];

      let allowedOrigins: string[] = [];
      if (result.allowedOrigins) {
        if (typeof result.allowedOrigins === "string") {
          try {
            allowedOrigins = JSON.parse(result.allowedOrigins);
          } catch (e) {
            console.error("Failed to parse allowed_origins as JSON:", e);
            allowedOrigins = [];
          }
        } else if (Array.isArray(result.allowedOrigins)) {
          allowedOrigins = result.allowedOrigins;
        }
      }

      const reachedLimit =
        Number(result.totalSegments) >= result.monthlySegmentLimit;

      const authData: CachedAuthData = {
        account_id: result.accountId,
        api_key_id: result.id.toString(),
        allowed_origins: allowedOrigins,
        revoked: result.revoked,
        monthly_segment_limit: result.monthlySegmentLimit,
        reachedLimit,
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
      return isValid
        ? {
            accountId: authData.account_id,
            apiKeyId: BigInt(authData.api_key_id),
            reachedLimit: authData.reachedLimit,
          }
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
   * @returns Auth result with account ID, API key ID, and reachedLimit if valid, null otherwise.
   */
  async validateSecretKey(secretKey: string): Promise<{
    accountId: string;
    apiKeyId: bigint;
    reachedLimit: boolean;
  } | null> {
    try {
      const cacheKey = await this.getCacheKey(secretKey);
      const cached = await cacheService.get<CachedAuthData>(cacheKey);

      if (cached) {
        if (cached.revoked) {
          return null;
        }

        return {
          accountId: cached.account_id,
          apiKeyId: BigInt(cached.api_key_id),
          reachedLimit: cached.reachedLimit,
        };
      }

      const candidates = await dbService.db
        .select({
          id: apiKeys.id,
          accountId: apiKeys.accountId,
          revoked: apiKeys.revoked,
          apiKey: apiKeys.apiKey,
          monthlySegmentLimit: accounts.monthlySegmentLimit,
          currentPeriodStart: accounts.currentPeriodStart,
          currentPeriodEnd: accounts.currentPeriodEnd,
          // Aggregates total LLM segments used in the current billing period
          // by summing llm_segments from usages table where:
          // - account_id matches the account
          // - created_at falls within the current period (start to end)
          // Returns 0 if no usage records exist (COALESCE)
          totalSegments: sql<number>`COALESCE((
            SELECT SUM(${usages.llmSegments})::integer
            FROM ${usages}
            WHERE ${usages.accountId} = ${accounts.id}
              AND ${usages.createdAt} >= ${accounts.currentPeriodStart}
              AND ${usages.createdAt} <= ${accounts.currentPeriodEnd}
          ), 0)`,
        })
        .from(apiKeys)
        .innerJoin(accounts, eq(apiKeys.accountId, accounts.id))
        .where(and(eq(apiKeys.keyType, "secret"), eq(apiKeys.revoked, false)))
        .limit(100); // Assuming we don't have more than 100 secret keys

      for (const candidate of candidates) {
        const isValid = bcrypt.compareSync(secretKey, candidate.apiKey);
        if (isValid) {
          const reachedLimit =
            Number(candidate.totalSegments) >= candidate.monthlySegmentLimit;

          const authData: CachedAuthData = {
            account_id: candidate.accountId,
            api_key_id: candidate.id.toString(),
            allowed_origins: [],
            revoked: candidate.revoked,
            monthly_segment_limit: candidate.monthlySegmentLimit,
            reachedLimit,
          };

          await cacheService.set(cacheKey, authData, AUTH_CACHE_TTL);

          return candidate.revoked
            ? null
            : {
                accountId: candidate.accountId,
                apiKeyId: candidate.id,
                reachedLimit,
              };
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
