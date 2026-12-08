import {
  buildLocalPdfjsParams,
  computeCappedViewportScale,
  destroyPdfDocument,
  getPdfjsAssetBaseUrl,
  renderPdfPageToDataUrl,
} from '@/lib/pdfjs-client';

describe('pdfjs-client helpers', () => {
  const originalLocation = (globalThis as { location?: unknown }).location;
  const originalDocument = (globalThis as { document?: unknown }).document;

  afterEach(() => {
    (globalThis as { location?: unknown }).location = originalLocation;
    (globalThis as { document?: unknown }).document = originalDocument;
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  describe('getPdfjsAssetBaseUrl & buildLocalPdfjsParams', () => {
    it('uses relative /pdfjs and worker-safe font defaults in non-DOM environments', () => {
      delete (globalThis as { location?: unknown }).location;
      delete (globalThis as { document?: unknown }).document;
      expect(getPdfjsAssetBaseUrl()).toBe('/pdfjs');

      const buf = new Uint8Array([1, 2, 3]);
      const params = buildLocalPdfjsParams(buf);
      expect(params).toEqual({
        data: buf,
        cMapUrl: '/pdfjs/cmaps/',
        cMapPacked: true,
        standardFontDataUrl: '/pdfjs/standard_fonts/',
        wasmUrl: '/pdfjs/wasm/',
        verbosity: 0,
        disableFontFace: true,
        useSystemFonts: false,
        useWorkerFetch: true,
      });
    });

    it('forwards polyfilled ownerDocument in worker environments and omits worker overrides in real DOM', () => {
      (globalThis as { location?: { origin: string } }).location = {
        origin: 'http://localhost:3000',
      };
      const fakeWorkerDoc = { baseURI: 'http://localhost:3000/worker.js' };
      (globalThis as { document?: unknown }).document = fakeWorkerDoc;

      const buf = new ArrayBuffer(4);
      const workerParams = buildLocalPdfjsParams(buf, undefined, { stopAtErrors: false });
      expect(workerParams.cMapUrl).toBe('http://localhost:3000/pdfjs/cmaps/');
      expect(workerParams.standardFontDataUrl).toBe('http://localhost:3000/pdfjs/standard_fonts/');
      expect(workerParams.wasmUrl).toBe('http://localhost:3000/pdfjs/wasm/');
      expect(workerParams.stopAtErrors).toBe(false);
      expect(workerParams.disableFontFace).toBe(true);
      expect(workerParams.ownerDocument).toBe(fakeWorkerDoc);

      (globalThis as { document?: unknown }).document = { createRange: () => ({}) };
      const domParams = buildLocalPdfjsParams(buf);
      expect(domParams.disableFontFace).toBeUndefined();
      expect(domParams.ownerDocument).toBeUndefined();
    });
  });

  describe('computeCappedViewportScale', () => {
    it('keeps maxScale for standard pages within maxDimension', () => {
      expect(computeCappedViewportScale(595, 842, 0.48, 450)).toBe(0.48);
    });

    it('caps scale down for oversized CAD sheets', () => {
      const scale = computeCappedViewportScale(3370, 2384, 0.48, 360);
      expect(scale).toBeCloseTo(360 / 3370, 6);
    });
  });

  describe('renderPdfPageToDataUrl', () => {
    it('renders page, zeros canvas VRAM, and cleans up page', async () => {
      const mockCanvas = {
        width: 0,
        height: 0,
        getContext: jest.fn(() => ({})),
        toDataURL: jest.fn(() => 'data:image/jpeg;base64,abc'),
      };
      (globalThis as { document?: unknown }).document = {
        createElement: jest.fn(() => mockCanvas),
      };

      const mockPage = {
        getViewport: jest.fn(({ scale }: { scale: number }) => ({
          width: 600 * scale,
          height: 800 * scale,
        })),
        render: jest.fn(() => ({
          promise: Promise.resolve(),
          cancel: jest.fn(),
        })),
        cleanup: jest.fn(),
      };

      const url = await renderPdfPageToDataUrl(mockPage as never, {
        maxScale: 0.48,
        maxDimension: 360,
        quality: 0.82,
      });

      expect(url).toBe('data:image/jpeg;base64,abc');
      expect(mockCanvas.width).toBe(0);
      expect(mockCanvas.height).toBe(0);
      expect(mockPage.cleanup).toHaveBeenCalledTimes(1);
    });

    it('returns null instead of empty "data:," URL when canvas output is empty', async () => {
      const mockCanvas = {
        width: 0,
        height: 0,
        getContext: jest.fn(() => ({})),
        toDataURL: jest.fn(() => 'data:,'),
      };
      (globalThis as { document?: unknown }).document = {
        createElement: jest.fn(() => mockCanvas),
      };

      const mockPage = {
        getViewport: jest.fn(() => ({ width: 500, height: 700 })),
        render: jest.fn(() => ({
          promise: Promise.resolve(),
          cancel: jest.fn(),
        })),
        cleanup: jest.fn(),
      };

      const url = await renderPdfPageToDataUrl(mockPage as never, {
        maxScale: 1,
        maxDimension: 1200,
      });

      expect(url).toBeNull();
      expect(mockCanvas.width).toBe(0);
      expect(mockCanvas.height).toBe(0);
      expect(mockPage.cleanup).toHaveBeenCalledTimes(1);
    });

    it('cancels renderTask and cleans up on timeout', async () => {
      jest.useFakeTimers();
      const mockCanvas = {
        width: 0,
        height: 0,
        getContext: jest.fn(() => ({})),
        toDataURL: jest.fn(),
      };
      (globalThis as { document?: unknown }).document = {
        createElement: jest.fn(() => mockCanvas),
      };

      const cancel = jest.fn();
      const mockPage = {
        getViewport: jest.fn(() => ({ width: 500, height: 700 })),
        render: jest.fn(() => ({
          promise: new Promise<void>(() => {}),
          cancel,
        })),
        cleanup: jest.fn(),
      };

      const promise = renderPdfPageToDataUrl(mockPage as never, {
        maxScale: 0.48,
        maxDimension: 360,
        timeoutMs: 1000,
      });

      jest.advanceTimersByTime(1000);
      await expect(promise).rejects.toThrow('PDF page render timeout');
      expect(cancel).toHaveBeenCalledTimes(1);
      expect(mockCanvas.width).toBe(0);
      expect(mockCanvas.height).toBe(0);
      expect(mockPage.cleanup).toHaveBeenCalledTimes(1);
    });
  });

  describe('destroyPdfDocument', () => {
    it('handles null/undefined and invokes cleanup before destroy safely', async () => {
      await expect(destroyPdfDocument(null)).resolves.toBeUndefined();

      const order: string[] = [];
      await destroyPdfDocument({
        cleanup: async () => {
          order.push('cleanup');
        },
        destroy: async () => {
          order.push('destroy');
        },
      });
      expect(order).toEqual(['cleanup', 'destroy']);
    });
  });
});
