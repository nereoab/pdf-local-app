'use client';

import React, { useEffect, useState, useRef } from 'react';
import {
  destroyPdfDocument,
  loadLocalPdfjsDocument,
  renderPdfPageToDataUrl,
} from '@/lib/pdfjs-client';
import {
  LayoutGrid,
  List,
  Plus,
  ShieldCheck,
  Trash2,
  FileText,
  Lock,
  Loader2,
  Eye,
  Maximize2,
  RefreshCw,
} from 'lucide-react';

export interface OptimizarSlotItem {
  id: string;
  file: File | null;
}

export interface PdfSlotPreviewMeta {
  thumbnail: string | null;
  pageCount: number;
  isLocked: boolean;
}

const previewMetaCache = new WeakMap<File, PdfSlotPreviewMeta>();
const inFlightMetaCache = new WeakMap<File, Promise<PdfSlotPreviewMeta>>();

function formatBytes(bytes: number): string {
  if (!bytes || bytes === 0) return '0 KB';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
}

async function extractPdfSlotMeta(file: File): Promise<PdfSlotPreviewMeta> {
  const cached = previewMetaCache.get(file);
  if (cached) return cached;

  const existingPromise = inFlightMetaCache.get(file);
  if (existingPromise) return existingPromise;

  const promise = (async (): Promise<PdfSlotPreviewMeta> => {
    try {
      const buffer = await file.arrayBuffer();
      const pdf = await loadLocalPdfjsDocument(buffer);

      const pageCount = pdf.numPages || 1;
      let thumbnail: string | null = null;

      try {
        const page = await pdf.getPage(1);
        thumbnail = await renderPdfPageToDataUrl(page, {
          maxScale: 0.48,
          maxDimension: 360,
          quality: 0.82,
          timeoutMs: 6000,
        });
      } catch {
        // ignore thumbnail failure while preserving pageCount
      }

      await destroyPdfDocument(pdf);

      const result: PdfSlotPreviewMeta = { thumbnail, pageCount, isLocked: false };
      previewMetaCache.set(file, result);
      return result;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      const name = err instanceof Error ? err.name : '';
      const isLocked =
        name === 'PasswordException' || msg.includes('password') || msg.includes('encrypted');
      const result: PdfSlotPreviewMeta = { thumbnail: null, pageCount: 0, isLocked };
      previewMetaCache.set(file, result);
      return result;
    }
  })();

  inFlightMetaCache.set(file, promise);
  try {
    return await promise;
  } finally {
    inFlightMetaCache.delete(file);
  }
}

export interface OptimizarFileGridProps {
  slots: OptimizarSlotItem[];
  activeSlotIndex: number;
  onSelectSlot: (slotIndex: number) => void;
  onRemoveSlot: (slotIndex: number, e: React.MouseEvent) => void;
  onAddMoreClick: (nextEmptyIndex: number) => void;
  onDropFiles?: (files: File[]) => void;
  onClearAll?: () => void;
  onInspectSlot?: (slotIndex: number, file: File, meta?: PdfSlotPreviewMeta) => void;
  sectionLabel: string;
  tipText: string;
  isEs: boolean;
  securityBadgeText?: string;
  singleDocumentMode?: boolean;
  onReplaceFile?: () => void;
  headerRightActions?: React.ReactNode;
  renderCardBadge?: (
    slot: OptimizarSlotItem,
    index: number,
    meta?: PdfSlotPreviewMeta,
  ) => React.ReactNode;
  renderCardExtra?: (
    slot: OptimizarSlotItem,
    index: number,
    meta?: PdfSlotPreviewMeta,
  ) => React.ReactNode;
  children?: React.ReactNode;
}

export default function OptimizarFileGrid({
  slots,
  activeSlotIndex,
  onSelectSlot,
  onRemoveSlot,
  onAddMoreClick,
  onDropFiles,
  onClearAll,
  onInspectSlot,
  sectionLabel,
  tipText,
  isEs,
  securityBadgeText = '100% Local',
  singleDocumentMode = false,
  onReplaceFile,
  headerRightActions,
  renderCardBadge,
  renderCardExtra,
  children,
}: OptimizarFileGridProps) {
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [metaMap, setMetaMap] = useState<Map<File, PdfSlotPreviewMeta>>(() => new Map());
  const [isDragHoverAdd, setIsDragHoverAdd] = useState(false);
  const isMountedRef = useRef(true);
  const activeFilesRef = useRef<Set<File>>(new Set());
  const subscribedFilesRef = useRef<Set<File>>(new Set());

  const loadedEntries = slots
    .map((slot, slotIndex) => ({ slot, slotIndex }))
    .filter((entry): entry is { slot: { id: string; file: File }; slotIndex: number } =>
      Boolean(entry.slot.file),
    );
  const firstEmptyIndex = slots.findIndex((s) => s.file === null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const loadedFiles = slots.map((s) => s.file).filter((f): f is File => f !== null);
    activeFilesRef.current = new Set(loadedFiles);

    for (const file of loadedFiles) {
      if (subscribedFilesRef.current.has(file)) continue;
      subscribedFilesRef.current.add(file);

      extractPdfSlotMeta(file)
        .then((meta) => {
          if (!isMountedRef.current || !activeFilesRef.current.has(file)) return;
          setMetaMap((prev) => {
            if (prev.get(file) === meta) return prev;
            const next = new Map(prev);
            next.set(file, meta);
            return next;
          });
        })
        .finally(() => {
          subscribedFilesRef.current.delete(file);
        });
    }
  }, [slots]);

  const totalKnownPages = loadedEntries.reduce(
    (sum, entry) => sum + (metaMap.get(entry.slot.file)?.pageCount || 0),
    0,
  );

  const handleAddDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragHoverAdd(false);
    if (onDropFiles && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onDropFiles(Array.from(e.dataTransfer.files));
    }
  };

  return (
    <div className="w-full bg-gradient-to-b from-[#18181f] via-[#111116] to-[#0a0a0d] border border-zinc-700/80 hover:border-zinc-500 rounded-3xl p-5 sm:p-6 shadow-2xl flex flex-col relative overflow-hidden">
      <div className="absolute top-0 inset-x-0 h-[1px] bg-gradient-to-r from-transparent via-white/25 to-transparent pointer-events-none" />

      {/* BARRA SUPERIOR ESTILO 02 / ORGANIZAR */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3 pb-3 border-b border-zinc-800 font-mono text-xs text-zinc-400">
        <div className="flex items-center gap-2 text-zinc-200 font-bold flex-wrap">
          <LayoutGrid className="w-4 h-4 text-white flex-shrink-0" />
          <span>{sectionLabel}</span>
          <span className="bg-zinc-800 text-white text-[11px] px-2.5 py-0.5 rounded-full border border-zinc-600 font-mono shadow-sm">
            {loadedEntries.length}{' '}
            {loadedEntries.length === 1 ? (isEs ? 'Archivo' : 'File') : isEs ? 'Archivos' : 'Files'}
            {totalKnownPages > 0
              ? ` • ${totalKnownPages} ${isEs ? 'Páginas' : 'Pages'}`
              : singleDocumentMode
                ? ''
                : ` / ${slots.length}`}
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {headerRightActions}

          {/* SELECTOR DE VISTA (CUADRÍCULA / LISTA) */}
          {!singleDocumentMode && (
            <div className="flex items-center bg-zinc-900 p-1 rounded-xl border border-white/10">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                  viewMode === 'grid' ? 'bg-white/20 text-white' : 'text-zinc-400 hover:text-white'
                }`}
                title={isEs ? 'Vista en Cuadrícula' : 'Grid View'}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                  viewMode === 'list' ? 'bg-white/20 text-white' : 'text-zinc-400 hover:text-white'
                }`}
                title={isEs ? 'Vista en Lista Compacta' : 'Compact List View'}
              >
                <List className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {singleDocumentMode ? (
            <button
              type="button"
              onClick={() => (onReplaceFile ? onReplaceFile() : onAddMoreClick(0))}
              className="flex items-center gap-1.5 bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-bold px-3 py-1.5 rounded-xl border border-white/10 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 text-white" />
              <span>{isEs ? 'Cambiar PDF' : 'Change PDF'}</span>
            </button>
          ) : (
            firstEmptyIndex !== -1 && (
              <button
                type="button"
                onClick={() => onAddMoreClick(firstEmptyIndex)}
                className="flex items-center gap-1 bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-bold px-3 py-1.5 rounded-xl border border-white/10 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-white" />
                <span>{isEs ? 'Añadir más' : 'Add more'}</span>
              </button>
            )
          )}

          {onClearAll && loadedEntries.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              className="text-zinc-500 hover:text-red-400 text-[10px] font-mono transition-colors cursor-pointer flex items-center gap-1 px-2 py-1"
              title={isEs ? 'Limpiar todo' : 'Clear all'}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isEs ? 'Limpiar' : 'Clear'}</span>
            </button>
          )}
        </div>
      </div>

      {/* BARRA INFORMATIVA */}
      <div className="mb-4 px-3 py-1.5 bg-zinc-900/60 border border-white/5 rounded-xl flex items-center justify-between gap-2 text-[11px] font-mono text-zinc-400">
        <span className="truncate">{tipText}</span>
        <div className="hidden sm:flex items-center gap-1.5 text-emerald-400 text-[10px] flex-shrink-0">
          <ShieldCheck className="w-3 h-3" />
          <span>{securityBadgeText}</span>
        </div>
      </div>

      {/* CONTENEDOR DE ARCHIVOS */}
      {!singleDocumentMode && viewMode === 'grid' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
          {loadedEntries.map(({ slot, slotIndex }, visualIdx) => {
            const meta = metaMap.get(slot.file);
            const isActive = slotIndex === activeSlotIndex;

            return (
              <div
                key={slot.id}
                onClick={() => onSelectSlot(slotIndex)}
                className={`relative group bg-zinc-950 border rounded-2xl p-3.5 flex flex-col justify-between transition-all shadow-xl font-mono cursor-pointer ${
                  isActive
                    ? 'border-white ring-1 ring-white/40'
                    : 'border-white/10 hover:border-white/30'
                }`}
              >
                {/* HEADER DE TARJETA (#1 + ACCIONES) */}
                <div className="flex items-center justify-between gap-1.5 mb-2.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="bg-zinc-800 text-white font-mono font-bold text-xs px-2.5 py-0.5 rounded-lg border border-zinc-600 shadow-sm flex-shrink-0">
                      #{visualIdx + 1}
                    </span>
                    {isActive && (
                      <span className="text-[9px] px-1.5 py-0.5 bg-white/15 text-white rounded border border-white/30 font-bold truncate">
                        {isEs ? 'Activo' : 'Active'}
                      </span>
                    )}
                    {renderCardBadge && renderCardBadge(slot, slotIndex, meta)}
                  </div>

                  <div className="flex items-center gap-1 flex-shrink-0">
                    {onInspectSlot && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectSlot(slotIndex);
                          onInspectSlot(slotIndex, slot.file, meta);
                        }}
                        className="p-1 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white rounded-lg border border-white/10 transition-colors cursor-pointer"
                        title={isEs ? 'Vista previa / detalle' : 'Preview / inspect'}
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={(e) => onRemoveSlot(slotIndex, e)}
                      className="p-1 bg-zinc-900 hover:bg-red-500/20 text-zinc-400 hover:text-red-400 rounded-lg border border-white/10 hover:border-red-500/30 transition-colors cursor-pointer"
                      title={isEs ? 'Quitar archivo' : 'Remove file'}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* MINIATURA DE PORTADA DEL PDF */}
                <div className="w-full h-44 bg-[#0d0d12] border border-zinc-800/90 rounded-xl overflow-hidden flex items-center justify-center relative mb-3">
                  {!meta ? (
                    <div className="flex flex-col items-center gap-1.5 text-zinc-500 text-[10px]">
                      <Loader2 className="w-5 h-5 animate-spin text-zinc-300" />
                      <span>{isEs ? 'Cargando...' : 'Loading...'}</span>
                    </div>
                  ) : meta.thumbnail ? (
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={meta.thumbnail}
                        alt={slot.file.name}
                        className="w-full h-full object-contain bg-white select-none"
                      />
                      {onInspectSlot && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectSlot(slotIndex);
                            onInspectSlot(slotIndex, slot.file, meta);
                          }}
                          className="absolute bottom-2 right-2 p-1.5 bg-black/75 hover:bg-black text-white rounded-lg opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer shadow-md"
                          title={isEs ? 'Ampliar vista previa' : 'Expand preview'}
                        >
                          <Maximize2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </>
                  ) : meta.isLocked ? (
                    <div className="flex flex-col items-center gap-2 text-center p-3">
                      <Lock className="w-7 h-7 text-amber-400" />
                      <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-500/30 text-amber-300 text-[9px] font-bold uppercase">
                        {isEs ? 'Protegido' : 'Locked'}
                      </span>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-1.5 text-zinc-500">
                      <FileText className="w-7 h-7 text-zinc-400" />
                      <span className="text-[10px]">PDF</span>
                    </div>
                  )}
                </div>

                {/* PIE DE TARJETA: NOMBRE + PESO + PÁGINAS */}
                <div className="space-y-1.5">
                  <p
                    className="text-xs font-bold text-white truncate font-sans"
                    title={slot.file.name}
                  >
                    {slot.file.name}
                  </p>
                  <div className="flex items-center justify-between text-[10px] text-zinc-400">
                    <span>{formatBytes(slot.file.size)}</span>
                    <span>
                      {meta && meta.pageCount > 0
                        ? `${meta.pageCount} ${meta.pageCount === 1 ? (isEs ? 'página' : 'page') : isEs ? 'páginas' : 'pages'}`
                        : 'PDF'}
                    </span>
                  </div>
                  {renderCardExtra && renderCardExtra(slot, slotIndex, meta)}
                </div>
              </div>
            );
          })}

          {/* TARJETA PUNTEADA "+ AÑADIR SIGUIENTE PDF" (SOLO MODO MULTI-ARCHIVO) */}
          {!singleDocumentMode && firstEmptyIndex !== -1 && (
            <div
              onClick={() => onAddMoreClick(firstEmptyIndex)}
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsDragHoverAdd(true);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsDragHoverAdd(false);
              }}
              onDrop={handleAddDrop}
              className={`min-h-[260px] rounded-2xl border-2 border-dashed p-4 flex flex-col items-center justify-center text-center gap-2.5 cursor-pointer transition-all font-mono ${
                isDragHoverAdd
                  ? 'border-white bg-zinc-800/70 scale-[1.01]'
                  : 'border-zinc-700/80 hover:border-white/50 bg-[#0d0d12]/70 hover:bg-zinc-900/60'
              }`}
            >
              <div className="w-11 h-11 rounded-full bg-zinc-900 border border-zinc-700 flex items-center justify-center text-white shadow-md">
                <Plus className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs font-bold text-white font-sans">
                  {isEs ? 'Añadir siguiente PDF' : 'Add next PDF'}
                </p>
                <p className="text-[10px] text-zinc-500 mt-0.5">
                  {isEs ? 'Clic o arrastra aquí' : 'Click or drop here'}
                </p>
              </div>
              <span className="px-2.5 py-1 bg-zinc-900 border border-zinc-800 rounded-lg text-[10px] text-zinc-400">
                + PDF
              </span>
            </div>
          )}
        </div>
      ) : (
        /* MODO LISTA COMPACTA */
        <div className="space-y-2">
          {loadedEntries.map(({ slot, slotIndex }, visualIdx) => {
            const meta = metaMap.get(slot.file);
            const isActive = slotIndex === activeSlotIndex;

            return (
              <div
                key={slot.id}
                onClick={() => onSelectSlot(slotIndex)}
                className={`flex items-center justify-between gap-3 p-3 rounded-2xl border transition-all cursor-pointer font-mono ${
                  isActive
                    ? 'bg-zinc-800/80 border-white'
                    : 'bg-zinc-950 border-zinc-800 hover:border-zinc-600'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="bg-zinc-800 text-white text-xs font-bold px-2 py-0.5 rounded-lg border border-zinc-600 flex-shrink-0">
                    #{visualIdx + 1}
                  </span>
                  <div className="w-9 h-11 rounded-lg bg-zinc-900 border border-zinc-800 overflow-hidden flex items-center justify-center flex-shrink-0">
                    {meta?.thumbnail ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={meta.thumbnail}
                        alt={slot.file.name}
                        className="w-full h-full object-contain bg-white"
                      />
                    ) : meta?.isLocked ? (
                      <Lock className="w-4 h-4 text-amber-400" />
                    ) : (
                      <FileText className="w-4 h-4 text-zinc-400" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-xs font-bold text-white truncate font-sans">
                        {slot.file.name}
                      </p>
                      {isActive && (
                        <span className="text-[9px] px-1.5 py-0.5 bg-white/15 text-white rounded border border-white/30 font-bold">
                          {isEs ? 'Activo' : 'Active'}
                        </span>
                      )}
                      {renderCardBadge && renderCardBadge(slot, slotIndex, meta)}
                    </div>
                    <p className="text-[10px] text-zinc-400">
                      {formatBytes(slot.file.size)}
                      {meta && meta.pageCount > 0
                        ? ` • ${meta.pageCount} ${meta.pageCount === 1 ? (isEs ? 'página' : 'page') : isEs ? 'páginas' : 'pages'}`
                        : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 flex-shrink-0">
                  {onInspectSlot && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectSlot(slotIndex);
                        onInspectSlot(slotIndex, slot.file, meta);
                      }}
                      className="px-2.5 py-1.5 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 rounded-lg border border-zinc-700 text-[10px] cursor-pointer flex items-center gap-1"
                    >
                      <Eye className="w-3 h-3" />
                      <span>{isEs ? 'Ver' : 'View'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={(e) => onRemoveSlot(slotIndex, e)}
                    className="p-1.5 bg-zinc-900 hover:bg-red-500/20 text-zinc-400 hover:text-red-400 rounded-lg border border-zinc-800 hover:border-red-500/30 transition-colors cursor-pointer"
                    title={isEs ? 'Quitar archivo' : 'Remove file'}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}

          {!singleDocumentMode && firstEmptyIndex !== -1 && (
            <button
              type="button"
              onClick={() => onAddMoreClick(firstEmptyIndex)}
              className="w-full py-2.5 border border-dashed border-zinc-700 hover:border-white/50 rounded-xl text-xs font-mono text-zinc-400 hover:text-white transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isEs ? 'Añadir siguiente PDF' : 'Add next PDF'}</span>
            </button>
          )}
        </div>
      )}

      {/* CONTENIDO ADICIONAL BAJO EL GRID (ANATOMÍA / LIENZO DE CENSURA / DIAGNÓSTICO) */}
      {children && <div className="mt-5 pt-5 border-t border-zinc-800/80">{children}</div>}
    </div>
  );
}
