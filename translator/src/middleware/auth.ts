import { Context, Next } from "hono";
import { HTTPException } from "hono/http-exception";
import authService from "../services/auth/auth";

/**
 * Middleware for validating public keys (client-side usage).
 */
export const publicKeyAuth = () => {
  return async (c: Context, next: Next) => {
    const authHeader = c.req.header("Authorization");

    if (!authHeader) {
      throw new HTTPException(401, {
        message:
          "Authentication required. Provide a valid public key in the Authorization header.",
      });
    }

    const parts = authHeader.split(" ");
    if (parts.length !== 2 || parts[0] !== "Bearer") {
      throw new HTTPException(401, {
        message:
          "Invalid Authorization header format. Use: Authorization: Bearer <your-public-key>",
      });
    }

    const token = parts[1];
    if (!token || !/^[A-Za-z0-9._~+/-]+=*$/.test(token)) {
      throw new HTTPException(400, {
        message: "Invalid token format",
      });
    }

    let origin = c.req.header("Origin");
    if (!origin) {
      const referer = c.req.header("Referer");
      if (referer) {
        try {
          const url = new URL(referer);
          origin = url.origin;
        } catch (e) {
          origin = referer;
        }
      }
    }
    const authResult = await authService.validatePublicKey(token, origin);
    if (!authResult) {
      throw new HTTPException(401, {
        message: "Invalid or inactive public key, or origin not allowed",
      });
    }

    if (authResult.reachedLimit) {
      throw new HTTPException(403, {
        message:
          "Usage limit exceeded. Please upgrade your plan to continue using the translation service.",
      });
    }

    c.set("accountId", authResult.accountId);
    c.set("apiKeyId", authResult.apiKeyId);

    await next();
  };
};

/**
 * Middleware for validating secret keys (server-side usage).
 */
export const secretKeyAuth = () => {
  return async (c: Context, next: Next) => {
    const authHeader = c.req.header("Authorization");

    if (!authHeader) {
      throw new HTTPException(401, {
        message:
          "Authentication required. Provide a valid secret key in the Authorization header.",
      });
    }

    const parts = authHeader.split(" ");
    if (parts.length !== 2 || parts[0] !== "Bearer") {
      throw new HTTPException(401, {
        message:
          "Invalid Authorization header format. Use: Authorization: Bearer <your-secret-key>",
      });
    }

    const token = parts[1];
    if (!token || !/^[A-Za-z0-9._~+/-]+=*$/.test(token)) {
      throw new HTTPException(400, {
        message: "Invalid token format",
      });
    }

    const authResult = await authService.validateSecretKey(token);
    if (!authResult) {
      throw new HTTPException(401, {
        message: "Invalid or inactive secret key",
      });
    }

    if (authResult.reachedLimit) {
      throw new HTTPException(403, {
        message:
          "Usage limit exceeded. Please upgrade your plan to continue using the translation service.",
      });
    }

    c.set("accountId", authResult.accountId);
    c.set("apiKeyId", authResult.apiKeyId);

    await next();
  };
};
