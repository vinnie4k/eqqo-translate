import databaseService from "./database";

interface ApiKeyData {
  allowed_origins: string[];
  revoked: boolean;
}

/**
 * Auth service for validating headers.
 */
class AuthService {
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
   * @returns True if the public key is valid and the origin is allowed, false otherwise.
   */
  async validatePublicKey(
    publicKey: string,
    origin?: string
  ): Promise<boolean> {
    try {
      const result = await databaseService.queryOne<ApiKeyData>`
        SELECT allowed_origins
        FROM api_keys 
        WHERE api_key = ${publicKey}
        AND key_type = 'public'
        AND revoked = false
      `;

      if (
        !result ||
        !origin ||
        !result.allowed_origins ||
        result.allowed_origins.length === 0
      ) {
        return false;
      }

      const allowedOrigins = result.allowed_origins;

      // "*" means all origins are allowed
      if (allowedOrigins.includes("*")) {
        return true;
      }

      return allowedOrigins.some((allowedOrigin) => {
        if (allowedOrigin === origin) {
          return true;
        }

        // Wildcard subdomain matching (e.g., "*.example.com")
        if (allowedOrigin.startsWith("*.")) {
          const domain = allowedOrigin.slice(2);
          return origin.endsWith(domain);
        }

        return false;
      });
    } catch (error) {
      console.error("[AuthService] Error validating public key:", error);
      return false;
    }
  }

  /**
   * Validates a secret key.
   *
   * @param secretKey - The secret key to validate.
   * @returns True if the secret key is valid, false otherwise.
   */
  async validateSecretKey(secretKey: string): Promise<boolean> {
    try {
      const result = await databaseService.queryOne<{ exists: boolean }>`
        SELECT EXISTS(
          SELECT 1 
          FROM api_keys 
          WHERE key_type = 'secret'
          AND revoked = false
          AND crypt(${secretKey}, api_key) = api_key
        ) as exists
      `;

      return result?.exists ?? false;
    } catch (error) {
      console.error("[AuthService] Error validating secret key:", error);
      return false;
    }
  }
}

export default new AuthService();
