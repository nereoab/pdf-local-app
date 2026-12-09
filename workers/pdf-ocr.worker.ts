import { PDFDocument, StandardFonts, rgb, degrees, PDFFont } from 'pdf-lib';
import {
  OcrWordBox,
  calculateOtsuThreshold,
  extractWordsFromTesseractOutput,
  mergeOcrPageTexts,
  parseOcrPageRange,
  sanitizeWinAnsiWord,
  visualOcrBoxToNativePdf,
} from '@/lib/pdf-ocr-helpers';
import { computeCappedViewportScale, destroyPdfDocument } from '@/lib/pdfjs-client';

// Polyfill de document para Web Workers (requerido por pdfjs-dist cuando procesa patrones/soft-masks)
if (typeof (globalThis as { document?: unknown }).document === 'undefined') {
  (globalThis as { document?: unknown }).document = {
    createElement: (tag: string) => {
      if (tag === 'canvas') {
        return new OffscreenCanvas(1, 1);
      }
      return {
        style: {},
        setAttribute: () => {},
        getAttribute: () => null,
      };
    },
    createElementNS: (_ns: string, tag: string) => {
      if (tag === 'canvas') {
        return new OffscreenCanvas(1, 1);
      }
      return {
        style: {},
        setAttribute: () => {},
        getAttribute: () => null,
      };
    },
  };
}

class WorkerCanvasFactory {
  _createCanvas(width: number, height: number) {
    return new OffscreenCanvas(Math.max(1, Math.floor(width)), Math.max(1, Math.floor(height)));
  }
  create(width: number, height: number) {
    const canvas = this._createCanvas(width, height);
    const context = canvas.getContext('2d');
    return { canvas, context };
  }
  reset(canvasAndContext: { canvas?: OffscreenCanvas | null }, width: number, height: number) {
    if (canvasAndContext?.canvas) {
      canvasAndContext.canvas.width = Math.max(1, Math.floor(width));
      canvasAndContext.canvas.height = Math.max(1, Math.floor(height));
    }
  }
  destroy(canvasAndContext: {
    canvas?: OffscreenCanvas | null;
    context?: OffscreenCanvasRenderingContext2D | null;
  }) {
    if (canvasAndContext) {
      if (canvasAndContext.canvas) {
        canvasAndContext.canvas.width = 0;
        canvasAndContext.canvas.height = 0;
        canvasAndContext.canvas = null;
      }
      canvasAndContext.context = null;
    }
  }
}

function encodeWinAnsiWord(font: PDFFont, text: string): string {
  const preCleaned = sanitizeWinAnsiWord(text);
  if (!preCleaned) return '';
  let result = '';
  for (let i = 0; i < preCleaned.length; i++) {
    const char = preCleaned[i];
    try {
      font.encodeText(char);
      result += char;
    } catch {
      result += ' ';
    }
  }
  return result.trim().replace(/\s+/g, ' ');
}

function applyOtsuAdaptiveBinarization(
  ctx: OffscreenCanvasRenderingContext2D,
  width: number,
  height: number,
) {
  const imgData = ctx.getImageData(0, 0, width, height);
  const d = imgData.data;
  const totalPixels = width * height;
  const grays = new Uint8Array(totalPixels);

  for (let i = 0, j = 0; i < d.length; i += 4, j++) {
    grays[j] = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
  }

  const threshold = calculateOtsuThreshold(grays);
  const highCut = Math.min(250, threshold + 18);
  const lowCut = Math.max(5, threshold - 18);
  const spread = Math.max(1, highCut - lowCut);

  for (let i = 0, j = 0; i < d.length; i += 4, j++) {
    const val = grays[j];
    let finalVal: number;
    if (val >= highCut) {
      finalVal = 255;
    } else if (val <= lowCut) {
      finalVal = 0;
    } else {
      finalVal = Math.round(((val - lowCut) / spread) * 255);
    }
    d[i] = finalVal;
    d[i + 1] = finalVal;
    d[i + 2] = finalVal;
  }

  ctx.putImageData(imgData, 0, 0);
}

function detectAndCorrectDeskew(
  srcCanvas: OffscreenCanvas,
  width: number,
  height: number,
): { angle: number; correctedCanvas: OffscreenCanvas } {
  try {
    const sampleScale = Math.min(1.0, 600 / Math.max(width, height));
    const sw = Math.max(100, Math.floor(width * sampleScale));
    const sh = Math.max(100, Math.floor(height * sampleScale));

    const sampleCanvas = new OffscreenCanvas(sw, sh);
    const sampleCtx = sampleCanvas.getContext('2d');
    if (!sampleCtx) return { angle: 0, correctedCanvas: srcCanvas };
    sampleCtx.drawImage(srcCanvas, 0, 0, sw, sh);

    const sData = sampleCtx.getImageData(0, 0, sw, sh);
    const sd = sData.data;
    const binGrid = new Uint8Array(sw * sh);

    for (let i = 0, j = 0; i < sd.length; i += 4, j++) {
      const lum = 0.299 * sd[i] + 0.587 * sd[i + 1] + 0.114 * sd[i + 2];
      binGrid[j] = lum < 160 ? 1 : 0;
    }

    sampleCanvas.width = 0;
    sampleCanvas.height = 0;

    const testAngles = [
      -4.5, -4.0, -3.5, -3.0, -2.5, -2.0, -1.5, -1.0, -0.5, 0.0, 0.5, 1.0, 1.5, 2.0, 2.5, 3.0, 3.5,
      4.0, 4.5,
    ];

    let maxVariance = -1;
    let bestAngle = 0;
    const yStart = Math.floor(sh * 0.15);
    const yEnd = Math.floor(sh * 0.85);
    const xMid = Math.floor(sw / 2);

    const scoreAngle = (angle: number): number => {
      const rad = (angle * Math.PI) / 180;
      const tan = Math.tan(rad);
      const rowCounts = new Float64Array(Math.max(1, yEnd - yStart));
      let totalSum = 0;

      for (let y = yStart; y < yEnd; y++) {
        let count = 0;
        const rowIndex = y - yStart;
        for (let x = 0; x < sw; x += 2) {
          const dy = Math.round((x - xMid) * tan);
          const sampleY = y + dy;
          if (sampleY >= 0 && sampleY < sh && binGrid[sampleY * sw + x] === 1) {
            count++;
          }
        }
        rowCounts[rowIndex] = count;
        totalSum += count;
      }

      const mean = totalSum / rowCounts.length;
      let variance = 0;
      for (let r = 0; r < rowCounts.length; r++) {
        const diff = rowCounts[r] - mean;
        variance += diff * diff;
      }
      return variance;
    };

    for (const angle of testAngles) {
      const v = scoreAngle(angle);
      if (v > maxVariance) {
        maxVariance = v;
        bestAngle = angle;
      }
    }

    if (Math.abs(bestAngle) < 0.5) {
      return { angle: 0, correctedCanvas: srcCanvas };
    }

    let refinedAngle = bestAngle;
    let refinedMaxVar = maxVariance;
    for (const delta of [-0.4, -0.2, 0.2, 0.4]) {
      const candidate = bestAngle + delta;
      const v = scoreAngle(candidate);
      if (v > refinedMaxVar) {
        refinedMaxVar = v;
        refinedAngle = candidate;
      }
    }

    const correctedCanvas = new OffscreenCanvas(width, height);
    const cCtx = correctedCanvas.getContext('2d');
    if (!cCtx) return { angle: 0, correctedCanvas: srcCanvas };

    cCtx.fillStyle = '#ffffff';
    cCtx.fillRect(0, 0, width, height);
    cCtx.save();
    cCtx.translate(width / 2, height / 2);
    cCtx.rotate((-refinedAngle * Math.PI) / 180);
    cCtx.drawImage(srcCanvas, -width / 2, -height / 2);
    cCtx.restore();

    return { angle: refinedAngle, correctedCanvas };
  } catch {
    return { angle: 0, correctedCanvas: srcCanvas };
  }
}

function drawWordsOnPage(params: {
  page: any;
  words: OcrWordBox[];
  font: PDFFont;
  canvasW: number;
  canvasH: number;
  effectiveOpacity: number;
  isReplacedPage: boolean;
}) {
  const { page, words, font, canvasW, canvasH, effectiveOpacity, isReplacedPage } = params;

  const { width: pageW, height: pageH } = page.getSize();
  const pageRotation = isReplacedPage ? 0 : (((page.getRotation()?.angle || 0) % 360) + 360) % 360;

  let cropBox = { x: 0, y: 0, width: pageW, height: pageH };
  if (!isReplacedPage) {
    try {
      const rawCrop = page.getCropBox?.();
      if (rawCrop && rawCrop.width > 0 && rawCrop.height > 0) {
        cropBox = rawCrop;
      }
    } catch {
      // fallback to MediaBox
    }
  }

  for (const w of words) {
    if (!w.text?.trim() || !w.rect) continue;
    const { left, top, right, bottom } = w.rect;
    if (right <= left || bottom <= top) continue;

    const cleanWord = encodeWinAnsiWord(font, w.text);
    if (!cleanWord) continue;

    const mapped = visualOcrBoxToNativePdf({
      rect: { left, top, right, bottom },
      canvasW,
      canvasH,
      cropBox,
      pageRotationDeg: pageRotation,
    });

    const widthAtSize1 = font.widthOfTextAtSize(cleanWord, 1);
    let fontSize = mapped.boxHeightPt * 0.88;
    if (widthAtSize1 > 0 && mapped.boxWidthPt > 0) {
      const targetFontSize = mapped.boxWidthPt / widthAtSize1;
      fontSize = Math.max(4, Math.min(mapped.boxHeightPt * 1.25, targetFontSize));
    }
    fontSize = Math.max(4, Math.min(72, fontSize));

    try {
      page.drawText(cleanWord, {
        x: mapped.x,
        y: mapped.y,
        size: fontSize,
        font,
        color: rgb(0, 0, 0),
        opacity: effectiveOpacity,
        ...(mapped.rotateDeg !== 0 ? { rotate: degrees(mapped.rotateDeg) } : {}),
      });
    } catch {
      /* skip character encoding exception */
    }
  }
}

export interface OcrWorkerOptions {
  filePrefix: string;
  pdfBuffer: ArrayBuffer;
  ocrLang: string;
  outputFormat: 'pdf' | 'docx' | 'txt' | 'json';
  pageScope: 'all' | 'custom';
  customPageRange: string;
  totalPages: number;
  textOpacity: number;
  numericMode: boolean;
  enhanceContrast: boolean;
  autoDeskew?: boolean;
  manualRotations?: Record<number, number>;
  metaTitle?: string;
  metaAuthor?: string;
  metaSubject?: string;
  pdfPassword?: string;
  ocrEngine?: 'tesseract' | 'paddleocr';
  langUi?: 'es' | 'en';
}

export type OcrWorkerResult =
  | {
      type: 'progress';
      percent: number;
      message: string;
      currentPage?: number;
      fallbackToTesseract?: boolean;
    }
  | {
      type: 'page_complete';
      pageNum: number;
      text: string;
      words: OcrWordBox[];
      confidence: number;
      deskewAngle: number;
      canvasW: number;
      canvasH: number;
    }
  | {
      type: 'success';
      outputBuffer: ArrayBuffer;
      outputFormat: string;
      filename: string;
      extractedText: string;
      stats?: {
        totalPages: number;
        totalWords: number;
        avgConfidence: number;
        deskewedCount: number;
        processingTimeMs: number;
        ocrEngine?: string;
      };
      jsonData?: string;
    }
  | { type: 'error'; message: string };

self.onmessage = async (e: MessageEvent<OcrWorkerOptions>) => {
  const opts = e.data;
  const post = (msg: OcrWorkerResult) => self.postMessage(msg);
  const startTime = Date.now();
  const isEs = opts.langUi !== 'en';

  let pdfjsDoc: any = null;
  let tessWorker: any = null;
  let paddleService: any = null;

  try {
    post({
      type: 'progress',
      percent: 2,
      message: isEs
        ? 'Iniciando motor OCR Enterprise v5.1 en WebAssembly...'
        : 'Starting Enterprise OCR v5.1 WebAssembly engine...',
    });

    const origin = typeof self !== 'undefined' && self.location?.origin ? self.location.origin : '';
    const pdfjsLib = await import('pdfjs-dist');
    pdfjsLib.GlobalWorkerOptions.workerSrc = origin
      ? `${origin}/pdfjs/pdf.worker.min.mjs`
      : '/pdfjs/pdf.worker.min.mjs';

    const pdfjsData = new Uint8Array(opts.pdfBuffer.slice(0));

    post({
      type: 'progress',
      percent: 5,
      message: isEs ? 'Analizando estructura del PDF...' : 'Analyzing PDF structure...',
    });

    const loadParams: Record<string, unknown> = {
      data: pdfjsData,
      cMapUrl: origin ? `${origin}/pdfjs/cmaps/` : '/pdfjs/cmaps/',
      cMapPacked: true,
      standardFontDataUrl: origin ? `${origin}/pdfjs/standard_fonts/` : '/pdfjs/standard_fonts/',
      wasmUrl: origin ? `${origin}/pdfjs/wasm/` : '/pdfjs/wasm/',
      stopAtErrors: false,
    };
    if (opts.pdfPassword) {
      loadParams.password = opts.pdfPassword;
    }

    pdfjsDoc = await pdfjsLib.getDocument(loadParams).promise;
    const totalPagesActual: number = pdfjsDoc.numPages;

    const targetPages =
      opts.pageScope === 'all'
        ? (() => {
            const s = new Set<number>();
            for (let i = 1; i <= totalPagesActual; i++) s.add(i);
            return s;
          })()
        : parseOcrPageRange(opts.customPageRange, totalPagesActual);

    if (targetPages.size === 0) {
      throw new Error(
        isEs
          ? 'No hay páginas válidas seleccionadas en el rango indicado.'
          : 'No valid pages selected in the specified range.',
      );
    }

    let actualEngine: 'tesseract' | 'paddleocr' = 'tesseract';

    if (opts.ocrEngine === 'paddleocr') {
      post({
        type: 'progress',
        percent: 9,
        message: isEs
          ? 'Cargando red neuronal PaddleOCR (ONNX WebAssembly)...'
          : 'Loading PaddleOCR neural network (ONNX WebAssembly)...',
      });
      try {
        const ort = await import('onnxruntime-web');
        ort.env.wasm.wasmPaths = origin ? `${origin}/ort/` : '/ort/';
        ort.env.wasm.numThreads = 1;

        const {
          PaddleOcrService,
          V5_LATIN_MOBILE_MODEL,
          V5_MOBILE_MODEL,
          V3_JAPANESE_MOBILE_MODEL,
          V5_ARABIC_MOBILE_MODEL,
          V5_CYRILLIC_MOBILE_MODEL,
        } = await import('ppu-paddle-ocr/web');

        const baseLang = (opts.ocrLang || 'spa').split('+')[0];
        let modelPreset = V5_LATIN_MOBILE_MODEL;
        if (baseLang === 'chi_sim') modelPreset = V5_MOBILE_MODEL;
        else if (baseLang === 'jpn') modelPreset = V3_JAPANESE_MOBILE_MODEL;
        else if (baseLang === 'ara') modelPreset = V5_ARABIC_MOBILE_MODEL;
        else if (baseLang === 'rus') modelPreset = V5_CYRILLIC_MOBILE_MODEL;

        paddleService = new PaddleOcrService({
          model: modelPreset,
          processing: { engine: 'canvas-native' },
          session: {
            executionProviders: ['wasm'],
          },
        });
        await paddleService.initialize();
        actualEngine = 'paddleocr';
      } catch (errPaddle) {
        console.warn('Fallback a Tesseract tras fallo de inicialización en PaddleOCR:', errPaddle);
        paddleService = null;
        post({
          type: 'progress',
          percent: 10,
          fallbackToTesseract: true,
          message: isEs
            ? 'PaddleOCR no disponible aquí; cambiando automáticamente a Tesseract LSTM...'
            : 'PaddleOCR unavailable here; switching automatically to Tesseract LSTM...',
        });
      }
    }

    if (!paddleService) {
      const langCode = opts.ocrLang || 'spa';
      post({
        type: 'progress',
        percent: 10,
        message: isEs
          ? `Descargando modelo LSTM (${langCode})...`
          : `Loading LSTM model (${langCode})...`,
      });

      const { createWorker } = await import('tesseract.js');
      const logger = (m: { status?: string; progress?: number }) => {
        if (m.status === 'loading language traineddata' && typeof m.progress === 'number') {
          const p = 10 + Math.round(m.progress * 7);
          post({
            type: 'progress',
            percent: p,
            message: isEs
              ? `Cargando diccionario OCR (${langCode}): ${Math.round(m.progress * 100)}%...`
              : `Loading OCR dictionary (${langCode}): ${Math.round(m.progress * 100)}%...`,
          });
        }
      };

      try {
        tessWorker = await createWorker(langCode, 1, {
          workerBlobURL: true,
          logger,
        });
      } catch {
        tessWorker = await createWorker(langCode, 1, { logger });
      }

      if (opts.numericMode) {
        try {
          await tessWorker.setParameters({
            tessedit_char_whitelist: '0123456789.,-$/€£%+=*#()[]{}:; \n\r\t',
          });
        } catch (paramErr) {
          console.warn('No se pudo fijar whitelist numérico:', paramErr);
        }
      }
      actualEngine = 'tesseract';
    }

    post({
      type: 'progress',
      percent: 18,
      message:
        actualEngine === 'paddleocr'
          ? isEs
            ? 'Motor PaddleOCR AI listo. Analizando páginas...'
            : 'PaddleOCR AI ready. Scanning pages...'
          : isEs
            ? 'Motor Tesseract v5 listo. Analizando páginas...'
            : 'Tesseract v5 ready. Scanning pages...',
    });

    interface PageResult {
      pageNum: number;
      ocrText: string;
      words: OcrWordBox[];
      canvasW: number;
      canvasH: number;
      pdfW: number;
      pdfH: number;
      jpegBytes?: Uint8Array;
      deskewAngle: number;
      manualRotDeg: number;
    }

    const pageResults: PageResult[] = [];
    const pageTextsMap: Record<number, string> = {};
    const jsonResults: object[] = [];
    const totalCount = targetPages.size;
    let processedCount = 0;
    let totalConfidenceSum = 0;
    let totalWordCount = 0;
    let deskewedCount = 0;
    const canvasFactory = new WorkerCanvasFactory();

    for (let i = 0; i < totalPagesActual; i++) {
      const pageNum = i + 1;
      if (!targetPages.has(pageNum)) continue;

      processedCount++;
      const pct = 18 + Math.round(((processedCount - 1) / totalCount) * 60);
      post({
        type: 'progress',
        percent: pct,
        message: isEs
          ? `Pág. ${pageNum}/${totalPagesActual}: Renderizando en alta nitidez...`
          : `Pg. ${pageNum}/${totalPagesActual}: Rendering high-res scan...`,
        currentPage: pageNum,
      });

      const pdfjsPage = await pdfjsDoc.getPage(pageNum);
      const manualRotDeg = (((opts.manualRotations?.[pageNum] || 0) % 360) + 360) % 360;
      const baseRotate = pdfjsPage.rotate || 0;
      const baseVp = pdfjsPage.getViewport({
        scale: 1,
        rotation: baseRotate + manualRotDeg,
      });

      // Escala 2.2x limitada a 3400px para máxima precisión sin agotar RAM en planos grandes
      const ocrRenderScale = computeCappedViewportScale(baseVp.width, baseVp.height, 2.2, 3400);
      const viewport = pdfjsPage.getViewport({
        scale: ocrRenderScale,
        rotation: baseRotate + manualRotDeg,
      });

      let canvas = new OffscreenCanvas(
        Math.max(1, Math.floor(viewport.width)),
        Math.max(1, Math.floor(viewport.height)),
      );
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context unavailable in worker.');

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await pdfjsPage.render({
        canvasContext: ctx as any,
        viewport,
        canvasFactory,
      } as any).promise;

      let deskewAngle = 0;
      if (opts.autoDeskew !== false) {
        const deskewRes = detectAndCorrectDeskew(canvas, canvas.width, canvas.height);
        deskewAngle = deskewRes.angle;
        if (Math.abs(deskewAngle) >= 0.5) {
          canvas.width = 0;
          canvas.height = 0;
          canvas = deskewRes.correctedCanvas;
          deskewedCount++;
        }
      }

      if (opts.enhanceContrast) {
        const cCtx = canvas.getContext('2d');
        if (cCtx) applyOtsuAdaptiveBinarization(cCtx, canvas.width, canvas.height);
      }

      const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.9 });
      const arrayBuf = await blob.arrayBuffer();
      const uint8 = new Uint8Array(arrayBuf);

      let extractedItems: OcrWordBox[] = [];
      let pageText = '';
      let pageConfidence = 95;

      if (paddleService) {
        post({
          type: 'progress',
          percent: pct,
          message: isEs
            ? `Pág. ${pageNum}: Reconociendo con PaddleOCR AI...`
            : `Pg. ${pageNum}: Recognizing with PaddleOCR AI...`,
          currentPage: pageNum,
        });

        try {
          const paddleRes = await paddleService.recognize(arrayBuf, { flatten: true });
          pageText = paddleRes.text || '';
          pageConfidence = Math.round((paddleRes.confidence || 0.95) * 100);

          if (Array.isArray(paddleRes.results)) {
            for (const item of paddleRes.results) {
              const textClean = (item.text || '').trim();
              if (!textClean) continue;
              const b = item.box;
              const left = Math.max(0, Math.round(b.x));
              const top = Math.max(0, Math.round(b.y));
              const right = Math.min(canvas.width, Math.round(b.x + b.width));
              const bottom = Math.min(canvas.height, Math.round(b.y + b.height));
              const itemConf = Math.round((item.confidence || 0.9) * 100);

              const words = textClean.split(/\s+/).filter(Boolean);
              if (words.length <= 1) {
                extractedItems.push({
                  text: textClean,
                  rect: { left, top, right, bottom },
                  confidence: itemConf,
                });
              } else {
                const totalChars = Math.max(
                  1,
                  words.reduce((sum: number, w: string) => sum + w.length, 0),
                );
                const totalWidth = Math.max(1, right - left);
                let currentLeft = left;
                for (const w of words) {
                  const wWidth = Math.max(1, Math.round((w.length / totalChars) * totalWidth));
                  extractedItems.push({
                    text: w,
                    rect: {
                      left: currentLeft,
                      top,
                      right: Math.min(right, currentLeft + wWidth),
                      bottom,
                    },
                    confidence: itemConf,
                  });
                  currentLeft += wWidth;
                }
              }
            }
          }
        } catch (paddleErr) {
          console.error(`Error en PaddleOCR pág ${pageNum}:`, paddleErr);
        }
      } else {
        post({
          type: 'progress',
          percent: pct,
          message: isEs
            ? `Pág. ${pageNum}: Reconociendo texto y coordenadas (Tesseract)...`
            : `Pg. ${pageNum}: Extracting text & coordinates (Tesseract)...`,
          currentPage: pageNum,
        });

        const ret = await tessWorker.recognize(
          blob,
          {},
          { text: true, blocks: true, hocr: true, tsv: true },
        );

        pageText = ret.data.text || '';
        pageConfidence = typeof ret.data.confidence === 'number' ? ret.data.confidence : 92;
        extractedItems = extractWordsFromTesseractOutput(ret.data as any);
      }

      const cleanPageText = pageText.replace(/\r\n/g, '\n').trim();
      pageTextsMap[pageNum] = cleanPageText;

      const canvasW = canvas.width;
      const canvasH = canvas.height;
      canvas.width = 0;
      canvas.height = 0;
      try {
        pdfjsPage.cleanup();
      } catch {
        // ignore cleanup
      }

      totalConfidenceSum += pageConfidence;
      totalWordCount += extractedItems.length;

      const donePct = 18 + Math.round((processedCount / totalCount) * 60);
      post({
        type: 'page_complete',
        pageNum,
        text: cleanPageText,
        words: extractedItems,
        confidence: pageConfidence,
        deskewAngle,
        canvasW,
        canvasH,
      });

      post({
        type: 'progress',
        percent: donePct,
        message: isEs
          ? `Pág. ${pageNum}: ${extractedItems.length} palabras (${pageConfidence.toFixed(0)}% conf.)`
          : `Pg. ${pageNum}: ${extractedItems.length} words (${pageConfidence.toFixed(0)}% conf.)`,
        currentPage: pageNum,
      });

      pageResults.push({
        pageNum,
        ocrText: cleanPageText,
        words: extractedItems,
        canvasW,
        canvasH,
        pdfW: baseVp.width,
        pdfH: baseVp.height,
        jpegBytes: uint8,
        deskewAngle,
        manualRotDeg,
      });

      jsonResults.push({
        page: pageNum,
        confidence: `${pageConfidence.toFixed(1)}%`,
        deskewAngleDegrees: deskewAngle,
        manualRotationDegrees: manualRotDeg,
        wordCount: extractedItems.length,
        text: cleanPageText,
        words: extractedItems.map((w) => ({
          text: w.text,
          confidence: Math.round(w.confidence),
          bbox: [w.rect.left, w.rect.top, w.rect.right, w.rect.bottom],
        })),
      });
    }

    const fullTextAccumulator = mergeOcrPageTexts(pageTextsMap);

    // ── ENSAMBLAJE DE SALIDA ──
    post({
      type: 'progress',
      percent: 82,
      message: isEs
        ? 'Ensamblando documento final con capa buscable...'
        : 'Assembling final searchable document...',
    });

    const originalName = opts.filePrefix;
    let outputBuffer: ArrayBuffer;
    let filename: string;

    if (opts.outputFormat === 'pdf') {
      let outPdf: PDFDocument;
      let loadedOriginal = false;

      try {
        outPdf = await PDFDocument.load(opts.pdfBuffer.slice(0), { ignoreEncryption: true });
        loadedOriginal = true;
      } catch (loadErr) {
        console.warn('Fallback a reconstrucción PDF:', loadErr);
        outPdf = await PDFDocument.create();
      }

      if (opts.metaTitle) outPdf.setTitle(sanitizeWinAnsiWord(opts.metaTitle));
      if (opts.metaAuthor) outPdf.setAuthor(sanitizeWinAnsiWord(opts.metaAuthor));
      if (opts.metaSubject) outPdf.setSubject(sanitizeWinAnsiWord(opts.metaSubject));
      outPdf.setProducer(
        actualEngine === 'paddleocr'
          ? 'PDFBlack — PaddleOCR AI Engine (ONNX WebAssembly)'
          : 'PDFBlack — Tesseract LSTM Engine v5.1 (WASM)',
      );
      outPdf.setCreationDate(new Date());
      outPdf.setModificationDate(new Date());

      const outFont = await outPdf.embedFont(StandardFonts.Helvetica);
      const effectiveOpacity = opts.textOpacity > 0 ? opts.textOpacity / 100 : 0;

      for (let pi = 0; pi < pageResults.length; pi++) {
        const pct = 82 + Math.round(((pi + 1) / pageResults.length) * 14);
        const imgData = pageResults[pi];
        post({
          type: 'progress',
          percent: pct,
          message: isEs
            ? `Inyectando capa buscable en página ${imgData.pageNum}...`
            : `Injecting searchable text layer on page ${imgData.pageNum}...`,
        });

        const needsVisualReplace =
          !loadedOriginal ||
          opts.enhanceContrast ||
          Math.abs(imgData.deskewAngle) >= 0.5 ||
          imgData.manualRotDeg !== 0;

        if (needsVisualReplace) {
          let targetPage;
          if (loadedOriginal && imgData.pageNum - 1 < outPdf.getPageCount()) {
            const insertIdx = imgData.pageNum - 1;
            targetPage = outPdf.insertPage(insertIdx, [imgData.pdfW, imgData.pdfH]);
            outPdf.removePage(insertIdx + 1);
          } else {
            targetPage = outPdf.addPage([imgData.pdfW, imgData.pdfH]);
          }

          if (imgData.jpegBytes) {
            const jpgImage = await outPdf.embedJpg(imgData.jpegBytes);
            targetPage.drawImage(jpgImage, {
              x: 0,
              y: 0,
              width: imgData.pdfW,
              height: imgData.pdfH,
            });
          }

          drawWordsOnPage({
            page: targetPage,
            words: imgData.words,
            font: outFont,
            canvasW: imgData.canvasW,
            canvasH: imgData.canvasH,
            effectiveOpacity,
            isReplacedPage: true,
          });
        } else {
          const outPage = outPdf.getPage(imgData.pageNum - 1);
          drawWordsOnPage({
            page: outPage,
            words: imgData.words,
            font: outFont,
            canvasW: imgData.canvasW,
            canvasH: imgData.canvasH,
            effectiveOpacity,
            isReplacedPage: false,
          });
        }
      }

      post({
        type: 'progress',
        percent: 97,
        message: isEs ? 'Guardando PDF indexado...' : 'Saving searchable PDF...',
      });
      const pdfBytes = await outPdf.save({ useObjectStreams: true });
      const rawBuf = pdfBytes.buffer;
      if (typeof SharedArrayBuffer !== 'undefined' && rawBuf instanceof SharedArrayBuffer) {
        const copy = new ArrayBuffer(pdfBytes.byteLength);
        new Uint8Array(copy).set(new Uint8Array(rawBuf, pdfBytes.byteOffset, pdfBytes.byteLength));
        outputBuffer = copy;
      } else {
        outputBuffer = (rawBuf as ArrayBuffer).slice(
          pdfBytes.byteOffset,
          pdfBytes.byteOffset + pdfBytes.byteLength,
        );
      }
      filename = `${originalName}_OCR_Buscable.pdf`;
    } else if (opts.outputFormat === 'docx') {
      const enc = new TextEncoder().encode(fullTextAccumulator);
      outputBuffer = enc.buffer.slice(enc.byteOffset, enc.byteOffset + enc.byteLength);
      filename = `${originalName}_OCR_Editable.docx`;
    } else if (opts.outputFormat === 'json') {
      const jsonStr = JSON.stringify(
        {
          filename: opts.filePrefix,
          engine: actualEngine === 'paddleocr' ? 'PaddleOCR AI (ONNX)' : 'Tesseract v5 (LSTM)',
          totalPagesProcessed: processedCount,
          avgConfidence: `${(totalConfidenceSum / Math.max(1, processedCount)).toFixed(1)}%`,
          totalWords: totalWordCount,
          deskewedCount,
          pages: jsonResults,
        },
        null,
        2,
      );
      const enc = new TextEncoder().encode(jsonStr);
      outputBuffer = enc.buffer.slice(enc.byteOffset, enc.byteOffset + enc.byteLength);
      filename = `${originalName}_OCR_Datos.json`;
    } else {
      const enc = new TextEncoder().encode(fullTextAccumulator);
      outputBuffer = enc.buffer.slice(enc.byteOffset, enc.byteOffset + enc.byteLength);
      filename = `${originalName}_TextoExtraido.txt`;
    }

    const duration = Date.now() - startTime;
    post({
      type: 'progress',
      percent: 100,
      message: isEs ? '¡Reconocimiento OCR completado!' : 'OCR recognition complete!',
    });
    post({
      type: 'success',
      outputBuffer,
      outputFormat: opts.outputFormat,
      filename,
      extractedText: fullTextAccumulator,
      stats: {
        totalPages: processedCount,
        totalWords: totalWordCount,
        avgConfidence: totalConfidenceSum / Math.max(1, processedCount),
        deskewedCount,
        processingTimeMs: duration,
        ocrEngine: actualEngine === 'paddleocr' ? 'PaddleOCR AI (ONNX)' : 'Tesseract v5 (LSTM)',
      },
      jsonData: opts.outputFormat === 'json' ? JSON.stringify(jsonResults) : undefined,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    post({ type: 'error', message: msg });
  } finally {
    if (tessWorker) {
      try {
        await tessWorker.terminate();
      } catch {
        // ignore
      }
    }
    if (paddleService) {
      try {
        await paddleService.destroy();
      } catch {
        // ignore
      }
    }
    await destroyPdfDocument(pdfjsDoc);
  }
};
