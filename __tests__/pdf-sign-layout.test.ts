import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';
import {
  computeSignatureStampLayout,
  computeVoBoBoxLayout,
  parseCustomPageRange,
  resolveSignPageTargets,
  sanitizeWinAnsiText,
  visualPointToNative,
} from '@/lib/pdf-sign-layout';

// Minimal valid 1x1 transparent PNG
const TINY_PNG_BYTES = Uint8Array.from(
  Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64',
  ),
);

describe('pdf-sign-layout — WYSIWYG signature engine', () => {
  describe('sanitizeWinAnsiText', () => {
    it('preserves Spanish accents and standard punctuation while stripping emojis', () => {
      const cleaned = sanitizeWinAnsiText('José Peña • “Aprobado” — ✍️ Firma');
      expect(cleaned).toBe('José Peña • "Aprobado" -  Firma');
    });

    it('handles empty inputs safely', () => {
      expect(sanitizeWinAnsiText('')).toBe('');
    });
  });

  describe('parseCustomPageRange & resolveSignPageTargets', () => {
    it('parses ranges, single pages, and reversed ranges clamped to totalPages', () => {
      const pages = parseCustomPageRange('1, 4-2, 99', 6);
      expect(Array.from(pages).sort((a, b) => a - b)).toEqual([1, 2, 3, 4]);
    });

    it('resolves vobo targets with primary on targetPage and VoBo on all others', () => {
      const { fullSignPages, voboPages } = resolveSignPageTargets('vobo', 3, 4);
      expect(Array.from(fullSignPages)).toEqual([3]);
      expect(Array.from(voboPages).sort((a, b) => a - b)).toEqual([1, 2, 4]);
    });

    it('falls back to targetPage when custom range is invalid or empty', () => {
      const { fullSignPages } = resolveSignPageTargets('custom', 2, 5, 'invalid');
      expect(Array.from(fullSignPages)).toEqual([2]);
    });
  });

  describe('computeSignatureStampLayout', () => {
    it('clamps stamp strictly inside page margins even at extreme pointer coordinates', () => {
      const topLeft = computeSignatureStampLayout({
        pageWidthPt: 595,
        pageHeightPt: 842,
        sigNaturalWidth: 400,
        sigNaturalHeight: 120,
        freeX: 0,
        freeY: 0,
        scale: 100,
        stampMode: 'audit_box',
        signerName: 'Ana García',
        signerRole: 'Directora',
        includeDate: true,
        includeHash: true,
        dateFormatted: '08/12/2026 20:00',
        docHash: 'ABCDEF1234567890',
        lang: 'es',
      });

      expect(topLeft.leftPt).toBeGreaterThanOrEqual(10);
      expect(topLeft.topPt).toBeGreaterThanOrEqual(10);

      const bottomRight = computeSignatureStampLayout({
        pageWidthPt: 595,
        pageHeightPt: 842,
        sigNaturalWidth: 400,
        sigNaturalHeight: 120,
        freeX: 100,
        freeY: 100,
        scale: 140,
        stampMode: 'audit_box',
        signerName: 'Ana García',
        includeDate: true,
        includeHash: true,
        dateFormatted: '08/12/2026 20:00',
        docHash: 'ABCDEF1234567890',
        lang: 'es',
      });

      expect(bottomRight.leftPt + bottomRight.totalWidthPt).toBeLessThanOrEqual(595 - 10 + 0.001);
      expect(bottomRight.topPt + bottomRight.totalHeightPt).toBeLessThanOrEqual(842 - 10 + 0.001);
    });

    it('renders signature_only cleanly without role, id, reason, or divider line', () => {
      const layout = computeSignatureStampLayout({
        pageWidthPt: 595,
        pageHeightPt: 842,
        sigNaturalWidth: 500,
        sigNaturalHeight: 150,
        freeX: 50,
        freeY: 50,
        scale: 100,
        stampMode: 'signature_only',
        signerName: 'Ana García',
        signerRole: 'Directora',
        signerId: '12345',
        signatureReason: 'Aprobado',
        showPrintedName: false,
        includeDate: false,
        includeHash: false,
      });

      expect(layout.hasDividerLine).toBe(false);
      expect(layout.headerHeightPt).toBe(0);
      expect(layout.lines).toHaveLength(0);
      expect(layout.totalWidthPt).toBeCloseTo(layout.sigWidthPt, 5);
      expect(layout.totalHeightPt).toBeCloseTo(layout.sigHeightPt, 5);
    });

    it('keeps metadata baselines monotonically increasing inside totalHeightPt', () => {
      const layout = computeSignatureStampLayout({
        pageWidthPt: 595,
        pageHeightPt: 842,
        sigNaturalWidth: 400,
        sigNaturalHeight: 120,
        freeX: 60,
        freeY: 60,
        scale: 100,
        stampMode: 'notarial_line',
        signerName: 'Ana García',
        signerRole: 'Gerente',
        signerId: 'DNI 123',
        signerLocation: 'Madrid',
        signatureReason: 'Conforme',
        showPrintedName: true,
        includeDate: true,
        includeHash: true,
        dateFormatted: '08/12/2026 20:15',
        docHash: '1234567890ABCDEF',
      });

      expect(layout.hasDividerLine).toBe(true);
      expect(layout.lines).toHaveLength(7);
      let prevBaseline = layout.dividerYInBoxPt;
      for (const line of layout.lines) {
        expect(line.baselineFromStampPt).toBeGreaterThan(prevBaseline);
        expect(line.baselineFromStampPt).toBeLessThanOrEqual(layout.totalHeightPt);
        prevBaseline = line.baselineFromStampPt;
      }
    });
  });

  describe('computeVoBoBoxLayout', () => {
    it('computes fallback initials and stays within page margins', () => {
      const vobo = computeVoBoBoxLayout(595, 842, '', 'Ana García López', '08/12/2026', 'es');
      expect(vobo.initialsLabel).toBe('AGL - Vo.Bo.');
      expect(vobo.leftPt + vobo.widthPt).toBeLessThan(595);
      expect(vobo.topPt + vobo.heightPt).toBeLessThan(842);
    });
  });

  describe('visualPointToNative & pdf-lib roundtrip', () => {
    it('maps visual points accurately for 0, 90, 180, and 270 degree rotations', () => {
      expect(visualPointToNative(100, 50, 595, 842, 0)).toEqual({ x: 100, y: 50, rotation: 0 });
      expect(visualPointToNative(100, 50, 595, 842, 90)).toEqual({ x: 545, y: 100, rotation: 90 });
      expect(visualPointToNative(100, 50, 595, 842, 180)).toEqual({
        x: 495,
        y: 792,
        rotation: 180,
      });
      expect(visualPointToNative(100, 50, 595, 842, 270)).toEqual({
        x: 50,
        y: 742,
        rotation: 270,
      });
    });

    it('embeds PNG and WinAnsi-sanitized audit metadata onto rotated pdf-lib pages cleanly', async () => {
      const pdfDoc = await PDFDocument.create();
      const page = pdfDoc.addPage([595, 842]);
      page.setRotation(degrees(90));

      const embeddedSig = await pdfDoc.embedPng(TINY_PNG_BYTES);
      const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

      const layout = computeSignatureStampLayout({
        pageWidthPt: 842,
        pageHeightPt: 595,
        sigNaturalWidth: embeddedSig.width,
        sigNaturalHeight: embeddedSig.height,
        freeX: 75,
        freeY: 80,
        scale: 100,
        stampMode: 'audit_box',
        signerName: 'María José ✍️',
        signerRole: 'Dirección Técnica',
        includeDate: true,
        includeHash: true,
        dateFormatted: '08/12/2026 20:15',
        docHash: 'AABBCCDD11223344',
        lang: 'es',
      });

      const sigVy = 595 - (layout.topPt + layout.sigYInBoxPt + layout.sigHeightPt);
      const sigPos = visualPointToNative(layout.leftPt + layout.sigXInBoxPt, sigVy, 595, 842, 90);
      page.drawImage(embeddedSig, {
        x: sigPos.x,
        y: sigPos.y,
        width: layout.sigWidthPt,
        height: layout.sigHeightPt,
        rotate: degrees(sigPos.rotation),
      });

      const line = layout.lines[0];
      const txtVy = 595 - (layout.topPt + line.baselineFromStampPt);
      const txtPos = visualPointToNative(layout.leftPt + layout.padXPt, txtVy, 595, 842, 90);
      page.drawText(line.text, {
        x: txtPos.x,
        y: txtPos.y,
        size: line.sizePt,
        font: fontBold,
        color: rgb(0.1, 0.1, 0.1),
        rotate: degrees(txtPos.rotation),
      });

      const outBytes = await pdfDoc.save();
      expect(outBytes.byteLength).toBeGreaterThan(200);
    });
  });
});
