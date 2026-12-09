import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';
import {
  calculateOtsuThreshold,
  extractWordsFromTesseractOutput,
  mergeOcrPageTexts,
  parseOcrPageRange,
  sanitizeWinAnsiWord,
  visualOcrBoxToNativePdf,
} from '@/lib/pdf-ocr-helpers';

describe('pdf-ocr-helpers — OCR geometry, parsing & sanitization', () => {
  describe('parseOcrPageRange', () => {
    it('parses single pages, ranges, and reversed ranges within bounds', () => {
      const pages = parseOcrPageRange('1, 4-2, 99, abc', 5);
      expect(Array.from(pages).sort((a, b) => a - b)).toEqual([1, 2, 3, 4]);
    });

    it('returns empty set for empty or zero-page input', () => {
      expect(parseOcrPageRange('', 5).size).toBe(0);
      expect(parseOcrPageRange('1-3', 0).size).toBe(0);
    });
  });

  describe('sanitizeWinAnsiWord', () => {
    it('preserves Spanish accents and normalizes smart quotes/dashes', () => {
      expect(sanitizeWinAnsiWord('“Facturación” — Nº 10…')).toBe('"Facturación" - Nº 10...');
    });

    it('strips unsupported emojis without crashing', () => {
      expect(sanitizeWinAnsiWord('Total ✅ €120')).toBe('Total €120');
    });
  });

  describe('calculateOtsuThreshold', () => {
    it('finds bimodal threshold cleanly between dark ink and white paper', () => {
      const grays = new Uint8Array(100);
      for (let i = 0; i < 30; i++) grays[i] = 25;
      for (let i = 30; i < 100; i++) grays[i] = 235;
      const threshold = calculateOtsuThreshold(grays);
      expect(threshold).toBeGreaterThanOrEqual(25);
      expect(threshold).toBeLessThan(235);
    });

    it('returns 128 for empty array', () => {
      expect(calculateOtsuThreshold(new Uint8Array(0))).toBe(128);
    });
  });

  describe('extractWordsFromTesseractOutput', () => {
    it('prefers Tesseract v7 structured blocks when available', () => {
      const words = extractWordsFromTesseractOutput({
        confidence: 88,
        blocks: [
          {
            paragraphs: [
              {
                lines: [
                  {
                    words: [
                      { text: 'Factura', confidence: 96, bbox: { x0: 10, y0: 20, x1: 90, y1: 42 } },
                      {
                        text: 'N°2026',
                        confidence: 91,
                        bbox: { x0: 100, y0: 20, x1: 180, y1: 42 },
                      },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      });
      expect(words).toHaveLength(2);
      expect(words[0]).toEqual({
        text: 'Factura',
        rect: { left: 10, top: 20, right: 90, bottom: 42 },
        confidence: 96,
      });
    });

    it('falls back to HOCR XML and decodes entities when blocks are absent', () => {
      const words = extractWordsFromTesseractOutput({
        confidence: 90,
        blocks: null,
        hocr: `<span class='ocrx_word' title='bbox 12 34 80 56; x_wconf 91'>AT&amp;T</span>`,
      });
      expect(words).toHaveLength(1);
      expect(words[0].text).toBe('AT&T');
      expect(words[0].rect).toEqual({ left: 12, top: 34, right: 80, bottom: 56 });
    });

    it('falls back to TSV level-5 word rows when blocks and HOCR are absent', () => {
      const tsv = [
        'level\tpage_num\tblock_num\tpar_num\tline_num\tword_num\tleft\ttop\twidth\theight\tconf\ttext',
        '5\t1\t1\t1\t1\t1\t50\t60\t120\t24\t94.5\tContrato',
      ].join('\n');
      const words = extractWordsFromTesseractOutput({ tsv });
      expect(words).toHaveLength(1);
      expect(words[0]).toEqual({
        text: 'Contrato',
        rect: { left: 50, top: 60, right: 170, bottom: 84 },
        confidence: 94.5,
      });
    });
  });

  describe('visualOcrBoxToNativePdf', () => {
    it('accounts for CropBox offset and 0/90/180/270 page rotations', async () => {
      const cropBox = { x: 10, y: 20, width: 595, height: 842 };
      const rect = { left: 100, top: 100, right: 300, bottom: 140 };

      const r0 = visualOcrBoxToNativePdf({
        rect,
        canvasW: 1190,
        canvasH: 1684,
        cropBox,
        pageRotationDeg: 0,
      });
      expect(r0.rotateDeg).toBe(0);
      expect(r0.x).toBeCloseTo(10 + 50, 2);
      expect(r0.boxWidthPt).toBeCloseTo(100, 2);

      const r90 = visualOcrBoxToNativePdf({
        rect,
        canvasW: 1684,
        canvasH: 1190,
        cropBox,
        pageRotationDeg: 90,
      });
      expect(r90.rotateDeg).toBe(90);

      // Verify roundtrip drawing with pdf-lib on rotated page does not throw
      const pdfDoc = await PDFDocument.create();
      const page = pdfDoc.addPage([595, 842]);
      page.setRotation(degrees(90));
      const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
      page.drawText('Cláusula', {
        x: r90.x,
        y: r90.y,
        size: 12,
        font,
        color: rgb(0, 0, 0),
        opacity: 0,
        rotate: degrees(r90.rotateDeg),
      });
      const saved = await pdfDoc.save();
      expect(saved.byteLength).toBeGreaterThan(200);
    });
  });

  describe('mergeOcrPageTexts', () => {
    it('merges edited per-page texts in sorted page order with DOCX-compatible headers', () => {
      const merged = mergeOcrPageTexts({
        3: 'Tercera hoja',
        1: 'Primera hoja',
      });
      expect(merged).toBe('--- PÁGINA 1 ---\nPrimera hoja\n\n--- PÁGINA 3 ---\nTercera hoja');
    });
  });
});
