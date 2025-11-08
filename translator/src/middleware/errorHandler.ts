import { Context } from "hono";
import { HTTPException } from "hono/http-exception";

export interface ErrorResponse {
  error: string;
  message: string;
  status: number;
  details?: any;
}

/**
 * Error handler middleware for Hono.
 *
 * @param err - The error to handle.
 * @param c - The context of the request.
 * @returns The response with the error details.
 */
export const errorHandler = (err: Error, c: Context) => {
  if (err instanceof HTTPException) {
    return c.json(
      {
        error: err.name,
        message: err.message,
        status: err.status,
      } as ErrorResponse,
      err.status
    );
  }

  return c.json(
    {
      error: "Internal Server Error",
      message: err.message || "An unexpected error occurred",
      status: 500,
    } as ErrorResponse,
    500
  );
};
