import { neon, NeonQueryFunction } from "@neondatabase/serverless";

/**
 * Service for interacting with the Neon PostgreSQL database.
 */
class DatabaseService {
  /**
   * The Neon query function.
   */
  private sql: NeonQueryFunction<false, false> | null = null;

  /**
   * Initializes the database service.
   *
   * @param databaseUrl - The URL of the Neon PostgreSQL database.
   */
  initialize(databaseUrl: string) {
    if (!this.sql) {
      this.sql = neon(databaseUrl);
    }
  }

  /**
   * Gets the Neon query function.
   *
   * @returns The Neon query function.
   */
  getClient(): NeonQueryFunction<false, false> {
    if (!this.sql) {
      throw new Error(
        "Database not initialized. Call initialize() with DATABASE_URL first."
      );
    }
    return this.sql;
  }

  /**
   * Queries the database.
   *
   * @param queryText - The query text.
   * @param params - The query parameters.
   * @returns The query results.
   */
  async query<T extends Record<string, any> = Record<string, any>>(
    queryText: TemplateStringsArray,
    ...params: any[]
  ): Promise<T[]> {
    const client = this.getClient();
    return (await client(queryText, ...params)) as T[];
  }

  /**
   * Queries the database for one result.
   *
   * @param queryText - The query text.
   * @param params - The query parameters.
   * @returns The query result.
   */
  async queryOne<T extends Record<string, any> = Record<string, any>>(
    queryText: TemplateStringsArray,
    ...params: any[]
  ): Promise<T | null> {
    const results = await this.query<T>(queryText, ...params);
    return results.length > 0 ? results[0] : null;
  }

  /**
   * Executes a query.
   *
   * @param queryText - The query text.
   * @param params - The query parameters.
   */
  async execute(
    queryText: TemplateStringsArray,
    ...params: any[]
  ): Promise<void> {
    const client = this.getClient();
    await client(queryText, ...params);
  }
}

export default new DatabaseService();
