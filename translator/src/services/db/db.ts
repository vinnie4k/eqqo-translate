import { neon } from "@neondatabase/serverless";
import type { NeonHttpDatabase } from "drizzle-orm/neon-http";
import { drizzle } from "drizzle-orm/neon-http";

/**
 * Service for interacting with the Neon PostgreSQL database using Drizzle ORM.
 */
class DBService {
  /**
   * The Drizzle database instance.
   */
  private database: NeonHttpDatabase | null = null;

  /**
   * Initializes the database service.
   *
   * @param databaseUrl - The URL of the Neon PostgreSQL database.
   */
  initialize(databaseUrl: string) {
    if (!this.database) {
      const sql = neon(databaseUrl);
      this.database = drizzle({ client: sql });
    }
  }

  /**
   * Gets the Drizzle database instance.
   *
   * @returns The Drizzle database instance.
   */
  getDb(): NeonHttpDatabase {
    if (!this.database) {
      throw new Error(
        "Database not initialized. Call initialize() with DATABASE_URL first."
      );
    }
    return this.database;
  }

  /**
   * Getter property for direct access to the database instance.
   * Throws if database is not initialized.
   */
  get db(): NeonHttpDatabase {
    return this.getDb();
  }
}

export default new DBService();
