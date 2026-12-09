export interface OcrWordBox {
  text: string;
  rect: { left: number; top: number; right: number; bottom: number };
  confidence: number;
}

export interface OcrPageSummary {
  pageNum: number;
  text: string;
  words: OcrWordBox[];
  confidence: number;
  deskewAngle: number;
  canvasW: number;
  canvasH: number;
}

/**
 * Parses a human page range string (e.g. "1-3, 5") into a Set of valid 1-based page numbers.
 */
export function parseOcrPageRange(raw: string | undefined, totalPages: number): Set<number> {
  const selected = new Set<number>();
  if (!raw || totalPages <= 0) return selected;

  for (const part of raw.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    if (trimmed.includes('-')) {
      const [s, e] = trimmed.split('-').map((v) => Number(v.trim()));
      if (!Number.isNaN(s) && !Number.isNaN(e) && s > 0 && e > 0) {
        const start = Math.max(1, Math.min(s, e));
        const end = Math.min(totalPages, Math.max(s, e));
        for (let p = start; p <= end; p++) {
          selected.add(p);
        }
      }
    } else {
      const n = Number(trimmed);
      if (!Number.isNaN(n) && Number.isInteger(n) && n >= 1 && n <= totalPages) {
        selected.add(n);
      }
    }
  }
  return selected;
}

/**
 * Sanitizes recognized text for WinAnsi PDF StandardFonts while preserving Spanish/Latin-1 accents.
 */
export function sanitizeWinAnsiWord(text: string): string {
  if (!text) return '';
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[^\x20-\x7E\xA0-\xFF\u2022\u20AC]/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

/**
 * Computes the optimal Otsu binarization threshold minimizing intra-class variance.
 */
export function calculateOtsuThreshold(grays: Uint8Array): number {
  const total = grays.length;
  if (total === 0) return 128;

  const histogram = new Int32Array(256);
  for (let i = 0; i < total; i++) {
    histogram[grays[i]]++;
  }

  let sumTotal = 0;
  for (let i = 0; i < 256; i++) {
    sumTotal += i * histogram[i];
  }

  let sumBackground = 0;
  let weightBackground = 0;
  let maxVariance = 0;
  let optimalThreshold = 128;

  for (let t = 0; t < 256; t++) {
    weightBackground += histogram[t];
    if (weightBackground === 0) continue;

    const weightForeground = total - weightBackground;
    if (weightForeground === 0) break;

    sumBackground += t * histogram[t];
    const meanBackground = sumBackground / weightBackground;
    const meanForeground = (sumTotal - sumBackground) / weightForeground;

    const betweenClassVariance =
      weightBackground *
      weightForeground *
      (meanBackground - meanForeground) *
      (meanBackground - meanForeground);

    if (betweenClassVariance > maxVariance) {
      maxVariance = betweenClassVariance;
      optimalThreshold = t;
    }
  }

  return optimalThreshold;
}

interface TesseractBlockWord {
  text?: string;
  confidence?: number;
  bbox?: { x0?: number; y0?: number; x1?: number; y1?: number };
}

interface TesseractRecognizePayload {
  text?: string | null;
  confidence?: number | null;
  blocks?: Array<{
    paragraphs?: Array<{
      lines?: Array<{
        words?: TesseractBlockWord[];
      }>;
    }>;
  }> | null;
  hocr?: string | null;
  tsv?: string | null;
}

/**
 * Extracts word bounding boxes cleanly from Tesseract.js v7 structured blocks,
 * with fallbacks to HOCR and TSV formats.
 */
export function extractWordsFromTesseractOutput(data: TesseractRecognizePayload): OcrWordBox[] {
  const items: OcrWordBox[] = [];
  const defaultConf = typeof data.confidence === 'number' ? data.confidence : 92;

  // 1. Structured blocks (Tesseract.js v6/v7 preferred format)
  if (Array.isArray(data.blocks)) {
    for (const block of data.blocks) {
      for (const para of block.paragraphs || []) {
        for (const line of para.lines || []) {
          for (const w of line.words || []) {
            const wordText = (w.text || '').trim();
            const b = w.bbox;
            if (
              wordText &&
              b &&
              typeof b.x0 === 'number' &&
              typeof b.y0 === 'number' &&
              typeof b.x1 === 'number' &&
              typeof b.y1 === 'number' &&
              b.x1 > b.x0 &&
              b.y1 > b.y0
            ) {
              items.push({
                text: wordText,
                rect: { left: b.x0, top: b.y0, right: b.x1, bottom: b.y1 },
                confidence: typeof w.confidence === 'number' ? w.confidence : defaultConf,
              });
            }
          }
        }
      }
    }
  }

  if (items.length > 0) return items;

  // 2. Fallback: HOCR XML
  if (typeof data.hocr === 'string' && data.hocr.length > 0) {
    const wordRegex =
      /class=['"](?:ocrx_word|ocr_word)['"][^>]*title=['"]bbox\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)[^'"]*['"][^>]*>([\s\S]*?)<\/span>/gi;
    let match: RegExpExecArray | null;
    while ((match = wordRegex.exec(data.hocr)) !== null) {
      const left = parseInt(match[1], 10);
      const top = parseInt(match[2], 10);
      const right = parseInt(match[3], 10);
      const bottom = parseInt(match[4], 10);
      const rawWord = match[5]
        .replace(/<[^>]+>/g, '')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .trim();
      if (rawWord && right > left && bottom > top) {
        items.push({
          text: rawWord,
          rect: { left, top, right, bottom },
          confidence: defaultConf,
        });
      }
    }
  }

  if (items.length > 0) return items;

  // 3. Fallback: TSV
  if (typeof data.tsv === 'string' && data.tsv.trim().length > 0) {
    for (const row of data.tsv.split('\n')) {
      const parts = row.split('\t');
      if (parts.length < 12) continue;
      const level = parts[0]?.trim();
      const left = parseFloat(parts[6]);
      const top = parseFloat(parts[7]);
      const width = parseFloat(parts[8]);
      const height = parseFloat(parts[9]);
      const conf = parseFloat(parts[10]);
      const wordText = parts[11]?.trim();
      if (
        level === '5' &&
        wordText &&
        !Number.isNaN(left) &&
        !Number.isNaN(top) &&
        width > 0 &&
        height > 0
      ) {
        items.push({
          text: wordText,
          rect: { left, top, right: left + width, bottom: top + height },
          confidence: Number.isNaN(conf) ? defaultConf : conf,
        });
      }
    }
  }

  return items;
}

/**
 * Converts a word bounding box from upright rendered canvas coordinates `(left, top, right, bottom)`
 * into native PDF coordinates, accounting for CropBox offset and page `/Rotate` (`0, 90, 180, 270`).
 */
export function visualOcrBoxToNativePdf(params: {
  rect: { left: number; top: number; right: number; bottom: number };
  canvasW: number;
  canvasH: number;
  cropBox: { x: number; y: number; width: number; height: number };
  pageRotationDeg: number;
}): {
  x: number;
  y: number;
  boxWidthPt: number;
  boxHeightPt: number;
  rotateDeg: number;
} {
  const { rect, canvasW, canvasH, cropBox, pageRotationDeg } = params;
  const rot = ((pageRotationDeg % 360) + 360) % 360;

  const visualW = rot === 90 || rot === 270 ? cropBox.height : cropBox.width;
  const visualH = rot === 90 || rot === 270 ? cropBox.width : cropBox.height;

  const scaleX = visualW / Math.max(1, canvasW);
  const scaleY = visualH / Math.max(1, canvasH);

  const boxWidthPt = Math.max(1, (rect.right - rect.left) * scaleX);
  const boxHeightPt = Math.max(4, (rect.bottom - rect.top) * scaleY);

  // Visual bottom-left origin of the word baseline (within visual CropBox space)
  const vx = Math.max(0, rect.left * scaleX);
  const vy = Math.max(0, visualH - rect.bottom * scaleY + boxHeightPt * 0.15);

  let nativeRelX = vx;
  let nativeRelY = vy;
  if (rot === 90) {
    nativeRelX = cropBox.width - vy;
    nativeRelY = vx;
  } else if (rot === 180) {
    nativeRelX = cropBox.width - vx;
    nativeRelY = cropBox.height - vy;
  } else if (rot === 270) {
    nativeRelX = vy;
    nativeRelY = cropBox.height - vx;
  }

  return {
    x: cropBox.x + nativeRelX,
    y: cropBox.y + nativeRelY,
    boxWidthPt,
    boxHeightPt,
    rotateDeg: rot,
  };
}

/**
 * Merges per-page OCR texts into a single formatted string with page markers compatible with DOCX export.
 */
export function mergeOcrPageTexts(
  pageTexts: Record<number, string>,
  orderedPageNums?: number[],
): string {
  const keys =
    orderedPageNums && orderedPageNums.length > 0
      ? orderedPageNums.filter((n) => typeof pageTexts[n] === 'string')
      : Object.keys(pageTexts)
          .map(Number)
          .filter((n) => !Number.isNaN(n))
          .sort((a, b) => a - b);

  return keys.map((p) => `--- PÁGINA ${p} ---\n${pageTexts[p] || ''}`).join('\n\n');
}
