import { relations } from "drizzle-orm/relations";
import { accounts, apiKeys } from "./schema";

export const apiKeysRelations = relations(apiKeys, ({ one }) => ({
  account: one(accounts, {
    fields: [apiKeys.accountId],
    references: [accounts.id],
  }),
}));

export const accountsRelations = relations(accounts, ({ many }) => ({
  apiKeys: many(apiKeys),
}));
