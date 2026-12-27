declare module 'word-extractor' {
  export default class WordExtractor {
    extract(input: string | Buffer): Promise<{
      getBody(): string;
      getHeaders?(opts?: { includeFooters?: boolean }): string;
      getFootnotes?(): string;
      getEndnotes?(): string;
    }>;
  }
}
