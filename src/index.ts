import { Hono } from "hono";
import { cors } from "hono/cors";
import v1 from "./api/v1";
import { errorHandler } from "./middleware/errorHandler";
import cacheService from "./services/cache";
import databaseService from "./services/database";
import deeplService from "./services/deepl";

type Bindings = {
  DATABASE_URL: string;
  REDIS_URL: string;
  REDIS_TOKEN: string;
  DEEPL_API_KEY: string;
};

const app = new Hono<{ Bindings: Bindings }>();

// CORS middleware
app.use("*", cors());

// Middleware
app.use("*", async (c, next) => {
  const databaseUrl = c.env.DATABASE_URL;
  if (databaseUrl) {
    databaseService.initialize(databaseUrl);
  }

  const redisUrl = c.env.REDIS_URL;
  const redisToken = c.env.REDIS_TOKEN;
  if (redisUrl && redisToken) {
    cacheService.initialize(redisUrl, redisToken);
  }

  const deeplApiKey = c.env.DEEPL_API_KEY;
  if (deeplApiKey) {
    deeplService.initialize(deeplApiKey);
  }

  await next();
});

app.onError(errorHandler);
app.route("/api/v1", v1);

export default app;
