'use client';
/* eslint-disable @next/next/no-img-element */

import React from 'react';
import { Move, Minus, Plus, Trash2, Sparkles } from 'lucide-react';
import { SignatureStampLayout, StampMode, VoBoStampLayout } from '@/lib/pdf-sign-layout';

interface PdfSignatureStampOverlayProps {
  layout: SignatureStampLayout;
  pageWidthPt: number;
  pageHeightPt: number;
  displayWidthPx: number;
  signatureDataUrl: string;
  stampMode: StampMode;
  scale: number;
  isSelected: boolean;
  cleanPreviewMode: boolean;
  isExtra?: boolean;
  isEs: boolean;
  onSelect: () => void;
  onDragStart: (e: React.PointerEvent<HTMLDivElement>) => void;
  onResizeStart: (e: React.PointerEvent<HTMLDivElement>) => void;
  onScaleDelta: (delta: number) => void;
  onStampModeCycle?: () => void;
  onDeleteExtra?: () => void;
}

export function PdfSignatureStampOverlay({
  layout,
  pageWidthPt,
  pageHeightPt,
  displayWidthPx,
  signatureDataUrl,
  stampMode,
  scale,
  isSelected,
  cleanPreviewMode,
  isExtra = false,
  isEs,
  onSelect,
  onDragStart,
  onResizeStart,
  onScaleDelta,
  onStampModeCycle,
  onDeleteExtra,
}: PdfSignatureStampOverlayProps) {
  const pxPerPt = displayWidthPx / Math.max(1, pageWidthPt);

  const leftPct = (layout.leftPt / pageWidthPt) * 100;
  const topPct = (layout.topPt / pageHeightPt) * 100;
  const widthPct = (layout.totalWidthPt / pageWidthPt) * 100;
  const heightPct = (layout.totalHeightPt / pageHeightPt) * 100;

  const isAuditBox = stampMode === 'audit_box';
  const showChrome = !cleanPreviewMode;
  const showToolbar = showChrome && isSelected;
  const nearTopEdge = topPct < 10;

  return (
    <div
      data-stamp-overlay="true"
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest('[data-stamp-control="true"]')) return;
        onSelect();
        onDragStart(e);
      }}
      style={{
        position: 'absolute',
        left: `${leftPct}%`,
        top: `${topPct}%`,
        width: `${widthPct}%`,
        height: `${heightPct}%`,
        zIndex: isSelected ? 30 : 20,
      }}
      className={`group select-none touch-none transition-shadow ${
        showChrome ? 'cursor-grab active:cursor-grabbing' : 'pointer-events-none'
      }`}
    >
      {/* Actual 1:1 WYSIWYG Stamp Surface */}
      <div
        className="relative w-full h-full overflow-hidden"
        style={{
          backgroundColor: isAuditBox ? 'rgba(245, 247, 252, 0.96)' : 'transparent',
          border: isAuditBox ? `${Math.max(1, 1 * pxPerPt)}px solid rgb(31, 115, 217)` : 'none',
          boxSizing: 'border-box',
        }}
      >
        {/* Audit box blue header */}
        {isAuditBox && layout.headerHeightPt > 0 && (
          <div
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              height: `${layout.headerHeightPt * pxPerPt}px`,
              backgroundColor: 'rgb(31, 115, 217)',
              paddingLeft: `${6 * pxPerPt}px`,
              paddingRight: `${6 * pxPerPt}px`,
              fontSize: `${Math.max(5, 6.2 * pxPerPt)}px`,
            }}
            className="flex items-center text-white font-bold font-sans tracking-tight whitespace-nowrap overflow-hidden"
          >
            <span className="truncate">{layout.headerText}</span>
          </div>
        )}

        {/* Signature PNG image */}
        <img
          src={signatureDataUrl}
          alt={isEs ? 'Firma en página' : 'Signature on page'}
          draggable={false}
          style={{
            position: 'absolute',
            left: `${layout.sigXInBoxPt * pxPerPt}px`,
            top: `${layout.sigYInBoxPt * pxPerPt}px`,
            width: `${layout.sigWidthPt * pxPerPt}px`,
            height: `${layout.sigHeightPt * pxPerPt}px`,
          }}
          className="object-contain pointer-events-none block"
        />

        {/* Notarial divider line */}
        {layout.hasDividerLine && (
          <div
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              top: `${layout.dividerYInBoxPt * pxPerPt}px`,
              height: `${Math.max(1, 0.85 * pxPerPt)}px`,
              backgroundColor: 'rgb(173, 184, 199)',
            }}
          />
        )}

        {/* Metadata lines */}
        {layout.lines.map((line, i) => {
          const color =
            line.colorType === 'hash'
              ? 'rgb(5, 128, 89)'
              : line.colorType === 'muted'
                ? 'rgb(92, 99, 112)'
                : 'rgb(20, 20, 31)';
          return (
            <div
              key={`${line.kind}-${i}`}
              style={{
                position: 'absolute',
                left: `${layout.padXPt * pxPerPt}px`,
                right: `${Math.max(2, layout.padXPt * pxPerPt)}px`,
                top: `${line.topFromStampPt * pxPerPt}px`,
                fontSize: `${Math.max(4, line.sizePt * pxPerPt)}px`,
                lineHeight: `${Math.max(5, line.lineHeightPt * pxPerPt)}px`,
                fontWeight: line.fontStyle === 'bold' ? 700 : 400,
                fontStyle: line.fontStyle === 'oblique' ? 'italic' : 'normal',
                color,
              }}
              className="font-sans whitespace-nowrap overflow-hidden text-ellipsis pointer-events-none"
            >
              {line.text}
            </div>
          );
        })}
      </div>

      {/* Subtle Selection Frame (hidden in Clean Preview Mode) */}
      {showChrome && (
        <div
          className={`pointer-events-none absolute -inset-[3px] rounded-md transition-all ${
            isSelected
              ? 'border-2 border-sky-500 shadow-[0_0_0_1px_rgba(255,255,255,0.85)]'
              : 'border border-dashed border-sky-400/50 opacity-0 group-hover:opacity-100'
          }`}
        />
      )}

      {/* Corner Resize Handle (Bottom-Right) */}
      {showChrome && isSelected && (
        <div
          data-stamp-control="true"
          onPointerDown={(e) => {
            e.stopPropagation();
            onResizeStart(e);
          }}
          title={isEs ? 'Arrastra para cambiar el tamaño' : 'Drag to resize'}
          className="absolute -bottom-2 -right-2 w-4 h-4 bg-white border-2 border-sky-500 rounded-sm shadow-md cursor-nwse-resize hover:scale-125 transition-transform z-40"
        />
      )}

      {/* Floating Micro-Toolbar */}
      {showToolbar && (
        <div
          data-stamp-control="true"
          onClick={(e) => e.stopPropagation()}
          className={`absolute left-1/2 -translate-x-1/2 ${
            nearTopEdge ? '-bottom-9' : '-top-9'
          } flex items-center gap-1 bg-zinc-950/95 border border-zinc-700 text-white px-2 py-1 rounded-xl shadow-2xl text-[10px] font-mono whitespace-nowrap z-50 backdrop-blur-md`}
        >
          <Move className="w-3 h-3 text-sky-400 mr-0.5 hidden sm:block" />
          <button
            type="button"
            onClick={() => onScaleDelta(-15)}
            className="p-0.5 hover:bg-zinc-800 rounded text-zinc-300 hover:text-white cursor-pointer"
            title={isEs ? 'Reducir firma' : 'Shrink signature'}
          >
            <Minus className="w-3 h-3" />
          </button>
          <span className="px-1 font-bold text-sky-300 min-w-[34px] text-center">
            {Math.round(scale)}%
          </span>
          <button
            type="button"
            onClick={() => onScaleDelta(15)}
            className="p-0.5 hover:bg-zinc-800 rounded text-zinc-300 hover:text-white cursor-pointer"
            title={isEs ? 'Agrandar firma' : 'Enlarge signature'}
          >
            <Plus className="w-3 h-3" />
          </button>

          {onStampModeCycle && (
            <>
              <div className="w-px h-3.5 bg-zinc-700 mx-0.5" />
              <button
                type="button"
                onClick={onStampModeCycle}
                className="px-1.5 py-0.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 rounded text-[9px] text-zinc-200 flex items-center gap-1 cursor-pointer"
                title={isEs ? 'Cambiar formato de estampado' : 'Switch stamp style'}
              >
                <Sparkles className="w-2.5 h-2.5 text-emerald-400" />
                <span>
                  {stampMode === 'signature_only'
                    ? isEs
                      ? 'Solo Firma'
                      : 'Sig Only'
                    : stampMode === 'notarial_line'
                      ? isEs
                        ? '+ Datos'
                        : '+ Info'
                      : isEs
                        ? 'Sello'
                        : 'Seal'}
                </span>
              </button>
            </>
          )}

          {isExtra && onDeleteExtra && (
            <>
              <div className="w-px h-3.5 bg-zinc-700 mx-0.5" />
              <button
                type="button"
                onClick={onDeleteExtra}
                className="p-0.5 hover:bg-red-500/20 text-red-400 rounded cursor-pointer"
                title={isEs ? 'Quitar esta firma adicional' : 'Remove extra signature'}
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

interface PdfVoBoPreviewOverlayProps {
  vobo: VoBoStampLayout;
  pageWidthPt: number;
  pageHeightPt: number;
  displayWidthPx: number;
}

export function PdfVoBoPreviewOverlay({
  vobo,
  pageWidthPt,
  pageHeightPt,
  displayWidthPx,
}: PdfVoBoPreviewOverlayProps) {
  const pxPerPt = displayWidthPx / Math.max(1, pageWidthPt);
  return (
    <div
      style={{
        position: 'absolute',
        left: `${(vobo.leftPt / pageWidthPt) * 100}%`,
        top: `${(vobo.topPt / pageHeightPt) * 100}%`,
        width: `${(vobo.widthPt / pageWidthPt) * 100}%`,
        height: `${(vobo.heightPt / pageHeightPt) * 100}%`,
        backgroundColor: 'rgba(250, 250, 252, 0.94)',
        border: `${Math.max(1, 0.75 * pxPerPt)}px solid rgb(191, 199, 217)`,
        padding: `${3 * pxPerPt}px ${5 * pxPerPt}px`,
      }}
      className="pointer-events-none select-none flex flex-col justify-between overflow-hidden rounded-[2px] z-10"
    >
      <span
        style={{ fontSize: `${Math.max(4.5, 5.5 * pxPerPt)}px`, color: 'rgb(31, 115, 217)' }}
        className="font-bold font-sans leading-none truncate"
      >
        {vobo.headerText}
      </span>
      <span
        style={{ fontSize: `${Math.max(5.5, 7 * pxPerPt)}px`, color: 'rgb(20, 20, 31)' }}
        className="font-bold font-sans leading-none truncate"
      >
        {vobo.initialsLabel}
      </span>
      <span
        style={{ fontSize: `${Math.max(4.5, 5.5 * pxPerPt)}px`, color: 'rgb(92, 99, 112)' }}
        className="font-sans leading-none truncate"
      >
        {vobo.dateText}
      </span>
    </div>
  );
}
