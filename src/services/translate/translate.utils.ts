/**
 * Computes SHA-256 hash of a string.
 *
 * @param text - The text to hash.
 * @returns The hex-encoded hash.
 */
export async function computeHash(text: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(text);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Calculates the TTL in seconds until the start of the next month in UTC.
 * This aligns cache expiration with billing cycles.
 *
 * @returns The number of seconds until the start of the next month (UTC midnight).
 */
export function getTTLUntilNextMonth(): number {
  const now = new Date();
  const currentYear = now.getUTCFullYear();
  const currentMonth = now.getUTCMonth();

  const nextMonthUTC = Date.UTC(
    currentMonth === 11 ? currentYear + 1 : currentYear,
    currentMonth === 11 ? 0 : currentMonth + 1,
    1,
    0,
    0,
    0,
    0
  );

  const diffMs = nextMonthUTC - now.getTime();
  return Math.floor(diffMs / 1000);
}
