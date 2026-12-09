'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Maximize2, RotateCcw, Undo2, X, Check } from 'lucide-react';

export interface NormalizedStroke {
  points: Array<{ x: number; y: number }>;
  widthPx: number;
}

export interface RenderedSignatureImage {
  dataUrl: string;
  width: number;
  height: number;
}

interface PdfSignatureDrawPadProps {
  strokeColor: string;
  strokeWidth: number;
  onStrokeWidthChange: (w: number) => void;
  strokes: NormalizedStroke[];
  onStrokesChange: (next: NormalizedStroke[]) => void;
  onSignatureExport: (img: RenderedSignatureImage | null) => void;
  isEs: boolean;
}

const PAD_WIDTH = 840;
const PAD_HEIGHT = 300;
const MODAL_PAD_WIDTH = 1120;
const MODAL_PAD_HEIGHT = 400;

/**
 * Crops excess transparent padding around drawn ink strokes so the exported PNG hugs the signature.
 */
export function trimCanvasWhitespace(
  sourceCanvas: HTMLCanvasElement,
  padding: number = 12,
): RenderedSignatureImage | null {
  const ctx = sourceCanvas.getContext('2d');
  if (!ctx) return null;

  const { width, height } = sourceCanvas;
  if (width === 0 || height === 0) return null;

  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const alpha = data[(y * width + x) * 4 + 3];
      if (alpha > 8) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return null;
  }

  const cropX = Math.max(0, minX - padding);
  const cropY = Math.max(0, minY - padding);
  const cropW = Math.min(width - cropX, maxX - minX + 1 + padding * 2);
  const cropH = Math.min(height - cropY, maxY - minY + 1 + padding * 2);

  const outCanvas = document.createElement('canvas');
  outCanvas.width = Math.max(1, cropW);
  outCanvas.height = Math.max(1, cropH);
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) return null;

  outCtx.drawImage(sourceCanvas, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);
  const dataUrl = outCanvas.toDataURL('image/png');
  return { dataUrl, width: outCanvas.width, height: outCanvas.height };
}

function renderStrokesToCanvas(
  canvas: HTMLCanvasElement,
  strokes: NormalizedStroke[],
  color: string,
  scaleMultiplier: number,
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  for (const stroke of strokes) {
    if (stroke.points.length === 0) continue;

    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = stroke.widthPx * scaleMultiplier;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const pts = stroke.points.map((p) => ({
      x: p.x * canvas.width,
      y: p.y * canvas.height,
    }));

    if (pts.length === 1) {
      ctx.beginPath();
      ctx.arc(pts[0].x, pts[0].y, (stroke.widthPx * scaleMultiplier) / 2, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }

    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length - 1; i++) {
      const midX = (pts[i].x + pts[i + 1].x) / 2;
      const midY = (pts[i].y + pts[i + 1].y) / 2;
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last.x, last.y);
    ctx.stroke();
  }
}

export default function PdfSignatureDrawPad({
  strokeColor,
  strokeWidth,
  onStrokeWidthChange,
  strokes,
  onStrokesChange,
  onSignatureExport,
  isEs,
}: PdfSignatureDrawPadProps) {
  const inlineCanvasRef = useRef<HTMLCanvasElement>(null);
  const modalCanvasRef = useRef<HTMLCanvasElement>(null);
  const activeStrokeRef = useRef<NormalizedStroke | null>(null);
  const isDrawingRef = useRef(false);
  const [isExpandedModal, setIsExpandedModal] = useState(false);

  const exportTrimmed = useCallback(
    (sourceStrokes: NormalizedStroke[]) => {
      if (sourceStrokes.length === 0) {
        onSignatureExport(null);
        return;
      }
      const offscreen = document.createElement('canvas');
      offscreen.width = MODAL_PAD_WIDTH;
      offscreen.height = MODAL_PAD_HEIGHT;
      renderStrokesToCanvas(offscreen, sourceStrokes, strokeColor, 2.5);
      const trimmed = trimCanvasWhitespace(offscreen, 14);
      onSignatureExport(trimmed);
    },
    [strokeColor, onSignatureExport],
  );

  // Redraw visible canvases and re-export whenever strokes or ink color change
  useEffect(() => {
    if (inlineCanvasRef.current) {
      renderStrokesToCanvas(inlineCanvasRef.current, strokes, strokeColor, 2.0);
    }
    if (modalCanvasRef.current) {
      renderStrokesToCanvas(modalCanvasRef.current, strokes, strokeColor, 2.6);
    }
    if (!isDrawingRef.current) {
      exportTrimmed(strokes);
    }
  }, [strokes, strokeColor, isExpandedModal, exportTrimmed]);

  const getNormalizedPoint = (
    e: React.PointerEvent<HTMLCanvasElement>,
    canvas: HTMLCanvasElement,
  ) => {
    const rect = canvas.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
    return { x, y };
  };

  const handlePointerDown = (
    e: React.PointerEvent<HTMLCanvasElement>,
    canvas: HTMLCanvasElement | null,
    scaleMult: number,
  ) => {
    if (!canvas) return;
    e.preventDefault();
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // ignore if unsupported
    }
    isDrawingRef.current = true;
    const pt = getNormalizedPoint(e, canvas);
    const newStroke: NormalizedStroke = {
      points: [pt],
      widthPx: strokeWidth,
    };
    activeStrokeRef.current = newStroke;
    renderStrokesToCanvas(canvas, [...strokes, newStroke], strokeColor, scaleMult);
  };

  const handlePointerMove = (
    e: React.PointerEvent<HTMLCanvasElement>,
    canvas: HTMLCanvasElement | null,
    scaleMult: number,
  ) => {
    if (!isDrawingRef.current || !activeStrokeRef.current || !canvas) return;
    e.preventDefault();
    const pt = getNormalizedPoint(e, canvas);
    const pts = activeStrokeRef.current.points;
    const prev = pts[pts.length - 1];
    const dist = Math.hypot(pt.x - prev.x, pt.y - prev.y);
    if (dist < 0.0015) return;

    pts.push(pt);
    renderStrokesToCanvas(canvas, [...strokes, activeStrokeRef.current], strokeColor, scaleMult);
  };

  const handlePointerUp = (
    e: React.PointerEvent<HTMLCanvasElement>,
    canvas: HTMLCanvasElement | null,
  ) => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    if (canvas) {
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
    if (activeStrokeRef.current) {
      const committed = [...strokes, activeStrokeRef.current];
      activeStrokeRef.current = null;
      onStrokesChange(committed);
    }
  };

  const handleUndo = () => {
    if (strokes.length === 0) return;
    onStrokesChange(strokes.slice(0, -1));
  };

  const handleClear = () => {
    activeStrokeRef.current = null;
    isDrawingRef.current = false;
    onStrokesChange([]);
    onSignatureExport(null);
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <label className="text-[10px] text-zinc-400 uppercase tracking-wider font-bold">
          {isEs ? 'Dibuja tu firma:' : 'Draw signature:'}
        </label>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsExpandedModal(true)}
            className="text-[10px] text-cyan-400 hover:text-cyan-300 flex items-center gap-1 cursor-pointer font-bold"
            title={isEs ? 'Abrir lienzo grande para firmar cómodo' : 'Open large signature pad'}
          >
            <Maximize2 className="w-3 h-3" /> {isEs ? 'Ampliar' : 'Expand'}
          </button>
          <button
            type="button"
            onClick={handleUndo}
            disabled={strokes.length === 0}
            className="text-[10px] text-zinc-300 hover:text-white disabled:opacity-30 flex items-center gap-1 cursor-pointer"
          >
            <Undo2 className="w-3 h-3" /> {isEs ? 'Deshacer' : 'Undo'}
          </button>
          <button
            type="button"
            onClick={handleClear}
            disabled={strokes.length === 0}
            className="text-[10px] text-red-400 hover:text-red-300 disabled:opacity-30 flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" /> {isEs ? 'Borrar' : 'Clear'}
          </button>
        </div>
      </div>

      {/* Inline High-DPI Pad */}
      <div className="relative border border-zinc-600 bg-white rounded-xl overflow-hidden shadow-inner">
        <div className="absolute inset-x-6 bottom-6 border-b border-dashed border-zinc-300 pointer-events-none" />
        {strokes.length === 0 && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none text-zinc-400 text-[11px] font-sans">
            {isEs ? 'Firma aquí con el ratón o dedo' : 'Sign here with mouse or touch'}
          </div>
        )}
        <canvas
          ref={inlineCanvasRef}
          width={PAD_WIDTH}
          height={PAD_HEIGHT}
          onPointerDown={(e) => handlePointerDown(e, inlineCanvasRef.current, 2.0)}
          onPointerMove={(e) => handlePointerMove(e, inlineCanvasRef.current, 2.0)}
          onPointerUp={(e) => handlePointerUp(e, inlineCanvasRef.current)}
          onPointerCancel={(e) => handlePointerUp(e, inlineCanvasRef.current)}
          className="w-full aspect-[2.8/1] cursor-crosshair touch-none block relative z-10"
        />
      </div>

      {/* Stroke thickness */}
      <div className="flex items-center justify-between text-[10px] text-zinc-400">
        <span>{isEs ? 'Grosor de trazo:' : 'Stroke width:'}</span>
        <div className="flex gap-1.5">
          {[
            { w: 2.2, label: isEs ? 'Fino' : 'Fine' },
            { w: 3.5, label: isEs ? 'Medio' : 'Medium' },
            { w: 5.2, label: isEs ? 'Grueso' : 'Bold' },
          ].map((opt) => (
            <button
              key={opt.w}
              type="button"
              onClick={() => onStrokeWidthChange(opt.w)}
              className={`px-2 py-0.5 rounded border cursor-pointer transition-colors ${
                Math.abs(strokeWidth - opt.w) < 0.2
                  ? 'border-white bg-zinc-800 text-white font-bold'
                  : 'border-zinc-800 text-zinc-400 hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Large Signature Modal Pad */}
      {isExpandedModal && (
        <div className="fixed inset-0 z-[120] bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-3xl bg-[#121217] border border-zinc-700 rounded-3xl p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div>
                <h3 className="text-sm sm:text-base font-extrabold text-white font-sans uppercase">
                  {isEs ? 'Lienzo Amplio para Firma Manuscrita' : 'Large Handwritten Signature Pad'}
                </h3>
                <p className="text-[11px] text-zinc-400 font-mono">
                  {isEs
                    ? 'Dibuja cómodamente sobre la línea guía; los bordes vacíos se recortarán automáticamente.'
                    : 'Draw comfortably above the guide line; empty margins are auto-trimmed.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsExpandedModal(false)}
                className="p-1.5 bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white rounded-xl border border-zinc-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative border-2 border-zinc-600 bg-white rounded-2xl overflow-hidden shadow-inner">
              <div className="absolute inset-x-10 bottom-12 border-b border-dashed border-zinc-300 pointer-events-none" />
              <canvas
                ref={modalCanvasRef}
                width={MODAL_PAD_WIDTH}
                height={MODAL_PAD_HEIGHT}
                onPointerDown={(e) => handlePointerDown(e, modalCanvasRef.current, 2.6)}
                onPointerMove={(e) => handlePointerMove(e, modalCanvasRef.current, 2.6)}
                onPointerUp={(e) => handlePointerUp(e, modalCanvasRef.current)}
                onPointerCancel={(e) => handlePointerUp(e, modalCanvasRef.current)}
                className="w-full aspect-[2.8/1] cursor-crosshair touch-none block relative z-10"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={strokes.length === 0}
                  className="px-3 py-2 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border border-zinc-700 rounded-xl text-xs font-mono flex items-center gap-1.5 disabled:opacity-35 cursor-pointer"
                >
                  <Undo2 className="w-3.5 h-3.5" /> {isEs ? 'Deshacer trazo' : 'Undo stroke'}
                </button>
                <button
                  type="button"
                  onClick={handleClear}
                  disabled={strokes.length === 0}
                  className="px-3 py-2 bg-zinc-900 hover:bg-red-950/50 text-red-400 border border-zinc-700 rounded-xl text-xs font-mono flex items-center gap-1.5 disabled:opacity-35 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> {isEs ? 'Limpiar todo' : 'Clear all'}
                </button>
              </div>

              <button
                type="button"
                onClick={() => setIsExpandedModal(false)}
                className="px-5 py-2.5 bg-white hover:bg-zinc-200 text-black font-extrabold rounded-xl text-xs font-sans flex items-center gap-1.5 cursor-pointer shadow-lg"
              >
                <Check className="w-4 h-4" />
                <span>{isEs ? 'Aplicar Firma' : 'Use Signature'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
