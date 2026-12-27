import { RESUME_PROCESSING_LIMITS } from '@/lib/resume/resumeDictionaries';
import type { SupportedResumeExtension } from '@/lib/resume/resumeFileValidator';

export interface TextExtractionResult {
  ok: true;
  text: string;
  pageCount: number;
  extractionMethod: 'pdf_text' | 'docx_text' | 'doc_text' | 'pdf_ocr';
  needsOcr: boolean;
  warnings: string[];
}

export interface TextExtractionFailure {
  ok: false;
  code: 'PASSWORD_PROTECTED' | 'EMPTY_DOCUMENT' | 'CORRUPTED_FILE' | 'UNSUPPORTED' | 'TOO_MANY_PAGES';
  error: string;
}

export function normalizeExtractedText(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function countMeaningfulChars(text: string): number {
  return text.replace(/[\s\p{C}]/gu, '').length;
}

async function extractTextFromPdfBuffer(
  buffer: Buffer
): Promise<TextExtractionResult | TextExtractionFailure> {
  type ActivePdfDoc = {
    numPages: number;
    getPage: (n: number) => Promise<{ getTextContent: () => Promise<{ items: Array<{ str?: string; hasEOL?: boolean }> }> }>;
    destroy?: () => Promise<void>;
  };
  let pdfDoc: ActivePdfDoc | null = null;
  try {
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const loadingTask = pdfjs.getDocument({
      data: new Uint8Array(buffer),
      verbosity: 0,
      useSystemFonts: true,
    } as Record<string, unknown>);

    const activeDoc = (await loadingTask.promise) as unknown as ActivePdfDoc;
    pdfDoc = activeDoc;
    const numPages = activeDoc.numPages || 0;

    if (numPages === 0) {
      return {
        ok: false,
        code: 'EMPTY_DOCUMENT',
        error: 'The uploaded PDF contains zero pages.',
      };
    }

    const warnings: string[] = [];
    const pagesToRead = Math.min(numPages, RESUME_PROCESSING_LIMITS.MAX_PDF_PAGES);
    if (numPages > RESUME_PROCESSING_LIMITS.MAX_PDF_PAGES) {
      warnings.push(
        `PDF has ${numPages} pages; text extraction was limited to the first ${RESUME_PROCESSING_LIMITS.MAX_PDF_PAGES} pages.`
      );
    }

    const pageTexts: string[] = [];
    for (let pageNo = 1; pageNo <= pagesToRead; pageNo += 1) {
      const page = await activeDoc.getPage(pageNo);
      const textContent = await page.getTextContent();
      const lines: string[] = [];
      let currentLine = '';

      for (const item of textContent.items || []) {
        const piece = typeof item.str === 'string' ? item.str : '';
        if (piece) {
          currentLine = currentLine ? `${currentLine} ${piece}` : piece;
        }
        if (item.hasEOL) {
          if (currentLine.trim()) lines.push(currentLine.trim());
          currentLine = '';
        }
      }
      if (currentLine.trim()) lines.push(currentLine.trim());
      pageTexts.push(lines.join('\n'));
    }

    const text = normalizeExtractedText(pageTexts.join('\n\n'));
    const meaningful = countMeaningfulChars(text);
    const avgChars = meaningful / Math.max(1, pagesToRead);
    const needsOcr =
      meaningful < RESUME_PROCESSING_LIMITS.MIN_READABLE_CHARS ||
      avgChars < RESUME_PROCESSING_LIMITS.MIN_CHARS_PER_PAGE;

    return {
      ok: true,
      text,
      pageCount: numPages,
      extractionMethod: 'pdf_text',
      needsOcr,
      warnings,
    };
  } catch (err) {
    const errObj = err as { name?: string; message?: string };
    const name = errObj?.name || '';
    const msg = (errObj?.message || '').toLowerCase();

    if (name === 'PasswordException' || msg.includes('password')) {
      return {
        ok: false,
        code: 'PASSWORD_PROTECTED',
        error: 'This PDF is password-protected. Please unlock it and upload again.',
      };
    }

    return {
      ok: false,
      code: 'CORRUPTED_FILE',
      error: 'Unable to read this PDF. It may be corrupted or use an unsupported PDF structure.',
    };
  } finally {
    if (pdfDoc) {
      try {
        await pdfDoc.destroy?.();
      } catch {
        // Ignore cleanup errors
      }
    }
  }
}

async function extractTextFromDocxBuffer(
  buffer: Buffer
): Promise<TextExtractionResult | TextExtractionFailure> {
  try {
    const mammothModule = await import('mammoth');
    const mammoth = mammothModule.default || mammothModule;
    const result = await mammoth.extractRawText({ buffer });
    const text = normalizeExtractedText(result?.value || '');

    if (countMeaningfulChars(text) < 10) {
      return {
        ok: false,
        code: 'EMPTY_DOCUMENT',
        error: 'No readable text was found in this DOCX file.',
      };
    }

    return {
      ok: true,
      text,
      pageCount: 1,
      extractionMethod: 'docx_text',
      needsOcr: false,
      warnings: [],
    };
  } catch {
    return {
      ok: false,
      code: 'CORRUPTED_FILE',
      error: 'Unable to parse the DOCX document. The file may be corrupted.',
    };
  }
}

async function extractTextFromDocBuffer(
  buffer: Buffer
): Promise<TextExtractionResult | TextExtractionFailure> {
  try {
    const wordExtractorModule = await import('word-extractor');
    const WordExtractor = wordExtractorModule.default || wordExtractorModule;
    const extractor = new WordExtractor();
    const doc = await extractor.extract(buffer);

    const parts = [
      doc.getHeaders?.({ includeFooters: false }) || '',
      doc.getBody?.() || '',
      doc.getFootnotes?.() || '',
      doc.getEndnotes?.() || '',
    ];

    const text = normalizeExtractedText(parts.filter(Boolean).join('\n'));
    if (countMeaningfulChars(text) < 10) {
      return {
        ok: false,
        code: 'EMPTY_DOCUMENT',
        error: 'No readable text was found in this DOC file.',
      };
    }

    return {
      ok: true,
      text,
      pageCount: 1,
      extractionMethod: 'doc_text',
      needsOcr: false,
      warnings: [],
    };
  } catch {
    return {
      ok: false,
      code: 'CORRUPTED_FILE',
      error: 'Unable to parse this legacy DOC file. Please try saving it as DOCX or PDF.',
    };
  }
}

export async function extractResumeText(
  buffer: Buffer,
  extension: SupportedResumeExtension
): Promise<TextExtractionResult | TextExtractionFailure> {
  if (extension === 'pdf') {
    return extractTextFromPdfBuffer(buffer);
  }
  if (extension === 'docx') {
    return extractTextFromDocxBuffer(buffer);
  }
  if (extension === 'doc') {
    return extractTextFromDocBuffer(buffer);
  }
  return {
    ok: false,
    code: 'UNSUPPORTED',
    error: 'Unsupported document extension.',
  };
}
