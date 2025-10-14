import { Redis } from "@upstash/redis";

/**
 * Service for caching data in Redis using Upstash.
 */
class CacheService {
  private redis: Redis | null = null;

  /**
   * Initializes the cache service.
   *
   * @param url - The URL of the Redis instance.
   * @param token - The token for the Redis instance.
   */
  initialize(url: string, token: string) {
    if (!this.redis) {
      this.redis = new Redis({ url, token });
    }
  }

  /**
   * Gets the Redis client.
   *
   * @returns The Redis client.
   */
  private getClient(): Redis {
    if (!this.redis) {
      throw new Error(
        "Cache not initialized. Call initialize() with REDIS_URL and REDIS_TOKEN first."
      );
    }
    return this.redis;
  }

  /**
   * Gets a value from the cache.
   *
   * @param key - The key to get.
   * @returns The value.
   */
  async get<T = any>(key: string): Promise<T | null> {
    const client = this.getClient();
    return await client.get<T>(key);
  }

  /**
   * Sets a value in the cache.
   *
   * @param key - The key to set.
   * @param value - The value to set.
   * @param expirationSeconds - The expiration time in seconds.
   */
  async set(
    key: string,
    value: any,
    expirationSeconds?: number
  ): Promise<void> {
    const client = this.getClient();
    if (expirationSeconds) {
      await client.set(key, value, { ex: expirationSeconds });
    } else {
      await client.set(key, value);
    }
  }

  /**
   * Deletes a value from the cache.
   *
   * @param key - The key to delete.
   */
  async del(key: string): Promise<void> {
    const client = this.getClient();
    await client.del(key);
  }

  /**
   * Checks if a value exists in the cache.
   *
   * @param key - The key to check.
   * @returns True if the value exists, false otherwise.
   */
  async exists(key: string): Promise<boolean> {
    const client = this.getClient();
    const result = await client.exists(key);
    return result > 0;
  }

  /**
   * Gets all keys that match a pattern.
   *
   * @param pattern - The pattern to match.
   * @returns The keys that match the pattern.
   */
  async keys(pattern: string): Promise<string[]> {
    const client = this.getClient();
    return await client.keys(pattern);
  }

  /**
   * Increments a value in the cache.
   *
   * @param key - The key to increment.
   * @returns The incremented value.
   */
  async incr(key: string): Promise<number> {
    const client = this.getClient();
    return await client.incr(key);
  }

  /**
   * Decrements a value in the cache.
   *
   * @param key - The key to decrement.
   * @returns The decremented value.
   */
  async decr(key: string): Promise<number> {
    const client = this.getClient();
    return await client.decr(key);
  }

  /**
   * Sets the expiration time for a value in the cache.
   *
   * @param key - The key to set the expiration time for.
   * @param seconds - The expiration time in seconds.
   */
  async expire(key: string, seconds: number): Promise<void> {
    const client = this.getClient();
    await client.expire(key, seconds);
  }

  /**
   * Gets the time to live for a value in the cache.
   *
   * @param key - The key to get the time to live for.
   * @returns The time to live in seconds.
   */
  async ttl(key: string): Promise<number> {
    const client = this.getClient();
    return await client.ttl(key);
  }

  /**
   * Gets multiple values from the cache in a single batch operation.
   *
   * @param keys - The keys to get.
   * @returns Array of values corresponding to the keys (null for missing keys).
   */
  async mget(keys: string[]): Promise<(string | null)[]> {
    if (keys.length === 0) {
      return [];
    }
    const client = this.getClient();
    return (await client.mget(...keys)) as (string | null)[];
  }
}

export default new CacheService();
