import { sql } from "drizzle-orm";
import {
  bigint,
  bigserial,
  boolean,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

export const apiKeys = pgTable(
  "api_keys",
  {
    id: bigserial({ mode: "bigint" }).primaryKey().notNull(),
    apiKey: text("api_key").notNull(),
    keyType: text("key_type").notNull(),
    accountId: uuid("account_id").notNull(),
    allowedOrigins: jsonb("allowed_origins").default([]),
    revoked: boolean().default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("idx_api_keys_account_id").using(
      "btree",
      table.accountId.asc().nullsLast().op("uuid_ops")
    ),
    index("idx_api_keys_api_key").using(
      "btree",
      table.apiKey.asc().nullsLast().op("text_ops")
    ),
    foreignKey({
      columns: [table.accountId],
      foreignColumns: [accounts.id],
      name: "api_keys_account_id_fkey",
    }).onDelete("cascade"),
    unique("api_keys_api_key_key").on(table.apiKey),
    check(
      "api_keys_key_type_check",
      sql`key_type = ANY (ARRAY['public'::text, 'secret'::text])`
    ),
  ]
);

export const accounts = pgTable(
  "accounts",
  {
    id: uuid().defaultRandom().primaryKey().notNull(),
    email: text().notNull(),
    name: text(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .defaultNow()
      .notNull(),
    plan: text().default("hobby").notNull(),
    monthlySegmentLimit: integer("monthly_segment_limit")
      .default(1500)
      .notNull(),
    currentPeriodStart: timestamp("current_period_start", {
      withTimezone: true,
      mode: "string",
    })
      .default(sql`date_trunc('month'::text, now())`)
      .notNull(),
    currentPeriodEnd: timestamp("current_period_end", {
      withTimezone: true,
      mode: "string",
    })
      .default(sql`(date_trunc('month'::text, now()) + '1 mon'::interval)`)
      .notNull(),
    updatedAt: timestamp("updated_at", {
      withTimezone: true,
      mode: "string",
    }).defaultNow(),
  },
  (table) => [
    index("idx_accounts_period_end").using(
      "btree",
      table.currentPeriodEnd.asc().nullsLast().op("timestamptz_ops")
    ),
    index("idx_accounts_period_start").using(
      "btree",
      table.currentPeriodStart.asc().nullsLast().op("timestamptz_ops")
    ),
    index("idx_accounts_plan").using(
      "btree",
      table.plan.asc().nullsLast().op("text_ops")
    ),
    unique("accounts_email_key").on(table.email),
  ]
);

export const usages = pgTable(
  "usages",
  {
    id: bigserial({ mode: "bigint" }).primaryKey().notNull(),
    accountId: uuid("account_id").notNull(),
    apiKeyId: bigint("api_key_id", { mode: "bigint" })
      .references(() => apiKeys.id, {
        onDelete: "cascade",
      })
      .notNull(),
    sourceLang: text("source_lang").notNull(),
    targetLang: text("target_lang").notNull(),
    glossaryCacheSegments: integer("glossary_cache_segments").notNull(),
    globalCacheSegments: integer("global_cache_segments").notNull(),
    llmSegments: integer("llm_segments").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("idx_usages_account_id").using(
      "btree",
      table.accountId.asc().nullsLast().op("uuid_ops")
    ),
    index("idx_usages_api_key_id").using(
      "btree",
      table.apiKeyId.asc().nullsLast().op("int8_ops")
    ),
    index("idx_usages_created_at").using(
      "btree",
      table.createdAt.asc().nullsLast().op("timestamptz_ops")
    ),
    foreignKey({
      columns: [table.accountId],
      foreignColumns: [accounts.id],
      name: "usages_account_id_fkey",
    }).onDelete("cascade"),
  ]
);
