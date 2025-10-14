/**
 * Service that translates text from one language to another.
 */
class TranslateService {
  /**
   * Translates text from one language to another.
   *
   * @param texts - The text to translate.
   * @param targetLanguage - The target language.
   * @param sourceLanguage - The source language.
   * @returns The translated text.
   */
  async translate(
    texts: string[],
    targetLanguage: string,
    sourceLanguage: string
  ) {
    return texts;
  }
}

export default new TranslateService();
