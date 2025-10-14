import { Hono } from "hono";
import v1 from "./api/v1";
import { errorHandler } from "./middleware/errorHandler";

const app = new Hono();

app.onError(errorHandler);
app.route("/api/v1", v1);

export default app;
