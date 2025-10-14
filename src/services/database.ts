import { neon, NeonQueryFunction } from "@neondatabase/serverless";

class DatabaseService {
  private sql: NeonQueryFunction<false, false> | null = null;

  initialize(databaseUrl: string) {
    if (!this.sql) {
      this.sql = neon(databaseUrl);
    }
  }

  getClient(): NeonQueryFunction<false, false> {
    if (!this.sql) {
      throw new Error(
        "Database not initialized. Call initialize() with DATABASE_URL first."
      );
    }
    return this.sql;
  }

  async query<T extends Record<string, any> = Record<string, any>>(
    queryText: TemplateStringsArray,
    ...params: any[]
  ): Promise<T[]> {
    const client = this.getClient();
    return (await client(queryText, ...params)) as T[];
  }

  async queryOne<T extends Record<string, any> = Record<string, any>>(
    queryText: TemplateStringsArray,
    ...params: any[]
  ): Promise<T | null> {
    const results = await this.query<T>(queryText, ...params);
    return results.length > 0 ? results[0] : null;
  }

  async execute(
    queryText: TemplateStringsArray,
    ...params: any[]
  ): Promise<void> {
    const client = this.getClient();
    await client(queryText, ...params);
  }
}

export default new DatabaseService();
