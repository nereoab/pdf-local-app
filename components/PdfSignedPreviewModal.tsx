'use client';

import { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  X,
  ZoomIn,
  ZoomOut,
  ShieldCheck,
  Edit3,
} from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  buildLocalPdfjsParams,
  computeCappedViewportScale,
  destroyPdfDocument,
  getPdfjsAssetBaseUrl,
} from '@/lib/pdfjs-client';

interface PdfSignedPreviewModalProps {
  pdfBuffer: ArrayBuffer;
  filename: string;
  initialPage?: number;
  isEs: boolean;
  onClose: () => void;
  onConfirmDownload: () => void;
}

export default function PdfSignedPreviewModal({
  pdfBuffer,
  filename,
  initialPage = 1,
  isEs,
  onClose,
  onConfirmDownload,
}: PdfSignedPreviewModalProps) {
  const [totalPages, setTotalPages] = useState(1);
  const [currentPage, setCurrentPage] = useState(initialPage);
  const [zoom, setZoom] = useState(1.25);
  const [isLoading, setIsLoading] = useState(true);
  const [renderError, setRenderError] = useState<string | null>(null);

  const pdfDocRef = useRef<PDFDocumentProxy | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const renderTaskRef = useRef<{ cancel: () => void } | null>(null);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      setIsLoading(true);
      setRenderError(null);
      try {
        const pdfjsLib = await import('pdfjs-dist');
        const baseUrl = getPdfjsAssetBaseUrl();
        pdfjsLib.GlobalWorkerOptions.workerSrc = `${baseUrl}/pdf.worker.min.mjs`;

        const doc = await pdfjsLib.getDocument(buildLocalPdfjsParams(pdfBuffer.slice(0), baseUrl))
          .promise;

        if (cancelled) {
          await destroyPdfDocument(doc);
          return;
        }

        pdfDocRef.current = doc;
        setTotalPages(doc.numPages);
        setCurrentPage(Math.max(1, Math.min(doc.numPages, initialPage)));
        setIsLoading(false);
      } catch (err) {
        if (!cancelled) {
          setRenderError(
            err instanceof Error
              ? err.message
              : isEs
                ? 'Error al renderizar la vista previa del PDF.'
                : 'Failed to render PDF preview.',
          );
          setIsLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {
          // ignore
        }
      }
      const doc = pdfDocRef.current;
      pdfDocRef.current = null;
      void destroyPdfDocument(doc);
    };
  }, [pdfBuffer, initialPage, isEs]);

  useEffect(() => {
    const doc = pdfDocRef.current;
    const canvas = canvasRef.current;
    if (!doc || !canvas || isLoading) return;

    let cancelled = false;
    (async () => {
      try {
        if (renderTaskRef.current) {
          try {
            renderTaskRef.current.cancel();
          } catch {
            // ignore
          }
          renderTaskRef.current = null;
        }

        const page = await doc.getPage(currentPage);
        if (cancelled) return;

        const baseVp = page.getViewport({ scale: 1 });
        const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
        const displayScale = computeCappedViewportScale(baseVp.width, baseVp.height, zoom, 2200);
        const renderScale = computeCappedViewportScale(
          baseVp.width,
          baseVp.height,
          displayScale * dpr,
          3200,
        );

        const displayVp = page.getViewport({ scale: displayScale });
        const renderVp = page.getViewport({ scale: renderScale });

        canvas.width = Math.max(1, Math.round(renderVp.width));
        canvas.height = Math.max(1, Math.round(renderVp.height));
        canvas.style.width = `${Math.round(displayVp.width)}px`;
        canvas.style.height = `${Math.round(displayVp.height)}px`;

        const ctx = canvas.getContext('2d', { alpha: false });
        if (!ctx) return;

        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        const task = page.render({
          canvasContext: ctx,
          viewport: renderVp,
        } as unknown as Parameters<typeof page.render>[0]);
        renderTaskRef.current = task;
        await task.promise;
        renderTaskRef.current = null;
        page.cleanup();
      } catch (err: unknown) {
        if ((err as { name?: string })?.name !== 'RenderingCancelledException') {
          console.error('Preview modal page render error:', err);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [currentPage, zoom, isLoading, totalPages]);

  return (
    <div className="fixed inset-0 z-[130] bg-black/88 backdrop-blur-md flex items-center justify-center p-2 sm:p-5">
      <div className="w-full max-w-6xl h-[92vh] bg-[#111116] border border-zinc-700 rounded-3xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5 bg-zinc-950 border-b border-zinc-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <div className="min-w-0">
              <span className="text-[10px] font-mono text-emerald-400 uppercase block leading-none mb-0.5">
                {isEs ? 'VISTA PREVIA REAL DEL PDF FIRMADO' : 'ACTUAL SIGNED PDF PREVIEW'}
              </span>
              <span className="text-xs sm:text-sm font-bold text-white truncate block font-mono">
                {filename}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Page Nav */}
            <div className="flex items-center gap-1 bg-zinc-900 border border-zinc-700 px-2 py-1 rounded-xl text-xs font-mono">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="p-1 text-zinc-300 hover:text-white disabled:opacity-30 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-1.5 text-white font-bold">
                {currentPage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="p-1 text-zinc-300 hover:text-white disabled:opacity-30 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Zoom */}
            <div className="flex items-center gap-1 bg-zinc-900 border border-zinc-700 px-2 py-1 rounded-xl text-xs font-mono">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.2).toFixed(2)))}
                className="p-1 text-zinc-300 hover:text-white cursor-pointer"
                title={isEs ? 'Reducir zoom' : 'Zoom out'}
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="px-1.5 text-zinc-200 font-bold min-w-[44px] text-center">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2.5, +(z + 0.2).toFixed(2)))}
                className="p-1 text-zinc-300 hover:text-white cursor-pointer"
                title={isEs ? 'Aumentar zoom' : 'Zoom in'}
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border border-zinc-700 rounded-xl text-xs font-mono flex items-center gap-1.5 cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isEs ? 'Seguir editando' : 'Keep editing'}</span>
            </button>

            <button
              type="button"
              onClick={onConfirmDownload}
              className="px-4 py-1.5 bg-white hover:bg-zinc-200 text-black font-extrabold rounded-xl text-xs font-sans flex items-center gap-1.5 cursor-pointer shadow-lg"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isEs ? 'Descargar PDF Firmado' : 'Download Signed PDF'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-zinc-400 hover:text-white hover:bg-zinc-800 rounded-xl cursor-pointer"
              aria-label={isEs ? 'Cerrar' : 'Close'}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable PDF Render Viewport */}
        <div className="flex-1 overflow-auto bg-[#09090d] p-4 sm:p-8 flex justify-center items-start custom-scrollbar">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center h-full gap-3 font-mono text-zinc-400 text-xs">
              <Loader2 className="w-8 h-8 animate-spin text-white" />
              <span>{isEs ? 'Renderizando PDF firmado...' : 'Rendering signed PDF...'}</span>
            </div>
          ) : renderError ? (
            <div className="flex items-center justify-center h-full font-mono text-red-400 text-xs">
              {renderError}
            </div>
          ) : (
            <div className="shadow-[0_20px_60px_rgba(0,0,0,0.85)] rounded border border-zinc-700 bg-white inline-block">
              <canvas ref={canvasRef} className="block" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
