import { PDFDocument, PDFFont, PDFPage, StandardFonts, degrees, rgb } from 'pdf-lib';
import {
  StampMode,
  computeDocumentShortHash,
  computeSignatureStampLayout,
  computeVoBoBoxLayout,
  resolveSignPageTargets,
  sanitizeWinAnsiText,
  visualPointToNative,
} from '@/lib/pdf-sign-layout';

export type Position9 =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'center-left'
  | 'center'
  | 'center-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';

export interface ExtraSignPlacement {
  page: number;
  freeX: number;
  freeY: number;
  scale: number;
  stampMode?: StampMode;
}

export interface SignWorkerOptions {
  filePrefix: string;
  signatureBuffer?: ArrayBuffer;
  signatureMime?: string;
  pageScope: 'current' | 'all' | 'custom' | 'vobo';
  customPageRange?: string;
  targetPage: number;
  freeX: number;
  freeY: number;
  scale: number;
  signerName: string;
  signerRole: string;
  signerId?: string;
  signerLocation?: string;
  signatureReason?: string;
  sealStyle?: 'clean' | 'audit_box';
  stampMode?: StampMode;
  initialsText?: string;
  showPrintedName: boolean;
  includeDate: boolean;
  includeHash: boolean;
  dateFormatted?: string;
  lang?: 'es' | 'en';
  extraPlacements?: ExtraSignPlacement[];
  metadata?: {
    title?: string;
    author?: string;
    subject?: string;
  };
}

export interface SignWorkerMessageIn {
  action: 'sign';
  arrayBuffer: ArrayBuffer;
  password?: string;
  options: SignWorkerOptions;
}

export type SignWorkerMessageOut =
  | { type: 'progress'; percent: number; message: string }
  | { type: 'result'; buffer: ArrayBuffer; totalPages: number; docHash: string }
  | { type: 'error'; message: string };

/**
 * Truncates text gracefully so it fits within `maxWidthPt` using pdf-lib's actual glyph metrics.
 */
function fitTextToWidth(text: string, font: PDFFont, sizePt: number, maxWidthPt: number): string {
  const safeText = sanitizeWinAnsiText(text);
  if (!safeText) return '';
  if (maxWidthPt <= 12) return safeText;

  try {
    if (font.widthOfTextAtSize(safeText, sizePt) <= maxWidthPt) {
      return safeText;
    }
    const ellipsis = '...';
    let trimmed = safeText;
    while (trimmed.length > 3 && font.widthOfTextAtSize(trimmed + ellipsis, sizePt) > maxWidthPt) {
      trimmed = trimmed.slice(0, -1);
    }
    return trimmed.length > 0 ? trimmed + ellipsis : safeText.slice(0, 1);
  } catch {
    return safeText;
  }
}

/**
 * Renders one signature stamp onto a PDFPage using the exact shared layout engine and page rotation compensation.
 */
function drawStampOnPage(params: {
  page: PDFPage;
  embeddedSig: any;
  freeX: number;
  freeY: number;
  scale: number;
  stampMode: StampMode;
  signerName: string;
  signerRole: string;
  signerId?: string;
  signerLocation?: string;
  signatureReason?: string;
  showPrintedName: boolean;
  includeDate: boolean;
  includeHash: boolean;
  dateFormatted: string;
  docHash: string;
  lang: 'es' | 'en';
  fonts: { bold: PDFFont; regular: PDFFont; oblique: PDFFont };
}) {
  const { page, embeddedSig, fonts } = params;
  if (!embeddedSig) return;

  const { width: nativeW, height: nativeH } = page.getSize();
  const pageRotation = (((page.getRotation()?.angle || 0) % 360) + 360) % 360;
  const visualW = pageRotation === 90 || pageRotation === 270 ? nativeH : nativeW;
  const visualH = pageRotation === 90 || pageRotation === 270 ? nativeW : nativeH;

  const layout = computeSignatureStampLayout({
    pageWidthPt: visualW,
    pageHeightPt: visualH,
    sigNaturalWidth: embeddedSig.width,
    sigNaturalHeight: embeddedSig.height,
    freeX: params.freeX,
    freeY: params.freeY,
    scale: params.scale,
    stampMode: params.stampMode,
    signerName: params.signerName,
    signerRole: params.signerRole,
    signerId: params.signerId,
    signerLocation: params.signerLocation,
    signatureReason: params.signatureReason,
    showPrintedName: params.showPrintedName,
    includeDate: params.includeDate,
    includeHash: params.includeHash,
    dateFormatted: params.dateFormatted,
    docHash: params.docHash,
    lang: params.lang,
  });

  const primaryColor = rgb(0.08, 0.08, 0.12);
  const mutedColor = rgb(0.36, 0.39, 0.44);
  const lineColor = rgb(0.68, 0.72, 0.78);
  const auditBadgeBg = rgb(0.96, 0.97, 0.99);
  const auditBorderColor = rgb(0.12, 0.45, 0.85);
  const hashColor = rgb(0.02, 0.5, 0.35);

  // Helper: converts top-down coordinates relative to the outer stamp box into native PDF draw coords
  const toNativeRect = (relX: number, relTopY: number, rectW: number, rectH: number) => {
    const vx = layout.leftPt + relX;
    const vy = visualH - (layout.topPt + relTopY + rectH);
    return visualPointToNative(vx, vy, nativeW, nativeH, pageRotation);
  };

  const toNativePoint = (relX: number, relTopY: number) => {
    const vx = layout.leftPt + relX;
    const vy = visualH - (layout.topPt + relTopY);
    return visualPointToNative(vx, vy, nativeW, nativeH, pageRotation);
  };

  // 1. Audit Box background + header
  if (params.stampMode === 'audit_box') {
    const bgOrigin = toNativeRect(0, 0, layout.totalWidthPt, layout.totalHeightPt);
    page.drawRectangle({
      x: bgOrigin.x,
      y: bgOrigin.y,
      width: layout.totalWidthPt,
      height: layout.totalHeightPt,
      color: auditBadgeBg,
      borderColor: auditBorderColor,
      borderWidth: 1,
      opacity: 0.96,
      rotate: degrees(bgOrigin.rotation),
    });

    const headerOrigin = toNativeRect(0, 0, layout.totalWidthPt, layout.headerHeightPt);
    page.drawRectangle({
      x: headerOrigin.x,
      y: headerOrigin.y,
      width: layout.totalWidthPt,
      height: layout.headerHeightPt,
      color: auditBorderColor,
      rotate: degrees(headerOrigin.rotation),
    });

    const headerTextPt = toNativePoint(6, layout.headerHeightPt - 4);
    const headerFitted = fitTextToWidth(
      layout.headerText,
      fonts.bold,
      6.2,
      layout.totalWidthPt - 12,
    );
    page.drawText(headerFitted, {
      x: headerTextPt.x,
      y: headerTextPt.y,
      size: 6.2,
      font: fonts.bold,
      color: rgb(1, 1, 1),
      rotate: degrees(headerTextPt.rotation),
    });
  }

  // 2. Signature PNG/JPG
  const sigOrigin = toNativeRect(
    layout.sigXInBoxPt,
    layout.sigYInBoxPt,
    layout.sigWidthPt,
    layout.sigHeightPt,
  );
  page.drawImage(embeddedSig, {
    x: sigOrigin.x,
    y: sigOrigin.y,
    width: layout.sigWidthPt,
    height: layout.sigHeightPt,
    rotate: degrees(sigOrigin.rotation),
  });

  // 3. Divider line (notarial_line)
  if (layout.hasDividerLine) {
    const start = toNativePoint(0, layout.dividerYInBoxPt);
    const end = toNativePoint(layout.totalWidthPt, layout.dividerYInBoxPt);
    page.drawLine({
      start: { x: start.x, y: start.y },
      end: { x: end.x, y: end.y },
      thickness: 0.85,
      color: lineColor,
    });
  }

  // 4. Metadata text lines
  const textXRel = layout.padXPt;
  const maxTextW = Math.max(24, layout.totalWidthPt - layout.padXPt * 2 - 2);

  for (const line of layout.lines) {
    const font =
      line.fontStyle === 'bold'
        ? fonts.bold
        : line.fontStyle === 'oblique'
          ? fonts.oblique
          : fonts.regular;
    const color =
      line.colorType === 'hash'
        ? hashColor
        : line.colorType === 'muted'
          ? mutedColor
          : primaryColor;

    const fitted = fitTextToWidth(line.text, font, line.sizePt, maxTextW);
    if (!fitted) continue;

    const pt = toNativePoint(textXRel, line.baselineFromStampPt);
    page.drawText(fitted, {
      x: pt.x,
      y: pt.y,
      size: line.sizePt,
      font,
      color,
      rotate: degrees(pt.rotation),
    });
  }
}

self.onmessage = async (e: MessageEvent<SignWorkerMessageIn>) => {
  const { action, arrayBuffer, password, options } = e.data;
  if (action !== 'sign') return;

  try {
    const postProgress = (percent: number, message: string) => {
      (self as unknown as Worker).postMessage({
        type: 'progress',
        percent,
        message,
      } as SignWorkerMessageOut);
    };

    const lang: 'es' | 'en' = options.lang === 'en' ? 'en' : 'es';
    postProgress(
      8,
      lang === 'es'
        ? 'Analizando estructura binaria del documento PDF...'
        : 'Analyzing PDF binary structure...',
    );

    const loadOptions: Record<string, unknown> = password
      ? { password }
      : { ignoreEncryption: true };

    const pdfDoc = await PDFDocument.load(arrayBuffer, loadOptions);
    const pages = pdfDoc.getPages();
    const totalPages = pages.length;

    if (totalPages === 0) {
      throw new Error(
        lang === 'es'
          ? 'El documento PDF no contiene páginas válidas para procesar.'
          : 'The PDF document contains no valid pages.',
      );
    }

    const {
      signatureBuffer,
      signatureMime,
      pageScope,
      customPageRange,
      targetPage,
      freeX,
      freeY,
      scale,
      signerName,
      signerRole,
      signerId,
      signerLocation,
      signatureReason,
      sealStyle = 'clean',
      stampMode: explicitStampMode,
      initialsText,
      showPrintedName,
      includeDate,
      includeHash,
      dateFormatted: providedDate,
      extraPlacements = [],
      metadata,
    } = options;

    const stampMode: StampMode =
      explicitStampMode ?? (sealStyle === 'audit_box' ? 'audit_box' : 'notarial_line');

    postProgress(
      18,
      lang === 'es'
        ? 'Calculando firma criptográfica SHA-256 e inyectando metadatos...'
        : 'Computing cryptographic SHA-256 digest and metadata...',
    );

    const docHash = await computeDocumentShortHash(arrayBuffer);

    if (metadata?.title) pdfDoc.setTitle(sanitizeWinAnsiText(metadata.title));
    if (metadata?.author) pdfDoc.setAuthor(sanitizeWinAnsiText(metadata.author));
    if (metadata?.subject) pdfDoc.setSubject(sanitizeWinAnsiText(metadata.subject));
    if (signerName && signerName.trim()) {
      pdfDoc.setAuthor(sanitizeWinAnsiText(signerName));
    }
    pdfDoc.setSubject(`PDFBlack Signed Document | SHA-256: ${docHash}`);
    pdfDoc.setKeywords([
      `PDFBlack-SHA256:${docHash}`,
      ...(signerName?.trim() ? [`Signer:${sanitizeWinAnsiText(signerName)}`] : []),
    ]);
    pdfDoc.setProducer('PDFBlack Enterprise Sign Engine v5.1 (Zero-Knowledge In-RAM)');
    pdfDoc.setModificationDate(new Date());

    const { fullSignPages, voboPages } = resolveSignPageTargets(
      pageScope,
      targetPage,
      totalPages,
      customPageRange,
    );

    let embeddedSig: any = null;
    if (signatureBuffer && signatureBuffer.byteLength > 0) {
      if (signatureMime === 'image/jpeg' || signatureMime === 'image/jpg') {
        embeddedSig = await pdfDoc.embedJpg(signatureBuffer);
      } else {
        embeddedSig = await pdfDoc.embedPng(signatureBuffer);
      }
    }

    const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const fontOblique = await pdfDoc.embedFont(StandardFonts.HelveticaOblique);
    const fonts = { bold: fontBold, regular: fontRegular, oblique: fontOblique };

    const now = new Date();
    const locale = lang === 'en' ? 'en-US' : 'es-ES';
    const dateFormatted =
      providedDate ||
      `${now.toLocaleDateString(locale, { day: '2-digit', month: '2-digit', year: 'numeric' })} ${now.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}`;

    const safeExtras = extraPlacements.filter((p) => p.page >= 1 && p.page <= totalPages);
    const totalOps = Math.max(1, fullSignPages.size + voboPages.size + safeExtras.length);
    let count = 0;

    // 1. Primary signature stamp(s)
    for (const pageNum of fullSignPages) {
      count++;
      const currentPercent = 25 + Math.floor((count / totalOps) * 60);
      postProgress(
        currentPercent,
        lang === 'es'
          ? `Estampando firma digital en página ${pageNum} de ${totalPages}...`
          : `Stamping digital signature on page ${pageNum} of ${totalPages}...`,
      );

      drawStampOnPage({
        page: pages[pageNum - 1],
        embeddedSig,
        freeX,
        freeY,
        scale,
        stampMode,
        signerName,
        signerRole,
        signerId,
        signerLocation,
        signatureReason,
        showPrintedName,
        includeDate,
        includeHash,
        dateFormatted,
        docHash,
        lang,
        fonts,
      });
    }

    // 2. Extra independent placements
    for (const extra of safeExtras) {
      count++;
      const currentPercent = 25 + Math.floor((count / totalOps) * 60);
      postProgress(
        currentPercent,
        lang === 'es'
          ? `Estampando firma adicional en página ${extra.page}...`
          : `Stamping additional signature on page ${extra.page}...`,
      );

      drawStampOnPage({
        page: pages[extra.page - 1],
        embeddedSig,
        freeX: extra.freeX,
        freeY: extra.freeY,
        scale: extra.scale,
        stampMode: extra.stampMode ?? stampMode,
        signerName,
        signerRole,
        signerId,
        signerLocation,
        signatureReason,
        showPrintedName,
        includeDate,
        includeHash,
        dateFormatted,
        docHash,
        lang,
        fonts,
      });
    }

    // 3. VoBo / Initials stamps on remaining pages
    if (voboPages.size > 0) {
      const primaryColor = rgb(0.08, 0.08, 0.12);
      const mutedColor = rgb(0.36, 0.39, 0.44);
      const auditBorderColor = rgb(0.12, 0.45, 0.85);
      const shortDate = now.toLocaleDateString(locale);

      for (const pageNum of voboPages) {
        count++;
        const currentPercent = 25 + Math.floor((count / totalOps) * 60);
        postProgress(
          currentPercent,
          lang === 'es'
            ? `Estampando Visto Bueno (VoBo) en página ${pageNum} de ${totalPages}...`
            : `Stamping VoBo initials on page ${pageNum} of ${totalPages}...`,
        );

        const page = pages[pageNum - 1];
        const { width: nativeW, height: nativeH } = page.getSize();
        const pageRotation = (((page.getRotation()?.angle || 0) % 360) + 360) % 360;
        const visualW = pageRotation === 90 || pageRotation === 270 ? nativeH : nativeW;
        const visualH = pageRotation === 90 || pageRotation === 270 ? nativeW : nativeH;

        const vobo = computeVoBoBoxLayout(
          visualW,
          visualH,
          initialsText,
          signerName,
          shortDate,
          lang,
        );

        const vx = vobo.leftPt;
        const vy = visualH - (vobo.topPt + vobo.heightPt);
        const boxOrigin = visualPointToNative(vx, vy, nativeW, nativeH, pageRotation);

        page.drawRectangle({
          x: boxOrigin.x,
          y: boxOrigin.y,
          width: vobo.widthPt,
          height: vobo.heightPt,
          color: rgb(0.98, 0.98, 0.99),
          borderColor: rgb(0.75, 0.78, 0.85),
          borderWidth: 0.75,
          opacity: 0.94,
          rotate: degrees(boxOrigin.rotation),
        });

        const t1 = visualPointToNative(
          vx + 5,
          vy + vobo.heightPt - 9,
          nativeW,
          nativeH,
          pageRotation,
        );
        page.drawText(vobo.headerText, {
          x: t1.x,
          y: t1.y,
          size: 5.5,
          font: fontBold,
          color: auditBorderColor,
          rotate: degrees(t1.rotation),
        });

        const fittedInitials = fitTextToWidth(vobo.initialsLabel, fontBold, 7, vobo.widthPt - 10);
        const t2 = visualPointToNative(vx + 5, vy + 12, nativeW, nativeH, pageRotation);
        page.drawText(fittedInitials, {
          x: t2.x,
          y: t2.y,
          size: 7,
          font: fontBold,
          color: primaryColor,
          rotate: degrees(t2.rotation),
        });

        const t3 = visualPointToNative(vx + 5, vy + 4, nativeW, nativeH, pageRotation);
        page.drawText(vobo.dateText, {
          x: t3.x,
          y: t3.y,
          size: 5.5,
          font: fontRegular,
          color: mutedColor,
          rotate: degrees(t3.rotation),
        });
      }
    }

    postProgress(
      88,
      lang === 'es'
        ? 'Optimizando estructura y comprimiendo PDF final...'
        : 'Optimizing structure and compressing final PDF...',
    );

    const resultBytes = await pdfDoc.save({ useObjectStreams: true });
    const resultBuffer = resultBytes.buffer.slice(
      resultBytes.byteOffset,
      resultBytes.byteOffset + resultBytes.byteLength,
    ) as ArrayBuffer;

    postProgress(
      100,
      lang === 'es' ? '¡Documento PDF firmado con éxito!' : 'PDF document signed successfully!',
    );
    (self as unknown as Worker).postMessage(
      {
        type: 'result',
        buffer: resultBuffer,
        totalPages,
        docHash,
      } as SignWorkerMessageOut,
      [resultBuffer],
    );
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : 'Error desconocido al firmar el documento PDF';
    (self as unknown as Worker).postMessage({
      type: 'error',
      message,
    } as SignWorkerMessageOut);
  }
};
