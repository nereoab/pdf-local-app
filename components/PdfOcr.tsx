'use client';
/* eslint-disable @next/next/no-img-element */

import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { ToolPageHeading } from '@/components/ToolSeoHelpers';
import {
  ScanText,
  Loader2,
  ShieldCheck,
  ArrowLeft,
  Sparkles,
  FileText,
  Trash2,
  Plus,
  CheckCircle2,
  Copy,
  Check,
  FileSearch,
  Globe,
  Layers,
  Contrast,
  Eye,
  EyeOff,
  FileCode,
  RotateCw,
  Lightbulb,
  Lock,
  Unlock,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Tag,
  ZoomIn,
  ZoomOut,
  Sliders,
  Cpu,
  FileDown,
  Maximize2,
  Minimize2,
  Search,
  Share2,
  Download,
  X,
  StopCircle,
} from 'lucide-react';
import { useFileStore } from '@/store/useFileStore';
import { useLanguage } from '@/context/LanguageContext';
import { toast } from 'sonner';
import Link from 'next/link';
import { motion } from 'framer-motion';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { OcrWorkerOptions, OcrWorkerResult } from '@/workers/pdf-ocr.worker';
import { OcrPageSummary, mergeOcrPageTexts, parseOcrPageRange } from '@/lib/pdf-ocr-helpers';
import {
  buildLocalPdfjsParams,
  computeCappedViewportScale,
  destroyPdfDocument,
  getPdfjsAssetBaseUrl,
} from '@/lib/pdfjs-client';
import FoliarSuccessView from '@/components/FoliarSuccessView';
import { createDocxFromOcrText } from '@/utils/ocr-docx-exporter';

const LANG_LABELS: Record<string, { es: string; en: string }> = {
  spa: { es: 'Español', en: 'Spanish' },
  'spa+eng': { es: 'Español + Inglés (Bilingüe)', en: 'Spanish + English (Bilingual)' },
  eng: { es: 'Inglés', en: 'English' },
  fra: { es: 'Francés', en: 'French' },
  deu: { es: 'Alemán', en: 'German' },
  por: { es: 'Portugués', en: 'Portuguese' },
  ita: { es: 'Italiano', en: 'Italian' },
  chi_sim: { es: 'Chino Simplificado', en: 'Chinese (Simplified)' },
  jpn: { es: 'Japonés', en: 'Japanese' },
  ara: { es: 'Árabe', en: 'Arabic' },
  rus: { es: 'Ruso', en: 'Russian' },
};

type RightTab = 'config' | 'text';
type ZoomMode = 'fit-width' | 'fit-page' | 'manual';
type PageScopeMode = 'all' | 'current' | 'custom';

interface CompletedOcrState {
  downloadUrl: string;
  filename: string;
  fileSize?: string;
  outputFormat: 'pdf' | 'docx' | 'txt' | 'json';
  rawBlob?: Blob;
  processedPagesCount?: number;
  ocrLanguageName?: string;
  stats?: {
    totalPages: number;
    totalWords: number;
    avgConfidence: number;
    deskewedCount: number;
    processingTimeMs: number;
    ocrEngine?: string;
  };
}

export default function PdfOcr() {
  const { lang } = useLanguage();
  const isEs = lang === 'es';

  const globalFile = useFileStore((s) => s.globalFile);
  const setGlobalFile = useFileStore((s) => s.setGlobalFile);

  const [file, setFile] = useState<File | null>(globalFile);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progressMsg, setProgressMsg] = useState('');
  const [progressPercent, setProgressPercent] = useState(0);

  const [totalPages, setTotalPages] = useState(0);
  const [miniThumbnails, setMiniThumbnails] = useState<{ pageNum: number; dataUrl: string }[]>([]);
  const [processedPages, setProcessedPages] = useState<Set<number>>(new Set());
  const [activePageInOcr, setActivePageInOcr] = useState<number | null>(null);
  const [isLoadingDoc, setIsLoadingDoc] = useState(false);

  // Contraseña (input separado del password enviado para evitar re-renders por tecla)
  const [needsPassword, setNeedsPassword] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [submittedPassword, setSubmittedPassword] = useState<string | undefined>(undefined);
  const [showPassword, setShowPassword] = useState(false);

  // Configuración OCR
  const [ocrEngine, setOcrEngine] = useState<'tesseract' | 'paddleocr'>('tesseract');
  const [ocrLang, setOcrLang] = useState(isEs ? 'spa' : 'eng');
  const [outputFormat, setOutputFormat] = useState<'pdf' | 'docx' | 'txt' | 'json'>('pdf');
  const [pageScope, setPageScope] = useState<PageScopeMode>('all');
  const [customPageRange, setCustomPageRange] = useState('1');
  const [enhanceContrast, setEnhanceContrast] = useState(false);
  const [autoDeskew, setAutoDeskew] = useState(true);
  const [numericMode, setNumericMode] = useState(false);
  const [textOpacity, setTextOpacity] = useState(0);
  const [manualRotations, setManualRotations] = useState<Record<number, number>>({});

  // Metadatos
  const [metaTitle, setMetaTitle] = useState('');
  const [metaAuthor, setMetaAuthor] = useState('');
  const [metaSubject, setMetaSubject] = useState('');
  const [showAdvancedMeta, setShowAdvancedMeta] = useState(false);

  // Visor HD, Zoom, Pantalla Completa & Búsqueda
  const [currentViewPage, setCurrentViewPage] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [viewerHiResImage, setViewerHiResImage] = useState<string | null>(null);
  const [isRenderingPage, setIsRenderingPage] = useState(false);
  const [pageDimsPt, setPageDimsPt] = useState<{ width: number; height: number }>({
    width: 595,
    height: 842,
  });
  const [zoomMode, setZoomMode] = useState<ZoomMode>('fit-width');
  const [manualScale, setManualScale] = useState(1.3);
  const [viewerViewport, setViewerViewport] = useState<{ width: number; height: number }>({
    width: 780,
    height: 660,
  });
  const [viewerHighContrast, setViewerHighContrast] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Inspector OCR en vivo (bounding boxes + búsqueda + texto editable)
  const [rightTab, setRightTab] = useState<RightTab>('config');
  const [ocrPagesData, setOcrPagesData] = useState<Record<number, OcrPageSummary>>({});
  const [editedPageTexts, setEditedPageTexts] = useState<Record<number, string>>({});
  const [textViewMode, setTextViewMode] = useState<'page' | 'all'>('page');
  const [showWordOverlay, setShowWordOverlay] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [hoveredWord, setHoveredWord] = useState<{ text: string; confidence: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const [isGeneratingDocx, setIsGeneratingDocx] = useState(false);

  // Resultado final & Vista compartir
  const [completedResult, setCompletedResult] = useState<CompletedOcrState | null>(null);
  const [showShareView, setShowShareView] = useState(false);

  // Drag & Drop y Heurística
  const [isDropzoneDragging, setIsDropzoneDragging] = useState(false);
  const [hasNativeText, setHasNativeText] = useState(false);
  const [avgNativeChars, setAvgNativeChars] = useState(0);
  const [dismissedNativeTextWarning, setDismissedNativeTextWarning] = useState(false);

  // Refs
  const topContainerRef = useRef<HTMLDivElement>(null);
  const viewerScrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pdfDocRef = useRef<PDFDocumentProxy | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const cancelThumbsRef = useRef<boolean>(false);
  const loadedKeyRef = useRef<string | null>(null);
  const pageCacheRef = useRef<Map<string, { url: string; widthPt: number; heightPt: number }>>(
    new Map(),
  );
  const completedUrlRef = useRef<string | null>(null);

  // Revocar ObjectURL anterior y limpiar recursos al desmontar
  useEffect(() => {
    const prev = completedUrlRef.current;
    const next = completedResult?.downloadUrl ?? null;
    if (prev && prev !== next) {
      URL.revokeObjectURL(prev);
    }
    completedUrlRef.current = next;
  }, [completedResult]);

  useEffect(() => {
    if (completedResult && showShareView && topContainerRef.current) {
      const timer = setTimeout(() => {
        topContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
      return () => clearTimeout(timer);
    }
  }, [completedResult, showShareView]);

  useEffect(() => {
    return () => {
      cancelThumbsRef.current = true;
      if (completedUrlRef.current) {
        URL.revokeObjectURL(completedUrlRef.current);
      }
      if (workerRef.current) {
        workerRef.current.terminate();
        workerRef.current = null;
      }
      const doc = pdfDocRef.current;
      pdfDocRef.current = null;
      void destroyPdfDocument(doc);
    };
  }, []);

  // Medir contenedor del visor con ResizeObserver
  useEffect(() => {
    const el = viewerScrollRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 100 && rect.height > 100) {
        setViewerViewport({ width: rect.width, height: rect.height });
      }
    };
    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, [file, isFullscreen, showShareView]);

  const effectiveScale = useMemo(() => {
    const padW = viewerViewport.width < 640 ? 20 : 40;
    const padH = 36;
    const fitWScale = Math.max(0.45, (viewerViewport.width - padW) / Math.max(1, pageDimsPt.width));
    const fitPScale = Math.max(
      0.35,
      Math.min(fitWScale, (viewerViewport.height - padH) / Math.max(1, pageDimsPt.height)),
    );
    if (zoomMode === 'fit-width') return Math.min(2.4, fitWScale);
    if (zoomMode === 'fit-page') return Math.min(2.4, fitPScale);
    return Math.max(0.4, Math.min(2.6, manualScale));
  }, [zoomMode, manualScale, viewerViewport, pageDimsPt]);

  const displayWidthPx = Math.round(pageDimsPt.width * effectiveScale);
  const displayHeightPx = Math.round(pageDimsPt.height * effectiveScale);

  // Ctrl + Wheel Zoom
  useEffect(() => {
    const el = viewerScrollRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.14 : -0.14;
      setZoomMode('manual');
      setManualScale((prev) => {
        const base = zoomMode === 'manual' ? prev : effectiveScale;
        return Math.max(0.45, Math.min(2.6, +(base + delta).toFixed(2)));
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomMode, effectiveScale]);

  // Escape para salir de pantalla completa
  useEffect(() => {
    if (!isFullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isFullscreen]);

  // Cargar PDF una sola vez por archivo/contraseña y generar miniaturas
  const loadPdfDocument = useCallback(
    async (selectedFile: File, password?: string) => {
      cancelThumbsRef.current = true;
      await new Promise((r) => setTimeout(r, 20));
      cancelThumbsRef.current = false;

      setIsLoadingDoc(true);
      setNeedsPassword(false);
      setMiniThumbnails([]);
      pageCacheRef.current.clear();
      setViewerHiResImage(null);
      setOcrPagesData({});
      setEditedPageTexts({});
      setProcessedPages(new Set());
      setManualRotations({});
      setCompletedResult(null);
      setShowShareView(false);

      if (pdfDocRef.current) {
        const prev = pdfDocRef.current;
        pdfDocRef.current = null;
        await destroyPdfDocument(prev);
      }

      try {
        const pdfjsLib = await import('pdfjs-dist');
        const baseUrl = getPdfjsAssetBaseUrl();
        pdfjsLib.GlobalWorkerOptions.workerSrc = `${baseUrl}/pdf.worker.min.mjs`;

        const buffer = await selectedFile.arrayBuffer();
        const params = {
          ...buildLocalPdfjsParams(buffer, baseUrl, { stopAtErrors: false }),
          ...(password ? { password } : {}),
        };

        const pdfDoc = await pdfjsLib.getDocument(params).promise;
        pdfDocRef.current = pdfDoc;

        const n = pdfDoc.numPages;
        setTotalPages(n);
        setCurrentViewPage(1);
        setPageInput('1');
        setCustomPageRange(`1-${n}`);

        const firstPage = await pdfDoc.getPage(1);
        const vp1 = firstPage.getViewport({ scale: 1 });
        setPageDimsPt({ width: vp1.width, height: vp1.height });

        // Heurística de detección de texto digital nativo
        try {
          const sampleCount = Math.min(3, n);
          let totalChars = 0;
          for (let pi = 1; pi <= sampleCount; pi++) {
            const page = await pdfDoc.getPage(pi);
            const textContent = await page.getTextContent();
            const pageChars = textContent.items
              .map((item: any) => item.str || '')
              .join(' ')
              .trim().length;
            totalChars += pageChars;
          }
          const avg = totalChars / sampleCount;
          setHasNativeText(avg > 50);
          setAvgNativeChars(Math.round(avg));
        } catch {
          setHasNativeText(false);
        }

        setIsLoadingDoc(false);

        // Miniaturas streaming
        const thumbs: { pageNum: number; dataUrl: string }[] = [];
        const maxThumbs = Math.min(n, 30);
        for (let p = 1; p <= maxThumbs; p++) {
          if (cancelThumbsRef.current) return;
          try {
            const pg = await pdfDoc.getPage(p);
            const vp = pg.getViewport({ scale: 0.24 });
            const cv = document.createElement('canvas');
            cv.width = Math.max(1, Math.round(vp.width));
            cv.height = Math.max(1, Math.round(vp.height));
            const ctx = cv.getContext('2d', { alpha: false });
            if (ctx) {
              ctx.fillStyle = '#FFFFFF';
              ctx.fillRect(0, 0, cv.width, cv.height);
              await pg.render({
                canvasContext: ctx,
                viewport: vp,
              } as unknown as Parameters<typeof pg.render>[0]).promise;
              thumbs.push({ pageNum: p, dataUrl: cv.toDataURL('image/jpeg', 0.72) });
              if (!cancelThumbsRef.current) {
                setMiniThumbnails([...thumbs]);
              }
            }
            cv.width = 0;
            cv.height = 0;
            pg.cleanup();
          } catch {
            // ignore thumbnail error
          }
        }
      } catch (err: unknown) {
        const pdfErr = err as { name?: string; message?: string; code?: number };
        if (
          pdfErr?.name === 'PasswordException' ||
          pdfErr?.code === 1 ||
          pdfErr?.message?.toLowerCase().includes('password')
        ) {
          setNeedsPassword(true);
          if (password) {
            toast.error(isEs ? 'Contraseña incorrecta' : 'Incorrect password');
          }
        } else {
          console.error('Error cargando PDF en OCR:', err);
          toast.error(isEs ? 'Error al cargar el PDF.' : 'Error loading PDF.');
        }
        setIsLoadingDoc(false);
      }
    },
    [isEs],
  );

  useEffect(() => {
    if (!file) return;
    const key = `${file.name}:${file.size}:${file.lastModified}:${submittedPassword || ''}`;
    if (loadedKeyRef.current === key) return;
    loadedKeyRef.current = key;
    const timer = setTimeout(() => {
      void loadPdfDocument(file, submittedPassword);
    }, 0);
    return () => clearTimeout(timer);
  }, [file, submittedPassword, loadPdfDocument]);

  const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
  const renderResolutionTier = useMemo(() => {
    const target = effectiveScale * dpr;
    if (target <= 1.8) return 1.8;
    if (target <= 2.4) return 2.4;
    return 3.2;
  }, [effectiveScale, dpr]);

  const currentManualRot = manualRotations[currentViewPage] || 0;

  // Renderizado HD de la página activa reutilizando pdfDocRef
  useEffect(() => {
    const pdfDoc = pdfDocRef.current;
    if (!pdfDoc || !file || totalPages === 0 || currentViewPage < 1 || needsPassword) {
      return;
    }

    setPageInput(currentViewPage.toString());
    const cacheKey = `${currentViewPage}@${renderResolutionTier}@${currentManualRot}`;
    const cached = pageCacheRef.current.get(cacheKey);
    if (cached) {
      setPageDimsPt({ width: cached.widthPt, height: cached.heightPt });
      setViewerHiResImage(cached.url);
      return;
    }

    let isMounted = true;
    setIsRenderingPage(true);

    (async () => {
      try {
        const page = await pdfDoc.getPage(currentViewPage);
        if (!isMounted) return;

        const baseRotate = page.rotate || 0;
        const baseVp = page.getViewport({
          scale: 1,
          rotation: baseRotate + currentManualRot,
        });
        setPageDimsPt({ width: baseVp.width, height: baseVp.height });

        const safeScale = computeCappedViewportScale(
          baseVp.width,
          baseVp.height,
          renderResolutionTier,
          3200,
        );
        const vp = page.getViewport({
          scale: safeScale,
          rotation: baseRotate + currentManualRot,
        });

        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(vp.width));
        canvas.height = Math.max(1, Math.round(vp.height));
        const ctx = canvas.getContext('2d', { alpha: false });
        if (ctx) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({
            canvasContext: ctx,
            viewport: vp,
          } as unknown as Parameters<typeof page.render>[0]).promise;
          if (isMounted) {
            const dataUrl = canvas.toDataURL('image/png');
            if (pageCacheRef.current.size > 14) {
              const oldest = pageCacheRef.current.keys().next().value;
              if (oldest) pageCacheRef.current.delete(oldest);
            }
            pageCacheRef.current.set(cacheKey, {
              url: dataUrl,
              widthPt: baseVp.width,
              heightPt: baseVp.height,
            });
            setViewerHiResImage(dataUrl);
          }
        }
        canvas.width = 0;
        canvas.height = 0;
        page.cleanup();
      } catch (e) {
        console.error('Error al renderizar página OCR:', e);
      } finally {
        if (isMounted) setIsRenderingPage(false);
      }
    })();

    return () => {
      isMounted = false;
    };
  }, [file, currentViewPage, totalPages, needsPassword, renderResolutionTier, currentManualRot]);

  const handleDropzoneDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDropzoneDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const dropped = e.dataTransfer.files[0];
      if (dropped.type !== 'application/pdf' && !dropped.name.toLowerCase().endsWith('.pdf')) {
        toast.error(isEs ? 'Selecciona un archivo PDF válido' : 'Select a valid PDF file');
        return;
      }
      setSubmittedPassword(undefined);
      setPasswordInput('');
      setFile(dropped);
      setGlobalFile(dropped);
      setDismissedNativeTextWarning(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const f = e.target.files[0];
      setSubmittedPassword(undefined);
      setPasswordInput('');
      setFile(f);
      setGlobalFile(f);
      setDismissedNativeTextWarning(false);
    }
    e.target.value = '';
  };

  const handleRemoveFile = () => {
    cancelThumbsRef.current = true;
    loadedKeyRef.current = null;
    if (workerRef.current) {
      workerRef.current.terminate();
      workerRef.current = null;
    }
    const doc = pdfDocRef.current;
    pdfDocRef.current = null;
    void destroyPdfDocument(doc);

    setIsProcessing(false);
    setFile(null);
    setGlobalFile(null);
    setMiniThumbnails([]);
    setTotalPages(0);
    setCurrentViewPage(1);
    setPageInput('1');
    setViewerHiResImage(null);
    pageCacheRef.current.clear();
    setOcrPagesData({});
    setEditedPageTexts({});
    setProcessedPages(new Set());
    setHasNativeText(false);
    setAvgNativeChars(0);
    setDismissedNativeTextWarning(false);
    setCompletedResult(null);
    setShowShareView(false);
    setManualRotations({});
    setSearchQuery('');
    setPasswordInput('');
    setSubmittedPassword(undefined);
    setNeedsPassword(false);
    setRightTab('config');
  };

  const formatFileSize = (bytes: number) => {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  // Texto combinado actual (incluyendo cualquier corrección manual del usuario)
  const fullMergedText = useMemo(() => {
    return mergeOcrPageTexts(editedPageTexts);
  }, [editedPageTexts]);

  const activeTextValue = useMemo(() => {
    if (textViewMode === 'page') {
      return editedPageTexts[currentViewPage] ?? '';
    }
    return fullMergedText;
  }, [textViewMode, editedPageTexts, currentViewPage, fullMergedText]);

  const handleActiveTextChange = (value: string) => {
    if (textViewMode === 'page') {
      setEditedPageTexts((prev) => ({ ...prev, [currentViewPage]: value }));
    } else {
      // Si edita el bloque completo, actualizar o mantener mapa limpio
      const pageRegex = /---\s*(?:PÁGINA|PAGINA|PAGE)\s*(\d+)\s*---/gi;
      const matches = Array.from(value.matchAll(pageRegex));
      if (matches.length > 0) {
        const nextMap: Record<number, string> = {};
        for (let i = 0; i < matches.length; i++) {
          const pNum = parseInt(matches[i][1], 10);
          const start = matches[i].index! + matches[i][0].length;
          const end = i < matches.length - 1 ? matches[i + 1].index! : value.length;
          if (!Number.isNaN(pNum)) {
            nextMap[pNum] = value.slice(start, end).trim();
          }
        }
        setEditedPageTexts(nextMap);
      } else {
        setEditedPageTexts({ [currentViewPage]: value });
      }
    }
  };

  const handleCopyText = async () => {
    const txt = textViewMode === 'page' ? editedPageTexts[currentViewPage] || '' : fullMergedText;
    if (!txt.trim()) return;
    try {
      await navigator.clipboard.writeText(txt);
      setCopied(true);
      toast.success(isEs ? 'Texto copiado al portapapeles' : 'Text copied to clipboard');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error(isEs ? 'No se pudo copiar al portapapeles' : 'Failed to copy text');
    }
  };

  const handleDownloadWord = async () => {
    if (!fullMergedText.trim()) {
      toast.error(
        isEs
          ? 'No hay texto reconocido disponible para Word.'
          : 'No recognized text available for Word.',
      );
      return;
    }
    setIsGeneratingDocx(true);
    try {
      const filePrefix = file?.name.replace(/\.[^/.]+$/, '') || 'Documento';
      const docxBlob = await createDocxFromOcrText(fullMergedText, {
        title: metaTitle || filePrefix,
        author: metaAuthor || 'PDFBlack',
        subject:
          metaSubject || (isEs ? 'Reconocimiento Óptico OCR' : 'Optical Character Recognition'),
        engineName: ocrEngine === 'paddleocr' ? 'PaddleOCR AI' : 'Tesseract v5',
      });
      const url = URL.createObjectURL(docxBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${filePrefix}_OCR_Editable.docx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      toast.success(
        isEs
          ? '¡Documento Word (.docx) descargado con éxito!'
          : 'Word (.docx) document downloaded successfully!',
      );
    } catch (err) {
      console.error('Error al generar DOCX:', err);
      toast.error(isEs ? 'Error al generar documento Word' : 'Error generating Word document');
    } finally {
      setIsGeneratingDocx(false);
    }
  };

  const handleDownloadTxt = () => {
    if (!fullMergedText.trim()) return;
    const filePrefix = file?.name.replace(/\.[^/.]+$/, '') || 'Documento';
    const blob = new Blob([fullMergedText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${filePrefix}_TextoExtraido.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };

  const handlePrimaryDownload = () => {
    if (!completedResult) return;
    const a = document.createElement('a');
    a.href = completedResult.downloadUrl;
    a.download = completedResult.filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  // Páginas seleccionadas para OCR
  const selectedPagesSet = useMemo(() => {
    if (pageScope === 'all') {
      const s = new Set<number>();
      for (let i = 1; i <= totalPages; i++) s.add(i);
      return s;
    }
    if (pageScope === 'current') {
      return totalPages > 0 ? new Set([currentViewPage]) : new Set<number>();
    }
    return parseOcrPageRange(customPageRange, totalPages);
  }, [pageScope, customPageRange, totalPages, currentViewPage]);

  // Búsqueda en vivo dentro de los resultados OCR
  const normalizedQuery = searchQuery.trim().toLowerCase();
  const searchMatchingPages = useMemo(() => {
    if (!normalizedQuery) return [];
    return Object.values(ocrPagesData)
      .filter((pg) => pg.text.toLowerCase().includes(normalizedQuery))
      .map((pg) => pg.pageNum)
      .sort((a, b) => a - b);
  }, [ocrPagesData, normalizedQuery]);

  const currentPageOcr = ocrPagesData[currentViewPage];
  const currentSearchMatchCount = useMemo(() => {
    if (!normalizedQuery || !currentPageOcr) return 0;
    return currentPageOcr.words.filter((w) => w.text.toLowerCase().includes(normalizedQuery))
      .length;
  }, [normalizedQuery, currentPageOcr]);

  const handleCancelOcr = () => {
    if (workerRef.current) {
      workerRef.current.terminate();
      workerRef.current = null;
    }
    setIsProcessing(false);
    setActivePageInOcr(null);
    setProgressMsg('');
    toast.info(isEs ? 'Proceso OCR cancelado' : 'OCR process canceled');
  };

  const handleRotateCurrentPage = () => {
    const nextRot = ((manualRotations[currentViewPage] || 0) + 90) % 360;
    setManualRotations((prev) => ({ ...prev, [currentViewPage]: nextRot }));
    // Clear stale bounding box overlay for this page since orientation changed
    setOcrPagesData((prev) => {
      if (!prev[currentViewPage]) return prev;
      const copy = { ...prev };
      delete copy[currentViewPage];
      return copy;
    });
  };

  const renderEngineSelector = (variant: 'banner' | 'compact') => {
    const isBanner = variant === 'banner';
    const engines = [
      {
        id: 'tesseract' as const,
        name: 'Tesseract v5',
        tech: 'LSTM • WASM',
        badge: isEs ? 'Recomendado para textos' : 'Best for text',
        badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
        shortDesc: isEs
          ? 'Ideal para libros, contratos, actas y documentos de texto estándar.'
          : 'Ideal for books, contracts, deeds, and standard text documents.',
        detailDesc: isEs
          ? 'Soporta +100 idiomas (incluido Español + Inglés), modo numérico para cifras y carga rápida con máxima estabilidad.'
          : 'Supports 100+ languages (incl. Spanish + English), numeric mode for figures, and fast, stable loading.',
        licenseLabel: isEs ? 'Gratis • Apache-2.0' : 'Free • Apache-2.0',
      },
      {
        id: 'paddleocr' as const,
        name: 'PaddleOCR AI',
        tech: 'ONNX Deep Learning',
        badge: isEs ? 'Mejor en tablas y sellos' : 'Best for tables & stamps',
        badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
        shortDesc: isEs
          ? 'Ideal para facturas con tablas, formularios, sellos y fotos inclinadas.'
          : 'Ideal for invoices with tables, forms, stamps, and angled photos.',
        detailDesc: isEs
          ? 'Red neuronal moderna (DBNet + SVTR) muy precisa en diseños complejos. Si no puede descargar el modelo, cambia a Tesseract.'
          : 'Modern neural network (DBNet + SVTR) with high accuracy on complex layouts. Auto-falls back to Tesseract if offline.',
        licenseLabel: isEs ? 'Gratis • MIT' : 'Free • MIT',
      },
    ];

    return (
      <div
        className={
          isBanner
            ? 'w-full bg-gradient-to-b from-[#15151c] to-[#0d0d12] border border-zinc-700/90 rounded-3xl p-4 sm:p-6 mb-5 shadow-2xl font-mono relative overflow-hidden'
            : 'space-y-2'
        }
      >
        {isBanner && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4 pb-3 border-b border-zinc-800">
            <div className="flex items-center gap-2.5">
              <div className="p-2 bg-zinc-900 border border-zinc-700 rounded-xl text-white shrink-0">
                <Cpu className="w-4 h-4 text-sky-400" />
              </div>
              <div>
                <h2 className="text-xs sm:text-sm font-extrabold text-white font-sans uppercase tracking-wide">
                  {isEs
                    ? '1. Elige el Motor de Reconocimiento OCR'
                    : '1. Choose Your OCR Recognition Engine'}
                </h2>
                <p className="text-[11px] text-zinc-400">
                  {isEs
                    ? 'Ambos motores son gratuitos, de código abierto y se ejecutan 100% en tu navegador.'
                    : 'Both engines are free, open-source, and run 100% locally in your browser.'}
                </p>
              </div>
            </div>
            <span className="self-start sm:self-center text-[10px] font-bold px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 whitespace-nowrap">
              ✓ {isEs ? '100% Gratis • Sin límites' : '100% Free • Unlimited'}
            </span>
          </div>
        )}

        {!isBanner && (
          <label className="text-[10px] text-zinc-400 uppercase tracking-wider block font-bold flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5 text-white" />
              {isEs ? 'Motor OCR (Gratis / Local):' : 'OCR Engine (Free / Local):'}
            </span>
          </label>
        )}

        <div
          className={`grid ${isBanner ? 'grid-cols-1 md:grid-cols-2 gap-3.5' : 'grid-cols-1 sm:grid-cols-2 gap-2'}`}
        >
          {engines.map((eng) => {
            const selected = ocrEngine === eng.id;
            return (
              <button
                key={eng.id}
                type="button"
                onClick={() => setOcrEngine(eng.id)}
                className={`text-left rounded-2xl border transition-all cursor-pointer flex flex-col justify-between ${
                  isBanner ? 'p-4' : 'p-2.5'
                } ${
                  selected
                    ? 'bg-zinc-800/95 border-white text-white shadow-[0_0_20px_rgba(255,255,255,0.08)] ring-1 ring-white/40'
                    : 'bg-zinc-900/60 border-zinc-800 text-zinc-300 hover:border-zinc-600 hover:bg-zinc-900'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                          selected ? 'border-white bg-white' : 'border-zinc-600'
                        }`}
                      >
                        {selected && <span className="w-1.5 h-1.5 rounded-full bg-black" />}
                      </span>
                      <span
                        className={`font-extrabold text-white truncate ${isBanner ? 'text-sm font-sans' : 'text-xs'}`}
                      >
                        {eng.name}
                      </span>
                    </div>
                    <span
                      className={`text-[9px] px-2 py-0.5 rounded-full border font-bold whitespace-nowrap ${eng.badgeClass}`}
                    >
                      {eng.badge}
                    </span>
                  </div>

                  <p
                    className={`${isBanner ? 'text-xs text-zinc-200 mb-1.5' : 'text-[10px] text-zinc-300'} leading-snug`}
                  >
                    {eng.shortDesc}
                  </p>

                  {isBanner && (
                    <p className="text-[11px] text-zinc-400 leading-relaxed">{eng.detailDesc}</p>
                  )}
                </div>

                <div
                  className={`flex items-center justify-between gap-2 ${
                    isBanner
                      ? 'mt-3 pt-2.5 border-t border-zinc-700/60 text-[10px]'
                      : 'mt-2 pt-1.5 border-t border-zinc-800 text-[9px]'
                  } text-zinc-400`}
                >
                  <span className="font-bold text-zinc-300">{eng.tech}</span>
                  <span className="text-emerald-400 font-semibold">{eng.licenseLabel}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  // Ejecutar OCR con streaming en tiempo real página por página
  const executeOcr = async () => {
    if (!file) {
      toast.error(
        isEs ? 'Sube un archivo PDF escaneado primero.' : 'Upload a scanned PDF file first.',
      );
      return;
    }
    if (selectedPagesSet.size === 0) {
      toast.error(
        isEs ? 'El rango de páginas seleccionado no es válido.' : 'Selected page range is invalid.',
      );
      return;
    }

    setIsProcessing(true);
    setProgressPercent(2);
    setProgressMsg(
      isEs ? 'Iniciando motor OCR Enterprise...' : 'Starting Enterprise OCR engine...',
    );
    setProcessedPages(new Set());
    setOcrPagesData({});
    setEditedPageTexts({});
    setCompletedResult(null);

    try {
      const buffer = await file.arrayBuffer();
      const filePrefix = file.name.replace(/\.[^/.]+$/, '');

      if (workerRef.current) {
        workerRef.current.terminate();
        workerRef.current = null;
      }

      const worker = new Worker(new URL('../workers/pdf-ocr.worker.ts', import.meta.url), {
        type: 'module',
      });
      workerRef.current = worker;

      const resolvedRange =
        pageScope === 'current'
          ? `${currentViewPage}`
          : pageScope === 'custom'
            ? customPageRange
            : `1-${totalPages}`;

      worker.onmessage = async (ev: MessageEvent<OcrWorkerResult>) => {
        const msg = ev.data;
        if (msg.type === 'progress') {
          setProgressPercent(msg.percent);
          setProgressMsg(msg.message);
          if (msg.currentPage) {
            setActivePageInOcr(msg.currentPage);
          }
          if (msg.fallbackToTesseract) {
            toast.warning(msg.message);
          }
        } else if (msg.type === 'page_complete') {
          setOcrPagesData((prev) => ({
            ...prev,
            [msg.pageNum]: {
              pageNum: msg.pageNum,
              text: msg.text,
              words: msg.words,
              confidence: msg.confidence,
              deskewAngle: msg.deskewAngle,
              canvasW: msg.canvasW,
              canvasH: msg.canvasH,
            },
          }));
          setEditedPageTexts((prev) => ({
            ...prev,
            [msg.pageNum]: msg.text,
          }));
          setProcessedPages((prev) => {
            const next = new Set(prev);
            next.add(msg.pageNum);
            return next;
          });
          setRightTab('text');
        } else if (msg.type === 'success') {
          setActivePageInOcr(null);

          const mimeMap: Record<string, string> = {
            pdf: 'application/pdf',
            docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            txt: 'text/plain;charset=utf-8',
            json: 'application/json',
          };

          let blob: Blob;
          let downloadFilename = msg.filename;

          if (msg.outputFormat === 'docx') {
            try {
              blob = await createDocxFromOcrText(msg.extractedText, {
                title: metaTitle || filePrefix,
                author: metaAuthor || 'PDFBlack',
                subject:
                  metaSubject ||
                  (isEs ? 'Reconocimiento Óptico OCR' : 'Optical Character Recognition'),
                engineName: msg.stats?.ocrEngine || 'Tesseract v5',
              });
              downloadFilename = `${filePrefix}_OCR_Editable.docx`;
            } catch (docErr) {
              console.error('Error empacando DOCX:', docErr);
              blob = new Blob([msg.outputBuffer], {
                type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
              });
            }
          } else {
            blob = new Blob([msg.outputBuffer], {
              type: mimeMap[msg.outputFormat] ?? 'application/octet-stream',
            });
          }

          const url = URL.createObjectURL(blob);
          const sizeFormatted = formatFileSize(blob.size);
          const langName = LANG_LABELS[ocrLang]?.[isEs ? 'es' : 'en'] || ocrLang;

          setCompletedResult({
            downloadUrl: url,
            filename: downloadFilename,
            fileSize: sizeFormatted,
            outputFormat: msg.outputFormat as 'pdf' | 'docx' | 'txt' | 'json',
            rawBlob: blob,
            processedPagesCount: msg.stats?.totalPages || selectedPagesSet.size,
            ocrLanguageName: langName,
            stats: msg.stats,
          });
          setRightTab('text');
          setShowWordOverlay(true);
          setIsFullscreen(false);
          setShowShareView(true);

          toast.success(
            isEs
              ? '¡OCR completado! Tu documento está listo para descargar.'
              : 'OCR completed! Your document is ready to download.',
          );
          setIsProcessing(false);
          setProgressMsg('');
          worker.terminate();
          workerRef.current = null;
        } else if (msg.type === 'error') {
          toast.error(isEs ? `Error de OCR: ${msg.message}` : `OCR error: ${msg.message}`);
          setIsProcessing(false);
          setActivePageInOcr(null);
          setProgressMsg('');
          worker.terminate();
          workerRef.current = null;
        }
      };

      const workerOpts: OcrWorkerOptions = {
        filePrefix,
        pdfBuffer: buffer,
        ocrLang,
        ocrEngine,
        outputFormat,
        pageScope: pageScope === 'all' ? 'all' : 'custom',
        customPageRange: resolvedRange,
        totalPages,
        textOpacity,
        numericMode,
        enhanceContrast,
        autoDeskew,
        manualRotations,
        metaTitle: metaTitle || `${filePrefix} — OCR`,
        metaAuthor: metaAuthor || '',
        metaSubject: metaSubject || (isEs ? 'Documento con OCR' : 'OCR Document'),
        pdfPassword: submittedPassword,
        langUi: isEs ? 'es' : 'en',
      };

      worker.postMessage(workerOpts, [buffer]);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      toast.error(isEs ? `Error: ${message}` : `Error: ${message}`);
      setIsProcessing(false);
      setActivePageInOcr(null);
      setProgressMsg('');
    }
  };

  return (
    <div
      ref={topContainerRef}
      className="w-full max-w-[1440px] mx-auto min-h-[calc(100vh-100px)] flex flex-col justify-start"
    >
      <input
        type="file"
        accept=".pdf"
        className="hidden"
        ref={fileInputRef}
        onChange={handleFileChange}
      />

      {/* HEADER SUPERIOR */}
      <div className="w-full flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-[#0d0d12] border border-zinc-700 px-5 sm:px-6 py-4 rounded-2xl mb-5 shadow-2xl font-mono relative overflow-hidden">
        <div className="absolute top-0 inset-x-0 h-[1px] bg-gradient-to-r from-transparent via-white/20 to-transparent pointer-events-none" />
        <div className="flex items-center gap-4">
          <Link
            href={isEs ? '/editar' : '/en/edit'}
            className="flex items-center gap-2 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 hover:text-white px-3.5 py-2 rounded-xl text-xs font-mono transition-all border border-zinc-700"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-white" /> {isEs ? 'Volver' : 'Back'}
          </Link>
          <div className="hidden sm:block h-5 w-px bg-zinc-700" />
          <div className="flex flex-col">
            <span className="text-[10px] text-zinc-400 font-mono uppercase tracking-wider">
              {isEs
                ? '006 / RECONOCIMIENTO ÓPTICO DE CARACTERES (OCR)'
                : '006 / OPTICAL CHARACTER RECOGNITION (OCR)'}
            </span>
            <ToolPageHeading className="text-lg sm:text-xl md:text-2xl font-extrabold text-white tracking-tight flex items-center gap-2.5 font-sans uppercase">
              <ScanText className="w-6 h-6 text-white flex-shrink-0" />
              {isEs
                ? 'OCR PDF Gratis Online — Reconocer Texto en PDF'
                : 'OCR PDF Free Online — Make PDF Searchable'}
            </ToolPageHeading>
          </div>
        </div>

        {file && (
          <div className="flex items-center gap-2.5">
            <div className="bg-zinc-900 border border-zinc-700 px-3.5 py-2 rounded-xl flex items-center gap-2 shadow-sm text-xs font-mono text-white">
              <FileText className="w-4 h-4 text-zinc-300 shrink-0" />
              <span className="truncate max-w-[180px] sm:max-w-[260px] font-semibold">
                {file.name}
              </span>
              {totalPages > 0 && (
                <span className="text-[10px] text-zinc-400 hidden md:inline">
                  • {totalPages} {isEs ? 'págs' : 'pgs'}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={handleRemoveFile}
              className="p-2 bg-zinc-900 hover:bg-red-500/20 text-zinc-400 hover:text-red-400 border border-zinc-700 rounded-xl transition-all cursor-pointer"
              title={isEs ? 'Quitar archivo' : 'Remove file'}
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* PANTALLA DE CARGA (SELECCIÓN VISIBLE DE MOTOR + DROPZONE) */}
      {!file ? (
        <div className="w-full">
          {renderEngineSelector('banner')}

          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setIsDropzoneDragging(true);
            }}
            onDragLeave={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setIsDropzoneDragging(false);
            }}
            onDrop={handleDropzoneDrop}
            className={`w-full bg-gradient-to-b from-[#18181f] via-[#111116] to-[#0a0a0d] border ${
              isDropzoneDragging
                ? 'border-white bg-zinc-900/50'
                : 'border-zinc-600 hover:border-white'
            } rounded-3xl p-10 sm:p-14 flex flex-col items-center justify-center text-center shadow-2xl relative overflow-hidden group cursor-pointer transition-all duration-300 min-h-[430px]`}
          >
            <div className="absolute top-0 inset-x-0 h-[1px] bg-gradient-to-r from-transparent via-white/25 to-transparent pointer-events-none" />
            <div className="bg-zinc-900 p-5 rounded-2xl border border-zinc-700 group-hover:border-white group-hover:scale-105 transition-all text-white mb-5 shadow-md">
              <ScanText className="w-11 h-11 text-white" />
            </div>

            <div className="inline-flex items-center gap-2 px-3 py-1 bg-zinc-800 border border-zinc-600 rounded-full text-zinc-300 text-xs font-mono mb-4">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span>
                {isEs
                  ? `Motor activo: ${ocrEngine === 'paddleocr' ? 'PaddleOCR AI (ONNX)' : 'Tesseract v5 (LSTM)'} • 100% Local`
                  : `Active engine: ${ocrEngine === 'paddleocr' ? 'PaddleOCR AI (ONNX)' : 'Tesseract v5 (LSTM)'} • 100% Local`}
              </span>
            </div>

            <h2 className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-white tracking-tight mb-3 font-sans max-w-3xl leading-tight uppercase">
              {isEs
                ? 'Convierte PDF Escaneado en Texto Buscable y Editable'
                : 'Make Scanned PDFs Searchable & Editable with OCR'}
            </h2>
            <p className="text-zinc-400 text-xs sm:text-sm font-mono mb-7 max-w-xl leading-relaxed">
              {isEs
                ? 'Reconoce texto en vivo página por página, visualiza las palabras detectadas sobre el escaneo, edita el resultado y exporta a PDF Buscable (Ctrl+F), Word (.docx), TXT o JSON sin subir nada a la nube.'
                : 'Recognize text live page by page, inspect detected words right over the scan, edit output, and export Searchable PDF, Word (.docx), TXT, or JSON 100% locally.'}
            </p>

            <button
              type="button"
              className="bg-white text-black hover:bg-zinc-100 font-bold px-8 py-3.5 rounded-full font-sans text-xs sm:text-sm transition-all shadow-[0_0_20px_rgba(255,255,255,0.2)] flex items-center gap-2 cursor-pointer hover:scale-105"
            >
              <Plus className="w-4 h-4 text-black" />
              <span>{isEs ? '2. Seleccionar Archivo PDF' : '2. Select PDF File'}</span>
            </button>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-9 w-full max-w-3xl font-mono text-left">
              <div className="bg-[#121217] p-3.5 rounded-xl border border-zinc-800">
                <span className="text-emerald-400 font-bold text-xs block mb-1">
                  {isEs ? '✓ Inspector Visual en Vivo' : '✓ Live Visual Inspector'}
                </span>
                <span className="text-zinc-400 text-[11px] leading-tight">
                  {isEs
                    ? 'Compara el escaneo original lado a lado con el texto detectado, busca palabras y edita antes de exportar.'
                    : 'Compare original scans side-by-side with recognized text, search words, and edit before export.'}
                </span>
              </div>
              <div className="bg-[#121217] p-3.5 rounded-xl border border-zinc-800">
                <span className="text-emerald-400 font-bold text-xs block mb-1">
                  {isEs ? '✓ Auto-Deskew & Binarización' : '✓ Auto-Deskew & Binarization'}
                </span>
                <span className="text-zinc-400 text-[11px] leading-tight">
                  {isEs
                    ? 'Endereza hojas inclinadas, rota páginas de lado y limpia sombras oscuras con algoritmo Otsu.'
                    : 'Straightens tilted sheets, rotates sideways scans, and cleans dark shadows via Otsu.'}
                </span>
              </div>
              <div className="bg-[#121217] p-3.5 rounded-xl border border-zinc-800">
                <span className="text-emerald-400 font-bold text-xs block mb-1">
                  {isEs ? '✓ Privacidad Estricta en RAM' : '✓ Strict In-RAM Privacy'}
                </span>
                <span className="text-zinc-400 text-[11px] leading-tight">
                  {isEs
                    ? 'Tus documentos confidenciales nunca salen de tu ordenador; todo corre en WebAssembly local.'
                    : 'Confidential documents never leave your device; everything runs in local WebAssembly.'}
                </span>
              </div>
            </div>
          </motion.div>
        </div>
      ) : completedResult && showShareView ? (
        /* VISTA COMPLETA DE DESCARGA Y COMPARTIR (QR, DRIVE, WHATSAPP) */
        <div className="w-full space-y-4">
          <FoliarSuccessView
            completedResult={{
              downloadUrl: completedResult.downloadUrl,
              filename: completedResult.filename,
              fileSize:
                completedResult.fileSize ||
                (completedResult.rawBlob
                  ? formatFileSize(completedResult.rawBlob.size)
                  : undefined),
              rawBlob: completedResult.rawBlob,
            }}
            totalPages={completedResult.processedPagesCount || totalPages}
            modeText={
              completedResult.stats?.ocrEngine ||
              (ocrEngine === 'paddleocr' ? 'PaddleOCR AI (ONNX)' : 'Tesseract v5 (LSTM)')
            }
            toolName={isEs ? 'Reconocimiento OCR PDF' : 'PDF OCR Recognition'}
            badgeText={isEs ? 'OCR Completado' : 'OCR Completed'}
            successTitle={
              isEs ? '¡Documento Reconocido con Éxito!' : 'Document Recognized Successfully!'
            }
            downloadButtonText={
              completedResult.outputFormat === 'docx'
                ? isEs
                  ? 'Descargar Documento Word (.DOCX)'
                  : 'Download Word Document (.DOCX)'
                : completedResult.outputFormat === 'pdf'
                  ? isEs
                    ? 'Descargar PDF con OCR'
                    : 'Download Searchable PDF'
                  : isEs
                    ? `Descargar .${completedResult.outputFormat.toUpperCase()}`
                    : `Download .${completedResult.outputFormat.toUpperCase()}`
            }
            shareSubject={isEs ? 'documento con capa OCR' : 'OCR searchable document'}
            fallbackUrl={
              isEs ? 'https://pdf-black.com/editar/ocr' : 'https://pdf-black.com/en/ocr-pdf'
            }
            metricBadge={
              file && completedResult?.rawBlob ? (
                <span className="px-2 py-0.5 bg-blue-500/10 border border-blue-500/30 text-blue-300 rounded font-bold font-mono">
                  {formatFileSize(file.size)} → {formatFileSize(completedResult.rawBlob.size)}
                </span>
              ) : null
            }
            extraActions={
              <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs">
                <button
                  type="button"
                  onClick={() => setShowShareView(false)}
                  className="px-3.5 py-2 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border border-zinc-700 rounded-xl font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{isEs ? 'Volver al Inspector OCR' : 'Back to OCR Inspector'}</span>
                </button>
                <div className="flex items-center gap-2 flex-wrap">
                  {completedResult.outputFormat !== 'docx' && (
                    <button
                      type="button"
                      onClick={() => void handleDownloadWord()}
                      disabled={isGeneratingDocx}
                      className="px-3.5 py-2 bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 border border-blue-500/40 rounded-xl font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {isGeneratingDocx ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <FileDown className="w-3.5 h-3.5" />
                      )}
                      <span>{isEs ? 'Exportar Word (.DOCX)' : 'Export Word (.DOCX)'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleCopyText()}
                    className="px-3.5 py-2 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border border-zinc-700 rounded-xl font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    {copied ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {copied ? (isEs ? 'Copiado' : 'Copied') : isEs ? 'Copiar Texto' : 'Copy Text'}
                    </span>
                  </button>
                </div>
              </div>
            }
            onReset={handleRemoveFile}
          />
        </div>
      ) : (
        /* ── STUDIO DUAL-PANE OCR (VISOR AMPLIO + CONFIGURACIÓN / TEXTO EDITABLE) ── */
        <div className="w-full space-y-4">
          {/* AVISO INTELIGENCIA DOCUMENTAL (SI YA TIENE TEXTO NATIVO) */}
          {hasNativeText && !dismissedNativeTextWarning && (
            <div className="bg-zinc-900/90 border border-amber-500/30 rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-lg font-mono text-xs">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-amber-500/10 border border-amber-500/30 rounded-xl text-amber-400 shrink-0">
                  <Lightbulb className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-white font-bold block">
                    {isEs ? 'Texto digital ya detectado:' : 'Native digital text detected:'}
                  </span>
                  <span className="text-zinc-400 text-[11px]">
                    {isEs
                      ? `Este PDF ya tiene ~${avgNativeChars} caracteres/pág seleccionables. Usa OCR solo si contiene imágenes o sellos escaneados sin texto.`
                      : `This PDF already contains ~${avgNativeChars} selectable chars/page. Run OCR only for embedded scanned images or stamps.`}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDismissedNativeTextWarning(true)}
                className="self-end sm:self-center px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 rounded-xl text-[11px] font-bold border border-zinc-700 cursor-pointer shrink-0"
              >
                {isEs ? 'Entendido' : 'Dismiss'}
              </button>
            </div>
          )}

          {/* BARRA DE RESULTADO RÁPIDO CUANDO TERMINA EL OCR */}
          {completedResult && (
            <div className="bg-emerald-950/35 border border-emerald-500/40 rounded-2xl p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 font-mono text-xs shadow-xl">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-emerald-500/20 border border-emerald-500/40 rounded-xl text-emerald-400 shrink-0">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-white font-extrabold text-xs sm:text-sm font-sans">
                      {isEs ? '¡OCR Completado!' : 'OCR Complete!'}
                    </span>
                    {completedResult.stats && (
                      <span className="text-[10px] px-2 py-0.5 bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 rounded-full">
                        {completedResult.stats.totalWords} {isEs ? 'palabras' : 'words'} •{' '}
                        {completedResult.stats.avgConfidence.toFixed(0)}%{' '}
                        {isEs ? 'confianza' : 'confidence'}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-zinc-300 mt-0.5">
                    {isEs
                      ? 'Revisa las palabras resaltadas en el visor o edita el texto a la derecha antes de descargar.'
                      : 'Inspect highlighted words in the viewer or edit the text on the right before downloading.'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={handlePrimaryDownload}
                  className="px-4 py-2 bg-white hover:bg-zinc-200 text-black font-extrabold rounded-xl text-xs font-sans flex items-center gap-1.5 cursor-pointer shadow-lg"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>
                    {isEs
                      ? `Descargar .${completedResult.outputFormat.toUpperCase()}`
                      : `Download .${completedResult.outputFormat.toUpperCase()}`}
                  </span>
                </button>
                {completedResult.outputFormat !== 'docx' && (
                  <button
                    type="button"
                    onClick={() => void handleDownloadWord()}
                    disabled={isGeneratingDocx}
                    className="px-3 py-2 bg-blue-600/25 hover:bg-blue-600/40 text-blue-200 border border-blue-500/40 rounded-xl text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    <span>Word (.DOCX)</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowShareView(true)}
                  className="px-3 py-2 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border border-zinc-700 rounded-xl text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>{isEs ? 'Compartir / QR / Drive' : 'Share / QR / Drive'}</span>
                </button>
              </div>
            </div>
          )}

          {/* WORKSPACE PRINCIPAL LADO A LADO */}
          <div
            className={
              isFullscreen
                ? 'fixed inset-0 z-[100] bg-[#09090b] p-3 sm:p-4 flex flex-col gap-3 overflow-hidden'
                : 'w-full grid grid-cols-1 xl:grid-cols-12 gap-5 items-start'
            }
          >
            {/* COLUMNA IZQUIERDA: VISOR DE DOCUMENTO ESCANEADO + OVERLAY OCR */}
            <div
              className={
                isFullscreen ? 'flex-1 min-h-0 flex flex-col' : 'xl:col-span-7 flex flex-col'
              }
            >
              <div className="w-full flex-1 min-h-0 bg-gradient-to-b from-[#18181f] via-[#111116] to-[#0a0a0d] border border-zinc-700/80 rounded-3xl p-3.5 sm:p-5 shadow-2xl relative overflow-hidden flex flex-col">
                <div className="absolute top-0 inset-x-0 h-[1px] bg-gradient-to-r from-transparent via-white/25 to-transparent pointer-events-none" />

                {/* BARRA DE CONTROLES DEL VISOR */}
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3 pb-3 border-b border-zinc-800 font-mono text-xs shrink-0">
                  {/* Paginación */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <div className="flex items-center gap-0.5 bg-zinc-900 border border-zinc-700 px-2 py-1 rounded-xl text-white">
                      <button
                        type="button"
                        disabled={currentViewPage <= 1}
                        onClick={() => setCurrentViewPage(1)}
                        className="p-1 hover:bg-zinc-800 rounded-lg disabled:opacity-30 cursor-pointer"
                        title={isEs ? 'Primera página' : 'First page'}
                      >
                        <ChevronsLeft className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={currentViewPage <= 1}
                        onClick={() => setCurrentViewPage((p) => Math.max(1, p - 1))}
                        className="p-1 hover:bg-zinc-800 rounded-lg disabled:opacity-30 cursor-pointer"
                        title={isEs ? 'Página anterior' : 'Previous page'}
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <div className="flex items-center gap-1 px-1.5">
                        <input
                          type="number"
                          min={1}
                          max={totalPages || 1}
                          value={pageInput}
                          onChange={(e) => setPageInput(e.target.value)}
                          onBlur={() => {
                            const val = parseInt(pageInput, 10);
                            if (!isNaN(val) && val >= 1 && val <= totalPages) {
                              setCurrentViewPage(val);
                            } else {
                              setPageInput(currentViewPage.toString());
                            }
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              const val = parseInt(pageInput, 10);
                              if (!isNaN(val) && val >= 1 && val <= totalPages) {
                                setCurrentViewPage(val);
                              }
                            }
                          }}
                          className="w-10 bg-zinc-800 border border-zinc-600 rounded px-1 py-0.5 text-center text-xs text-white outline-none"
                        />
                        <span className="text-zinc-500">/</span>
                        <span className="text-zinc-300">{totalPages || 1}</span>
                      </div>
                      <button
                        type="button"
                        disabled={currentViewPage >= totalPages}
                        onClick={() => setCurrentViewPage((p) => Math.min(totalPages, p + 1))}
                        className="p-1 hover:bg-zinc-800 rounded-lg disabled:opacity-30 cursor-pointer"
                        title={isEs ? 'Página siguiente' : 'Next page'}
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={currentViewPage >= totalPages}
                        onClick={() => setCurrentViewPage(totalPages)}
                        className="p-1 hover:bg-zinc-800 rounded-lg disabled:opacity-30 cursor-pointer"
                        title={isEs ? 'Última página' : 'Last page'}
                      >
                        <ChevronsRight className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Botón rotar página escaneada */}
                    <button
                      type="button"
                      onClick={handleRotateCurrentPage}
                      disabled={isProcessing || needsPassword}
                      className={`px-2.5 py-1.5 rounded-xl border text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-40 ${
                        currentManualRot !== 0
                          ? 'bg-sky-500/20 border-sky-500/50 text-sky-300'
                          : 'bg-zinc-900 border-zinc-700 text-zinc-300 hover:text-white'
                      }`}
                      title={
                        isEs
                          ? 'Rotar esta página 90° antes de ejecutar OCR'
                          : 'Rotate this page 90° clockwise before running OCR'
                      }
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                      <span>
                        {currentManualRot !== 0
                          ? `${currentManualRot}°`
                          : isEs
                            ? 'Rotar'
                            : 'Rotate'}
                      </span>
                    </button>
                  </div>

                  {/* Zoom, Contraste, Overlay Palabras, Fullscreen */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setViewerHighContrast((v) => !v)}
                      className={`px-2 py-1.5 rounded-xl border text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                        viewerHighContrast
                          ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                          : 'bg-zinc-900 border-zinc-700 text-zinc-300 hover:text-white'
                      }`}
                      title={isEs ? 'Realzar contraste visual' : 'Enhance visual contrast'}
                    >
                      <Contrast className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">{isEs ? 'Nitidez' : 'Sharp'}</span>
                    </button>

                    {currentPageOcr && (
                      <button
                        type="button"
                        onClick={() => setShowWordOverlay((v) => !v)}
                        className={`px-2 py-1.5 rounded-xl border text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                          showWordOverlay
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
                            : 'bg-zinc-900 border-zinc-700 text-zinc-300 hover:text-white'
                        }`}
                        title={
                          isEs
                            ? 'Mostrar u ocultar recuadros sobre palabras reconocidas'
                            : 'Toggle OCR word bounding boxes'
                        }
                      >
                        {showWordOverlay ? (
                          <Eye className="w-3.5 h-3.5" />
                        ) : (
                          <EyeOff className="w-3.5 h-3.5" />
                        )}
                        <span className="hidden sm:inline">{isEs ? 'Palabras' : 'Words'}</span>
                      </button>
                    )}

                    <div className="flex items-center bg-zinc-900 border border-zinc-700 rounded-xl p-0.5 gap-0.5">
                      <button
                        type="button"
                        onClick={() => setZoomMode('fit-width')}
                        className={`px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                          zoomMode === 'fit-width'
                            ? 'bg-white text-black'
                            : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        {isEs ? 'Ancho' : 'Width'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setZoomMode('fit-page')}
                        className={`px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                          zoomMode === 'fit-page'
                            ? 'bg-white text-black'
                            : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        {isEs ? 'Página' : 'Page'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setZoomMode('manual');
                          setManualScale(Math.max(0.45, +(effectiveScale - 0.18).toFixed(2)));
                        }}
                        className="p-1 text-zinc-300 hover:text-white cursor-pointer"
                      >
                        <ZoomOut className="w-3.5 h-3.5" />
                      </button>
                      <span className="text-[10px] font-bold text-zinc-200 min-w-[38px] text-center">
                        {Math.round(effectiveScale * 100)}%
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setZoomMode('manual');
                          setManualScale(Math.min(2.6, +(effectiveScale + 0.18).toFixed(2)));
                        }}
                        className="p-1 text-zinc-300 hover:text-white cursor-pointer"
                      >
                        <ZoomIn className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => setIsFullscreen((v) => !v)}
                      className="p-1.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 rounded-xl cursor-pointer"
                      title={isFullscreen ? 'Esc' : isEs ? 'Pantalla completa' : 'Fullscreen'}
                    >
                      {isFullscreen ? (
                        <Minimize2 className="w-4 h-4" />
                      ) : (
                        <Maximize2 className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {/* BARRA DE BÚSQUEDA EN TEXTO OCR (CUANDO HAY PÁGINAS RECONOCIDAS) */}
                {Object.keys(ocrPagesData).length > 0 && (
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2 bg-zinc-950/90 border border-zinc-800 rounded-xl px-3 py-2 font-mono text-xs shrink-0">
                    <div className="flex items-center gap-2 flex-1 min-w-[180px]">
                      <Search className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder={
                          isEs
                            ? 'Buscar palabras en el documento reconocido...'
                            : 'Search words in recognized document...'
                        }
                        className="w-full bg-transparent text-xs text-white outline-none placeholder:text-zinc-500"
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          onClick={() => setSearchQuery('')}
                          className="text-zinc-500 hover:text-white cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {normalizedQuery && (
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] text-amber-300 font-bold">
                          {searchMatchingPages.length > 0
                            ? isEs
                              ? `${searchMatchingPages.length} pág(s) • ${currentSearchMatchCount} aquí`
                              : `${searchMatchingPages.length} pg(s) • ${currentSearchMatchCount} here`
                            : isEs
                              ? 'Sin coincidencias'
                              : 'No matches'}
                        </span>
                        {searchMatchingPages.map((pg) => (
                          <button
                            key={pg}
                            type="button"
                            onClick={() => setCurrentViewPage(pg)}
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                              currentViewPage === pg
                                ? 'bg-amber-400 text-black'
                                : 'bg-zinc-800 text-zinc-200 hover:bg-zinc-700'
                            }`}
                          >
                            P.{pg}
                          </button>
                        ))}
                      </div>
                    )}

                    {hoveredWord && (
                      <span className="text-[10px] text-emerald-300 bg-emerald-950/50 border border-emerald-500/30 px-2 py-0.5 rounded">
                        “{hoveredWord.text}” ({Math.round(hoveredWord.confidence)}%)
                      </span>
                    )}
                  </div>
                )}

                {/* TIRA DE MINIATURAS */}
                {totalPages > 1 && !needsPassword && (
                  <div className="w-full mb-3 pb-1.5 overflow-x-auto custom-scrollbar shrink-0">
                    <div className="flex items-center gap-2 min-w-max">
                      {Array.from({ length: Math.min(totalPages, 30) }).map((_, idx) => {
                        const pageNum = idx + 1;
                        const thumb = miniThumbnails[idx]?.dataUrl;
                        const isDone = processedPages.has(pageNum);
                        const isActiveOcr = activePageInOcr === pageNum;
                        const hasMatch = searchMatchingPages.includes(pageNum);

                        return (
                          <button
                            key={pageNum}
                            type="button"
                            onClick={() => setCurrentViewPage(pageNum)}
                            className={`relative rounded-xl border p-1 transition-all cursor-pointer flex flex-col items-center gap-0.5 ${
                              currentViewPage === pageNum
                                ? 'border-white ring-2 ring-white/30 bg-zinc-800 shadow-md'
                                : hasMatch
                                  ? 'border-amber-400 bg-amber-950/30'
                                  : 'border-zinc-800 hover:border-zinc-600 bg-zinc-950/60 opacity-75 hover:opacity-100'
                            }`}
                          >
                            {isDone && (
                              <span className="absolute -top-1 -right-1 z-20 w-4 h-4 rounded-full bg-emerald-500 text-black flex items-center justify-center text-[9px] font-bold shadow">
                                ✓
                              </span>
                            )}
                            {isActiveOcr && (
                              <span className="absolute -top-1 -right-1 z-20 w-4 h-4 rounded-full bg-sky-400 text-black flex items-center justify-center shadow">
                                <Loader2 className="w-2.5 h-2.5 animate-spin" />
                              </span>
                            )}
                            <div className="w-10 h-13 bg-white rounded flex items-center justify-center overflow-hidden">
                              {thumb ? (
                                <img
                                  src={thumb}
                                  alt={`Pág ${pageNum}`}
                                  className="w-full h-full object-contain"
                                />
                              ) : (
                                <Loader2 className="w-3 h-3 animate-spin text-zinc-400" />
                              )}
                            </div>
                            <span className="text-[9px] font-mono font-bold text-zinc-300">
                              {pageNum}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* WIDGET CONTRASEÑA */}
                {needsPassword ? (
                  <div className="flex-1 flex flex-col items-center justify-center min-h-[420px] gap-4">
                    <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-6 flex flex-col items-center gap-4 max-w-sm w-full">
                      <Lock className="w-8 h-8 text-amber-400" />
                      <p className="text-sm font-bold text-white font-sans text-center">
                        {isEs ? 'PDF Protegido con Contraseña' : 'Password-Protected PDF'}
                      </p>
                      <div className="relative w-full">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          value={passwordInput}
                          onChange={(e) => setPasswordInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && passwordInput) {
                              setSubmittedPassword(passwordInput);
                            }
                          }}
                          placeholder={isEs ? 'Contraseña del PDF...' : 'PDF password...'}
                          className="w-full p-2.5 pr-10 bg-zinc-950 border border-white/20 rounded-xl text-xs font-mono text-white outline-none focus:border-white/50"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((s) => !s)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white cursor-pointer"
                        >
                          {showPassword ? (
                            <Unlock className="w-4 h-4" />
                          ) : (
                            <Lock className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => passwordInput && setSubmittedPassword(passwordInput)}
                        className="w-full bg-white text-black hover:bg-zinc-200 py-2.5 rounded-xl text-xs font-bold font-sans flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Unlock className="w-4 h-4" /> {isEs ? 'Desbloquear PDF' : 'Unlock PDF'}
                      </button>
                    </div>
                  </div>
                ) : (
                  /* LIENZO DEL DOCUMENTO ESCANEADO + CAJAS OCR */
                  <div
                    ref={viewerScrollRef}
                    className={`w-full bg-[#09090d] rounded-2xl border border-zinc-800 overflow-auto custom-scrollbar relative select-none ${
                      isFullscreen
                        ? 'flex-1 min-h-0 p-4 sm:p-6'
                        : 'h-[70vh] min-h-[540px] max-h-[820px] p-3 sm:p-5'
                    }`}
                  >
                    {isLoadingDoc || !viewerHiResImage ? (
                      <div className="flex flex-col items-center justify-center gap-3 font-mono py-28">
                        <Loader2 className="w-8 h-8 animate-spin text-white" />
                        <p className="text-zinc-400 text-xs">
                          {isEs ? 'Cargando escaneo en alta definición...' : 'Loading HD scan...'}
                        </p>
                      </div>
                    ) : (
                      <div
                        style={{
                          width: `${displayWidthPx}px`,
                          height: `${displayHeightPx}px`,
                          minWidth: `${displayWidthPx}px`,
                          minHeight: `${displayHeightPx}px`,
                        }}
                        className="relative mx-auto bg-white rounded-sm shadow-[0_20px_60px_rgba(0,0,0,0.9)] border border-zinc-700 overflow-hidden"
                      >
                        <img
                          src={viewerHiResImage}
                          alt={`Página ${currentViewPage}`}
                          draggable={false}
                          style={{
                            filter: viewerHighContrast ? 'contrast(1.45) brightness(0.96)' : 'none',
                          }}
                          className="w-full h-full object-contain pointer-events-none block select-none"
                        />

                        {isRenderingPage && (
                          <div className="absolute top-2.5 right-2.5 bg-zinc-950/85 text-white px-2.5 py-1 rounded-full text-[10px] font-mono flex items-center gap-1.5 border border-zinc-700 z-30">
                            <Loader2 className="w-3 h-3 animate-spin" />
                            <span>HD</span>
                          </div>
                        )}

                        {/* OVERLAY DE PALABRAS DETECTADAS POR OCR */}
                        {showWordOverlay && currentPageOcr && currentPageOcr.words.length > 0 && (
                          <div className="absolute inset-0 z-10 pointer-events-auto">
                            {currentPageOcr.words.map((w, idx) => {
                              const leftPct =
                                (w.rect.left / Math.max(1, currentPageOcr.canvasW)) * 100;
                              const topPct =
                                (w.rect.top / Math.max(1, currentPageOcr.canvasH)) * 100;
                              const widthPct =
                                ((w.rect.right - w.rect.left) /
                                  Math.max(1, currentPageOcr.canvasW)) *
                                100;
                              const heightPct =
                                ((w.rect.bottom - w.rect.top) /
                                  Math.max(1, currentPageOcr.canvasH)) *
                                100;

                              const isMatch =
                                Boolean(normalizedQuery) &&
                                w.text.toLowerCase().includes(normalizedQuery);
                              const boxClass = isMatch
                                ? 'bg-amber-400/45 border-amber-500 ring-1 ring-amber-400 z-20'
                                : w.confidence >= 80
                                  ? 'bg-emerald-500/10 border-emerald-500/40 hover:bg-emerald-500/25'
                                  : w.confidence >= 60
                                    ? 'bg-sky-500/12 border-sky-500/45 hover:bg-sky-500/25'
                                    : 'bg-rose-500/15 border-rose-500/55 hover:bg-rose-500/30';

                              return (
                                <div
                                  key={`${idx}-${w.rect.left}-${w.rect.top}`}
                                  onMouseEnter={() =>
                                    setHoveredWord({ text: w.text, confidence: w.confidence })
                                  }
                                  onMouseLeave={() => setHoveredWord(null)}
                                  title={`${w.text} (${Math.round(w.confidence)}%)`}
                                  style={{
                                    left: `${leftPct}%`,
                                    top: `${topPct}%`,
                                    width: `${widthPct}%`,
                                    height: `${heightPct}%`,
                                  }}
                                  className={`absolute border transition-colors cursor-help ${boxClass}`}
                                />
                              );
                            })}
                          </div>
                        )}

                        {activePageInOcr === currentViewPage && (
                          <div className="absolute inset-0 bg-black/55 backdrop-blur-xs flex items-center justify-center z-30">
                            <div className="bg-zinc-950 border border-white/20 rounded-2xl px-5 py-3 flex items-center gap-3 shadow-2xl">
                              <Loader2 className="w-5 h-5 animate-spin text-emerald-400" />
                              <span className="text-white text-xs font-mono font-bold">
                                {isEs
                                  ? `Analizando Pág. ${currentViewPage}...`
                                  : `Scanning Pg. ${currentViewPage}...`}
                              </span>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* COLUMNA DERECHA STICKY: CONFIGURACIÓN OCR + TEXTO EXTRAÍDO EDITABLE */}
            {!isFullscreen && (
              <div className="xl:col-span-5 xl:sticky xl:top-4 bg-gradient-to-b from-[#18181f] via-[#111116] to-[#0a0a0d] border border-zinc-700/80 rounded-3xl p-5 shadow-2xl relative font-mono text-xs space-y-4">
                <div className="absolute top-0 inset-x-0 h-[1px] bg-gradient-to-r from-transparent via-white/25 to-transparent pointer-events-none" />

                {/* TABS DEL STUDIO: CONFIGURAR vs TEXTO EXTRAÍDO */}
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-zinc-900 border border-zinc-800 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setRightTab('config')}
                    className={`py-2 px-3 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                      rightTab === 'config'
                        ? 'bg-white text-black shadow'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    <Sliders className="w-3.5 h-3.5" />
                    <span>{isEs ? '1. Configurar OCR' : '1. OCR Settings'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRightTab('text')}
                    className={`py-2 px-3 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                      rightTab === 'text'
                        ? 'bg-white text-black shadow'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    <FileSearch className="w-3.5 h-3.5" />
                    <span>
                      {isEs ? '2. Texto Extraído' : '2. Extracted Text'}
                      {processedPages.size > 0 ? ` (${processedPages.size})` : ''}
                    </span>
                  </button>
                </div>

                {rightTab === 'config' ? (
                  <div className="space-y-4">
                    {/* Motor OCR con descripción clara */}
                    {renderEngineSelector('compact')}

                    {/* Idioma + Formato de salida */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="text-[10px] text-zinc-400 uppercase tracking-wider block mb-1.5 font-bold flex items-center gap-1">
                          <Globe className="w-3.5 h-3.5 text-white" />
                          {isEs ? 'Idioma:' : 'Language:'}
                        </label>
                        <select
                          value={ocrLang}
                          onChange={(e) => setOcrLang(e.target.value)}
                          className="w-full p-2.5 bg-zinc-900 border border-zinc-700 rounded-xl text-xs font-bold text-white outline-none focus:border-white cursor-pointer"
                        >
                          {Object.entries(LANG_LABELS).map(([code, labels]) => (
                            <option key={code} value={code}>
                              {isEs ? labels.es : labels.en}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="text-[10px] text-zinc-400 uppercase tracking-wider block mb-1.5 font-bold">
                          {isEs ? 'Formato de Salida:' : 'Output Format:'}
                        </label>
                        <div className="grid grid-cols-4 gap-1">
                          {(['pdf', 'docx', 'txt', 'json'] as const).map((fmt) => (
                            <button
                              key={fmt}
                              type="button"
                              onClick={() => setOutputFormat(fmt)}
                              className={`py-2 px-1 rounded-xl text-[10px] font-bold border cursor-pointer transition-all ${
                                outputFormat === fmt
                                  ? 'bg-white text-black border-white shadow'
                                  : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-white'
                              }`}
                            >
                              .{fmt.toUpperCase()}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Alcance de páginas */}
                    <div className="space-y-2 pt-2 border-t border-zinc-800">
                      <label className="text-[10px] text-zinc-400 uppercase tracking-wider block font-bold flex items-center gap-1">
                        <Layers className="w-3.5 h-3.5 text-white" />
                        {isEs ? 'Páginas a Reconocer:' : 'Pages to Process:'}
                      </label>
                      <div className="grid grid-cols-3 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPageScope('all')}
                          className={`py-2 px-2 rounded-xl border text-[10px] font-bold cursor-pointer ${
                            pageScope === 'all'
                              ? 'bg-white text-black border-white'
                              : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-white'
                          }`}
                        >
                          {isEs ? `Todas (${totalPages})` : `All (${totalPages})`}
                        </button>
                        <button
                          type="button"
                          onClick={() => setPageScope('current')}
                          className={`py-2 px-2 rounded-xl border text-[10px] font-bold cursor-pointer ${
                            pageScope === 'current'
                              ? 'bg-white text-black border-white'
                              : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-white'
                          }`}
                        >
                          {isEs ? `Solo Pág. ${currentViewPage}` : `Page ${currentViewPage}`}
                        </button>
                        <button
                          type="button"
                          onClick={() => setPageScope('custom')}
                          className={`py-2 px-2 rounded-xl border text-[10px] font-bold cursor-pointer ${
                            pageScope === 'custom'
                              ? 'bg-white text-black border-white'
                              : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-white'
                          }`}
                        >
                          {isEs ? 'Rango' : 'Range'}
                        </button>
                      </div>
                      {pageScope === 'custom' && (
                        <input
                          type="text"
                          value={customPageRange}
                          onChange={(e) => setCustomPageRange(e.target.value)}
                          placeholder="Ej: 1-3, 5"
                          className="w-full p-2 bg-zinc-900 border border-zinc-700 rounded-xl text-xs font-bold text-white outline-none focus:border-white"
                        />
                      )}
                    </div>

                    {/* Opciones de Preprocesamiento */}
                    <div className="space-y-2 pt-2 border-t border-zinc-800">
                      <label className="flex items-start gap-2.5 p-2 bg-zinc-900/70 border border-zinc-800 rounded-xl cursor-pointer">
                        <input
                          type="checkbox"
                          checked={autoDeskew}
                          onChange={(e) => setAutoDeskew(e.target.checked)}
                          className="accent-white w-4 h-4 mt-0.5"
                        />
                        <div>
                          <span className="text-[11px] font-bold text-white block">
                            {isEs
                              ? 'Auto-Deskew (Enderezar hojas inclinadas)'
                              : 'Auto-Deskew (Straighten Tilt)'}
                          </span>
                          <span className="text-[10px] text-zinc-400">
                            {isEs
                              ? 'Corrige automáticamente giros de -5° a +5°.'
                              : 'Auto-corrects -5° to +5° tilt.'}
                          </span>
                        </div>
                      </label>

                      <label className="flex items-start gap-2.5 p-2 bg-zinc-900/70 border border-zinc-800 rounded-xl cursor-pointer">
                        <input
                          type="checkbox"
                          checked={enhanceContrast}
                          onChange={(e) => setEnhanceContrast(e.target.checked)}
                          className="accent-white w-4 h-4 mt-0.5"
                        />
                        <div>
                          <span className="text-[11px] font-bold text-white block">
                            {isEs
                              ? 'Limpiar sombras (Binarización Otsu)'
                              : 'Clean Shadows (Otsu Binarization)'}
                          </span>
                          <span className="text-[10px] text-zinc-400">
                            {isEs
                              ? 'Mejora fotos oscuras o escaneos con fondo gris.'
                              : 'Improves dark photos or gray backgrounds.'}
                          </span>
                        </div>
                      </label>

                      <label className="flex items-start gap-2.5 p-2 bg-zinc-900/70 border border-zinc-800 rounded-xl cursor-pointer">
                        <input
                          type="checkbox"
                          checked={numericMode}
                          onChange={(e) => setNumericMode(e.target.checked)}
                          className="accent-white w-4 h-4 mt-0.5"
                        />
                        <div>
                          <span className="text-[11px] font-bold text-white block">
                            {isEs ? 'Modo Numérico / Facturas' : 'Numeric / Invoice Mode'}
                          </span>
                          <span className="text-[10px] text-zinc-400">
                            {isEs
                              ? 'Prioriza cifras, fechas y monedas ($ €).'
                              : 'Prioritizes digits, dates & currencies.'}
                          </span>
                        </div>
                      </label>
                    </div>

                    {/* Opciones avanzadas */}
                    <button
                      type="button"
                      onClick={() => setShowAdvancedMeta((v) => !v)}
                      className="w-full py-2 px-3 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 rounded-xl text-[10px] font-bold text-zinc-300 flex items-center justify-between cursor-pointer"
                    >
                      <span className="flex items-center gap-1.5">
                        <Tag className="w-3.5 h-3.5 text-zinc-400" />
                        {isEs
                          ? 'Metadatos y capa de texto invisible'
                          : 'Metadata & text layer opacity'}
                      </span>
                      <span>{showAdvancedMeta ? '▲' : '▼'}</span>
                    </button>

                    {showAdvancedMeta && (
                      <div className="space-y-3 p-3 bg-zinc-950/70 border border-zinc-800 rounded-2xl">
                        <div>
                          <div className="flex justify-between text-[10px] text-zinc-400 mb-1">
                            <span>{isEs ? 'Visibilidad capa OCR:' : 'OCR layer opacity:'}</span>
                            <span className="text-white font-bold">
                              {textOpacity === 0 ? '0% (Invisible)' : `${textOpacity}%`}
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={50}
                            step={5}
                            value={textOpacity}
                            onChange={(e) => setTextOpacity(Number(e.target.value))}
                            className="w-full accent-white cursor-pointer"
                          />
                        </div>
                        <input
                          type="text"
                          value={metaTitle}
                          onChange={(e) => setMetaTitle(e.target.value)}
                          placeholder={
                            isEs ? 'Título del documento (opcional)' : 'Document title (optional)'
                          }
                          className="w-full p-2 bg-zinc-900 border border-zinc-700 rounded-xl text-xs text-white outline-none focus:border-white font-sans"
                        />
                        <input
                          type="text"
                          value={metaAuthor}
                          onChange={(e) => setMetaAuthor(e.target.value)}
                          placeholder={isEs ? 'Autor (opcional)' : 'Author (optional)'}
                          className="w-full p-2 bg-zinc-900 border border-zinc-700 rounded-xl text-xs text-white outline-none focus:border-white font-sans"
                        />
                        <input
                          type="text"
                          value={metaSubject}
                          onChange={(e) => setMetaSubject(e.target.value)}
                          placeholder={isEs ? 'Asunto (opcional)' : 'Subject (optional)'}
                          className="w-full p-2 bg-zinc-900 border border-zinc-700 rounded-xl text-xs text-white outline-none focus:border-white font-sans"
                        />
                      </div>
                    )}
                  </div>
                ) : (
                  /* TAB 2: INSPECTOR DE TEXTO RECONOCIDO EDITABLE */
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1 bg-zinc-900 border border-zinc-800 p-0.5 rounded-lg">
                        <button
                          type="button"
                          onClick={() => setTextViewMode('page')}
                          className={`px-2.5 py-1 rounded text-[10px] font-bold cursor-pointer ${
                            textViewMode === 'page'
                              ? 'bg-white text-black'
                              : 'text-zinc-400 hover:text-white'
                          }`}
                        >
                          {isEs ? `Pág. ${currentViewPage}` : `Pg. ${currentViewPage}`}
                        </button>
                        <button
                          type="button"
                          onClick={() => setTextViewMode('all')}
                          className={`px-2.5 py-1 rounded text-[10px] font-bold cursor-pointer ${
                            textViewMode === 'all'
                              ? 'bg-white text-black'
                              : 'text-zinc-400 hover:text-white'
                          }`}
                        >
                          {isEs ? 'Todo el PDF' : 'Full PDF'}
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {currentPageOcr && textViewMode === 'page' && (
                          <span className="text-[10px] px-2 py-0.5 bg-zinc-900 border border-zinc-700 rounded text-emerald-300">
                            {currentPageOcr.words.length}w • {currentPageOcr.confidence.toFixed(0)}%
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleCopyText()}
                          disabled={!activeTextValue.trim()}
                          className="px-2.5 py-1 bg-zinc-900 hover:bg-zinc-800 disabled:opacity-40 text-zinc-200 border border-zinc-700 rounded-lg text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          {copied ? (
                            <Check className="w-3 h-3 text-emerald-400" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          <span>
                            {copied ? (isEs ? 'Copiado' : 'Copied') : isEs ? 'Copiar' : 'Copy'}
                          </span>
                        </button>
                      </div>
                    </div>

                    <textarea
                      value={activeTextValue}
                      onChange={(e) => handleActiveTextChange(e.target.value)}
                      placeholder={
                        isEs
                          ? 'Ejecuta el OCR para ver aquí el texto reconocido de cada página. Podrás editarlo antes de exportar a Word (.docx) o .txt.'
                          : 'Run OCR to inspect recognized text here. You can edit typos before exporting to Word (.docx) or .txt.'
                      }
                      className="w-full h-[320px] p-3 bg-zinc-950 border border-zinc-700/80 focus:border-white rounded-2xl text-xs font-sans leading-relaxed text-zinc-100 outline-none resize-y custom-scrollbar shadow-inner"
                    />

                    {fullMergedText.trim() && (
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => void handleDownloadWord()}
                          disabled={isGeneratingDocx}
                          className="py-2 px-3 bg-blue-600/20 hover:bg-blue-600/35 text-blue-200 border border-blue-500/40 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          {isGeneratingDocx ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <FileDown className="w-3.5 h-3.5" />
                          )}
                          <span>Word (.DOCX)</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleDownloadTxt}
                          className="py-2 px-3 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border border-zinc-700 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <FileCode className="w-3.5 h-3.5" />
                          <span>{isEs ? 'Guardar .TXT' : 'Save .TXT'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* BARRA DE PROGRESO + CANCELAR */}
                {isProcessing && (
                  <div className="space-y-2 bg-zinc-950 p-3.5 rounded-2xl border border-zinc-700">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="flex items-center gap-1.5 text-zinc-200 truncate">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-400 shrink-0" />
                        <span className="truncate">{progressMsg}</span>
                      </span>
                      <span className="text-white font-bold shrink-0">{progressPercent}%</span>
                    </div>
                    <div className="w-full h-2 bg-zinc-900 rounded-full overflow-hidden border border-zinc-800">
                      <div
                        style={{ width: `${progressPercent}%` }}
                        className="h-full bg-gradient-to-r from-emerald-500 via-white to-sky-300 transition-all duration-300"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleCancelOcr}
                      className="w-full py-1.5 bg-red-950/50 hover:bg-red-900/60 text-red-300 border border-red-700/50 rounded-xl text-[10px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <StopCircle className="w-3.5 h-3.5" />
                      <span>{isEs ? 'Cancelar proceso OCR' : 'Cancel OCR'}</span>
                    </button>
                  </div>
                )}

                {/* BOTÓN PRINCIPAL DE EJECUCIÓN */}
                <button
                  type="button"
                  onClick={() => void executeOcr()}
                  disabled={isProcessing || needsPassword || isLoadingDoc}
                  className="w-full flex items-center justify-center gap-2.5 bg-white text-black hover:bg-zinc-200 py-3.5 px-5 rounded-2xl font-sans font-extrabold text-sm uppercase tracking-tight transition-all shadow-[0_0_20px_rgba(255,255,255,0.2)] disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                >
                  {isProcessing ? (
                    <Loader2 className="w-5 h-5 animate-spin text-black" />
                  ) : (
                    <Sparkles className="w-5 h-5 text-black" />
                  )}
                  <span>
                    {isProcessing
                      ? isEs
                        ? 'Procesando OCR...'
                        : 'Running OCR...'
                      : completedResult
                        ? isEs
                          ? `Volver a Reconocer (${selectedPagesSet.size} pág.)`
                          : `Re-run OCR (${selectedPagesSet.size} pg.)`
                        : isEs
                          ? `Reconocer Texto (OCR) — ${selectedPagesSet.size} ${selectedPagesSet.size === 1 ? 'pág.' : 'págs.'}`
                          : `Recognize Text (OCR) — ${selectedPagesSet.size} ${selectedPagesSet.size === 1 ? 'pg.' : 'pgs.'}`}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
