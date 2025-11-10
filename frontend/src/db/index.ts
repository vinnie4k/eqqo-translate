import { config } from "dotenv";

import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import * as rootSchema from "../../../drizzle/schema.ts";
import * as demoSchema from "./schema.ts";

config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL!,
});

const schema = { ...rootSchema, ...demoSchema };
export const db = drizzle(pool, { schema });

export * from "./schema.ts";
