import path from 'node:path';
import fs from 'node:fs';
import { RESUME_PROCESSING_LIMITS } from '@/lib/resume/resumeDictionaries';
import { countMeaningfulChars, normalizeExtractedText } from '@/lib/resume/resumeTextExtractor';

export interface OcrResult {
  ok: true;
  text: string;
  pagesProcessed: number;
  warnings: string[];
}

export interface OcrFailure {
  ok: false;
  error: string;
}

class NodeCanvasFactory {
  private createCanvasFn: (w: number, h: number) => unknown;

  constructor(createCanvasFn: (w: number, h: number) => unknown) {
    this.createCanvasFn = createCanvasFn;
  }

  create(width: number, height: number) {
    const safeWidth = Math.max(1, Math.ceil(width));
    const safeHeight = Math.max(1, Math.ceil(height));
    const canvas = this.createCanvasFn(safeWidth, safeHeight) as {
      width: number;
      height: number;
      getContext: (type: string) => unknown;
    };
    const context = canvas.getContext('2d');
    return { canvas, context };
  }

  reset(canvasAndContext: { canvas: { width: number; height: number } }, width: number, height: number) {
    canvasAndContext.canvas.width = Math.max(1, Math.ceil(width));
    canvasAndContext.canvas.height = Math.max(1, Math.ceil(height));
  }

  destroy(canvasAndContext: { canvas: { width: number; height: number } | null; context: unknown }) {
    if (canvasAndContext.canvas) {
      canvasAndContext.canvas.width = 0;
      canvasAndContext.canvas.height = 0;
    }
    canvasAndContext.canvas = null;
    canvasAndContext.context = null;
  }

  getNoAlphaContext(canvas: { getContext: (type: string, opts?: Record<string, unknown>) => unknown }) {
    return canvas.getContext('2d', { alpha: false });
  }
}

function getLocalEngLangPath(): string | undefined {
  const candidateDir = path.join(
    process.cwd(),
    'node_modules',
    '@tesseract.js-data',
    'eng',
    '4.0.0_best_int'
  );
  const candidateFile = path.join(candidateDir, 'eng.traineddata.gz');
  return fs.existsSync(candidateFile) ? candidateDir : undefined;
}

export async function runPdfOcr(buffer: Buffer): Promise<OcrResult | OcrFailure> {
  const startedAt = Date.now();
  const warnings: string[] = [];
  type ActiveWorker = { recognize: (img: Buffer) => Promise<{ data?: { text?: string } }>; terminate?: () => Promise<unknown> };
  type ActivePdfDoc = {
    numPages: number;
    getPage: (n: number) => Promise<{
      getViewport: (opts: { scale: number }) => { width: number; height: number };
      render: (opts: { canvasContext: unknown; viewport: unknown; canvasFactory: unknown }) => { promise: Promise<void> };
    }>;
    destroy?: () => Promise<void>;
  };
  let worker: ActiveWorker | null = null;
  let pdfDoc: ActivePdfDoc | null = null;

  try {
    const [{ createCanvas }, pdfjs, tesseract] = await Promise.all([
      import('@napi-rs/canvas'),
      import('pdfjs-dist/legacy/build/pdf.mjs'),
      import('tesseract.js'),
    ]);

    const canvasFactory = new NodeCanvasFactory(createCanvas);
    const loadingTask = pdfjs.getDocument({
      data: new Uint8Array(buffer),
      verbosity: 0,
      useSystemFonts: true,
    } as Record<string, unknown>);

    const activeDoc = (await loadingTask.promise) as unknown as ActivePdfDoc;
    pdfDoc = activeDoc;
    const totalPages = activeDoc.numPages || 0;
    if (totalPages === 0) {
      return { ok: false, error: 'Scanned PDF contains zero pages.' };
    }

    const pagesToOcr = Math.min(totalPages, RESUME_PROCESSING_LIMITS.MAX_OCR_PAGES);
    if (totalPages > RESUME_PROCESSING_LIMITS.MAX_OCR_PAGES) {
      warnings.push(
        `Scanned PDF OCR processed the first ${RESUME_PROCESSING_LIMITS.MAX_OCR_PAGES} of ${totalPages} pages.`
      );
    }

    const langPath = getLocalEngLangPath();
    const createWorker = tesseract.createWorker;
    const activeWorker = (await createWorker('eng', 1, {
      ...(langPath ? { langPath, gzip: true, cacheMethod: 'none' } : {}),
      logger: () => {},
    } as Record<string, unknown>)) as unknown as ActiveWorker;
    worker = activeWorker;

    const ocrChunks: string[] = [];

    for (let pageNo = 1; pageNo <= pagesToOcr; pageNo += 1) {
      if (Date.now() - startedAt > RESUME_PROCESSING_LIMITS.OCR_TIMEOUT_MS) {
        warnings.push('OCR time limit reached; partial scanned pages were processed.');
        break;
      }

      const page = await activeDoc.getPage(pageNo);
      const viewport = page.getViewport({ scale: 1.8 });
      const { canvas, context } = canvasFactory.create(viewport.width, viewport.height);
      const renderTask = page.render({
        canvasContext: context,
        viewport,
        canvasFactory,
      });
      await renderTask.promise;

      const typedCanvas = canvas as unknown as { toBuffer: (mime: string) => Buffer };
      const imageBuffer = typedCanvas.toBuffer('image/png');
      canvasFactory.destroy({ canvas: canvas as { width: number; height: number }, context });

      try {
        const timeoutPromise = new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('OCR page timeout')), Math.max(2000, RESUME_PROCESSING_LIMITS.OCR_TIMEOUT_MS - (Date.now() - startedAt)))
        );
        const recResult = await Promise.race([activeWorker.recognize(imageBuffer), timeoutPromise]);
        const pageText = recResult?.data?.text || '';
        if (pageText.trim()) ocrChunks.push(pageText.trim());
      } finally {
        imageBuffer.fill(0);
      }
    }

    const combinedText = normalizeExtractedText(ocrChunks.join('\n\n'));
    if (countMeaningfulChars(combinedText) < 10) {
      return {
        ok: false,
        error: 'OCR could not extract readable text from this scanned PDF. Please enter details manually or upload a clearer resume.',
      };
    }

    return {
      ok: true,
      text: combinedText,
      pagesProcessed: Math.min(pagesToOcr, ocrChunks.length || pagesToOcr),
      warnings,
    };
  } catch (err) {
    const message = (err as Error)?.message || '';
    if (message.includes('timeout')) {
      return {
        ok: false,
        error: 'OCR processing timed out for this scanned PDF. Please enter details manually or upload a text-based PDF/DOCX.',
      };
    }
    return {
      ok: false,
      error: 'Unable to run OCR on this scanned PDF. Please upload a text-based PDF/DOCX or enter details manually.',
    };
  } finally {
    if (worker) {
      try {
        await worker.terminate?.();
      } catch {
        // Ignore cleanup errors
      }
    }
    if (pdfDoc) {
      try {
        await pdfDoc.destroy?.();
      } catch {
        // Ignore cleanup errors
      }
    }
  }
}
