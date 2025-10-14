import { Hono } from "hono";
import v1 from "./api/v1";
import { errorHandler } from "./middleware/errorHandler";
import databaseService from "./services/database";

type Bindings = {
  DATABASE_URL: string;
};

const app = new Hono<{ Bindings: Bindings }>();

// Middleware
app.use("*", async (c, next) => {
  const databaseUrl = c.env.DATABASE_URL;
  if (databaseUrl) {
    databaseService.initialize(databaseUrl);
  }
  await next();
});

app.onError(errorHandler);
app.route("/api/v1", v1);

export default app;
