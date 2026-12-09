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

export type StampMode = 'signature_only' | 'notarial_line' | 'audit_box';

export interface SignatureMetadataLine {
  kind: 'name' | 'role' | 'id' | 'reason' | 'location' | 'date' | 'hash';
  text: string;
  sizePt: number;
  fontStyle: 'bold' | 'regular' | 'oblique';
  colorType: 'primary' | 'muted' | 'hash';
  /** Top of text box relative to the stamp container top, in PDF points (for CSS preview). */
  topFromStampPt: number;
  /** Baseline Y relative to the stamp container top, in PDF points (for pdf-lib drawText). */
  baselineFromStampPt: number;
  lineHeightPt: number;
}

export interface SignatureStampLayoutInput {
  pageWidthPt: number;
  pageHeightPt: number;
  sigNaturalWidth: number;
  sigNaturalHeight: number;
  freeX: number;
  freeY: number;
  scale: number;
  stampMode: StampMode;
  signerName?: string;
  signerRole?: string;
  signerId?: string;
  signerLocation?: string;
  signatureReason?: string;
  showPrintedName?: boolean;
  includeDate?: boolean;
  includeHash?: boolean;
  dateFormatted?: string;
  docHash?: string;
  lang?: 'es' | 'en';
}

export interface SignatureStampLayout {
  /** Clamped outer box top-left X in PDF points (from left edge). */
  leftPt: number;
  /** Clamped outer box top-left Y in PDF points (from top edge). */
  topPt: number;
  /** Clamped outer box width in PDF points. */
  totalWidthPt: number;
  /** Clamped outer box height in PDF points. */
  totalHeightPt: number;
  /** Signature image X relative to outer box left, in PDF points. */
  sigXInBoxPt: number;
  /** Signature image Y relative to outer box top, in PDF points. */
  sigYInBoxPt: number;
  /** Signature image width in PDF points. */
  sigWidthPt: number;
  /** Signature image height in PDF points. */
  sigHeightPt: number;
  /** Padding around content inside the outer box (for audit_box). */
  padXPt: number;
  /** Audit header bar height in PDF points (0 if not audit_box). */
  headerHeightPt: number;
  /** Header label text for audit_box. */
  headerText: string;
  /** Whether a horizontal divider line is drawn below the signature image. */
  hasDividerLine: boolean;
  /** Divider Y relative to outer box top, in PDF points. */
  dividerYInBoxPt: number;
  /** Metadata text lines below the signature. */
  lines: SignatureMetadataLine[];
}

export interface VoBoStampLayout {
  leftPt: number;
  topPt: number;
  widthPt: number;
  heightPt: number;
  headerText: string;
  initialsLabel: string;
  dateText: string;
}

/**
 * Sanitizes text so pdf-lib's WinAnsi StandardFonts never throw on unsupported Unicode symbols (e.g., emojis).
 */
export function sanitizeWinAnsiText(input: string): string {
  if (!input) return '';
  return (
    input
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/[\u2013\u2014]/g, '-')
      .replace(/\u2026/g, '...')
      // Keep printable ASCII, Latin-1 Supplement (0xA0-0xFF), and bullet \u2022 / euro \u20AC
      .replace(/[^\x20-\x7E\xA0-\xFF\u2022\u20AC]/g, '')
      .trim()
  );
}

/**
 * Computes a deterministic short SHA-256 checksum (16 uppercase hex chars) from the first 4 MB of a buffer.
 */
export async function computeDocumentShortHash(buffer: ArrayBuffer): Promise<string> {
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const sample =
        buffer.byteLength > 4 * 1024 * 1024 ? buffer.slice(0, 4 * 1024 * 1024) : buffer;
      const digest = await crypto.subtle.digest('SHA-256', sample);
      const hashArray = Array.from(new Uint8Array(digest));
      return hashArray
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('')
        .substring(0, 16)
        .toUpperCase();
    }
  } catch {
    // Fallback below if Web Crypto is unavailable
  }
  return 'SHA256-LOCAL-RAM';
}

/**
 * Parses a human page range string (e.g. "1-3, 5") into a sorted Set of 1-based page numbers.
 */
export function parseCustomPageRange(
  rangeStr: string | undefined,
  totalPages: number,
): Set<number> {
  const result = new Set<number>();
  if (!rangeStr || totalPages <= 0) return result;

  const parts = rangeStr.split(',');
  for (const part of parts) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    if (trimmed.includes('-')) {
      const [rawStart, rawEnd] = trimmed.split('-').map((s) => Number(s.trim()));
      if (!Number.isNaN(rawStart) && !Number.isNaN(rawEnd) && rawStart > 0 && rawEnd > 0) {
        const start = Math.max(1, Math.min(rawStart, rawEnd));
        const end = Math.min(totalPages, Math.max(rawStart, rawEnd));
        for (let p = start; p <= end; p++) {
          result.add(p);
        }
      }
    } else {
      const num = Number(trimmed);
      if (!Number.isNaN(num) && Number.isInteger(num) && num >= 1 && num <= totalPages) {
        result.add(num);
      }
    }
  }
  return result;
}

/**
 * Resolves which pages receive the full signature and which receive VoBo initials.
 */
export function resolveSignPageTargets(
  pageScope: 'current' | 'all' | 'custom' | 'vobo',
  targetPage: number,
  totalPages: number,
  customPageRange?: string,
): { fullSignPages: Set<number>; voboPages: Set<number> } {
  const fullSignPages = new Set<number>();
  const voboPages = new Set<number>();

  if (totalPages <= 0) {
    return { fullSignPages, voboPages };
  }

  const safeTargetPage = Math.max(1, Math.min(totalPages, targetPage));

  if (pageScope === 'all') {
    for (let i = 1; i <= totalPages; i++) fullSignPages.add(i);
  } else if (pageScope === 'vobo') {
    fullSignPages.add(safeTargetPage);
    for (let i = 1; i <= totalPages; i++) {
      if (i !== safeTargetPage) voboPages.add(i);
    }
  } else if (pageScope === 'custom') {
    const parsed = parseCustomPageRange(customPageRange, totalPages);
    if (parsed.size > 0) {
      parsed.forEach((p) => fullSignPages.add(p));
    } else {
      fullSignPages.add(safeTargetPage);
    }
  } else {
    fullSignPages.add(safeTargetPage);
  }

  return { fullSignPages, voboPages };
}

/**
 * Computes the exact 1:1 stamp geometry in PDF points (top-down coordinates) used identically
 * by both the browser WYSIWYG viewer and the pdf-lib Web Worker.
 */
export function computeSignatureStampLayout(
  input: SignatureStampLayoutInput,
): SignatureStampLayout {
  const pageWidthPt = Math.max(72, input.pageWidthPt || 595);
  const pageHeightPt = Math.max(72, input.pageHeightPt || 842);
  const safeScale = Math.max(30, Math.min(240, input.scale || 100)) / 100;
  const isEs = input.lang !== 'en';

  const safeNatW = Math.max(1, input.sigNaturalWidth || 400);
  const safeNatH = Math.max(1, input.sigNaturalHeight || 120);
  const aspect = safeNatH / safeNatW;

  // On A4 (595pt), 100% scale = 175pt width (~29.4% of page width). Scales safely down on tiny pages.
  const refBaseWidth = Math.min(175, Math.max(70, pageWidthPt * 0.42));
  let sigWidthPt = refBaseWidth * safeScale;
  let sigHeightPt = sigWidthPt * aspect;

  // Prevent tall square stamps/logos from dominating vertically at 100%
  const maxAutoHeight = refBaseWidth * 0.72 * safeScale;
  if (sigHeightPt > maxAutoHeight && aspect > 0.72) {
    sigHeightPt = maxAutoHeight;
    sigWidthPt = sigHeightPt / aspect;
  }

  const maxAllowedSigW = Math.max(40, pageWidthPt - 36);
  const maxAllowedSigH = Math.max(24, pageHeightPt * 0.48);
  if (sigWidthPt > maxAllowedSigW) {
    const ratio = maxAllowedSigW / sigWidthPt;
    sigWidthPt = maxAllowedSigW;
    sigHeightPt *= ratio;
  }
  if (sigHeightPt > maxAllowedSigH) {
    const ratio = maxAllowedSigH / sigHeightPt;
    sigHeightPt = maxAllowedSigH;
    sigWidthPt *= ratio;
  }

  const stampMode = input.stampMode;
  const nameClean = sanitizeWinAnsiText(input.signerName || '');
  const roleClean = sanitizeWinAnsiText(input.signerRole || '');
  const idClean = sanitizeWinAnsiText(input.signerId || '');
  const reasonClean = sanitizeWinAnsiText(input.signatureReason || '');
  const locationClean = sanitizeWinAnsiText(input.signerLocation || '');
  const dateClean = sanitizeWinAnsiText(input.dateFormatted || '');
  const hashClean = sanitizeWinAnsiText(input.docHash || '');

  interface RawLine {
    kind: SignatureMetadataLine['kind'];
    text: string;
    sizePt: number;
    fontStyle: SignatureMetadataLine['fontStyle'];
    colorType: SignatureMetadataLine['colorType'];
    lineHeightPt: number;
  }

  const rawLines: RawLine[] = [];

  if (stampMode === 'signature_only') {
    if (input.showPrintedName && nameClean) {
      rawLines.push({
        kind: 'name',
        text: nameClean,
        sizePt: 8.5,
        fontStyle: 'bold',
        colorType: 'primary',
        lineHeightPt: 11,
      });
    }
    if (input.includeDate && dateClean) {
      rawLines.push({
        kind: 'date',
        text: dateClean,
        sizePt: 7,
        fontStyle: 'regular',
        colorType: 'muted',
        lineHeightPt: 9.5,
      });
    }
    if (input.includeHash && hashClean) {
      rawLines.push({
        kind: 'hash',
        text: `SHA-256: ${hashClean}`,
        sizePt: 6.2,
        fontStyle: 'bold',
        colorType: 'hash',
        lineHeightPt: 9,
      });
    }
  } else {
    // notarial_line or audit_box
    const isBox = stampMode === 'audit_box';
    if ((input.showPrintedName || isBox) && nameClean) {
      rawLines.push({
        kind: 'name',
        text: nameClean,
        sizePt: isBox ? 8 : 8.5,
        fontStyle: 'bold',
        colorType: 'primary',
        lineHeightPt: 10.5,
      });
    }
    if (roleClean) {
      rawLines.push({
        kind: 'role',
        text: roleClean,
        sizePt: 7.2,
        fontStyle: 'regular',
        colorType: 'muted',
        lineHeightPt: 9.5,
      });
    }
    if (idClean) {
      rawLines.push({
        kind: 'id',
        text: `ID: ${idClean}`,
        sizePt: 6.8,
        fontStyle: 'regular',
        colorType: 'muted',
        lineHeightPt: 9,
      });
    }
    if (reasonClean) {
      rawLines.push({
        kind: 'reason',
        text: `${isEs ? 'Motivo' : 'Reason'}: ${reasonClean}`,
        sizePt: 6.8,
        fontStyle: 'oblique',
        colorType: 'primary',
        lineHeightPt: 9,
      });
    }
    if (locationClean) {
      rawLines.push({
        kind: 'location',
        text: `${isEs ? 'Lugar' : 'Location'}: ${locationClean}`,
        sizePt: 6.8,
        fontStyle: 'regular',
        colorType: 'muted',
        lineHeightPt: 9,
      });
    }
    if (input.includeDate && dateClean) {
      rawLines.push({
        kind: 'date',
        text: `${isEs ? 'Fecha' : 'Date'}: ${dateClean}`,
        sizePt: 6.8,
        fontStyle: 'regular',
        colorType: 'muted',
        lineHeightPt: 9,
      });
    }
    if (input.includeHash && hashClean) {
      rawLines.push({
        kind: 'hash',
        text: `SHA-256: ${hashClean}`,
        sizePt: 6.2,
        fontStyle: 'bold',
        colorType: 'hash',
        lineHeightPt: 9,
      });
    }
  }

  const isAuditBox = stampMode === 'audit_box';
  const padXPt = isAuditBox ? 9 : 0;
  const headerHeightPt = isAuditBox ? 14 : 0;
  const headerText = isEs
    ? 'VERIFICADO \u2022 FIRMA DIGITAL PDFBLACK'
    : 'VERIFIED \u2022 PDFBLACK DIGITAL SIGNATURE';

  const hasDividerLine = stampMode === 'notarial_line';
  const gapAfterSig = hasDividerLine ? 4 : rawLines.length > 0 ? 4 : 0;
  const gapAfterDivider = hasDividerLine && rawLines.length > 0 ? 4 : 0;

  const minBoxW = isAuditBox ? 195 : stampMode === 'notarial_line' ? 145 : 0;
  const totalWidthPt = Math.min(pageWidthPt - 20, Math.max(sigWidthPt + padXPt * 2, minBoxW));

  const topPadInside = isAuditBox ? 5 : 0;
  const bottomPadInside = isAuditBox ? 6 : 0;

  const sigXInBoxPt = (totalWidthPt - sigWidthPt) / 2;
  const sigYInBoxPt = headerHeightPt + topPadInside;

  const dividerYInBoxPt = sigYInBoxPt + sigHeightPt + gapAfterSig;

  let cursorY = sigYInBoxPt + sigHeightPt + gapAfterSig + gapAfterDivider;
  const lines: SignatureMetadataLine[] = rawLines.map((line) => {
    const topFromStampPt = cursorY;
    // Standard font baseline sits ~78% down from top of its line box
    const baselineFromStampPt = cursorY + line.sizePt * 0.82;
    cursorY += line.lineHeightPt;
    return {
      ...line,
      topFromStampPt,
      baselineFromStampPt,
    };
  });

  const contentBottom =
    lines.length > 0 ? cursorY : hasDividerLine ? dividerYInBoxPt + 2 : sigYInBoxPt + sigHeightPt;

  const totalHeightPt = contentBottom + bottomPadInside;

  const marginPt = 10;
  const rawLeft = (input.freeX / 100) * pageWidthPt - totalWidthPt / 2;
  const rawTop = (input.freeY / 100) * pageHeightPt - totalHeightPt / 2;

  const maxLeft = Math.max(marginPt, pageWidthPt - totalWidthPt - marginPt);
  const maxTop = Math.max(marginPt, pageHeightPt - totalHeightPt - marginPt);

  const leftPt = Math.max(marginPt, Math.min(maxLeft, rawLeft));
  const topPt = Math.max(marginPt, Math.min(maxTop, rawTop));

  return {
    leftPt,
    topPt,
    totalWidthPt,
    totalHeightPt,
    sigXInBoxPt,
    sigYInBoxPt,
    sigWidthPt,
    sigHeightPt,
    padXPt,
    headerHeightPt,
    headerText,
    hasDividerLine,
    dividerYInBoxPt,
    lines,
  };
}

/**
 * Computes exact layout for the compact VoBo / Initials badge in PDF points (top-down coordinates).
 */
export function computeVoBoBoxLayout(
  pageWidthPt: number,
  pageHeightPt: number,
  initialsText?: string,
  signerName?: string,
  dateText?: string,
  lang: 'es' | 'en' = 'es',
): VoBoStampLayout {
  const widthPt = Math.min(92, Math.max(60, pageWidthPt - 24));
  const heightPt = 32;
  const leftPt = Math.max(12, pageWidthPt - widthPt - 18);
  const topPt = Math.max(12, pageHeightPt - heightPt - 16);

  const fallbackInitials =
    sanitizeWinAnsiText(signerName || '')
      .split(/\s+/)
      .filter(Boolean)
      .map((part) => part[0])
      .join('')
      .toUpperCase() || 'OK';

  const rawLabel = sanitizeWinAnsiText(initialsText || '') || `${fallbackInitials} - Vo.Bo.`;

  return {
    leftPt,
    topPt,
    widthPt,
    heightPt,
    headerText: lang === 'en' ? 'INITIALED / Vo.Bo.' : 'Vo.Bo. / R\u00DABRICA',
    initialsLabel: rawLabel.substring(0, 20),
    dateText: sanitizeWinAnsiText(dateText || ''),
  };
}

/**
 * Converts a visual bottom-up PDF point `(vx, vy)` on a rotated page into native PDF coordinates.
 * Paired with `rotate: degrees(pageRotation)` on pdf-lib draw calls, local `(+dx, +dy)` aligns 1:1.
 */
export function visualPointToNative(
  vx: number,
  vy: number,
  nativeWidth: number,
  nativeHeight: number,
  pageRotationDeg: number,
): { x: number; y: number; rotation: number } {
  const rot = ((pageRotationDeg % 360) + 360) % 360;
  if (rot === 90) {
    return { x: nativeWidth - vy, y: vx, rotation: 90 };
  }
  if (rot === 180) {
    return { x: nativeWidth - vx, y: nativeHeight - vy, rotation: 180 };
  }
  if (rot === 270) {
    return { x: vy, y: nativeHeight - vx, rotation: 270 };
  }
  return { x: vx, y: vy, rotation: 0 };
}
