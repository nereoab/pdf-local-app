'use client';

import Link from 'next/link';
import { useState, useRef, useEffect } from 'react';
import {
  ArrowLeft,
  Sliders,
  Loader2,
  X,
  Zap,
  FileText,
  Target,
  Archive,
  FileCheck2,
  Image as ImageIcon,
  Trash2,
  Plus,
  Sparkles,
  Download,
  Activity,
  Layers,
  Split,
  ShieldCheck,
  Eye,
} from 'lucide-react';
import { toast } from 'sonner';
import { useLanguage } from '../context/LanguageContext';
import { useFileStore } from '../store/useFileStore';
import { useUIStore } from '../store/useUIStore';
import { motion, AnimatePresence } from 'framer-motion';
import FoliarSuccessView from './FoliarSuccessView';
import OptimizarFileGrid from './OptimizarFileGrid';
import JSZip from 'jszip';
import { trackToolEvent, trackFileLoaded } from '@/lib/analytics';
import {
  destroyPdfDocument,
  loadLocalPdfjsDocument,
  renderPdfPageToDataUrl,
} from '@/lib/pdfjs-client';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type {
  CompressionLevel,
  OutputColorMode,
  DpiMode,
  PageScope,
  EnterpriseCompressionOptions,
  DocumentAnatomy,
  CompressionResult,
  CompressionProgress,
  CompressionAnalysisResult,
  CompressionError,
} from '@/workers/pdf-compress.worker';

export type { CompressionLevel, OutputColorMode, DpiMode, PageScope };

export interface CompressionResultItem {
  fileName: string;
  originalSize: number;
  compressedSize: number;
  reductionPercent: number;
  wasPdfA: boolean;
  pdfAStatus: 'preserved' | 'broken' | 'not-applicable';
  downloadUrl: string;
  rawBlob?: Blob;
  anatomy?: DocumentAnatomy;
  pagesProcessed?: number;
  pagesPreservedVector?: number;
  pagesRasterized?: number;
}

export interface CompletedCompressionResult {
  downloadUrl: string;
  filename: string;
  fileSize: string;
  rawBlob?: Blob;
  totalOriginalSize: number;
  totalCompressedSize: number;
  overallReduction: number;
  items: CompressionResultItem[];
  engineUsed?: 'local' | 'gemini';
  totalPageCount?: number;
  vectorsPreserved?: boolean;
  compressionLevelUsed?: CompressionLevel;
}

const anatomyCache = new WeakMap<File, DocumentAnatomy>();
const previewPageCache = new WeakMap<File, Map<number, string>>();
const previewTotalPagesCache = new WeakMap<File, number>();

export default function PdfCompressor() {
  const { lang } = useLanguage();
  const isEs = lang === 'es';
  const isEsRef = useRef(isEs);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const addMoreInputRef = useRef<HTMLInputElement>(null);
  const topHeaderRef = useRef<HTMLDivElement>(null);
  const successContainerRef = useRef<HTMLDivElement>(null);
  const controlPanelRef = useRef<HTMLDivElement>(null);
  const workerRef = useRef<Worker | null>(null);
  const analysisWorkerRef = useRef<Worker | null>(null);
  const previewDocRef = useRef<{ file: File; pdf: PDFDocumentProxy } | null>(null);

  const { globalFile } = useFileStore();
  const setHeaderHidden = useUIStore((s) => s.setHeaderHidden);

  // === SISTEMA DE CAJAS (HASTA 3 SLOTS DE TRABAJO) ===
  interface SlotItem {
    id: string;
    file: File | null;
  }

  const [slots, setSlots] = useState<SlotItem[]>([
    { id: 'slot-1', file: globalFile || null },
    { id: 'slot-2', file: null },
    { id: 'slot-3', file: null },
  ]);
  const [activeSlotIndex, setActiveSlotIndex] = useState<number>(0);

  const slot1InputRef = useRef<HTMLInputElement>(null);
  const slot2InputRef = useRef<HTMLInputElement>(null);
  const slot3InputRef = useRef<HTMLInputElement>(null);

  const getSlotInputRef = (index: number) => {
    if (index === 0) return slot1InputRef;
    if (index === 1) return slot2InputRef;
    return slot3InputRef;
  };

  const files = slots.map((s) => s.file).filter(Boolean) as File[];
  const activeFile = slots[activeSlotIndex]?.file || files[0] || null;

  const [isDragging, setIsDragging] = useState<boolean>(false);

  // === ESTADO DE ÉXITO DE COMPRESIÓN ===
  const [completedResult, setCompletedResult] = useState<CompletedCompressionResult | null>(null);
  const [isCreatingZip, setIsCreatingZip] = useState<boolean>(false);

  // === CONFIGURACIÓN EMPRESARIAL DE COMPRESIÓN ===
  const [compressionLevel, setCompressionLevel] = useState<CompressionLevel>('medium');
  const [targetPreset, setTargetPreset] = useState<string | null>('web');
  const [targetSizeMB, setTargetSizeMB] = useState<number | undefined>(undefined);
  const [customTargetInput, setCustomTargetInput] = useState<string>('2.0');
  const [showCustomTarget, setShowCustomTarget] = useState<boolean>(false);

  const [outputColorMode, setOutputColorMode] = useState<OutputColorMode>('original');
  const [dpiMode, setDpiMode] = useState<DpiMode>('auto');
  const [pageScope, setPageScope] = useState<PageScope>('todas');
  const [pageRange, setPageRange] = useState('');
  const [stripMetadata, setStripMetadata] = useState(true);
  const [customSuffix] = useState('_Comprimido');
  const [preserveTextVectors, setPreserveTextVectors] = useState(true);
  const [preservePdfA] = useState(true);
  const [detectPdfA] = useState(true);

  // === MOTOR DUAL: LOCAL WORKER VS GEMINI 4 ARGON ENTERPRISE ===
  const [engineMode, setEngineMode] = useState<'local' | 'gemini'>('local');

  // === ANATOMÍA Y DIAGNÓSTICO EN VIVO (BLOAT ANALYZER) ===
  const [fileAnatomy, setFileAnatomy] = useState<DocumentAnatomy | null>(null);
  const [isAnalyzingAnatomy, setIsAnalyzingAnatomy] = useState<boolean>(false);

  // === ESTADO DE PROCESAMIENTO ASÍNCRONO (WORKER) ===
  const [isProcessing, setIsProcessing] = useState(false);
  const [progressPercent, setProgressPercent] = useState(0);
  const [progressMsg, setProgressMsg] = useState('');
  const [currentFileIndex, setCurrentFileIndex] = useState(0);
  const [totalFilesCount, setTotalFilesCount] = useState(0);

  // === VISTA PREVIA Y COMPARADOR VISUAL ANTES / DESPUÉS ===
  const [previewPageNum, setPreviewPageNum] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [thumbnails, setThumbnails] = useState<{ pageNum: number; dataUrl: string }[]>([]);
  const [isLoadingThumbnails, setIsLoadingThumbnails] = useState<boolean>(false);

  // Modo de inspección visual: 'normal' vs 'split' (slider antes/después)
  const [viewMode, setViewMode] = useState<'normal' | 'split'>('normal');
  const [splitPosition, setSplitPosition] = useState<number>(50);
  const [showPreviewModal, setShowPreviewModal] = useState<boolean>(false);

  // Control de cabecera fija
  useEffect(() => {
    if (completedResult) {
      setHeaderHidden(true);
      window.scrollTo(0, 0);
    } else {
      setHeaderHidden(false);
    }
  }, [completedResult, setHeaderHidden]);

  useEffect(() => {
    isEsRef.current = isEs;
  }, [isEs]);

  useEffect(() => {
    return () => {
      setHeaderHidden(false);
      workerRef.current?.terminate();
      analysisWorkerRef.current?.terminate();
      if (previewDocRef.current) {
        const oldPdf = previewDocRef.current.pdf;
        previewDocRef.current = null;
        void destroyPdfDocument(oldPdf);
      }
    };
  }, [setHeaderHidden]);

  // Cargar archivo global al montar si existe
  useEffect(() => {
    if (globalFile) {
      const timer = setTimeout(() => {
        setSlots((prev) => {
          if (!prev.some((s) => s.file !== null)) {
            return [
              { id: 'slot-1', file: globalFile },
              { id: 'slot-2', file: null },
              { id: 'slot-3', file: null },
            ];
          }
          return prev;
        });
        setActiveSlotIndex(0);
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [globalFile]);

  // ─── ANÁLISIS ANATÓMICO RÁPIDO VÍA WORKER CUANDO CAMBIA EL ARCHIVO ACTIVO ───
  useEffect(() => {
    let isCancelled = false;
    analysisWorkerRef.current?.terminate();
    analysisWorkerRef.current = null;

    if (!activeFile) {
      const resetTimer = setTimeout(() => {
        if (!isCancelled) {
          setFileAnatomy(null);
          setIsAnalyzingAnatomy(false);
          setThumbnails([]);
          setTotalPages(1);
          setPreviewPageNum(1);
        }
      }, 0);
      return () => {
        isCancelled = true;
        clearTimeout(resetTimer);
      };
    }

    const cachedAnatomy = anatomyCache.get(activeFile);
    if (cachedAnatomy) {
      const cacheTimer = setTimeout(() => {
        if (!isCancelled) {
          setFileAnatomy(cachedAnatomy);
          setIsAnalyzingAnatomy(false);
          setThumbnails([]);
          setTotalPages(previewTotalPagesCache.get(activeFile) || 1);
          setPreviewPageNum(1);
        }
      }, 0);
      return () => {
        isCancelled = true;
        clearTimeout(cacheTimer);
      };
    }

    const analyzeActiveFile = async () => {
      setFileAnatomy(null);
      setIsAnalyzingAnatomy(true);
      setThumbnails([]);
      setTotalPages(previewTotalPagesCache.get(activeFile) || 1);
      setPreviewPageNum(1);

      try {
        const buffer = await activeFile.arrayBuffer();
        if (isCancelled) return;

        const worker = new Worker(new URL('../workers/pdf-compress.worker.ts', import.meta.url), {
          type: 'module',
        });
        analysisWorkerRef.current = worker;

        worker.onmessage = (e: MessageEvent) => {
          if (isCancelled) {
            worker.terminate();
            return;
          }
          const msg = e.data as CompressionAnalysisResult | CompressionError;
          if (msg.type === 'analysis') {
            anatomyCache.set(activeFile, msg.anatomy);
            setFileAnatomy(msg.anatomy);
            if (msg.anatomy.isEncrypted) {
              setEngineMode('gemini');
              toast.info(
                isEsRef.current
                  ? '🔒 Documento con restricciones de permisos detectado. Activado automáticamente Gemini 4 Argon Enterprise para purgar el cifrado y garantizar 100% de compatibilidad con Adobe Acrobat.'
                  : '🔒 Encrypted/permissions PDF detected. Automatically switched to Gemini 4 Argon Enterprise to purge security wrapper for full Adobe Acrobat compatibility.',
              );
            }
          }
          setIsAnalyzingAnatomy(false);
          worker.terminate();
          if (analysisWorkerRef.current === worker) {
            analysisWorkerRef.current = null;
          }
        };

        worker.onerror = () => {
          if (!isCancelled) setIsAnalyzingAnatomy(false);
          worker.terminate();
          if (analysisWorkerRef.current === worker) {
            analysisWorkerRef.current = null;
          }
        };

        // Transferable ArrayBuffer
        worker.postMessage({ action: 'ANALYZE', fileBuffer: buffer, fileName: activeFile.name }, [
          buffer,
        ]);
      } catch {
        if (!isCancelled) setIsAnalyzingAnatomy(false);
      }
    };

    const analysisTimer = setTimeout(() => {
      if (!isCancelled) {
        analyzeActiveFile();
      }
    }, 0);

    return () => {
      isCancelled = true;
      clearTimeout(analysisTimer);
      analysisWorkerRef.current?.terminate();
      analysisWorkerRef.current = null;
    };
  }, [activeFile]);

  // Generar miniaturas bajo demanda cuando el modal de vista previa está abierto
  useEffect(() => {
    let isCancelled = false;

    if (
      previewDocRef.current &&
      (!activeFile || !showPreviewModal || previewDocRef.current.file !== activeFile)
    ) {
      const oldPdf = previewDocRef.current.pdf;
      previewDocRef.current = null;
      void destroyPdfDocument(oldPdf);
    }

    if (!activeFile || !showPreviewModal) {
      return () => {
        isCancelled = true;
      };
    }

    const cachedDataUrl = previewPageCache.get(activeFile)?.get(previewPageNum);
    const cachedTotal = previewTotalPagesCache.get(activeFile);
    if (cachedDataUrl && cachedTotal) {
      const cacheTimer = setTimeout(() => {
        if (!isCancelled) {
          setTotalPages(cachedTotal);
          setThumbnails([{ pageNum: previewPageNum, dataUrl: cachedDataUrl }]);
          setIsLoadingThumbnails(false);
        }
      }, 0);
      return () => {
        isCancelled = true;
        clearTimeout(cacheTimer);
      };
    }

    const generatePreview = async () => {
      setIsLoadingThumbnails(true);
      try {
        let pdf = previewDocRef.current?.file === activeFile ? previewDocRef.current.pdf : null;

        if (!pdf) {
          const arrayBuffer = await activeFile.arrayBuffer();
          if (isCancelled) return;

          pdf = await loadLocalPdfjsDocument(arrayBuffer);

          if (isCancelled) {
            await destroyPdfDocument(pdf);
            return;
          }

          previewDocRef.current = { file: activeFile, pdf };
        }

        const numPages = pdf.numPages || 1;
        previewTotalPagesCache.set(activeFile, numPages);
        setTotalPages(numPages);

        const targetPage = Math.min(previewPageNum, numPages);
        if (targetPage !== previewPageNum) {
          setPreviewPageNum(targetPage);
        }

        const cachedTarget = previewPageCache.get(activeFile)?.get(targetPage);
        if (cachedTarget) {
          if (!isCancelled) {
            setThumbnails([{ pageNum: targetPage, dataUrl: cachedTarget }]);
          }
          return;
        }

        const page = await pdf.getPage(targetPage);
        const dataUrl = await renderPdfPageToDataUrl(page, {
          maxScale: 1.2,
          maxDimension: 1200,
          quality: 0.85,
          timeoutMs: 10000,
        });

        if (dataUrl) {
          let filePages = previewPageCache.get(activeFile);
          if (!filePages) {
            filePages = new Map<number, string>();
            previewPageCache.set(activeFile, filePages);
          }
          filePages.set(targetPage, dataUrl);

          if (!isCancelled) {
            setThumbnails([{ pageNum: targetPage, dataUrl }]);
          }
        }
      } catch (err) {
        console.warn('Error generando preview:', err);
      } finally {
        if (!isCancelled) setIsLoadingThumbnails(false);
      }
    };

    const previewTimer = setTimeout(() => {
      if (!isCancelled) {
        generatePreview();
      }
    }, 0);

    return () => {
      isCancelled = true;
      clearTimeout(previewTimer);
    };
  }, [showPreviewModal, activeFile, previewPageNum]);

  // Manejo de Drop y Carga de Archivos
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      loadNewFiles(Array.from(e.dataTransfer.files));
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      loadNewFiles(Array.from(e.target.files));
    }
    e.target.value = '';
  };

  const handleSlotFileChange = (index: number, e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const file = e.target.files[0];
      if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        setSlots((prev) => {
          const next = [...prev];
          next[index] = { ...next[index], file };
          return next;
        });
        setActiveSlotIndex(index);
        setCompletedResult(null);
        trackFileLoaded(file, 'comprimir');
        toast.success(
          isEs ? `Archivo asignado a la Caja ${index + 1}` : `File assigned to Box ${index + 1}`,
        );
      } else {
        toast.error(isEs ? 'Solo se admiten documentos PDF' : 'Only PDF documents are supported');
      }
    }
    e.target.value = '';
  };

  const loadNewFiles = (newFiles: File[]) => {
    const validPdfs = newFiles.filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'),
    );
    if (validPdfs.length === 0) {
      toast.error(isEs ? 'Solo se admiten documentos PDF' : 'Only PDF documents are supported');
      return;
    }

    setSlots((prev) => {
      const next = [...prev];
      let pIdx = 0;
      for (let s = 0; s < 3 && pIdx < validPdfs.length; s++) {
        if (!next[s].file) {
          next[s] = { ...next[s], file: validPdfs[pIdx] };
          pIdx++;
        }
      }
      if (pIdx < validPdfs.length) {
        next[0] = { ...next[0], file: validPdfs[0] };
      }
      return next;
    });

    setActiveSlotIndex(0);
    setCompletedResult(null);
    trackFileLoaded(validPdfs, 'comprimir');
    toast.success(
      isEs
        ? `${validPdfs.length} archivo(s) PDF cargado(s)`
        : `${validPdfs.length} PDF file(s) loaded`,
    );
  };

  const handleRemoveSlot = (index: number, e: React.MouseEvent) => {
    e.stopPropagation();
    setSlots((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], file: null };
      return next;
    });
    setCompletedResult(null);
  };

  const handleRemoveAllFiles = () => {
    setSlots([
      { id: 'slot-1', file: null },
      { id: 'slot-2', file: null },
      { id: 'slot-3', file: null },
    ]);
    setActiveSlotIndex(0);
    setCompletedResult(null);
    setFileAnatomy(null);
  };

  // Presets de tamaño objetivo rápido (Enterprise 1-Clic)
  const handleApplyPreset = (preset: 'email' | 'judicial' | 'web_light' | 'print' | 'custom') => {
    if (isProcessing) return;
    setTargetPreset(preset);

    if (preset === 'email') {
      setShowCustomTarget(false);
      setCompressionLevel('target');
      setTargetSizeMB(2.0);
      setDpiMode('96');
      setStripMetadata(true);
      setPreserveTextVectors(true);
      toast.success(
        isEs
          ? '📧 Preset para Correo aplicado: Objetivo < 2 MB, 96 DPI y limpieza de metadatos.'
          : '📧 Email Preset applied: Target < 2 MB, 96 DPI & metadata cleanup.',
      );
    } else if (preset === 'judicial') {
      setShowCustomTarget(false);
      setCompressionLevel('target');
      setTargetSizeMB(5.0);
      setDpiMode('150');
      setStripMetadata(false);
      setPreserveTextVectors(true);
      toast.success(
        isEs
          ? '🏛️ Preset Judicial / Mesa de Partes aplicado: Límite < 5 MB con fidelidad documental.'
          : '🏛️ Judicial Preset applied: Under 5 MB target with full legal fidelity.',
      );
    } else if (preset === 'web_light') {
      setShowCustomTarget(false);
      setCompressionLevel('target');
      setTargetSizeMB(1.0);
      setDpiMode('72');
      setStripMetadata(true);
      setPreserveTextVectors(true);
      toast.success(
        isEs
          ? '⚡ Preset Web Ligero aplicado: Reducción máxima < 1 MB para WhatsApp y móvil.'
          : '⚡ Web Light Preset applied: Max reduction < 1 MB for mobile & WhatsApp.',
      );
    } else if (preset === 'print') {
      setShowCustomTarget(false);
      setCompressionLevel('low');
      setTargetSizeMB(undefined);
      setDpiMode('150');
      setStripMetadata(false);
      setPreserveTextVectors(true);
      toast.success(
        isEs
          ? '📐 Preset Impresión / CAD: Máxima resolución (150 DPI) y fidelidad vectorial intacta.'
          : '📐 Print / CAD Preset: Maximum resolution (150 DPI) and full vector fidelity.',
      );
    } else if (preset === 'custom') {
      setShowCustomTarget(true);
      setCompressionLevel('target');
      const mb = parseFloat(customTargetInput) || 2.0;
      setTargetSizeMB(mb);
    }
  };

  const handleCustomMbChange = (val: string) => {
    setCustomTargetInput(val);
    const parsed = parseFloat(val);
    if (!isNaN(parsed) && parsed > 0) {
      setTargetSizeMB(parsed);
    }
  };

  const handleLevelSelect = (lvl: CompressionLevel) => {
    setCompressionLevel(lvl);
    setTargetPreset(null);
    setShowCustomTarget(false);
    setTargetSizeMB(undefined);
  };

  // ─── EJECUCIÓN DE COMPRESIÓN (LOCAL WORKER O GEMINI 4 ARGON ENTERPRISE) ───
  const executeCompress = async (overrideLevel?: CompressionLevel) => {
    if (files.length === 0 || isProcessing) return;

    const activeLevel = overrideLevel ?? compressionLevel;
    const activeDpi: DpiMode = overrideLevel === 'high' ? '72' : dpiMode;
    const activeTargetMB = activeLevel === 'target' ? targetSizeMB : undefined;

    setIsProcessing(true);
    setProgressPercent(5);
    setProgressMsg(
      isEs
        ? engineMode === 'gemini'
          ? 'Conectando con Gemini 4 Argon Enterprise...'
          : 'Inicializando motor de compresión asíncrono...'
        : engineMode === 'gemini'
          ? 'Connecting to Gemini 4 Argon Enterprise...'
          : 'Initializing async compression engine...',
    );
    setCompletedResult(null);
    setTotalFilesCount(files.length);

    const effectiveEngineMode = fileAnatomy?.isEncrypted ? 'gemini' : engineMode;

    // MODO A: GEMINI 4 ARGON ENTERPRISE (CLOUD + AUDITORÍA Y CERTIFICACIÓN)
    if (effectiveEngineMode === 'gemini') {
      try {
        const collectedResults: CompressionResultItem[] = [];

        for (let i = 0; i < files.length; i++) {
          const currentFile = files[i];
          setCurrentFileIndex(i + 1);
          setProgressPercent(Math.round((i / files.length) * 100) + 10);
          setProgressMsg(
            isEs
              ? `Optimizando ${currentFile.name} con Gemini 4 Argon Enterprise...`
              : `Optimizing ${currentFile.name} with Gemini 4 Argon Enterprise...`,
          );

          const formData = new FormData();
          formData.append('file', currentFile);
          formData.append('action', 'compress');
          formData.append('format', 'binary');
          formData.append(
            'options',
            JSON.stringify({
              level: activeLevel,
              targetSizeMB: activeTargetMB,
              dpiMode: activeDpi,
              outputColorMode,
              stripMetadata,
              preserveVectors: preserveTextVectors,
              preservePdfA,
            }),
          );

          const res = await fetch('/api/compress', {
            method: 'POST',
            body: formData,
          });

          if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            throw new Error(errData.error || `Error al procesar ${currentFile.name}`);
          }

          // Cero saturación de RAM: Ingesta directa en Blob sin conversiones Base64 intermedias
          const blob = await res.blob();
          const url = URL.createObjectURL(blob);
          const origSize = Number(res.headers.get('X-Original-Size')) || currentFile.size;
          const compSize = Number(res.headers.get('X-Compressed-Size')) || blob.size;
          const redPct =
            Number(res.headers.get('X-Reduction-Percent')) ||
            Math.max(0, Math.round(((origSize - compSize) / origSize) * 100));

          collectedResults.push({
            fileName: currentFile.name,
            originalSize: origSize,
            compressedSize: compSize,
            reductionPercent: redPct,
            wasPdfA: false,
            pdfAStatus: 'not-applicable',
            downloadUrl: url,
            rawBlob: blob,
          });

          setProgressPercent(Math.round(((i + 1) / files.length) * 100));
        }

        const totalOriginal = collectedResults.reduce((acc, r) => acc + r.originalSize, 0);
        const totalCompressed = collectedResults.reduce((acc, r) => acc + r.compressedSize, 0);
        const overallReduction =
          totalOriginal > 0
            ? Math.round(((totalOriginal - totalCompressed) / totalOriginal) * 100)
            : 0;

        const firstItem = collectedResults[0];
        const originalName = firstItem ? firstItem.fileName.replace(/\.[^/.]+$/, '') : 'Documento';
        const outName = `${originalName}${customSuffix}.pdf`;

        setCompletedResult({
          downloadUrl: firstItem ? firstItem.downloadUrl : '',
          filename: outName,
          fileSize: firstItem ? formatFileSize(firstItem.compressedSize) : '',
          rawBlob: firstItem ? firstItem.rawBlob : undefined,
          totalOriginalSize: totalOriginal,
          totalCompressedSize: totalCompressed,
          overallReduction,
          items: [...collectedResults],
          engineUsed: 'gemini',
          totalPageCount: files.length === 1 ? fileAnatomy?.pageCount : undefined,
          vectorsPreserved: preserveTextVectors,
          compressionLevelUsed: activeLevel,
        });

        trackToolEvent('comprimir', 'tool_completed', {
          overall_reduction: overallReduction,
          file_count: collectedResults.length,
          preset: targetPreset || 'custom',
          engine: 'gemini-4-argon',
          total_original_bytes: totalOriginal,
          total_compressed_bytes: totalCompressed,
        });

        setIsProcessing(false);
        toast.success(
          isEs
            ? `¡${collectedResults.length} PDF(s) optimizado(s) con Gemini 4 Argon! Reducción: ${overallReduction}%`
            : `${collectedResults.length} PDF(s) optimized with Gemini 4 Argon! Reduction: ${overallReduction}%`,
        );
        return;
      } catch (err: any) {
        console.error('Error in Gemini enterprise compression:', err);
        toast.error(
          err.message ||
            (isEs
              ? 'Error en la compresión con Gemini 4 Argon'
              : 'Error in Gemini 4 Argon compression'),
        );
        setIsProcessing(false);
        return;
      }
    }

    // MODO B: LOCAL WEB WORKER (ZERO-COPY)
    try {
      // 1. Instanciar Web Worker
      const worker = new Worker(new URL('../workers/pdf-compress.worker.ts', import.meta.url), {
        type: 'module',
      });
      workerRef.current = worker;

      // 2. Preparar buffers transferibles
      const filePayloads: Array<{ name: string; buffer: ArrayBuffer }> = [];
      const transferableBuffers: ArrayBuffer[] = [];

      for (let i = 0; i < files.length; i++) {
        const buf = await files[i].arrayBuffer();
        filePayloads.push({ name: files[i].name, buffer: buf });
        transferableBuffers.push(buf);
      }

      const options: EnterpriseCompressionOptions = {
        level: activeLevel,
        targetSizeMB: activeTargetMB,
        mode: preserveTextVectors ? 'smart' : 'rasterize_all',
        outputColorMode,
        dpiMode: activeDpi,
        pageScope,
        pageRange,
        stripMetadata,
        preserveTextVectors,
        preservePdfA,
        detectPdfA,
        customSuffix,
      };

      const collectedResults: CompressionResultItem[] = [];

      // 3. Manejo de mensajes del Worker
      worker.onmessage = (event: MessageEvent) => {
        const msg = event.data as
          CompressionProgress | CompressionResult | CompressionAnalysisResult | CompressionError;

        if (msg.type === 'progress') {
          setProgressPercent(msg.percent);
          setProgressMsg(msg.message);
          setCurrentFileIndex(msg.currentFile);
        } else if (msg.type === 'analysis') {
          setFileAnatomy(msg.anatomy);
        } else if (msg.type === 'result') {
          const blob = new Blob([msg.compressedBytes], { type: 'application/pdf' });
          const url = URL.createObjectURL(blob);

          collectedResults.push({
            fileName: msg.fileName,
            originalSize: msg.originalSize,
            compressedSize: msg.compressedSize,
            reductionPercent: msg.reductionPercent,
            wasPdfA: msg.wasPdfA,
            pdfAStatus: msg.pdfAStatus,
            downloadUrl: url,
            rawBlob: blob,
            anatomy: msg.anatomy,
            pagesProcessed: msg.pagesProcessed,
            pagesPreservedVector: msg.pagesPreservedVector,
            pagesRasterized: msg.pagesRasterized,
          });

          // Si se completaron todos los archivos
          if (collectedResults.length === files.length) {
            const totalOriginal = collectedResults.reduce((acc, r) => acc + r.originalSize, 0);
            const totalCompressed = collectedResults.reduce((acc, r) => acc + r.compressedSize, 0);
            const overallReduction =
              totalOriginal > 0
                ? Math.round(((totalOriginal - totalCompressed) / totalOriginal) * 100)
                : 0;
            const totalPageCount = collectedResults.reduce(
              (acc, r) => acc + (r.pagesProcessed || r.anatomy?.pageCount || 1),
              0,
            );
            const vectorsPreserved =
              preserveTextVectors && collectedResults.every((r) => (r.pagesRasterized ?? 0) === 0);

            const firstItem = collectedResults[0];
            const originalName = firstItem
              ? firstItem.fileName.replace(/\.[^/.]+$/, '')
              : 'Documento';
            const outName = `${originalName}${customSuffix}.pdf`;

            setCompletedResult({
              downloadUrl: firstItem ? firstItem.downloadUrl : '',
              filename: outName,
              fileSize: firstItem ? formatFileSize(firstItem.compressedSize) : '',
              rawBlob: firstItem ? firstItem.rawBlob : undefined,
              totalOriginalSize: totalOriginal,
              totalCompressedSize: totalCompressed,
              overallReduction,
              items: [...collectedResults],
              engineUsed: 'local',
              totalPageCount,
              vectorsPreserved,
              compressionLevelUsed: activeLevel,
            });

            trackToolEvent('comprimir', 'tool_completed', {
              overall_reduction: overallReduction,
              file_count: collectedResults.length,
              preset: targetPreset || 'custom',
              level: compressionLevel,
              total_original_bytes: totalOriginal,
              total_compressed_bytes: totalCompressed,
            });

            setIsProcessing(false);
            worker.terminate();

            toast.success(
              isEs
                ? `¡${collectedResults.length} PDF(s) optimizado(s)! Reducción global: ${overallReduction}%`
                : `${collectedResults.length} PDF(s) optimized! Overall reduction: ${overallReduction}%`,
            );
          }
        } else if (msg.type === 'error') {
          toast.error(msg.message);
          setIsProcessing(false);
          worker.terminate();
        }
      };

      worker.onerror = (err) => {
        console.error('Worker compression error:', err);
        toast.error(isEs ? 'Error en el proceso de compresión' : 'Compression process error');
        setIsProcessing(false);
        worker.terminate();
      };

      // 4. Enviar trabajo con Zero-Copy Transfer
      worker.postMessage({ files: filePayloads, options }, transferableBuffers);
    } catch (err) {
      console.error('Failed to launch worker:', err);
      toast.error(isEs ? 'No se pudo iniciar el Web Worker' : 'Could not start Web Worker');
      setIsProcessing(false);
    }
  };

  // Descargar paquete ZIP para múltiples archivos
  const handleDownloadAllZip = async () => {
    if (!completedResult || completedResult.items.length === 0) return;
    setIsCreatingZip(true);
    try {
      const zip = new JSZip();
      completedResult.items.forEach((item) => {
        if (item.rawBlob) {
          const name = `${item.fileName.replace(/\.[^/.]+$/, '')}${customSuffix}.pdf`;
          zip.file(name, item.rawBlob);
        }
      });
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const zipUrl = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = zipUrl;
      a.download = `PDFBlack_Optimizados_${new Date().toISOString().slice(0, 10)}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(zipUrl);

      trackToolEvent('comprimir', 'file_downloaded', {
        type: 'zip',
        file_count: completedResult.items.length,
      });

      toast.success(
        isEs ? 'Paquete ZIP descargado con éxito' : 'ZIP package downloaded successfully',
      );
    } catch (err) {
      console.error('Error al generar ZIP:', err);
      toast.error(isEs ? 'Error al generar archivo ZIP' : 'Error generating ZIP file');
    } finally {
      setIsCreatingZip(false);
    }
  };

  const formatFileSize = (bytes: number) => {
    if (!bytes || bytes === 0) return '0 KB';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const getEstimatedReduction = (level: CompressionLevel) => {
    const ranges: Record<CompressionLevel, { min: number; max: number; label: string }> = {
      low: { min: 15, max: 40, label: '15-40%' },
      medium: { min: 40, max: 65, label: '40-65%' },
      high: { min: 65, max: 88, label: '65-88%' },
      target: { min: 30, max: 80, label: 'Calibrado a tamaño' },
    };
    return ranges[level] || ranges.medium;
  };

  const totalOriginalSize = files.reduce((acc, f) => acc + f.size, 0);

  return (
    <div className="w-full max-w-7xl mx-auto font-sans">
      <input
        type="file"
        accept=".pdf"
        multiple
        className="hidden"
        onChange={handleFileChange}
        ref={fileInputRef}
        disabled={isProcessing}
      />
      <input
        type="file"
        accept=".pdf"
        multiple
        className="hidden"
        onChange={handleFileChange}
        ref={addMoreInputRef}
        disabled={isProcessing}
      />

      {/* HEADER SUPERIOR UNIFICADO */}
      <div
        ref={topHeaderRef}
        className="w-full flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-[#0d0d12] border border-zinc-700 px-6 py-4 rounded-2xl mb-6 shadow-2xl font-mono relative overflow-hidden"
      >
        <div className="absolute top-0 inset-x-0 h-[1px] bg-gradient-to-r from-transparent via-white/20 to-transparent pointer-events-none" />
        <div className="flex flex-wrap items-center gap-3 sm:gap-4">
          <Link
            href={isEs ? '/optimizar' : '/en/optimize'}
            className="flex items-center gap-2 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 hover:text-white px-3.5 py-2 rounded-xl text-xs font-mono transition-all border border-zinc-700 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-white" />
            <span>{isEs ? 'Volver' : 'Back'}</span>
          </Link>

          <div className="hidden sm:block h-5 w-px bg-zinc-700" />

          <div>
            <span className="text-[10px] text-zinc-400 font-mono uppercase tracking-wider block">
              004 / COMPRESIÓN EMPRESARIAL Y OPTIMIZACIÓN PDF
            </span>
            <h2 className="text-lg sm:text-xl md:text-2xl font-extrabold text-white tracking-tight flex items-center gap-2.5 font-sans uppercase">
              <Sliders className="w-6 h-6 text-white flex-shrink-0" />
              <span>
                {isEs
                  ? 'COMPRIMIR ARCHIVOS PDF (PRESERVACIÓN VECTORIAL 100%)'
                  : 'COMPRESS PDF FILES (100% VECTOR PRESERVATION)'}
              </span>
            </h2>
          </div>
        </div>

        {completedResult && (
          <div className="flex items-center gap-2.5 bg-zinc-900 border border-zinc-700 px-4 py-2 rounded-xl text-xs font-mono text-white">
            <Archive className="w-4 h-4 text-zinc-300" />
            <span className="font-bold truncate max-w-[200px] sm:max-w-[300px]">
              {completedResult.filename}
            </span>
            <button
              onClick={handleRemoveAllFiles}
              className="p-1 hover:bg-red-500/20 text-zinc-400 hover:text-red-400 rounded transition-all cursor-pointer"
              title={isEs ? 'Quitar archivo' : 'Remove file'}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {files.length > 0 && !completedResult && (
          <div className="flex flex-wrap items-center gap-2.5">
            {/* SELECTOR DE MOTOR: LOCAL WORKER VS GEMINI 4 ARGON ENTERPRISE */}
            <div className="flex items-center p-1 bg-black/60 border border-zinc-700/80 rounded-xl">
              <button
                type="button"
                onClick={() => setEngineMode('local')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition-all cursor-pointer ${
                  engineMode === 'local'
                    ? 'bg-zinc-800 text-white shadow-sm border border-zinc-600'
                    : 'text-zinc-400 hover:text-white'
                }`}
                title={
                  isEs
                    ? 'Procesamiento 100% en memoria RAM sin salir del navegador'
                    : '100% in-browser RAM execution'
                }
              >
                <Zap className="w-3.5 h-3.5 text-emerald-400" />
                <span>{isEs ? 'Local (RAM)' : 'Local (RAM)'}</span>
              </button>
              <button
                type="button"
                onClick={() => setEngineMode('gemini')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition-all cursor-pointer ${
                  engineMode === 'gemini'
                    ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md border border-blue-400/50'
                    : 'text-zinc-400 hover:text-white'
                }`}
                title={
                  isEs
                    ? 'Motor Cloud Enterprise para desbloqueo de PDFs protegidos y optimización avanzada'
                    : 'Cloud Enterprise Engine for protected PDF unlock and advanced optimization'
                }
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-300 animate-pulse" />
                <span>Gemini 4 Argon</span>
              </button>
            </div>

            {fileAnatomy?.isEncrypted && (
              <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-500/10 border border-blue-400/30 text-blue-300 text-[11px] font-mono font-bold">
                <ShieldCheck className="w-3 h-3 text-blue-400" />
                <span>
                  {isEs
                    ? 'Desbloqueo Criptográfico Acrobat Activo'
                    : 'Acrobat Cryptographic Unlock Active'}
                </span>
              </span>
            )}

            <button
              onClick={() => addMoreInputRef.current?.click()}
              disabled={isProcessing}
              className="flex items-center gap-1.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 hover:border-zinc-500 text-zinc-200 hover:text-white px-3 py-2 rounded-xl text-xs font-mono transition-all cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-white" />
              <span>{isEs ? 'Añadir más' : 'Add more'}</span>
            </button>
            <div className="bg-zinc-900 border border-zinc-700 px-3 py-2 rounded-xl text-xs text-white font-mono">
              <Archive className="w-3.5 h-3.5 inline mr-1.5 text-zinc-300" />
              <span className="font-bold">{files.length}</span> {isEs ? 'archivo(s)' : 'file(s)'}
            </div>
          </div>
        )}
      </div>

      {files.length === 0 ? (
        /* DROPZONE INICIAL CUANDO NO HAY ARCHIVOS */
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`w-full bg-gradient-to-b from-[#18181f] via-[#111116] to-[#0a0a0d] border-2 border-dashed rounded-3xl p-10 sm:p-14 text-center cursor-pointer transition-all duration-300 flex flex-col items-center justify-center min-h-[440px] shadow-2xl relative overflow-hidden group ${
            isDragging
              ? 'border-white bg-[#1a1a24] scale-[1.01]'
              : 'border-zinc-700 hover:border-zinc-500 hover:bg-[#131319]'
          }`}
        >
          <div className="absolute top-0 inset-x-0 h-[1px] bg-gradient-to-r from-transparent via-white/20 to-transparent pointer-events-none" />
          <div className="w-20 h-20 rounded-3xl bg-zinc-900 border border-zinc-700 flex items-center justify-center mb-6 text-white group-hover:scale-110 group-hover:border-zinc-500 transition-all duration-300 shadow-xl">
            <Zap className="w-10 h-10 text-white" />
          </div>

          <h3 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight mb-3 font-sans uppercase">
            {isEs ? 'Arrastra tus archivos PDF aquí' : 'Drag and drop your PDF files here'}
          </h3>
          <p className="text-sm text-zinc-400 max-w-xl font-mono mb-8 leading-relaxed">
            {isEs
              ? 'Compresión inteligente in-place: reduce el peso hasta un 80% preservando el texto vectorial 100% nítido, editable y seleccionable.'
              : 'Smart in-place compression: shrink file size by up to 80% while keeping vector text 100% crisp, selectable, and searchable.'}
          </p>

          <button
            type="button"
            className="bg-white text-black hover:bg-zinc-100 font-bold px-8 py-3.5 rounded-full font-sans text-xs sm:text-sm transition-all shadow-[0_0_20px_rgba(255,255,255,0.2)] flex items-center gap-2 cursor-pointer hover:scale-105"
          >
            <Plus className="w-4 h-4 text-black" />
            {isEs ? 'Seleccionar Archivos PDF para Comprimir' : 'Select PDF Files to Compress'}
          </button>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-10 w-full max-w-2xl font-mono text-left">
            <div className="bg-[#121217] p-3.5 rounded-xl border border-zinc-800">
              <span className="text-emerald-400 font-bold text-xs block mb-1">
                {isEs ? '✓ Texto Vectorial Intacto' : '✓ 100% Vector Text'}
              </span>
              <span className="text-zinc-400 text-[11px] leading-tight">
                {isEs
                  ? 'No rasteriza el texto a imagen; las fuentes y planos se mantienen infinitamente nítidos.'
                  : 'Does not rasterize text into blurry photos; typography and CAD lines stay pin-sharp.'}
              </span>
            </div>
            <div className="bg-[#121217] p-3.5 rounded-xl border border-zinc-800">
              <span className="text-emerald-400 font-bold text-xs block mb-1">
                {isEs ? '✓ Tamaño Objetivo (<2MB)' : '✓ Target Size (<2MB)'}
              </span>
              <span className="text-zinc-400 text-[11px] leading-tight">
                {isEs
                  ? 'Ajuste matemático automático para enviar por correo o subir a mesas de partes.'
                  : 'Automated calibration to fit under Gmail, Outlook, or court portal upload limits.'}
              </span>
            </div>
            <div className="bg-[#121217] p-3.5 rounded-xl border border-zinc-800">
              <span className="text-emerald-400 font-bold text-xs block mb-1">
                {engineMode === 'gemini' || fileAnatomy?.isEncrypted
                  ? isEs
                    ? '✓ Transferencia Efímera TLS'
                    : '✓ Ephemeral TLS Processing'
                  : isEs
                    ? '✓ Privacidad Local en RAM'
                    : '✓ Local In-Browser Privacy'}
              </span>
              <span className="text-zinc-400 text-[11px] leading-tight">
                {engineMode === 'gemini' || fileAnatomy?.isEncrypted
                  ? isEs
                    ? 'Procesamiento cifrado sin almacenamiento permanente.'
                    : 'Encrypted processing with zero persistent storage.'
                  : isEs
                    ? 'Se ejecuta en Web Workers dentro de tu RAM local.'
                    : 'Executes in Web Workers inside your local RAM.'}
              </span>
            </div>
          </div>
        </motion.div>
      ) : completedResult ? (
        /* PANTALLA DEDICADA DE ÉXITO ULTRA-PREMIUM CON COMPARTIR EN WHATSAPP / TELEGRAM / DRIVE */
        <div ref={successContainerRef} className="w-full">
          <FoliarSuccessView
            completedResult={{
              downloadUrl: completedResult.downloadUrl,
              filename: completedResult.filename,
              fileSize: completedResult.fileSize,
              rawBlob: completedResult.rawBlob,
            }}
            totalPages={completedResult.totalPageCount ?? 0}
            pageCountLabel={
              completedResult.items.length > 1
                ? completedResult.totalPageCount
                  ? isEs
                    ? `${completedResult.items.length} archivos • ${completedResult.totalPageCount} págs`
                    : `${completedResult.items.length} files • ${completedResult.totalPageCount} pages`
                  : isEs
                    ? `${completedResult.items.length} archivos`
                    : `${completedResult.items.length} files`
                : undefined
            }
            currentToolId="comprimir"
            isCloudEngine={completedResult.engineUsed === 'gemini'}
            engineBadge={
              completedResult.engineUsed === 'gemini'
                ? 'Gemini 4 Argon'
                : isEs
                  ? 'Motor Local RAM'
                  : 'Local RAM Engine'
            }
            extraFileActions={
              completedResult.vectorsPreserved ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-emerald-500/10 border border-emerald-500/25 rounded-xl text-[11px] font-mono text-emerald-300 whitespace-nowrap">
                  <Layers className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{isEs ? 'Calidad Vectorial' : 'Vector Quality'}</span>
                </span>
              ) : undefined
            }
            modeText={
              isEs
                ? 'Motor de Compresión Empresarial In-Place'
                : 'Enterprise In-Place PDF Compression Engine'
            }
            toolName={isEs ? 'Comprimir PDF' : 'Compress PDF'}
            badgeText={isEs ? 'Compresión Exitosa' : 'Compression Successful'}
            successTitle={
              completedResult.items.length > 1
                ? isEs
                  ? `¡${completedResult.items.length} Documentos Optimizados con Éxito!`
                  : `¡${completedResult.items.length} Documents Optimized Successfully!`
                : isEs
                  ? '¡Documento Optimizado con Éxito!'
                  : 'Document Successfully Optimized!'
            }
            downloadButtonText={
              completedResult.items.length > 1
                ? isEs
                  ? `Descargar Primer Archivo (${completedResult.filename})`
                  : `Download First File (${completedResult.filename})`
                : isEs
                  ? 'Descargar PDF Optimizado'
                  : 'Download Optimized PDF'
            }
            shareSubject={isEs ? 'documento optimizado' : 'optimized document'}
            fallbackUrl="https://pdf-black.com/optimizar/comprimir"
            metricBadge={
              <div className="flex flex-wrap items-center justify-between w-full gap-2.5">
                <div className="flex items-baseline gap-2.5">
                  <span className="text-2xl sm:text-3xl font-black font-mono text-emerald-400 tracking-tight drop-shadow-[0_0_15px_rgba(16,185,129,0.35)] whitespace-nowrap">
                    {completedResult.overallReduction > 0
                      ? `-${completedResult.overallReduction}%`
                      : 'OK'}
                  </span>
                  <div className="flex flex-col">
                    <span className="text-[10px] font-mono font-bold text-emerald-300 uppercase leading-none whitespace-nowrap">
                      {isEs ? 'Espacio Ahorrado' : 'Space Saved'}
                    </span>
                    <span className="text-xs font-mono font-semibold text-zinc-300 mt-1 whitespace-nowrap">
                      {formatFileSize(
                        completedResult.totalOriginalSize - completedResult.totalCompressedSize,
                      )}
                    </span>
                  </div>
                </div>

                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-black/60 border border-zinc-800 rounded-lg text-xs font-mono whitespace-nowrap flex-shrink-0">
                  <span className="text-zinc-500 line-through whitespace-nowrap">
                    {formatFileSize(completedResult.totalOriginalSize)}
                  </span>
                  <span className="text-emerald-400 font-bold">→</span>
                  <span className="text-white font-bold whitespace-nowrap">
                    {formatFileSize(completedResult.totalCompressedSize)}
                  </span>
                </div>
              </div>
            }
            telemetryFooter={
              <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono">
                <span className="text-emerald-300/90">
                  ✓{' '}
                  {completedResult.vectorsPreserved
                    ? isEs
                      ? 'Texto vectorial preservado'
                      : 'Vector text preserved'
                    : isEs
                      ? 'Documento optimizado'
                      : 'Document optimized'}
                </span>
                {completedResult.compressionLevelUsed !== 'high' && files.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setCompressionLevel('high');
                      setDpiMode('72');
                      setTargetPreset(null);
                      setShowCustomTarget(false);
                      setTargetSizeMB(undefined);
                      executeCompress('high');
                    }}
                    className="text-zinc-300 hover:text-emerald-300 underline decoration-zinc-600 hover:decoration-emerald-400 underline-offset-2 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {isEs
                      ? '¿Necesitas bajar más el peso? Probar compresión alta →'
                      : 'Need smaller size? Try high compression →'}
                  </button>
                )}
              </div>
            }
            extraActions={
              completedResult.items.length > 1 ? (
                <div className="space-y-3">
                  <motion.button
                    whileHover={{ scale: 1.015 }}
                    whileTap={{ scale: 0.985 }}
                    onClick={handleDownloadAllZip}
                    disabled={isCreatingZip}
                    className="w-full relative overflow-hidden flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-xl font-sans font-bold text-sm bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white shadow-lg transition-all cursor-pointer border border-emerald-400/40"
                  >
                    {isCreatingZip ? (
                      <Loader2 className="w-4 h-4 animate-spin text-white" />
                    ) : (
                      <Archive className="w-4 h-4 text-white" />
                    )}
                    <span>
                      {isCreatingZip
                        ? isEs
                          ? 'Generando archivo ZIP...'
                          : 'Generating ZIP file...'
                        : isEs
                          ? `Descargar los ${completedResult.items.length} archivos comprimidos (.ZIP)`
                          : `Download all ${completedResult.items.length} compressed files (.ZIP)`}
                    </span>
                  </motion.button>

                  <div className="bg-[#121217] border border-zinc-800 rounded-xl p-3 space-y-2">
                    <div className="text-[11px] font-mono text-zinc-400 uppercase tracking-wider font-bold px-1">
                      {isEs ? 'Archivos individuales disponibles:' : 'Individual files available:'}
                    </div>
                    <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1 custom-scrollbar">
                      {completedResult.items.map((item, idx) => {
                        const itemOutName = `${item.fileName.replace(/\.[^/.]+$/, '')}${customSuffix}.pdf`;
                        return (
                          <div
                            key={idx}
                            className="flex items-center justify-between gap-3 bg-zinc-900/80 border border-zinc-800/80 rounded-lg p-2 text-xs font-mono"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <FileCheck2 className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
                              <span className="truncate text-zinc-200 font-medium">
                                {itemOutName}
                              </span>
                              <span className="text-[10px] text-emerald-400 font-bold flex-shrink-0">
                                -{item.reductionPercent}%
                              </span>
                            </div>
                            <a
                              href={item.downloadUrl}
                              download={itemOutName}
                              className="px-2.5 py-1 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 hover:text-white rounded border border-zinc-700 text-[11px] font-bold transition-colors flex items-center gap-1.5 flex-shrink-0"
                            >
                              <Download className="w-3 h-3" />
                              <span>{isEs ? 'Descargar' : 'Download'}</span>
                            </a>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ) : undefined
            }
            onReset={handleRemoveAllFiles}
          />
        </div>
      ) : (
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className="w-full flex flex-col gap-6 font-sans mb-6"
        >
          {/* INPUTS OCULTOS POR SLOT PARA SELECCIÓN INDIVIDUAL */}
          {slots.map((slot, sIdx) => (
            <input
              key={slot.id}
              ref={getSlotInputRef(sIdx)}
              type="file"
              accept=".pdf,application/pdf"
              className="hidden"
              onChange={(e) => handleSlotFileChange(sIdx, e)}
            />
          ))}

          {/* SECCIÓN 1: ARCHIVOS A COMPRIMIR (MODELO 02 / ORGANIZAR) */}
          <OptimizarFileGrid
            slots={slots}
            activeSlotIndex={activeSlotIndex}
            onSelectSlot={(idx) => {
              setActiveSlotIndex(idx);
              setPreviewPageNum(1);
            }}
            onRemoveSlot={handleRemoveSlot}
            onAddMoreClick={(emptyIdx) => getSlotInputRef(emptyIdx).current?.click()}
            onDropFiles={loadNewFiles}
            onClearAll={handleRemoveAllFiles}
            onInspectSlot={(idx) => {
              setActiveSlotIndex(idx);
              setShowPreviewModal(true);
            }}
            sectionLabel={isEs ? '001 / ARCHIVOS A COMPRIMIR' : '001 / FILES TO COMPRESS'}
            tipText={
              isEs
                ? 'Haz clic en una tarjeta para ver su anatomía o añade hasta 3 documentos PDF'
                : 'Click any file card to inspect anatomy or add up to 3 PDF documents'
            }
            isEs={isEs}
            securityBadgeText={
              engineMode === 'gemini' || fileAnatomy?.isEncrypted ? 'Cloud TLS' : 'Local (RAM)'
            }
            headerRightActions={
              activeFile ? (
                <button
                  type="button"
                  onClick={() => setShowPreviewModal(true)}
                  className="flex items-center gap-1.5 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 hover:text-white text-xs font-mono px-3 py-1.5 rounded-xl border border-white/10 transition-colors cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5 text-white" />
                  <span>{isEs ? 'Vista previa y comparar' : 'Preview & compare'}</span>
                </button>
              ) : undefined
            }
          >
            {/* ── SECCIÓN ANATÓMICA DEL DOCUMENTO (BLOAT ANALYZER 100% LOCAL) ── */}
            {activeFile && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="w-full bg-[#101015] border border-zinc-800 rounded-2xl p-3.5 sm:p-4 shadow-inner font-mono text-xs relative overflow-hidden"
              >
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 mb-2.5">
                  <div className="flex items-center gap-2">
                    <Activity className="w-4 h-4 text-emerald-400" />
                    <span className="font-bold text-white uppercase text-[11px] tracking-wide">
                      {isEs
                        ? `Anatomía & Diagnóstico: ${activeFile.name}`
                        : `Anatomy & Bloat Diagnosis: ${activeFile.name}`}
                    </span>
                    {isAnalyzingAnatomy && (
                      <span className="text-[10px] text-zinc-400 flex items-center gap-1">
                        <Loader2 className="w-3 h-3 animate-spin text-white" />
                        {isEs ? 'Analizando...' : 'Analyzing...'}
                      </span>
                    )}
                  </div>

                  {fileAnatomy?.isPdfA && (
                    <span className="px-2 py-0.5 bg-blue-500/10 border border-blue-500/30 text-blue-400 rounded text-[10px] font-bold">
                      ✓ PDF/A Compatible
                    </span>
                  )}
                </div>

                {fileAnatomy ? (
                  <div className="space-y-2.5">
                    <div className="w-full h-2.5 rounded-full bg-zinc-800 overflow-hidden flex shadow-inner">
                      <div
                        style={{ width: `${fileAnatomy.imagePercent}%` }}
                        className="bg-purple-500 hover:bg-purple-400 transition-all"
                        title={`Imágenes: ${fileAnatomy.imagePercent}% (${formatFileSize(fileAnatomy.imageBytes)})`}
                      />
                      <div
                        style={{ width: `${fileAnatomy.fontPercent}%` }}
                        className="bg-sky-500 hover:bg-sky-400 transition-all"
                        title={`Fuentes: ${fileAnatomy.fontPercent}% (${formatFileSize(fileAnatomy.fontBytes)})`}
                      />
                      <div
                        style={{ width: `${fileAnatomy.vectorPercent}%` }}
                        className="bg-emerald-500 hover:bg-emerald-400 transition-all"
                        title={`Vectores: ${fileAnatomy.vectorPercent}% (${formatFileSize(fileAnatomy.vectorAndContentBytes)})`}
                      />
                      <div
                        style={{ width: `${fileAnatomy.structurePercent}%` }}
                        className="bg-zinc-500 hover:bg-zinc-400 transition-all"
                        title={`Metadatos: ${fileAnatomy.structurePercent}% (${formatFileSize(fileAnatomy.structureAndMetadataBytes)})`}
                      />
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px]">
                      <div className="flex items-center gap-1.5 bg-zinc-900/60 px-2.5 py-1.5 rounded-lg border border-zinc-800">
                        <div className="w-2.5 h-2.5 rounded-full bg-purple-500 flex-shrink-0" />
                        <div className="truncate">
                          <span className="text-zinc-400 block truncate">
                            {isEs ? 'Imágenes' : 'Images'} ({fileAnatomy.imageCount})
                          </span>
                          <strong className="text-white">
                            {formatFileSize(fileAnatomy.imageBytes)} ({fileAnatomy.imagePercent}%)
                          </strong>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 bg-zinc-900/60 px-2.5 py-1.5 rounded-lg border border-zinc-800">
                        <div className="w-2.5 h-2.5 rounded-full bg-sky-500 flex-shrink-0" />
                        <div className="truncate">
                          <span className="text-zinc-400 block truncate">
                            {isEs ? 'Fuentes' : 'Fonts'} ({fileAnatomy.fontCount})
                          </span>
                          <strong className="text-white">
                            {formatFileSize(fileAnatomy.fontBytes)} ({fileAnatomy.fontPercent}%)
                          </strong>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 bg-zinc-900/60 px-2.5 py-1.5 rounded-lg border border-zinc-800">
                        <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 flex-shrink-0" />
                        <div className="truncate">
                          <span className="text-zinc-400 block truncate">
                            {isEs ? 'Vectores/Texto' : 'Vectors/Text'}
                          </span>
                          <strong className="text-white">
                            {formatFileSize(fileAnatomy.vectorAndContentBytes)} (
                            {fileAnatomy.vectorPercent}%)
                          </strong>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 bg-zinc-900/60 px-2.5 py-1.5 rounded-lg border border-zinc-800">
                        <div className="w-2.5 h-2.5 rounded-full bg-zinc-500 flex-shrink-0" />
                        <div className="truncate">
                          <span className="text-zinc-400 block truncate">
                            {isEs ? 'Estructura' : 'Structure'}
                          </span>
                          <strong className="text-white">
                            {formatFileSize(fileAnatomy.structureAndMetadataBytes)} (
                            {fileAnatomy.structurePercent}%)
                          </strong>
                        </div>
                      </div>
                    </div>

                    <div className="px-2.5 py-2 bg-zinc-900/90 rounded-xl border border-zinc-800 text-[11px] text-zinc-300 flex items-start gap-2">
                      <Sparkles className="w-3.5 h-3.5 text-emerald-400 mt-0.5 flex-shrink-0" />
                      <span>
                        {fileAnatomy.imagePercent >= 50
                          ? isEs
                            ? `Las imágenes representan el ${fileAnatomy.imagePercent}% del archivo. El motor in-place optimizará sus streams sin perder texto vectorial.`
                            : `Images make up ${fileAnatomy.imagePercent}% of file size. In-place compression will downscale image streams while keeping vector text sharp.`
                          : isEs
                            ? `Documento predominantemente vectorial (${fileAnatomy.vectorPercent}%). Se aplicará Deflate Nivel 9 y compactación de flujos sin pérdida.`
                            : `Predominantly vector document (${fileAnatomy.vectorPercent}%). Level 9 Deflate stream compacting will be applied losslessly.`}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="text-zinc-500 text-[11px]">
                    {isEs ? 'Analizando estructura del PDF...' : 'Analyzing PDF structure...'}
                  </div>
                )}
              </motion.div>
            )}
          </OptimizarFileGrid>

          {/* SECCIÓN 2: CONFIGURACIÓN DE COMPRESIÓN EN 3 COLUMNAS (MODELO 02 / ORGANIZAR) */}
          <div
            ref={controlPanelRef}
            className="w-full bg-gradient-to-b from-[#18181f] via-[#111116] to-[#0a0a0d] border border-zinc-700/80 hover:border-zinc-500 rounded-3xl p-6 shadow-2xl space-y-6 font-sans relative overflow-hidden"
          >
            <div className="absolute top-0 inset-x-0 h-[1px] bg-gradient-to-r from-transparent via-white/25 to-transparent pointer-events-none" />

            {/* HEADER DEL PANEL DE CONTROL */}
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-zinc-800">
              <div>
                <span className="text-[10px] text-zinc-400 font-mono uppercase tracking-wider block mb-1">
                  {isEs ? '002 / CONFIGURACIÓN DE COMPRESIÓN' : '002 / COMPRESSION CONFIGURATION'}
                </span>
                <h2 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2.5 font-sans uppercase tracking-tight">
                  <Sliders className="w-5 h-5 text-white" />
                  <span>
                    {isEs
                      ? 'PARÁMETROS Y OPCIONES DE OPTIMIZACIÓN'
                      : 'OPTIMIZATION PARAMETERS & OPTIONS'}
                  </span>
                </h2>
              </div>
              <div className="flex items-center gap-2 text-xs font-mono text-zinc-400 bg-zinc-900/80 px-3.5 py-1.5 rounded-xl border border-zinc-800 shadow-sm">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span>
                  {engineMode === 'gemini' || fileAnatomy?.isEncrypted
                    ? 'Gemini 4 Argon Enterprise Cloud'
                    : isEs
                      ? 'Compresión 100% en RAM local'
                      : '100% Local RAM Compression'}
                </span>
              </div>
            </div>

            {/* CUERPO EN 3 COLUMNAS EQUILIBRADAS */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 font-mono">
              {/* COLUMNA 1: OBJETIVOS Y PERFIL */}
              <div className="bg-zinc-950/70 p-4 rounded-2xl border border-white/10 space-y-4 flex flex-col justify-between">
                <div className="space-y-3">
                  <label className="text-[11px] text-zinc-400 uppercase tracking-wider block font-bold">
                    {isEs ? '1. Objetivo Rápido y Nivel' : '1. Quick Target & Level'}
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => handleApplyPreset('email')}
                      className={`p-2 rounded-xl border text-left transition-all text-xs cursor-pointer ${
                        targetPreset === 'email'
                          ? 'border-white bg-zinc-800 text-white shadow-md'
                          : 'border-zinc-800 bg-[#121217] text-zinc-400 hover:border-zinc-600 hover:text-white'
                      }`}
                    >
                      <div className="font-bold text-white text-[11px]">
                        📧 {isEs ? 'Correo' : 'Email'}
                      </div>
                      <div className="text-[9px] text-zinc-400">&lt; 2 MB (Gmail)</div>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleApplyPreset('judicial')}
                      className={`p-2 rounded-xl border text-left transition-all text-xs cursor-pointer ${
                        targetPreset === 'judicial'
                          ? 'border-white bg-zinc-800 text-white shadow-md'
                          : 'border-zinc-800 bg-[#121217] text-zinc-400 hover:border-zinc-600 hover:text-white'
                      }`}
                    >
                      <div className="font-bold text-white text-[11px]">
                        🏛️ {isEs ? 'Judicial' : 'Legal'}
                      </div>
                      <div className="text-[9px] text-zinc-400">
                        {isEs ? '< 5 MB Trámites' : '< 5 MB Filing'}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleApplyPreset('web_light')}
                      className={`p-2 rounded-xl border text-left transition-all text-xs cursor-pointer ${
                        targetPreset === 'web_light'
                          ? 'border-white bg-zinc-800 text-white shadow-md'
                          : 'border-zinc-800 bg-[#121217] text-zinc-400 hover:border-zinc-600 hover:text-white'
                      }`}
                    >
                      <div className="font-bold text-white text-[11px]">
                        ⚡ {isEs ? 'Web Ligero' : 'Light Web'}
                      </div>
                      <div className="text-[9px] text-zinc-400">&lt; 1 MB Ultra</div>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleApplyPreset('print')}
                      className={`p-2 rounded-xl border text-left transition-all text-xs cursor-pointer ${
                        targetPreset === 'print'
                          ? 'border-white bg-zinc-800 text-white shadow-md'
                          : 'border-zinc-800 bg-[#121217] text-zinc-400 hover:border-zinc-600 hover:text-white'
                      }`}
                    >
                      <div className="font-bold text-white text-[11px]">
                        📐 {isEs ? 'CAD / Planos' : 'CAD / Print'}
                      </div>
                      <div className="text-[9px] text-zinc-400">
                        {isEs ? '150 DPI nítido' : '150 DPI crisp'}
                      </div>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleApplyPreset('custom')}
                    className={`w-full p-2.5 rounded-xl border text-left transition-all text-xs cursor-pointer flex items-center justify-between ${
                      targetPreset === 'custom'
                        ? 'border-white bg-zinc-800 text-white shadow-md'
                        : 'border-zinc-800 bg-[#121217] text-zinc-400 hover:border-zinc-600 hover:text-white'
                    }`}
                  >
                    <span className="font-bold text-white text-[11px]">
                      🎯 {isEs ? 'Tamaño Personalizado (MB)' : 'Custom Target (MB)'}
                    </span>
                    <span className="text-[10px] text-zinc-400">
                      {targetSizeMB ? `< ${targetSizeMB} MB` : isEs ? 'Fijar límite' : 'Set limit'}
                    </span>
                  </button>

                  {showCustomTarget && (
                    <div className="flex items-center gap-2 bg-zinc-900 border border-zinc-700/80 p-2.5 rounded-xl text-xs">
                      <span className="text-zinc-300 text-[10px]">{isEs ? 'Máx:' : 'Max:'}</span>
                      <input
                        type="number"
                        min="0.1"
                        max="100"
                        step="0.5"
                        value={customTargetInput}
                        onChange={(e) => handleCustomMbChange(e.target.value)}
                        className="w-20 bg-black border border-zinc-600 rounded px-2 py-1 text-white font-bold text-center focus:outline-none focus:border-white"
                      />
                      <span className="text-white font-bold">MB</span>
                    </div>
                  )}
                </div>

                {/* NIVEL CLÁSICO */}
                <div className="pt-2 border-t border-zinc-800/80 space-y-2">
                  <span className="text-[10px] text-zinc-400 uppercase block font-bold">
                    {isEs ? 'Intensidad de Compresión' : 'Compression Strength'}
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['low', 'medium', 'high'] as const).map((lvl) => {
                      const est = getEstimatedReduction(lvl);
                      const isSelected = compressionLevel === lvl && !targetPreset;
                      return (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => handleLevelSelect(lvl)}
                          className={`p-2 rounded-xl border text-center transition-all cursor-pointer ${
                            isSelected
                              ? 'border-white bg-zinc-800 text-white shadow-sm'
                              : 'border-zinc-800 bg-zinc-900/70 text-zinc-400 hover:text-white hover:border-zinc-600'
                          }`}
                        >
                          <span className="text-[11px] font-bold block">
                            {lvl === 'low'
                              ? isEs
                                ? 'Baja'
                                : 'Low'
                              : lvl === 'medium'
                                ? isEs
                                  ? 'Media'
                                  : 'Medium'
                                : isEs
                                  ? 'Alta'
                                  : 'High'}
                          </span>
                          <span className="text-[9px] text-zinc-400 block mt-0.5">
                            ↓ {est.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* COLUMNA 2: ESTIMADOR, COLOR Y RESOLUCIÓN */}
              <div className="bg-zinc-950/70 p-4 rounded-2xl border border-white/10 space-y-4 flex flex-col justify-between">
                <div>
                  <label className="text-[11px] text-zinc-400 uppercase tracking-wider block font-bold mb-2.5">
                    {isEs ? '2. Calidad, Color y DPI' : '2. Quality, Color & DPI'}
                  </label>

                  {/* ESTIMADOR PROYECTADO */}
                  <div className="bg-[#121217] border border-zinc-800 rounded-xl p-3 mb-3 space-y-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-zinc-400 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-white" />
                        {isEs ? 'Ahorro estimado:' : 'Estimated savings:'}
                      </span>
                      <span className="text-[#FAF6EE] font-extrabold">
                        ~ {getEstimatedReduction(compressionLevel).label}
                      </span>
                    </div>
                    <div className="w-full bg-zinc-800 h-2 rounded-full overflow-hidden">
                      <motion.div
                        className="bg-gradient-to-r from-zinc-300 via-white to-[#FAF6EE] h-full rounded-full"
                        initial={{ width: '40%' }}
                        animate={{
                          width:
                            compressionLevel === 'low'
                              ? '30%'
                              : compressionLevel === 'medium'
                                ? '60%'
                                : '85%',
                        }}
                        transition={{ duration: 0.4 }}
                      />
                    </div>
                    <div className="flex justify-between items-center text-[10px] text-zinc-400">
                      <span>
                        {isEs ? 'Original:' : 'Original:'}{' '}
                        <strong className="text-white">{formatFileSize(totalOriginalSize)}</strong>
                      </span>
                      <span>
                        {isEs ? 'Proyección:' : 'Target:'}{' '}
                        <strong className="text-[#FAF6EE]">
                          {targetSizeMB
                            ? `< ${targetSizeMB} MB`
                            : formatFileSize(
                                totalOriginalSize *
                                  (compressionLevel === 'low'
                                    ? 0.75
                                    : compressionLevel === 'medium'
                                      ? 0.5
                                      : 0.25),
                              )}
                        </strong>
                      </span>
                    </div>
                  </div>

                  {/* MODO DE COLOR */}
                  <div className="space-y-1.5 mb-3">
                    <label className="text-[10px] font-bold text-zinc-400 tracking-wider uppercase flex items-center gap-1.5">
                      <Target className="w-3 h-3 text-zinc-400" />
                      {isEs ? 'Modo de Color' : 'Color Mode'}
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['original', 'grayscale', 'blackwhite'] as OutputColorMode[]).map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setOutputColorMode(opt)}
                          className={`py-2 rounded-lg text-[10px] font-bold transition-all cursor-pointer border ${
                            outputColorMode === opt
                              ? 'border-white bg-zinc-700 text-white'
                              : 'border-white/10 bg-zinc-900 text-zinc-400 hover:text-white'
                          }`}
                        >
                          {opt === 'original'
                            ? '🎨 Color'
                            : opt === 'grayscale'
                              ? isEs
                                ? '⚪ Grises'
                                : '⚪ Gray'
                              : '■ B/N'}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* RESOLUCIÓN DPI */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-zinc-400 tracking-wider uppercase flex items-center gap-1.5">
                      <ImageIcon className="w-3 h-3 text-zinc-400" />
                      {isEs ? 'Resolución Máxima (DPI)' : 'Maximum Resolution (DPI)'}
                    </label>
                    <div className="grid grid-cols-4 gap-1.5">
                      {(['auto', '72', '96', '150'] as DpiMode[]).map((dpi) => (
                        <button
                          key={dpi}
                          type="button"
                          onClick={() => setDpiMode(dpi)}
                          className={`py-2 rounded-lg text-[10px] font-bold transition-all cursor-pointer border ${
                            dpiMode === dpi
                              ? 'border-white bg-zinc-700 text-white'
                              : 'border-white/10 bg-zinc-900 text-zinc-400 hover:text-white'
                          }`}
                        >
                          {dpi === 'auto' ? 'Auto' : `${dpi}`}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* COLUMNA 3: ALCANCE Y PRESERVACIÓN */}
              <div className="bg-zinc-950/70 p-4 rounded-2xl border border-white/10 space-y-4 flex flex-col justify-between">
                <div className="space-y-3">
                  <label className="text-[11px] text-zinc-400 uppercase tracking-wider block font-bold">
                    {isEs ? '3. Alcance y Preservación' : '3. Scope & Preservation'}
                  </label>

                  {/* ALCANCE DE PÁGINAS */}
                  <div>
                    <label className="text-[10px] font-bold text-zinc-400 mb-1.5 tracking-wider uppercase flex items-center gap-1.5">
                      <FileCheck2 className="w-3 h-3 text-zinc-400" />
                      {isEs ? 'Alcance de Páginas' : 'Page Scope'}
                    </label>
                    <div className="grid grid-cols-4 gap-1.5 mb-2">
                      {(['todas', 'pares', 'impares', 'rango'] as PageScope[]).map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setPageScope(opt)}
                          className={`py-1.5 rounded-lg text-[10px] font-bold transition-all cursor-pointer border ${
                            pageScope === opt
                              ? 'border-white bg-zinc-700 text-white'
                              : 'border-white/10 bg-zinc-900 text-zinc-400 hover:text-white'
                          }`}
                        >
                          {opt === 'todas'
                            ? isEs
                              ? 'Todas'
                              : 'All'
                            : opt === 'pares'
                              ? isEs
                                ? 'Pares'
                                : 'Even'
                              : opt === 'impares'
                                ? isEs
                                  ? 'Impares'
                                  : 'Odd'
                                : isEs
                                  ? 'Rango'
                                  : 'Range'}
                        </button>
                      ))}
                    </div>
                    {pageScope === 'rango' && (
                      <input
                        type="text"
                        value={pageRange}
                        onChange={(e) => setPageRange(e.target.value)}
                        placeholder={isEs ? 'Ej: 1-3, 5, 8-12' : 'e.g. 1-3, 5, 8-12'}
                        className="w-full bg-zinc-900 border border-white/15 text-white text-[10px] placeholder-zinc-600 rounded-lg px-2.5 py-2 focus:outline-none focus:border-white/40 transition"
                      />
                    )}
                  </div>

                  {/* PRESERVACIÓN VECTORIAL */}
                  <div
                    onClick={() => setPreserveTextVectors((v) => !v)}
                    className="flex items-center justify-between p-3 bg-zinc-900/90 rounded-xl border border-white/10 cursor-pointer hover:border-white/25 transition"
                  >
                    <div className="pr-2">
                      <p className="text-[11px] font-bold text-white flex items-center gap-1.5 font-sans">
                        <Layers className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
                        {isEs ? 'Preservación Vectorial' : 'Vector Preservation'}
                      </p>
                      <p className="text-[9px] text-zinc-400 mt-0.5 leading-snug">
                        {isEs
                          ? 'Mantiene texto 100% seleccionable; solo comprime imágenes'
                          : 'Keeps text selectable; compresses embedded images'}
                      </p>
                    </div>
                    <div
                      className={`w-9 h-5 rounded-full relative transition-all flex-shrink-0 ${
                        preserveTextVectors ? 'bg-white' : 'bg-zinc-700'
                      }`}
                    >
                      <div
                        className={`absolute top-0.5 w-4 h-4 rounded-full bg-black transition-all ${
                          preserveTextVectors ? 'left-4' : 'left-0.5'
                        }`}
                      />
                    </div>
                  </div>

                  {/* LIMPIAR METADATOS */}
                  <div
                    onClick={() => setStripMetadata((v) => !v)}
                    className="flex items-center justify-between p-3 bg-zinc-900/90 rounded-xl border border-white/10 cursor-pointer hover:border-white/25 transition"
                  >
                    <div className="pr-2">
                      <p className="text-[11px] font-bold text-white font-sans">
                        {isEs ? 'Eliminar metadatos ocultos' : 'Strip hidden metadata'}
                      </p>
                      <p className="text-[9px] text-zinc-400 mt-0.5 leading-snug">
                        {isEs
                          ? 'Limpia autor, emisor, etiquetas y miniaturas'
                          : 'Removes author, software tags & thumbnails'}
                      </p>
                    </div>
                    <div
                      className={`w-9 h-5 rounded-full relative transition-all flex-shrink-0 ${
                        stripMetadata ? 'bg-white' : 'bg-zinc-700'
                      }`}
                    >
                      <div
                        className={`absolute top-0.5 w-4 h-4 rounded-full bg-black transition-all ${
                          stripMetadata ? 'left-4' : 'left-0.5'
                        }`}
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t border-white/10 flex justify-between items-center text-[10px] text-zinc-400">
                  <span>{isEs ? 'Compresión ISO 32000 In-Place' : 'ISO 32000 In-Place'}</span>
                  <span className="text-white font-bold">
                    {files.length} {isEs ? 'archivo(s)' : 'file(s)'}
                  </span>
                </div>
              </div>
            </div>

            {/* BOTÓN DE ACCIÓN PRINCIPAL Y BARRA DE PROGRESO */}
            <div>
              {isProcessing ? (
                <div className="w-full bg-[#121217] border border-zinc-700 rounded-2xl p-4 flex flex-col gap-2 font-mono">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-white font-bold flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-white" />
                      {progressMsg || (isEs ? 'Comprimiendo...' : 'Compressing...')}
                    </span>
                    <span className="text-[#FAF6EE] font-bold">{progressPercent}%</span>
                  </div>
                  <div className="w-full bg-zinc-800 h-2 rounded-full overflow-hidden">
                    <div
                      className="bg-white h-full transition-all duration-300 rounded-full"
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>
                  <div className="text-[10px] text-zinc-500 flex justify-between">
                    <span>
                      {isEs
                        ? `Archivo ${currentFileIndex} de ${totalFilesCount}`
                        : `File ${currentFileIndex} of ${totalFilesCount}`}
                    </span>
                    <span>
                      {isEs
                        ? 'Web Worker Asíncrono Activo (60 FPS)'
                        : 'Async Web Worker Active (60 FPS)'}
                    </span>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => executeCompress()}
                  className="w-full py-4 bg-white hover:bg-zinc-200 text-black font-extrabold rounded-2xl transition-all shadow-[0_0_20px_rgba(255,255,255,0.2)] flex items-center justify-center gap-2 font-sans text-sm sm:text-base uppercase tracking-wide cursor-pointer hover:scale-[1.01] active:scale-[0.99]"
                >
                  <Zap className="w-5 h-5 text-black fill-current" />
                  <span>
                    {isEs
                      ? `COMPRIMIR AHORA (${files.length} ARCHIVO${files.length > 1 ? 'S' : ''})`
                      : `COMPRESS NOW (${files.length} FILE${files.length > 1 ? 'S' : ''})`}
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL INTERACTIVO DE VISTA PREVIA Y COMPARADOR ANTES/DESPUÉS */}
      <AnimatePresence>
        {showPreviewModal && activeFile && (
          <div
            onClick={() => setShowPreviewModal(false)}
            className="fixed inset-0 bg-black/85 backdrop-blur-md z-50 flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-[#121217] border border-zinc-700 rounded-3xl p-5 max-w-2xl w-full flex flex-col gap-4 relative shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-zinc-800 pb-3 font-mono text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <FileText className="w-4 h-4 text-white flex-shrink-0" />
                  <span className="text-white font-bold truncate">{activeFile.name}</span>
                  <span className="text-zinc-500">({formatFileSize(activeFile.size)})</span>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => setViewMode((m) => (m === 'normal' ? 'split' : 'normal'))}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold border transition-all cursor-pointer ${
                      viewMode === 'split'
                        ? 'bg-white text-black border-white'
                        : 'bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border-zinc-700'
                    }`}
                  >
                    <Split className="w-3 h-3" />
                    <span>{isEs ? 'Comparar' : 'Compare'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPreviewModal(false)}
                    className="p-1.5 bg-zinc-800 hover:bg-zinc-700 text-white rounded-full transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="flex flex-col items-center justify-center">
                <div className="relative bg-white rounded-xl shadow-2xl border border-zinc-500 overflow-hidden flex items-center justify-center w-[280px] sm:w-[340px] h-[380px] sm:h-[430px] select-none">
                  {isLoadingThumbnails ? (
                    <div className="flex flex-col items-center justify-center text-zinc-500 gap-2">
                      <Loader2 className="w-6 h-6 animate-spin text-black" />
                      <span className="text-[11px] font-mono font-bold text-zinc-700">
                        {isEs ? 'Renderizando visor...' : 'Rendering viewer...'}
                      </span>
                    </div>
                  ) : thumbnails.find((t) => t.pageNum === previewPageNum) ? (
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={thumbnails.find((t) => t.pageNum === previewPageNum)?.dataUrl}
                        alt={`Pág ${previewPageNum}`}
                        className="w-full h-full object-contain select-none pointer-events-none"
                      />
                      {viewMode === 'split' && (
                        <>
                          <div
                            className="absolute inset-0 overflow-hidden pointer-events-none"
                            style={{ clipPath: `inset(0 ${100 - splitPosition}% 0 0)` }}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={thumbnails.find((t) => t.pageNum === previewPageNum)?.dataUrl}
                              alt="Original"
                              className="w-full h-full object-contain select-none"
                            />
                            <div className="absolute top-2 left-2 bg-black/80 text-emerald-400 font-mono text-[9px] font-bold px-2 py-0.5 rounded border border-emerald-500/30">
                              Original (Vector)
                            </div>
                          </div>
                          <div
                            className="absolute inset-0 overflow-hidden pointer-events-none"
                            style={{ clipPath: `inset(0 0 0 ${splitPosition}%)` }}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={thumbnails.find((t) => t.pageNum === previewPageNum)?.dataUrl}
                              alt="Optimizado"
                              className="w-full h-full object-contain select-none opacity-95"
                            />
                            <div className="absolute top-2 right-2 bg-black/80 text-white font-mono text-[9px] font-bold px-2 py-0.5 rounded border border-white/20">
                              Optimizado (Deflate 9)
                            </div>
                          </div>
                          <div
                            className="absolute top-0 bottom-0 w-1 bg-white cursor-ew-resize z-20 shadow-[0_0_10px_rgba(255,255,255,0.8)]"
                            style={{ left: `${splitPosition}%` }}
                          >
                            <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-6 h-6 rounded-full bg-white text-black text-[9px] font-bold flex items-center justify-center shadow-lg border border-zinc-400">
                              ↔
                            </div>
                          </div>
                          <input
                            type="range"
                            min="5"
                            max="95"
                            value={splitPosition}
                            onChange={(e) => setSplitPosition(Number(e.target.value))}
                            className="absolute inset-0 opacity-0 cursor-ew-resize z-30"
                          />
                        </>
                      )}
                    </>
                  ) : (
                    <span className="text-xs font-mono text-zinc-600">
                      {isEs ? 'Vista previa no disponible' : 'Preview not available'}
                    </span>
                  )}
                </div>

                {totalPages > 1 && (
                  <div className="flex items-center gap-3 mt-3 bg-zinc-900 border border-zinc-700/80 px-3 py-1 rounded-full text-xs font-mono text-zinc-300 shadow-md">
                    <button
                      type="button"
                      onClick={() => setPreviewPageNum((p) => Math.max(1, p - 1))}
                      disabled={previewPageNum <= 1}
                      className="px-2 py-0.5 hover:text-white disabled:opacity-30 font-bold cursor-pointer"
                    >
                      ◀
                    </button>
                    <span className="font-bold text-white text-[11px]">
                      {previewPageNum} / {totalPages}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPreviewPageNum((p) => Math.min(totalPages, p + 1))}
                      disabled={previewPageNum >= totalPages}
                      className="px-2 py-0.5 hover:text-white disabled:opacity-30 font-bold cursor-pointer"
                    >
                      ▶
                    </button>
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
