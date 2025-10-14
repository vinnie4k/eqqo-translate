import databaseService from "./database";

interface ApiKeyData {
  allowed_origins: string[];
  revoked: boolean;
  account_id: string;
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
   * @returns Account ID if valid, null otherwise.
   */
  async validatePublicKey(
    publicKey: string,
    origin?: string
  ): Promise<string | null> {
    try {
      const result = await databaseService.queryOne<ApiKeyData>`
        SELECT allowed_origins, account_id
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
        return null;
      }

      const allowedOrigins = result.allowed_origins;

      if (allowedOrigins.includes("*")) {
        return result.account_id;
      }

      const isOriginAllowed = allowedOrigins.some((allowedOrigin) => {
        if (allowedOrigin === origin) {
          return true;
        }

        if (allowedOrigin.startsWith("*.")) {
          const domain = allowedOrigin.slice(2);
          return origin.endsWith(domain);
        }

        return false;
      });

      return isOriginAllowed ? result.account_id : null;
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
      const result = await databaseService.queryOne<{ account_id: string }>`
        SELECT account_id
        FROM api_keys 
        WHERE key_type = 'secret'
        AND revoked = false
        AND crypt(${secretKey}, api_key) = api_key
      `;

      return result?.account_id ?? null;
    } catch (error) {
      console.error("[AuthService] Error validating secret key:", error);
      return null;
    }
  }
}

export default new AuthService();
