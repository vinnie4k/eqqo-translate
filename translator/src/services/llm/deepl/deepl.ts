import * as deepl from "deepl-node";

/**
 * Service for translating text using DeepL API.
 */
class DeepLService {
  private client: deepl.DeepLClient | null = null;

  /**
   * Initializes the DeepL service.
   *
   * @param apiKey - The DeepL API key.
   */
  initialize(apiKey: string) {
    if (!this.client) {
      this.client = new deepl.DeepLClient(apiKey);
    }
  }

  /**
   * Gets the DeepL client.
   *
   * @returns The DeepL client.
   */
  private getClient(): deepl.DeepLClient {
    if (!this.client) {
      throw new Error(
        "DeepL not initialized. Call initialize() with DEEPL_API_KEY first."
      );
    }
    return this.client;
  }

  /**
   * Translates text from one language to another.
   *
   * @param text - The text to translate.
   * @param targetLang - The target language code (e.g., 'de', 'fr', 'es').
   * @param sourceLang - The source language code (optional, DeepL will auto-detect if not provided).
   * @returns The translated text.
   */
  async translateText(
    text: string,
    targetLang: deepl.TargetLanguageCode,
    sourceLang?: deepl.SourceLanguageCode
  ): Promise<string> {
    const client = this.getClient();
    const result = await client.translateText(
      text,
      sourceLang || null,
      targetLang
    );
    return result.text;
  }

  /**
   * Translates multiple texts from one language to another.
   *
   * @param texts - Array of texts to translate.
   * @param targetLang - The target language code.
   * @param sourceLang - The source language code (optional).
   * @returns Array of translated texts.
   */
  async translateTexts(
    texts: string[],
    targetLang: deepl.TargetLanguageCode,
    sourceLang?: deepl.SourceLanguageCode
  ): Promise<string[]> {
    const client = this.getClient();
    const results = await client.translateText(
      texts,
      sourceLang || null,
      targetLang
    );
    return (Array.isArray(results) ? results : [results]).map((r) => r.text);
  }

  /**
   * Gets usage information for the DeepL API account.
   *
   * @returns Usage information.
   */
  async getUsage(): Promise<deepl.Usage> {
    const client = this.getClient();
    return await client.getUsage();
  }

  /**
   * Gets available source languages.
   *
   * @returns Array of source languages.
   */
  async getSourceLanguages(): Promise<readonly deepl.Language[]> {
    const client = this.getClient();
    return await client.getSourceLanguages();
  }

  /**
   * Gets available target languages.
   *
   * @returns Array of target languages.
   */
  async getTargetLanguages(): Promise<readonly deepl.Language[]> {
    const client = this.getClient();
    return await client.getTargetLanguages();
  }
}

export default new DeepLService();
