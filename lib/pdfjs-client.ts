import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';

export interface LocalPdfjsParams {
  data: ArrayBuffer | Uint8Array;
  cMapUrl: string;
  cMapPacked: boolean;
  standardFontDataUrl: string;
  wasmUrl: string;
  verbosity: number;
  stopAtErrors?: boolean;
  disableFontFace?: boolean;
  useSystemFonts?: boolean;
  useWorkerFetch?: boolean;
  ownerDocument?: Document;
}

export interface RenderPdfPageOptions {
  maxScale: number;
  maxDimension: number;
  quality?: number;
  timeoutMs?: number;
}

/**
 * Resolves the current origin so Web Workers and browser pages both load local /pdfjs assets.
 */
export function getPdfjsAssetBaseUrl(): string {
  if (typeof globalThis !== 'undefined') {
    const loc = (globalThis as { location?: { origin?: string } }).location;
    if (loc?.origin && loc.origin !== 'null') {
      return `${loc.origin}/pdfjs`;
    }
  }
  return '/pdfjs';
}

/**
 * Detects whether execution is inside a non-DOM environment (e.g. Web Worker or Node).
 */
function isNonDomEnvironment(): boolean {
  const doc = (globalThis as { document?: { createRange?: unknown } }).document;
  return !doc || typeof doc.createRange !== 'function';
}

/**
 * Builds pdfjs-dist document initialization parameters pointing strictly to local assets.
 */
export function buildLocalPdfjsParams(
  data: ArrayBuffer | Uint8Array,
  baseUrl: string = getPdfjsAssetBaseUrl(),
  options?: { stopAtErrors?: boolean },
): LocalPdfjsParams {
  const params: LocalPdfjsParams = {
    data,
    cMapUrl: `${baseUrl}/cmaps/`,
    cMapPacked: true,
    standardFontDataUrl: `${baseUrl}/standard_fonts/`,
    wasmUrl: `${baseUrl}/wasm/`,
    verbosity: 0,
  };
  if (isNonDomEnvironment()) {
    params.disableFontFace = true;
    params.useSystemFonts = false;
    params.useWorkerFetch = true;
    const ownerDoc = (globalThis as { document?: Document }).document;
    if (ownerDoc) {
      params.ownerDocument = ownerDoc;
    }
  }
  if (options?.stopAtErrors !== undefined) {
    params.stopAtErrors = options.stopAtErrors;
  }
  return params;
}

/**
 * Computes a render scale capped so oversized pages (e.g. A0 CAD sheets) do not allocate giant canvases.
 */
export function computeCappedViewportScale(
  width: number,
  height: number,
  maxScale: number,
  maxDimension: number,
): number {
  const safeMaxSide = Math.max(width, height, 1);
  return Math.min(maxScale, maxDimension / safeMaxSide);
}

/**
 * Lazily imports pdfjs-dist, configures the local worker script, and opens a PDF document.
 */
export async function loadLocalPdfjsDocument(
  data: ArrayBuffer | Uint8Array,
  options?: { stopAtErrors?: boolean },
): Promise<PDFDocumentProxy> {
  const baseUrl = getPdfjsAssetBaseUrl();
  const pdfjsLib = await import('pdfjs-dist');
  pdfjsLib.GlobalWorkerOptions.workerSrc = `${baseUrl}/pdf.worker.min.mjs`;
  return pdfjsLib.getDocument(buildLocalPdfjsParams(data, baseUrl, options)).promise;
}

/**
 * Renders a PDF page into a JPEG data URL while bounding canvas size, timeout, and memory cleanup.
 */
export async function renderPdfPageToDataUrl(
  page: PDFPageProxy,
  options: RenderPdfPageOptions,
): Promise<string | null> {
  const baseViewport = page.getViewport({ scale: 1 });
  const scale = computeCappedViewportScale(
    baseViewport.width,
    baseViewport.height,
    options.maxScale,
    options.maxDimension,
  );
  const viewport = page.getViewport({ scale });

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(viewport.width));
  canvas.height = Math.max(1, Math.round(viewport.height));
  const ctx = canvas.getContext('2d');

  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  try {
    if (!ctx) return null;

    const renderTask = page.render({
      canvasContext: ctx,
      viewport,
    } as unknown as Parameters<typeof page.render>[0]);

    if (options.timeoutMs && options.timeoutMs > 0) {
      await Promise.race([
        renderTask.promise,
        new Promise<never>((_, reject) => {
          timeoutId = setTimeout(() => {
            try {
              renderTask.cancel();
            } catch {
              // ignore cancellation error on timeout
            }
            reject(new Error('PDF page render timeout'));
          }, options.timeoutMs);
        }),
      ]);
    } else {
      await renderTask.promise;
    }

    const dataUrl = canvas.toDataURL('image/jpeg', options.quality ?? 0.85);
    return dataUrl && dataUrl !== 'data:,' ? dataUrl : null;
  } finally {
    if (timeoutId !== undefined) clearTimeout(timeoutId);
    canvas.width = 0;
    canvas.height = 0;
    try {
      page.cleanup();
    } catch {
      // ignore page cleanup errors
    }
  }
}

/**
 * Safely releases resources held by a PDFDocumentProxy instance.
 */
export async function destroyPdfDocument(
  pdf:
    | {
        cleanup?: (keepLoadedFonts?: boolean) => Promise<void> | void;
        destroy?: () => Promise<void> | void;
      }
    | null
    | undefined,
): Promise<void> {
  if (!pdf) return;
  try {
    await pdf.cleanup?.();
  } catch {
    // ignore cleanup error
  }
  try {
    await pdf.destroy?.();
  } catch {
    // ignore destroy error
  }
}
