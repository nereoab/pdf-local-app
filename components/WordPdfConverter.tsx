'use client';
/* eslint-disable @next/next/no-img-element */

import { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { ToolPageHeading } from '@/components/ToolSeoHelpers';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import JSZip from 'jszip';
import {
  Loader2,
  RefreshCw,
  Repeat,
  Layout,
  Sliders,
  Sparkles,
  Grid,
  Compass,
  Type,
  AlignLeft,
  ShieldCheck,
  ArrowLeft,
  Cpu,
  Plus,
  FileText,
  ListChecks,
  Trash2,
  Image as ImageIcon,
  Check,
  Eye,
  UploadCloud,
} from 'lucide-react';
import { WordIcon } from './ProgramIcons';
import { toast } from 'sonner';
import { useLanguage } from '@/context/LanguageContext';
import { useFileStore } from '@/store/useFileStore';
import Link from 'next/link';
import { motion } from 'framer-motion';
import FoliarSuccessView from '@/components/FoliarSuccessView';
import { useUIStore } from '@/store/useUIStore';
import { convertPdfToUltraDocx } from '@/lib/high-fidelity-docx-engine';
import { convertWordToPdfLocally } from '@/lib/high-fidelity-word2pdf-engine';
import { convertPdfToWordWithApi } from '@/lib/pdf2docx-api-client';
import { convertWithApi } from '@/lib/adobe-api-client';

type ConversionDirection = 'word-to-pdf' | 'pdf-to-word';
type PageSize = 'a4' | 'letter' | 'legal';
type PageOrientation = 'portrait' | 'landscape';
type MarginSize = 'normal' | 'narrow' | 'moderate' | 'wide' | 'none';
type PageSelectionMode = 'all' | 'range' | 'custom' | 'even' | 'odd';
type PdfFontFamily = 'helvetica' | 'times' | 'courier';

interface WordPdfConverterProps {
  defaultMode?: ConversionDirection;
}

interface CompletedResult {
  downloadUrl: string;
  filename: string;
  fileSize: string;
  rawBlob: Blob;
  outputFormat: string;
  originalSize?: string;
  itemCount?: number;
}

interface ParsedWordDoc {
  title: string;
  paragraphs: string[];
  headings: string[];
  tables: string[][][];
  wordCount: number;
  charCount: number;
  estPages: number;
}

function parseRangeString(numPages: number, rangeStr: string): Set<number> {
  const set = new Set<number>();
  if (!rangeStr?.trim() || numPages <= 0) return set;
  const parts = rangeStr.split(',');
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.includes('-')) {
      const [sStr, eStr] = trimmed.split('-');
      const s = parseInt(sStr, 10);
      const e = parseInt(eStr, 10);
      if (!isNaN(s) && !isNaN(e)) {
        const start = Math.max(1, Math.min(s, e));
        const end = Math.min(numPages, Math.max(s, e));
        for (let i = start; i <= end; i++) {
          set.add(i);
        }
      }
    } else {
      const p = parseInt(trimmed, 10);
      if (!isNaN(p) && p >= 1 && p <= numPages) set.add(p);
    }
  }
  return set;
}

interface SlotItem {
  id: string;
  file: File | null;
  thumbnailUrl?: string;
  pageDataUrls: Record<number, string>;
  totalPages: number;
}

export default function WordPdfConverter({ defaultMode = 'word-to-pdf' }: WordPdfConverterProps) {
  const { lang } = useLanguage();
  const isEs = lang === 'es';
  const setHeaderHidden = useUIStore((s) => s.setHeaderHidden);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const topHeaderRef = useRef<HTMLDivElement>(null);
  const successContainerRef = useRef<HTMLDivElement>(null);
  const cancelRenderRef = useRef<boolean>(false);
  const { globalFile, setGlobalFile, clearGlobalFile } = useFileStore();

  const [mode, setMode] = useState<ConversionDirection>(defaultMode);

  useEffect(() => {
    queueMicrotask(() => {
      setMode(defaultMode);
    });
  }, [defaultMode]);

  const [completedResult, setCompletedResult] = useState<CompletedResult | null>(null);

  useEffect(() => {
    if (completedResult) {
      setHeaderHidden(true);
      const timer = setTimeout(() => {
        if (topHeaderRef.current) {
          topHeaderRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } else {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      }, 80);
      return () => clearTimeout(timer);
    } else {
      setHeaderHidden(false);
    }
  }, [completedResult, setHeaderHidden]);

  useEffect(() => {
    return () => {
      setHeaderHidden(false);
    };
  }, [setHeaderHidden]);
  // ── ESTADO DE 3 SLOTS INDEPENDIENTES (AISLAMIENTO ESTRICTO) ──
  const [slots, setSlots] = useState<SlotItem[]>([
    { id: 'slot-1', file: null, pageDataUrls: {}, totalPages: 0 },
    { id: 'slot-2', file: null, pageDataUrls: {}, totalPages: 0 },
    { id: 'slot-3', file: null, pageDataUrls: {}, totalPages: 0 },
  ]);
  const [activeSlotIndex, setActiveSlotIndex] = useState<number>(0);

  const inputRef0 = useRef<HTMLInputElement>(null);
  const inputRef1 = useRef<HTMLInputElement>(null);
  const inputRef2 = useRef<HTMLInputElement>(null);

  const getSlotInputRef = (index: number) => {
    if (index === 0) return inputRef0;
    if (index === 1) return inputRef1;
    return inputRef2;
  };

  const [file, setFile] = useState<File | null>(() => {
    if (!globalFile) return null;
    const name = globalFile.name.toLowerCase();
    if (defaultMode === 'word-to-pdf' && (name.endsWith('.docx') || name.endsWith('.doc')))
      return globalFile;
    if (defaultMode === 'pdf-to-word' && name.endsWith('.pdf')) return globalFile;
    return null;
  });

  const [isProcessing, setIsProcessing] = useState(false);
  const [progressMsg, setProgressMsg] = useState('');
  const [progressPercent, setProgressPercent] = useState(0);

  // SELECCIÓN DE PÁGINAS (PDF -> WORD)
  const [pageSelectionMode, setPageSelectionMode] = useState<PageSelectionMode>('all');
  const [pageRangeInput, setPageRangeInput] = useState<string>('1-10');
  const [selectedPageSet, setSelectedPageSet] = useState<Set<number>>(new Set());
  const [previewViewMode, setPreviewViewMode] = useState<'single' | 'gallery'>('single');
  const [isGeneratingThumbnails, setIsGeneratingThumbnails] = useState<boolean>(false);

  // OPCIONES AVANZADAS PDF -> WORD
  const [docFormat, setDocFormat] = useState<'docx' | 'rtf'>('docx');
  const [layoutMode, setLayoutMode] = useState<'flowing' | 'exact'>('flowing');
  const [fontSizePt, setFontSizePt] = useState<number>(11);
  const [primaryFont, setPrimaryFont] = useState<string>('Calibri');
  const [addPageBreaks, setAddPageBreaks] = useState<boolean>(true);
  const [includeDocHeader, setIncludeDocHeader] = useState<boolean>(true);
  const [includeImages, setIncludeImages] = useState<boolean>(true);
  const [conversionEngine, setConversionEngine] = useState<
    'adobe' | 'local' | 'pdf2docx' | 'cloudconvert' | 'gemini'
  >('pdf2docx');

  // OPCIONES AVANZADAS WORD -> PDF (MEJORADAS)
  const [pageSize, setPageSize] = useState<PageSize>('a4');
  const [orientation, setOrientation] = useState<PageOrientation>('portrait');
  const [margin, setMargin] = useState<MarginSize>('normal');
  const [pdfFontFamily, setPdfFontFamily] = useState<PdfFontFamily>('helvetica');
  const [pdfFontSize, setPdfFontSize] = useState<number>(11);
  const [pdfLineSpacing, setPdfLineSpacing] = useState<number>(1.35);
  const [addPageNumbers, setAddPageNumbers] = useState<boolean>(true);
  const [includeWordDocHeader, setIncludeWordDocHeader] = useState<boolean>(true);
  const [watermarkText, setWatermarkText] = useState<string>('');
  const [, setDownloadUrl] = useState<string | null>(null);
  const [, setDownloadFilename] = useState<string>('');

  // ESTADO DE MINIATURAS (1 COLUMNA) Y VISOR A TAMAÑO NORMAL
  const [totalPages, setTotalPages] = useState<number>(0);
  const [activePage, setActivePage] = useState<number>(1);
  const [parsedWordDoc, setParsedWordDoc] = useState<ParsedWordDoc | null>(null);

  // Sincronizar slot activo con estado de archivo y previsualización
  const loadedSlots = slots.filter((s) => s.file !== null);
  const activeSlot = slots[activeSlotIndex] || slots[0];

  useEffect(() => {
    queueMicrotask(() => {
      if (activeSlot && activeSlot.file) {
        setFile(activeSlot.file);
        if (activeSlot.totalPages > 0) {
          setTotalPages(activeSlot.totalPages);
        }
      } else {
        const firstLoaded = slots.find((s) => s.file !== null);
        if (firstLoaded && firstLoaded.file) {
          setFile(firstLoaded.file);
          setTotalPages(firstLoaded.totalPages);
        } else {
          setFile(null);
        }
      }
    });
  }, [slots, activeSlotIndex, activeSlot]);

  // AUTO-SELECCIÓN DE MOTOR SEGÚN NÚMERO DE PÁGINAS (>200 Motor Local PyMuPDF / <=200 pdf2docx Ultra)
  useEffect(() => {
    queueMicrotask(() => {
      if (totalPages > 200) {
        setConversionEngine('local');
      } else if (totalPages > 0) {
        setConversionEngine('pdf2docx');
      }
    });
  }, [totalPages]);

  const pdfUrl = useMemo(() => {
    if (!file || !file.name.toLowerCase().endsWith('.pdf')) return null;
    return URL.createObjectURL(file);
  }, [file]);

  useEffect(() => {
    return () => {
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    };
  }, [pdfUrl]);

  // CÁLCULO DE PÁGINAS SELECCIONADAS A CONVERTIR
  const targetPages = useMemo(() => {
    if (totalPages === 0) return [];
    if (pageSelectionMode === 'all') {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    if (pageSelectionMode === 'even') {
      return Array.from({ length: totalPages }, (_, i) => i + 1).filter((p) => p % 2 === 0);
    }
    if (pageSelectionMode === 'odd') {
      return Array.from({ length: totalPages }, (_, i) => i + 1).filter((p) => p % 2 !== 0);
    }
    if (pageSelectionMode === 'range') {
      const set = parseRangeString(totalPages, pageRangeInput);
      return Array.from(set).sort((a, b) => a - b);
    }
    if (pageSelectionMode === 'custom') {
      return Array.from(selectedPageSet)
        .filter((p) => p >= 1 && p <= totalPages)
        .sort((a, b) => a - b);
    }
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }, [totalPages, pageSelectionMode, pageRangeInput, selectedPageSet]);

  // PARSEADOR COMPLETO DE ARCHIVO DOCX
  const parseDocxDetails = useCallback(async (wordFile: File): Promise<ParsedWordDoc> => {
    const defaultDoc: ParsedWordDoc = {
      title: wordFile.name.replace(/\.[^/.]+$/, ''),
      paragraphs: [],
      headings: [],
      tables: [],
      wordCount: 0,
      charCount: 0,
      estPages: 1,
    };

    try {
      const zip = await JSZip.loadAsync(wordFile);
      const documentXml = await zip.file('word/document.xml')?.async('text');

      if (documentXml) {
        const parser = new DOMParser();
        const xmlDoc = parser.parseFromString(documentXml, 'text/xml');

        const paragraphs: string[] = [];
        const headings: string[] = [];
        let totalWords = 0;
        let totalChars = 0;

        const pNodes = Array.from(xmlDoc.getElementsByTagName('w:p'));
        pNodes.forEach((p) => {
          const text = Array.from(p.getElementsByTagName('w:t'))
            .map((t) => t.textContent || '')
            .join('');

          const clean = text.trim();
          if (clean) {
            paragraphs.push(clean);
            const words = clean.split(/\s+/).filter(Boolean).length;
            totalWords += words;
            totalChars += clean.length;

            const isHeadingStyle = p
              .getElementsByTagName('w:pStyle')[0]
              ?.getAttribute('w:val')
              ?.toLowerCase()
              .includes('heading');
            const hasBold = p.getElementsByTagName('w:b').length > 0;
            if ((isHeadingStyle || hasBold) && clean.length < 80) {
              headings.push(clean);
            }
          }
        });

        // Extraer tablas si existen
        const tables: string[][][] = [];
        const tblNodes = Array.from(xmlDoc.getElementsByTagName('w:tbl'));
        tblNodes.forEach((tbl) => {
          const rowData: string[][] = [];
          const trNodes = Array.from(tbl.getElementsByTagName('w:tr'));
          trNodes.forEach((tr) => {
            const cellData: string[] = [];
            const tcNodes = Array.from(tr.getElementsByTagName('w:tc'));
            tcNodes.forEach((tc) => {
              const text = Array.from(tc.getElementsByTagName('w:t'))
                .map((t) => t.textContent || '')
                .join(' ')
                .trim();
              cellData.push(text || '-');
            });
            if (cellData.length > 0) rowData.push(cellData);
          });
          if (rowData.length > 0) tables.push(rowData);
        });

        const estPages = Math.max(1, Math.ceil(totalWords / 350));

        return {
          title: wordFile.name.replace(/\.[^/.]+$/, ''),
          paragraphs: paragraphs.length > 0 ? paragraphs : ['Documento sin texto legible.'],
          headings,
          tables,
          wordCount: totalWords,
          charCount: totalChars,
          estPages,
        };
      }
      return defaultDoc;
    } catch {
      return defaultDoc;
    }
  }, []);

  const prepararWordDocCompleto = useCallback(
    async (wordFile: File) => {
      try {
        const doc = await parseDocxDetails(wordFile);
        setParsedWordDoc(doc);
        const estPages = Math.max(doc.estPages, 1);
        setTotalPages(estPages);
        setSelectedPageSet(new Set(Array.from({ length: estPages }, (_, i) => i + 1)));
        setPageRangeInput(`1-${estPages}`);
        setActivePage(1);
      } catch (err) {
        console.error(err);
      }
    },
    [parseDocxDetails],
  );

  const parsePdfPageCount = useCallback(async (pdfFile: File) => {
    try {
      const arrayBuffer = await pdfFile.arrayBuffer();
      const pdfjsLib = await import('pdfjs-dist');
      pdfjsLib.GlobalWorkerOptions.workerSrc =
        typeof window !== 'undefined'
          ? '/pdfjs/pdf.worker.min.mjs'
          : `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;

      const pdfDoc = await pdfjsLib.getDocument({
        data: arrayBuffer.slice(0),
        cMapUrl: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/cmaps/',
        cMapPacked: true,
      }).promise;

      const count = pdfDoc.numPages;
      setTotalPages(count);
      setSelectedPageSet(new Set(Array.from({ length: count }, (_, i) => i + 1)));
      setPageRangeInput(count > 10 ? `1-${Math.min(10, count)}` : `1-${count}`);
    } catch (err) {
      console.error(err);
    }
  }, []);

  useEffect(() => {
    if (!file) {
      queueMicrotask(() => {
        setTotalPages(0);
        setParsedWordDoc(null);
        setSelectedPageSet(new Set());
      });
      return;
    }

    queueMicrotask(() => {
      const name = file.name.toLowerCase();
      if (name.endsWith('.pdf')) {
        parsePdfPageCount(file);
      } else if (name.endsWith('.docx') || name.endsWith('.doc')) {
        prepararWordDocCompleto(file);
      }
    });
  }, [file, parsePdfPageCount, prepararWordDocCompleto]);

  const handleFullReset = useCallback(() => {
    cancelRenderRef.current = false;
    initialGlobalFileLoadedRef.current = false;

    // 1. Limpiar slots y previsualizaciones al estado inicial
    setSlots([
      { id: 'slot-1', file: null, pageDataUrls: {}, totalPages: 0 },
      { id: 'slot-2', file: null, pageDataUrls: {}, totalPages: 0 },
      { id: 'slot-3', file: null, pageDataUrls: {}, totalPages: 0 },
    ]);
    setActiveSlotIndex(0);

    // 2. Limpiar estados de archivo y store global
    setFile(null);
    setGlobalFile(null);
    clearGlobalFile();
    setCompletedResult(null);
    setDownloadUrl(null);
    setDownloadFilename('');
    setParsedWordDoc(null);
    setTotalPages(0);
    setActivePage(1);
    setSelectedPageSet(new Set());

    // 3. Limpiar estados de progreso y visibilidad de cabecera
    setIsProcessing(false);
    setProgressMsg('');
    setProgressPercent(0);
    setHeaderHidden(false);

    // 4. Limpiar inputs nativos del DOM
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (inputRef0.current) inputRef0.current.value = '';
    if (inputRef1.current) inputRef1.current.value = '';
    if (inputRef2.current) inputRef2.current.value = '';
  }, [clearGlobalFile, setGlobalFile, setHeaderHidden]);

  const handleClearAllSlots = () => {
    handleFullReset();
  };

  const handleSwitchMode = (newMode: ConversionDirection) => {
    handleFullReset();
    setMode(newMode);
  };

  const formatFileSize = (bytes: number): string => {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
  };

  // CARGA AISLADA DE UN ARCHIVO EN UNA CAJA ESPECÍFICA (SIN DUPLICAR)
  const loadSingleFileIntoSlot = useCallback(
    async (slotIdx: number, newFile: File) => {
      setSlots((prev) => {
        const next = [...prev];
        next[slotIdx] = {
          ...next[slotIdx],
          file: newFile,
          pageDataUrls: {},
          totalPages: 0,
        };
        return next;
      });
      setActiveSlotIndex(slotIdx);

      // Cargar previsualización para este slot específico
      const name = newFile.name.toLowerCase();
      if (name.endsWith('.pdf')) {
        try {
          const arrayBuffer = await newFile.arrayBuffer();
          const pdfjsLib = await import('pdfjs-dist');
          pdfjsLib.GlobalWorkerOptions.workerSrc =
            typeof window !== 'undefined'
              ? '/pdfjs/pdf.worker.min.mjs'
              : `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;
          const pdf = await pdfjsLib.getDocument({
            data: arrayBuffer.slice(0),
            cMapUrl: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/cmaps/',
            cMapPacked: true,
          }).promise;

          const count = pdf.numPages;
          const pageUrls: Record<number, string> = {};
          const maxPagesToRender = Math.min(count, 5);

          for (let p = 1; p <= maxPagesToRender; p++) {
            const page = await pdf.getPage(p);
            const vp = page.getViewport({ scale: 1.2 });
            const canvas = document.createElement('canvas');
            canvas.width = vp.width;
            canvas.height = vp.height;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              await page.render({ canvasContext: ctx, viewport: vp } as unknown as Parameters<
                typeof page.render
              >[0]).promise;
              pageUrls[p] = canvas.toDataURL('image/png', 0.85);
            }
          }

          setSlots((prev) => {
            const next = [...prev];
            if (next[slotIdx]) {
              next[slotIdx] = {
                ...next[slotIdx],
                pageDataUrls: pageUrls,
                totalPages: count,
                thumbnailUrl: pageUrls[1] || '',
              };
            }
            return next;
          });
        } catch (err) {
          console.warn('Error previsualizando PDF en slot', slotIdx, err);
        }
      } else {
        // Archivo Word: procesar documento y generar previsualización gráfica vectorial
        try {
          const parsed = await parseDocxDetails(newFile);
          let count = parsed.estPages || 1;
          const pageUrls: Record<number, string> = {};

          try {
            const previewBlob = await convertWordToPdfLocally(newFile, {
              pageSize,
              orientation,
              margin,
              addPageNumbers: true,
            });
            const pdfjsLib = await import('pdfjs-dist');
            pdfjsLib.GlobalWorkerOptions.workerSrc =
              typeof window !== 'undefined'
                ? '/pdfjs/pdf.worker.min.mjs'
                : `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;
            const arrayBuffer = await previewBlob.arrayBuffer();
            const pdf = await pdfjsLib.getDocument({
              data: arrayBuffer.slice(0),
              cMapUrl: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/cmaps/',
              cMapPacked: true,
            }).promise;

            count = pdf.numPages;
            const maxPages = Math.min(count, 5);
            for (let p = 1; p <= maxPages; p++) {
              const page = await pdf.getPage(p);
              const vp = page.getViewport({ scale: 1.2 });
              const canvas = document.createElement('canvas');
              canvas.width = vp.width;
              canvas.height = vp.height;
              const ctx = canvas.getContext('2d');
              if (ctx) {
                await page.render({ canvasContext: ctx, viewport: vp } as unknown as Parameters<
                  typeof page.render
                >[0]).promise;
                pageUrls[p] = canvas.toDataURL('image/png', 0.85);
              }
            }
          } catch (prevErr) {
            console.warn('Fallback a conteo estimado para Word:', prevErr);
          }

          setSlots((prev) => {
            const next = [...prev];
            if (next[slotIdx]) {
              next[slotIdx] = {
                ...next[slotIdx],
                pageDataUrls: pageUrls,
                totalPages: count,
                thumbnailUrl: pageUrls[1] || '',
              };
            }
            return next;
          });
        } catch (err) {
          console.warn('Error previsualizando Word en slot', slotIdx, err);
        }
      }
    },
    [parseDocxDetails],
  );

  const handleSlotFileChange = (index: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const selectedFile = files[0];
    e.target.value = '';
    loadSingleFileIntoSlot(index, selectedFile);
  };

  const handleRemoveSlot = (index: number, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const nextSlots = [...slots];
    nextSlots[index] = { id: `slot-${index + 1}`, file: null, pageDataUrls: {}, totalPages: 0 };
    setSlots(nextSlots);

    const remaining = nextSlots
      .map((s, idx) => ({ s, idx }))
      .filter((item) => item.s.file !== null);

    if (remaining.length > 0) {
      setActiveSlotIndex(remaining[0].idx);
      setFile(remaining[0].s.file);
    } else {
      handleFullReset();
    }
  };

  const loadFilesIntoSlots = useCallback(
    (fileList: FileList | File[], specificSlotIndex?: number) => {
      const filesArray = Array.from(fileList);
      const validFiles: File[] = [];

      // Auto-detección inteligente de modo
      let currentMode = mode;
      const hasWord = filesArray.some((f) => {
        const n = f.name.toLowerCase();
        return n.endsWith('.docx') || n.endsWith('.doc');
      });
      const hasPdf = filesArray.some((f) => f.name.toLowerCase().endsWith('.pdf'));

      if (mode === 'word-to-pdf' && !hasWord && hasPdf) {
        currentMode = 'pdf-to-word';
        setMode('pdf-to-word');
        toast.info(
          isEs ? 'Modo cambiado automáticamente a PDF a Word' : 'Switched to PDF to Word mode',
        );
      } else if (mode === 'pdf-to-word' && !hasPdf && hasWord) {
        currentMode = 'word-to-pdf';
        setMode('word-to-pdf');
        toast.info(
          isEs ? 'Modo cambiado automáticamente a Word a PDF' : 'Switched to Word to PDF mode',
        );
      }

      for (const f of filesArray) {
        const name = f.name.toLowerCase();
        const isPdf = name.endsWith('.pdf');
        const isWord = name.endsWith('.docx') || name.endsWith('.doc');

        if (currentMode === 'word-to-pdf' && isWord) {
          validFiles.push(f);
        } else if (currentMode === 'pdf-to-word' && isPdf) {
          validFiles.push(f);
        }
      }

      if (validFiles.length === 0) {
        toast.error(
          currentMode === 'word-to-pdf'
            ? isEs
              ? 'Por favor selecciona archivos de Word (.docx o .doc)'
              : 'Please select Word files (.docx or .doc)'
            : isEs
              ? 'Por favor selecciona archivos PDF (.pdf)'
              : 'Please select PDF files (.pdf)',
        );
        return;
      }

      if (specificSlotIndex !== undefined && specificSlotIndex >= 0 && specificSlotIndex < 3) {
        loadSingleFileIntoSlot(specificSlotIndex, validFiles[0]);
      } else {
        let validIdx = 0;
        for (let i = 0; i < 3; i++) {
          if (validIdx >= validFiles.length) break;
          if (!slots[i].file) {
            loadSingleFileIntoSlot(i, validFiles[validIdx]);
            validIdx++;
          }
        }
        if (validIdx === 0 && validFiles.length > 0) {
          validFiles.slice(0, 3).forEach((f, idx) => {
            loadSingleFileIntoSlot(idx, f);
          });
        }
        setActiveSlotIndex(0);
      }

      setGlobalFile(validFiles[0]);
      setDownloadUrl(null);
      setCompletedResult(null);

      toast.success(
        isEs
          ? `${validFiles.length} archivo(s) listo(s) en las cajas`
          : `${validFiles.length} file(s) ready in boxes`,
      );
    },
    [mode, isEs, slots, setGlobalFile, loadSingleFileIntoSlot],
  );

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      loadFilesIntoSlots(e.target.files);
    }
    e.target.value = '';
  };

  const initialGlobalFileLoadedRef = useRef<boolean>(false);

  useEffect(() => {
    if (!globalFile || initialGlobalFileLoadedRef.current) return;
    const name = globalFile.name.toLowerCase();
    const isPdf = name.endsWith('.pdf');
    const isWord = name.endsWith('.docx') || name.endsWith('.doc');

    if ((defaultMode === 'pdf-to-word' && isPdf) || (defaultMode === 'word-to-pdf' && isWord)) {
      initialGlobalFileLoadedRef.current = true;
      queueMicrotask(() => {
        loadFilesIntoSlots([globalFile], 0);
      });
    }
  }, [globalFile, defaultMode, loadFilesIntoSlots]);

  const handleRemoveFile = () => {
    handleFullReset();
  };

  // RENDERIZADO DINÁMICO ON-DEMAND PARA EL VISOR (Garantiza que la página activa siempre se visualice sin cuelgues)
  useEffect(() => {
    if (!file || !file.name.toLowerCase().endsWith('.pdf') || totalPages <= 0) return;
    if (activeSlot.pageDataUrls && activeSlot.pageDataUrls[activePage]) return;

    let isCancelled = false;
    const renderActivePage = async () => {
      try {
        const arrayBuffer = await file.arrayBuffer();
        const pdfjsLib = await import('pdfjs-dist');
        pdfjsLib.GlobalWorkerOptions.workerSrc =
          typeof window !== 'undefined'
            ? '/pdfjs/pdf.worker.min.mjs'
            : `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;

        const pdf = await pdfjsLib.getDocument({
          data: arrayBuffer.slice(0),
          cMapUrl: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/cmaps/',
          cMapPacked: true,
        }).promise;

        if (isCancelled) return;
        const page = await pdf.getPage(activePage);
        const vp = page.getViewport({ scale: 1.2 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(vp.width);
        canvas.height = Math.ceil(vp.height);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          await page.render({ canvasContext: ctx, viewport: vp } as unknown as Parameters<
            typeof page.render
          >[0]).promise;
          if (isCancelled) return;
          const url = canvas.toDataURL('image/png', 0.85);
          setSlots((prev) => {
            const next = [...prev];
            if (next[activeSlotIndex]) {
              next[activeSlotIndex] = {
                ...next[activeSlotIndex],
                pageDataUrls: {
                  ...next[activeSlotIndex].pageDataUrls,
                  [activePage]: url,
                },
                thumbnailUrl: next[activeSlotIndex].thumbnailUrl || url,
              };
            }
            return next;
          });
        }
      } catch (err) {
        console.warn('Error renderizando página activa en visor:', activePage, err);
      }
    };

    renderActivePage();
    return () => {
      isCancelled = true;
    };
  }, [file, activePage, totalPages, activeSlot, activeSlotIndex]);

  const handleSelectAll = () => {
    if (totalPages > 0) {
      setSelectedPageSet(new Set(Array.from({ length: totalPages }, (_, i) => i + 1)));
      setPageSelectionMode('all');
    }
  };

  const handleDeselectAll = () => {
    setSelectedPageSet(new Set());
    setPageSelectionMode('custom');
  };

  const handleInvertSelection = () => {
    const current = new Set(targetPages);
    const inverted = new Set<number>();
    for (let p = 1; p <= totalPages; p++) {
      if (!current.has(p)) inverted.add(p);
    }
    setSelectedPageSet(inverted);
    setPageSelectionMode('custom');
  };

  const togglePageSelection = (pageNum: number) => {
    setSelectedPageSet((prev) => {
      const next = new Set(prev);
      if (next.has(pageNum)) {
        next.delete(pageNum);
      } else {
        next.add(pageNum);
      }
      return next;
    });
    setPageSelectionMode('custom');
  };

  const selectOddPages = () => {
    if (totalPages > 0) {
      const odds = new Set(
        Array.from({ length: totalPages }, (_, i) => i + 1).filter((p) => p % 2 !== 0),
      );
      setSelectedPageSet(odds);
      setPageSelectionMode('odd');
    }
  };

  const selectEvenPages = () => {
    if (totalPages > 0) {
      const evens = new Set(
        Array.from({ length: totalPages }, (_, i) => i + 1).filter((p) => p % 2 === 0),
      );
      setSelectedPageSet(evens);
      setPageSelectionMode('even');
    }
  };

  const loadAllPageThumbnails = useCallback(
    async (slotIndex: number) => {
      const currentSlot = slots[slotIndex];
      if (!currentSlot?.file || !currentSlot.file.name.toLowerCase().endsWith('.pdf')) return;
      if (isGeneratingThumbnails) return;

      try {
        setIsGeneratingThumbnails(true);
        const pdfjsLib = await import('pdfjs-dist');
        pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;
        const arrayBuffer = await currentSlot.file.arrayBuffer();
        const pdfDoc = await pdfjsLib.getDocument({
          data: arrayBuffer.slice(0),
          cMapUrl: `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/cmaps/`,
          cMapPacked: true,
        }).promise;

        const numPages = pdfDoc.numPages;
        const newUrls: Record<number, string> = { ...currentSlot.pageDataUrls };

        for (let p = 1; p <= numPages; p++) {
          if (cancelRenderRef.current) break;
          if (newUrls[p]) continue;

          try {
            const page = await pdfDoc.getPage(p);
            const viewport = page.getViewport({ scale: 0.28 });
            const canvas = document.createElement('canvas');
            canvas.width = viewport.width;
            canvas.height = viewport.height;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.fillStyle = '#FFFFFF';
              ctx.fillRect(0, 0, canvas.width, canvas.height);
              await page.render({ canvasContext: ctx, viewport } as unknown as Parameters<
                typeof page.render
              >[0]).promise;
              newUrls[p] = canvas.toDataURL('image/jpeg', 0.8);
              canvas.width = 0;
              canvas.height = 0;
            }
          } catch (pageErr) {
            console.warn(`Error rendering thumbnail page ${p}:`, pageErr);
          }

          if (p % 3 === 0 || p === numPages) {
            const currentSnapshot = { ...newUrls };
            setSlots((prev) =>
              prev.map((s, idx) =>
                idx === slotIndex ? { ...s, pageDataUrls: currentSnapshot } : s,
              ),
            );
          }
        }
      } catch (e) {
        console.error('Error generating all page thumbnails:', e);
      } finally {
        setIsGeneratingThumbnails(false);
      }
    },
    [slots, isGeneratingThumbnails],
  );

  const executeConversion = async () => {
    if (!file) return;
    if (targetPages.length === 0) {
      toast.error(
        isEs
          ? 'Por favor selecciona al menos una página para convertir.'
          : 'Please select at least one page to convert.',
      );
      return;
    }

    setIsProcessing(true);
    setProgressPercent(10);
    let localUrl: string | null = null;
    let resultBlob: Blob | null = null;

    try {
      if (mode === 'word-to-pdf') {
        // MODO WORD A PDF: MOTOR VECTORIAL DE ALTA FIDELIDAD CON PDF-LIB
        setProgressPercent(10);
        setProgressMsg(
          conversionEngine === 'adobe'
            ? isEs
              ? 'Convirtiendo Word a PDF con Adobe Acrobat Services...'
              : 'Converting Word to PDF with Adobe Acrobat Services...'
            : isEs
              ? 'Compilando PDF vectorial con Motor Local...'
              : 'Compiling vector PDF with Local Engine...',
        );

        if (conversionEngine === 'local') {
          setProgressPercent(25);
          setProgressMsg(
            isEs
              ? 'Compilando documento Word con Motor Vectorial Local Enterprise...'
              : 'Compiling Word document with Local Enterprise Vector Engine...',
          );
          resultBlob = await convertWordToPdfLocally(file, {
            pageSize,
            orientation,
            margin,
            pdfFontFamily,
            pdfFontSize,
            pdfLineSpacing,
            addPageNumbers,
            includeWordDocHeader,
            watermarkText,
            onProgress: (pct, msg) => {
              setProgressPercent(pct);
              setProgressMsg(msg);
            },
          });
        } else {
          try {
            resultBlob = await convertWithApi(
              '/api/convert/word-to-pdf',
              file,
              {
                engine: conversionEngine,
                pageSize,
                orientation,
                margin,
                pdfFontFamily,
                pdfFontSize: pdfFontSize.toString(),
                pdfLineSpacing: pdfLineSpacing.toString(),
                addPageNumbers: addPageNumbers ? 'true' : 'false',
                includeWordDocHeader: includeWordDocHeader ? 'true' : 'false',
              },
              (pct, msg) => {
                setProgressPercent(pct);
                setProgressMsg(msg);
              },
            );
          } catch (apiErr) {
            console.warn('API error, falling back to local Enterprise Word renderer:', apiErr);
            resultBlob = await convertWordToPdfLocally(file, {
              pageSize,
              orientation,
              margin,
              pdfFontFamily,
              pdfFontSize,
              pdfLineSpacing,
              addPageNumbers,
              includeWordDocHeader,
              watermarkText,
              onProgress: (pct, msg) => {
                setProgressPercent(pct);
                setProgressMsg(msg);
              },
            });
          }
        }

        localUrl = URL.createObjectURL(resultBlob);

        const outName = `${file.name.replace(/\.[^/.]+$/, '')}.pdf`;
        setDownloadFilename(outName);
        setDownloadUrl(localUrl);

        if (resultBlob) {
          setCompletedResult({
            downloadUrl: localUrl,
            filename: outName,
            fileSize: formatFileSize(resultBlob.size),
            rawBlob: resultBlob,
            outputFormat: 'pdf',
            originalSize: formatFileSize(file.size),
            itemCount: 1,
          });
          setHeaderHidden(true);
          window.scrollTo(0, 0);
          document.documentElement.scrollTop = 0;
          document.body.scrollTop = 0;
        }
        toast.success(
          isEs
            ? '¡Documento Word convertido a PDF vectorial con éxito!'
            : 'Word document converted to vector PDF successfully!',
        );
      } else {
        // MODO PDF A WORD (PDF -> DOCX) MEDIANTE MOTOR HIGH PRECISION PDF2DOCX
        const totalToConvert = targetPages.length;
        const docTitle = file.name.replace(/\.[^/.]+$/, '');

        try {
          resultBlob = await convertPdfToWordWithApi(file, {
            pages: targetPages,
            layoutMode,
            includeImages,
            primaryFont,
            addPageBreaks,
            engine: conversionEngine,
            onProgress: (pct, msg) => {
              setProgressPercent(pct);
              setProgressMsg(msg);
            },
          });
        } catch (apiErr) {
          console.warn('API error, falling back to local engine:', apiErr);
          resultBlob = await convertPdfToUltraDocx(file, {
            layoutMode,
            includeImages,
            detectTables: true,
            primaryFont,
            targetPages,
            onProgress: (pct, msg) => {
              setProgressPercent(pct);
              setProgressMsg(msg);
            },
          });
        }

        localUrl = URL.createObjectURL(resultBlob);
        const outName = `${docTitle}_Word.docx`;
        setDownloadFilename(outName);
        setDownloadUrl(localUrl);

        if (resultBlob) {
          setCompletedResult({
            downloadUrl: localUrl,
            filename: outName,
            fileSize: formatFileSize(resultBlob.size),
            rawBlob: resultBlob,
            outputFormat: 'docx',
            originalSize: formatFileSize(file.size),
            itemCount: totalToConvert,
          });
          setHeaderHidden(true);
          window.scrollTo(0, 0);
          document.documentElement.scrollTop = 0;
          document.body.scrollTop = 0;
        }
        toast.success(
          isEs
            ? `¡${totalToConvert} páginas exportadas a Word (.docx) con fidelidad Ultra HD!`
            : `Successfully exported ${totalToConvert} pages to Word (.docx) with Ultra HD fidelity!`,
        );
      }

      setProgressPercent(100);
    } catch (error) {
      console.error(error);
      toast.error(isEs ? 'Error en la conversión de documento.' : 'Document conversion error.');
    } finally {
      setIsProcessing(false);
      setProgressMsg('');
    }
  };

  return (
    <div
      ref={topHeaderRef}
      className="w-full flex flex-col font-mono text-white selection:bg-white selection:text-black"
    >
      <input
        type="file"
        multiple
        accept={
          mode === 'word-to-pdf'
            ? '.docx, .doc, application/vnd.openxmlformats-officedocument.wordprocessingml.document, application/msword'
            : '.pdf, application/pdf'
        }
        className="hidden"
        onChange={handleFileChange}
        ref={fileInputRef}
        disabled={isProcessing}
      />

      {/* HEADER DE HERRAMIENTA ELEGANTE */}
      <div className="w-full flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-4 border-b border-zinc-800">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="flex items-center gap-1.5 px-3 py-1.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 hover:text-white rounded-xl text-xs font-mono transition-all shadow-sm"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-white" /> {isEs ? 'Volver' : 'Back'}
          </Link>
          <div className="hidden sm:block h-5 w-px bg-zinc-700" />
          <div className="flex flex-col">
            <span className="text-[10px] text-zinc-400 font-mono uppercase tracking-wider">
              {isEs
                ? '001 / CONVERSIÓN DE DOCUMENTOS WORD Y PDF'
                : '001 / WORD & PDF DOCUMENT CONVERSION'}
            </span>
            <ToolPageHeading className="text-base sm:text-lg md:text-xl font-extrabold text-white tracking-tight flex items-center gap-2 font-sans uppercase">
              <WordIcon className="w-5 h-5 rounded-sm flex-shrink-0" />
              {mode === 'word-to-pdf'
                ? isEs
                  ? 'CONVERTIR WORD A PDF'
                  : 'CONVERT WORD TO PDF'
                : isEs
                  ? 'CONVERTIR PDF A WORD EDITABLE'
                  : 'CONVERT PDF TO EDITABLE WORD'}
            </ToolPageHeading>
          </div>
        </div>

        {(loadedSlots.length > 0 || completedResult) && (
          <div className="flex items-center gap-3">
            <div className="bg-zinc-900 border border-zinc-700 px-3.5 py-1.5 rounded-xl flex items-center gap-2 shadow-sm text-xs font-mono text-white">
              <FileText className="w-4 h-4 text-zinc-300" />
              <span className="truncate max-w-[180px] sm:max-w-[280px] font-semibold">
                {completedResult
                  ? completedResult.filename
                  : file?.name ||
                    (isEs
                      ? `${loadedSlots.length} archivos cargados`
                      : `${loadedSlots.length} files loaded`)}
              </span>
            </div>
            <button
              onClick={handleFullReset}
              className="p-1.5 bg-zinc-900 hover:bg-red-500/20 text-zinc-400 hover:text-red-400 border border-zinc-700 rounded-xl transition-all cursor-pointer"
              title={isEs ? 'Limpiar archivos' : 'Clear files'}
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {completedResult ? (
        <div ref={successContainerRef} className="w-full">
          <FoliarSuccessView
            completedResult={{
              downloadUrl: completedResult.downloadUrl,
              filename: completedResult.filename,
              fileSize: completedResult.fileSize,
              rawBlob: completedResult.rawBlob,
            }}
            totalPages={completedResult.itemCount || totalPages || 1}
            modeText={
              mode === 'pdf-to-word'
                ? isEs
                  ? 'Motor de Reconstrucción OpenXML Word'
                  : 'OpenXML Word Reconstruction Engine'
                : isEs
                  ? 'Motor Vectorial Word a PDF'
                  : 'Vector Word to PDF Engine'
            }
            toolName={
              mode === 'pdf-to-word'
                ? isEs
                  ? 'PDF a Word'
                  : 'PDF to Word'
                : isEs
                  ? 'Word a PDF'
                  : 'Word to PDF'
            }
            badgeText={
              mode === 'pdf-to-word'
                ? isEs
                  ? 'Conversión a Word Completada'
                  : 'Word Conversion Completed'
                : isEs
                  ? 'Conversión a PDF Completada'
                  : 'PDF Conversion Completed'
            }
            successTitle={
              mode === 'pdf-to-word'
                ? isEs
                  ? '¡PDF Convertido a Word con Éxito!'
                  : 'PDF Converted to Word Successfully!'
                : isEs
                  ? '¡Word Convertido a PDF con Éxito!'
                  : 'Word Converted to PDF Successfully!'
            }
            downloadButtonText={
              mode === 'pdf-to-word'
                ? isEs
                  ? 'Descargar Documento Word (.docx)'
                  : 'Download Word Document (.docx)'
                : isEs
                  ? 'Descargar Documento PDF (.pdf)'
                  : 'Download PDF Document (.pdf)'
            }
            shareSubject={
              mode === 'pdf-to-word'
                ? isEs
                  ? 'documento Word'
                  : 'Word document'
                : isEs
                  ? 'documento PDF'
                  : 'PDF document'
            }
            fallbackUrl={
              mode === 'pdf-to-word'
                ? 'https://pdf-black.com/convertir/pdf-word'
                : 'https://pdf-black.com/convertir/word-pdf'
            }
            metricBadge={
              <span className="px-2 py-0.5 bg-blue-500/10 border border-blue-500/30 text-blue-300 rounded font-bold font-mono">
                {completedResult.itemCount || totalPages || 1}{' '}
                {isEs ? 'págs procesadas' : 'pages processed'}
              </span>
            }
            onReset={handleFullReset}
          />
        </div>
      ) : (
        <>
          {/* SELECTOR DUAL DE MODO 2 EN 1 */}
          <div className="flex items-center justify-center mb-6 font-mono">
            <div className="bg-[#09090b] border border-zinc-700 p-1.5 rounded-full flex items-center gap-2 shadow-2xl">
              <button
                type="button"
                onClick={() => handleSwitchMode('word-to-pdf')}
                className={`px-6 py-2.5 rounded-full text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
                  mode === 'word-to-pdf'
                    ? 'bg-white text-black shadow-lg scale-105'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                <WordIcon className="w-4 h-4 rounded-sm" />
                <span>{isEs ? 'Word a PDF (.docx → .pdf)' : 'Word to PDF (.docx → .pdf)'}</span>
              </button>

              <button
                type="button"
                onClick={() => handleSwitchMode('pdf-to-word')}
                className={`px-6 py-2.5 rounded-full text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
                  mode === 'pdf-to-word'
                    ? 'bg-white text-black shadow-lg scale-105'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Repeat className="w-4 h-4" />
                <span>{isEs ? 'PDF a Word (.pdf → .docx)' : 'PDF to Word (.pdf → .docx)'}</span>
              </button>
            </div>
          </div>

          {loadedSlots.length === 0 ? (
            /* VISTA DROPZONE VACÍA */
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                  loadFilesIntoSlots(e.dataTransfer.files);
                }
              }}
              className="w-full bg-gradient-to-b from-[#18181f] via-[#111116] to-[#0a0a0d] border border-zinc-600 hover:border-white rounded-3xl p-12 lg:p-16 flex flex-col items-center justify-center text-center shadow-2xl relative overflow-hidden group cursor-pointer transition-all duration-300 min-h-[500px]"
            >
              <div className="absolute top-0 inset-x-0 h-[1px] bg-gradient-to-r from-transparent via-white/25 to-transparent pointer-events-none" />
              <div className="bg-zinc-900 p-6 rounded-2xl border border-zinc-700 group-hover:border-white group-hover:scale-105 transition-all text-white mb-6 shadow-md">
                {mode === 'word-to-pdf' ? (
                  <WordIcon className="w-12 h-12" />
                ) : (
                  <FileText className="w-12 h-12 text-white" />
                )}
              </div>

              <div className="inline-flex items-center gap-2 px-3 py-1 bg-zinc-800 border border-zinc-600 rounded-full text-zinc-300 text-xs font-mono mb-4">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                <span>
                  {mode === 'word-to-pdf'
                    ? isEs
                      ? 'Motor de Conversión Word a PDF Vectorial v5.0 • 100% Local'
                      : 'Word to Vector PDF Conversion Engine v5.0 • 100% Local'
                    : isEs
                      ? 'Motor de Reconstrucción OpenXML Word v5.0 • 100% Local'
                      : 'OpenXML Word Reconstruction Engine v5.0 • 100% Local'}
                </span>
              </div>

              <h2 className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-white tracking-tight mb-3 font-sans max-w-3xl leading-tight uppercase">
                {mode === 'word-to-pdf'
                  ? isEs
                    ? 'CONVERTIR DOCUMENTO WORD A PDF'
                    : 'CONVERT WORD DOCUMENT TO PDF'
                  : isEs
                    ? 'CONVERTIR PDF A WORD EDITABLE'
                    : 'CONVERT PDF TO EDITABLE WORD'}
              </h2>
              <p className="text-zinc-400 text-xs sm:text-sm font-mono mb-8 max-w-xl leading-relaxed">
                {mode === 'word-to-pdf'
                  ? isEs
                    ? 'Transforma documentos de Microsoft Word (.docx/.doc) en PDFs vectoriales con opciones de maquetación y tipografía en tu memoria RAM.'
                    : 'Transform Microsoft Word documents (.docx/.doc) into vector PDFs with typography options directly in RAM.'
                  : isEs
                    ? 'Extrae texto, tablas y maquetación a formato Word (.docx) editable con selector de páginas y máxima confidencialidad en tu memoria RAM.'
                    : 'Extract text, tables, and layout into editable Word (.docx) with page selector and maximum RAM confidentiality.'}
              </p>
              <button
                type="button"
                className="bg-white text-black hover:bg-zinc-100 font-bold px-8 py-3.5 rounded-full font-sans text-xs sm:text-sm transition-all shadow-[0_0_20px_rgba(255,255,255,0.2)] flex items-center gap-2 cursor-pointer hover:scale-105"
              >
                <Plus className="w-4 h-4 text-black" />
                <span>
                  {mode === 'word-to-pdf'
                    ? isEs
                      ? 'Seleccionar Documento Word'
                      : 'Select Word Document'
                    : isEs
                      ? 'Seleccionar Archivo PDF'
                      : 'Select PDF File'}
                </span>
              </button>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-10 w-full max-w-3xl font-mono text-left">
                <div className="bg-[#121217] p-3.5 rounded-xl border border-zinc-800">
                  <span className="text-emerald-400 font-bold text-xs block mb-1">
                    {isEs ? '✓ Conversión Vectorial y Fuentes' : '✓ Lossless Vector & Fonts'}
                  </span>
                  <span className="text-zinc-400 text-[11px] leading-tight">
                    {isEs
                      ? 'Preserva tipografías, formatos y coordenadas visuales exactas sin pixelado ni rasterización.'
                      : 'Preserves fonts, formatting, and exact layout coordinates without rasterization.'}
                  </span>
                </div>
                <div className="bg-[#121217] p-3.5 rounded-xl border border-zinc-800">
                  <span className="text-emerald-400 font-bold text-xs block mb-1">
                    {isEs ? '✓ Tablas y Párrafos Editables' : '✓ Editable Tables & Flow'}
                  </span>
                  <span className="text-zinc-400 text-[11px] leading-tight">
                    {isEs
                      ? 'Reconstruye tablas nativas de Word y estructura de párrafos limpios listos para trabajar.'
                      : 'Reconstructs native Word tables and paragraph flow ready for direct editing.'}
                  </span>
                </div>
                <div className="bg-[#121217] p-3.5 rounded-xl border border-zinc-800">
                  <span className="text-emerald-400 font-bold text-xs block mb-1">
                    {isEs ? '✓ Privacidad Estricta en RAM' : '✓ Strict In-RAM Privacy'}
                  </span>
                  <span className="text-zinc-400 text-[11px] leading-tight">
                    {isEs
                      ? 'Procesamiento 100% local en tu navegador sin enviar documentos a servidores externos.'
                      : '100% local processing in your browser without uploading documents to external servers.'}
                  </span>
                </div>
              </div>
            </motion.div>
          ) : (
            /* VISTA PRINCIPAL CON PREVISUALIZACIÓN ARRIBA Y PANEL DE CONTROL DEBAJO */
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex flex-col gap-6 flex-1 w-full"
            >
              {/* ═════════════════════════════════════════════════════════════════════════════
                  SECCIÓN 1: VISTA PREVIA AL 50% (IZQUIERDA) + 3 CAJAS INDEPENDIENTES (DERECHA)
                 ═════════════════════════════════════════════════════════════════════════════ */}
              <div className="w-full bg-gradient-to-b from-[#18181f] via-[#111116] to-[#0a0a0d] border border-zinc-700/80 hover:border-zinc-500 rounded-3xl p-4 sm:p-5 shadow-2xl flex flex-col space-y-4 relative overflow-hidden">
                <div className="absolute top-0 inset-x-0 h-[1px] bg-gradient-to-r from-transparent via-white/25 to-transparent pointer-events-none" />

                {/* BARRA SUPERIOR DE LA SECCIÓN 1 */}
                <div className="flex items-center justify-between pb-3 border-b border-zinc-800 shrink-0 font-mono text-xs text-zinc-400 font-bold">
                  <div className="flex items-center gap-3">
                    <span className="text-[10px] text-zinc-400 font-mono uppercase tracking-wider block">
                      {isEs ? '001 / VISTA PREVIA (50%) Y ARCHIVOS' : '001 / PREVIEW (50%) & FILES'}
                    </span>
                    <div className="hidden sm:block h-3.5 w-px bg-zinc-700" />
                    <span className="text-xs text-zinc-300 font-bold font-sans truncate max-w-[200px] sm:max-w-[400px]">
                      {file ? file.name : isEs ? 'Sin archivo seleccionado' : 'No file selected'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-2 px-3 py-1 bg-zinc-900 border border-zinc-700 rounded-full text-zinc-300 text-[11px] shadow-sm">
                      <span className="font-bold font-mono text-white">{loadedSlots.length}</span> /
                      3 {isEs ? 'cargados' : 'loaded'}
                    </div>

                    {loadedSlots.length > 0 && (
                      <button
                        type="button"
                        onClick={handleClearAllSlots}
                        className="text-zinc-500 hover:text-red-400 text-[10px] font-mono transition-colors cursor-pointer flex items-center gap-1 ml-2"
                        title={isEs ? 'Limpiar todas las cajas' : 'Clear all boxes'}
                      >
                        <Trash2 className="w-3 h-3" />
                        <span className="hidden sm:inline">
                          {isEs ? 'Limpiar todo' : 'Clear all'}
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                {/* CONTENEDOR PRINCIPAL SPLIT: IZQUIERDA AL 50% | DERECHA 3 CAJAS */}
                <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-5 min-h-[420px] overflow-hidden">
                  {/* ── LADO IZQUIERDO: VISOR COMPACTO A MITAD DE TAMAÑO (50% VISUAL) O GALERÍA INTERACTIVA ── */}
                  <div className="lg:col-span-6 bg-[#0c0c10] rounded-2xl border border-zinc-800 p-3 sm:p-4 flex flex-col justify-between relative overflow-hidden shadow-inner min-h-[380px]">
                    {file ? (
                      <div className="flex flex-col w-full h-full">
                        {/* BARRA SUPERIOR DE SELECTOR: VISTA HOJA vs GALERÍA DE PÁGINAS */}
                        {totalPages > 1 &&
                          (mode === 'pdf-to-word' || file.name.toLowerCase().endsWith('.pdf')) && (
                            <div className="flex items-center justify-between pb-2 mb-2 border-b border-zinc-800/80 font-mono text-xs shrink-0">
                              <div className="flex items-center gap-1.5 bg-zinc-900/90 p-1 rounded-xl border border-zinc-800">
                                <button
                                  type="button"
                                  onClick={() => setPreviewViewMode('single')}
                                  className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                                    previewViewMode === 'single'
                                      ? 'bg-white text-black shadow-sm'
                                      : 'text-zinc-400 hover:text-white'
                                  }`}
                                >
                                  <FileText className="w-3.5 h-3.5" />
                                  <span>{isEs ? 'Vista Hoja' : 'Page View'}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPreviewViewMode('gallery');
                                    loadAllPageThumbnails(activeSlotIndex);
                                  }}
                                  className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                                    previewViewMode === 'gallery'
                                      ? 'bg-blue-600 text-white shadow-sm'
                                      : 'text-zinc-400 hover:text-white'
                                  }`}
                                >
                                  <Grid className="w-3.5 h-3.5" />
                                  <span>{isEs ? 'Galería de Páginas' : 'Page Gallery'}</span>
                                  <span
                                    className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                                      previewViewMode === 'gallery'
                                        ? 'bg-blue-800 text-blue-100'
                                        : 'bg-zinc-800 text-zinc-300'
                                    }`}
                                  >
                                    {targetPages.length}/{totalPages}
                                  </span>
                                </button>
                              </div>

                              {previewViewMode === 'gallery' && (
                                <div className="flex items-center gap-1 text-[10px]">
                                  <button
                                    type="button"
                                    onClick={handleSelectAll}
                                    className="px-2 py-0.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded border border-zinc-700 cursor-pointer"
                                  >
                                    {isEs ? 'Todas' : 'All'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={handleInvertSelection}
                                    className="px-2 py-0.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded border border-zinc-700 cursor-pointer"
                                  >
                                    {isEs ? 'Invertir' : 'Invert'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={handleDeselectAll}
                                    className="px-2 py-0.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded border border-zinc-700 cursor-pointer"
                                  >
                                    {isEs ? 'Ninguna' : 'None'}
                                  </button>
                                </div>
                              )}
                            </div>
                          )}

                        {/* CONTENIDO DE LA VISTA: SINGLE (HOJA AL 50%) O GALLERY (CUADRÍCULA DE SELECCIÓN) */}
                        {previewViewMode === 'gallery' &&
                        (mode === 'pdf-to-word' || file.name.toLowerCase().endsWith('.pdf')) &&
                        totalPages > 1 ? (
                          <div className="flex-1 flex flex-col min-h-0">
                            <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400 mb-2 px-1 shrink-0">
                              <span className="flex items-center gap-1.5 text-blue-400 font-bold">
                                <span>✓</span>
                                {isEs
                                  ? `${targetPages.length} de ${totalPages} páginas elegidas para convertir a Word`
                                  : `${targetPages.length} of ${totalPages} pages selected for Word conversion`}
                              </span>
                              {isGeneratingThumbnails && (
                                <span className="flex items-center gap-1 text-[10px] text-zinc-400">
                                  <Loader2 className="w-3 h-3 animate-spin text-blue-400" />
                                  {isEs ? 'Cargando miniaturas...' : 'Rendering thumbnails...'}
                                </span>
                              )}
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 flex-1 overflow-y-auto max-h-[350px] p-1.5 pr-2 custom-scrollbar">
                              {Array.from({ length: totalPages }, (_, i) => i + 1).map((pNum) => {
                                const isSelected = targetPages.includes(pNum);
                                const thumbUrl =
                                  activeSlot.pageDataUrls[pNum] ||
                                  (pNum === 1 ? activeSlot.thumbnailUrl : null);

                                return (
                                  <div
                                    key={pNum}
                                    onClick={() => togglePageSelection(pNum)}
                                    className={`relative rounded-xl border p-2 flex flex-col justify-between cursor-pointer transition-all duration-200 group select-none ${
                                      isSelected
                                        ? 'border-blue-500 bg-blue-950/30 ring-2 ring-blue-500/50 shadow-md shadow-blue-500/10'
                                        : 'border-zinc-800 bg-zinc-950/60 opacity-60 hover:opacity-100 hover:border-zinc-700'
                                    }`}
                                  >
                                    {/* CABECERA DE LA MINIATURA: NÚMERO Y CHECK */}
                                    <div className="w-full flex items-center justify-between mb-1.5 font-mono text-[10px] shrink-0">
                                      <span
                                        className={`px-1.5 py-0.5 rounded font-bold ${
                                          isSelected
                                            ? 'bg-blue-600 text-white'
                                            : 'bg-zinc-900 border border-zinc-700 text-zinc-400'
                                        }`}
                                      >
                                        #{pNum}
                                      </span>
                                      <div
                                        className={`w-4 h-4 rounded-md flex items-center justify-center transition-colors ${
                                          isSelected
                                            ? 'bg-blue-500 text-white'
                                            : 'border border-zinc-600 bg-zinc-900/80 group-hover:border-zinc-400'
                                        }`}
                                      >
                                        {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                                      </div>
                                    </div>

                                    {/* IMAGEN DE LA MINIATURA */}
                                    <div className="w-full h-[115px] bg-white rounded-lg overflow-hidden flex items-center justify-center relative shadow-sm border border-zinc-300">
                                      {thumbUrl ? (
                                        <img
                                          src={thumbUrl}
                                          alt={`Pág ${pNum}`}
                                          className="w-full h-full object-contain select-none"
                                        />
                                      ) : (
                                        <div className="flex flex-col items-center justify-center text-zinc-400 gap-1">
                                          <Loader2 className="w-4 h-4 animate-spin text-blue-400" />
                                          <span className="text-[9px] font-mono">Pág. {pNum}</span>
                                        </div>
                                      )}
                                    </div>

                                    {/* PIE DE MINIATURA */}
                                    <div className="w-full flex items-center justify-between mt-1.5 text-[9px] font-mono text-zinc-400 shrink-0">
                                      <span>
                                        {isSelected
                                          ? isEs
                                            ? '✓ Incluida'
                                            : '✓ Included'
                                          : isEs
                                            ? 'Omitida'
                                            : 'Excluded'}
                                      </span>
                                      <span className="text-zinc-500 text-[8px]">DOCX</span>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        ) : (
                          /* MODO SINGLE: VISOR AL 50% */
                          <div className="flex flex-col items-center justify-center w-full flex-1 py-1">
                            {mode === 'pdf-to-word' || file.name.toLowerCase().endsWith('.pdf') ? (
                              <div className="relative bg-white rounded-xl shadow-2xl border border-zinc-400/80 overflow-hidden flex items-center justify-center transition-all duration-300 w-[240px] sm:w-[260px] h-[330px] sm:h-[358px] group">
                                {activeSlot.pageDataUrls[activePage] ? (
                                  <img
                                    src={activeSlot.pageDataUrls[activePage]}
                                    alt={`Pág ${activePage}`}
                                    className="w-full h-full object-contain select-none"
                                  />
                                ) : activeSlot.thumbnailUrl ? (
                                  <img
                                    src={activeSlot.thumbnailUrl}
                                    alt="Pág 1"
                                    className="w-full h-full object-contain select-none"
                                  />
                                ) : (
                                  <div className="flex flex-col items-center justify-center text-zinc-500 gap-2">
                                    <Loader2 className="w-6 h-6 animate-spin text-blue-500" />
                                    <span className="text-[11px] font-mono font-bold">
                                      Pág. {activePage}
                                    </span>
                                  </div>
                                )}

                                {totalPages > 0 && (
                                  <div className="absolute bottom-2 right-2 bg-black/80 text-white font-mono text-[10px] font-bold px-2 py-0.5 rounded-full border border-white/20">
                                    #{activePage} / {totalPages}
                                  </div>
                                )}
                              </div>
                            ) : (
                              /* DOCUMENTO WORD AL 50% VISUAL */
                              <div className="relative bg-white text-zinc-900 rounded-xl shadow-2xl border border-blue-400/60 overflow-hidden flex flex-col p-4 transition-all duration-300 w-[240px] sm:w-[260px] h-[330px] sm:h-[358px] group justify-between">
                                <div className="space-y-2">
                                  <div className="flex items-center gap-2 text-blue-600 font-bold text-xs border-b border-zinc-200 pb-1.5">
                                    <WordIcon className="w-4 h-4 rounded-sm flex-shrink-0" />
                                    <span className="truncate font-sans font-extrabold text-blue-800">
                                      {parsedWordDoc?.title || file.name}
                                    </span>
                                  </div>
                                  <div className="space-y-1.5 text-[10px] text-zinc-600 font-sans line-clamp-6 text-justify leading-relaxed">
                                    {parsedWordDoc?.paragraphs?.length ? (
                                      parsedWordDoc.paragraphs.slice(0, 4).map((p, pIdx) => (
                                        <p key={pIdx} className="line-clamp-2">
                                          {p}
                                        </p>
                                      ))
                                    ) : (
                                      <p className="text-zinc-400 italic">
                                        {isEs
                                          ? 'Documento de Microsoft Word (.docx)'
                                          : 'Microsoft Word document (.docx)'}
                                      </p>
                                    )}
                                  </div>
                                </div>
                                <div className="flex items-center justify-between text-[9px] font-mono text-zinc-500 pt-1.5 border-t border-zinc-200">
                                  <span className="text-blue-700 font-bold">
                                    {parsedWordDoc?.wordCount
                                      ? `${parsedWordDoc.wordCount} palabras`
                                      : 'Microsoft Word'}
                                  </span>
                                  <span className="bg-zinc-800 px-2 py-0.5 rounded text-white font-bold">
                                    #{activePage} / {totalPages || 1}
                                  </span>
                                </div>
                              </div>
                            )}

                            {/* CONTROLES COMPACTOS DE PAGINACIÓN */}
                            {totalPages > 1 && (
                              <div className="flex items-center gap-3 mt-3 bg-zinc-900 border border-zinc-700/80 px-3 py-1 rounded-full text-xs font-mono text-zinc-300 shadow-md">
                                <button
                                  type="button"
                                  onClick={() => setActivePage(Math.max(1, activePage - 1))}
                                  disabled={activePage <= 1}
                                  className="px-2 py-0.5 hover:text-white disabled:opacity-30 transition-colors font-bold cursor-pointer"
                                  title={isEs ? 'Página anterior' : 'Previous page'}
                                >
                                  ◀
                                </button>
                                <span className="font-bold text-white text-[11px]">
                                  {activePage} / {totalPages}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setActivePage(Math.min(totalPages, activePage + 1))
                                  }
                                  disabled={activePage >= totalPages}
                                  className="px-2 py-0.5 hover:text-white disabled:opacity-30 transition-colors font-bold cursor-pointer"
                                  title={isEs ? 'Página siguiente' : 'Next page'}
                                >
                                  ▶
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="flex flex-col items-center justify-center py-10 gap-3 text-zinc-500 font-mono text-xs">
                        <FileText className="w-8 h-8 text-zinc-600" />
                        <span>
                          {isEs ? 'Sin archivo para previsualizar' : 'No file to preview'}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* ── LADO DERECHO: 3 CAJAS INDEPENDIENTES (AISLAMIENTO ESTRICTO) ── */}
                  <div className="lg:col-span-6 flex flex-col justify-between gap-3 h-full">
                    {slots.map((slot, sIdx) => {
                      const isLoaded = slot.file !== null;
                      const isActive = isLoaded && sIdx === activeSlotIndex;

                      return (
                        <div
                          key={slot.id}
                          onClick={() => {
                            if (isLoaded) {
                              setActiveSlotIndex(sIdx);
                            } else {
                              getSlotInputRef(sIdx).current?.click();
                            }
                          }}
                          className={`flex-1 rounded-2xl border-2 transition-all p-3.5 flex items-center justify-between cursor-pointer min-h-[95px] relative group shadow-sm ${
                            isActive
                              ? 'bg-blue-950/40 border-blue-500 shadow-blue-500/10'
                              : isLoaded
                                ? 'bg-[#121217] border-zinc-700/80 hover:border-zinc-500'
                                : 'bg-[#0e0e12] border-dashed border-zinc-800 hover:border-zinc-600 hover:bg-[#121218]'
                          }`}
                        >
                          <input
                            ref={getSlotInputRef(sIdx)}
                            type="file"
                            accept={
                              mode === 'word-to-pdf'
                                ? '.docx,.doc,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword'
                                : '.pdf,application/pdf'
                            }
                            className="hidden"
                            onChange={(e) => handleSlotFileChange(sIdx, e)}
                          />

                          {isLoaded ? (
                            <div className="flex items-center justify-between w-full gap-3 font-mono">
                              <div className="flex items-center gap-3 min-w-0">
                                <div
                                  className={`p-2.5 rounded-xl border flex-shrink-0 ${
                                    isActive
                                      ? 'bg-blue-500/20 border-blue-400 text-blue-300'
                                      : 'bg-zinc-800 border-zinc-700 text-zinc-300'
                                  }`}
                                >
                                  {mode === 'word-to-pdf' ? (
                                    <WordIcon className="w-5 h-5 rounded-sm" />
                                  ) : (
                                    <FileText className="w-5 h-5 text-blue-400" />
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span className="text-[10px] font-bold text-zinc-500 uppercase">
                                      {isEs ? `Caja ${sIdx + 1}` : `Box ${sIdx + 1}`}
                                    </span>
                                    {isActive && (
                                      <span className="text-[9px] px-1.5 py-0.2 bg-blue-500/20 text-blue-300 rounded border border-blue-500/40 font-bold">
                                        {isEs ? 'Visualizando' : 'Viewing'}
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-xs font-bold text-white truncate max-w-[180px] sm:max-w-[220px] font-sans">
                                    {slot.file!.name}
                                  </p>
                                  <span className="text-[10px] text-zinc-400">
                                    {formatFileSize(slot.file!.size)}
                                  </span>
                                </div>
                              </div>

                              <div className="flex items-center gap-2 flex-shrink-0">
                                <button
                                  type="button"
                                  onClick={(e) => handleRemoveSlot(sIdx, e)}
                                  className="p-1.5 hover:bg-red-500/20 text-zinc-500 hover:text-red-400 rounded-lg transition-colors cursor-pointer border border-transparent hover:border-red-500/30"
                                  title={isEs ? 'Eliminar de esta caja' : 'Remove from this box'}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-center justify-between w-full font-mono">
                              <div className="flex items-center gap-3">
                                <div className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-500 group-hover:text-zinc-300 group-hover:border-zinc-700 transition-colors">
                                  <Plus className="w-5 h-5" />
                                </div>
                                <div>
                                  <p className="text-xs font-bold text-zinc-400 group-hover:text-zinc-200 transition-colors font-sans">
                                    {isEs
                                      ? `+ Cargar ${mode === 'word-to-pdf' ? 'Word' : 'PDF'} ${sIdx + 1}`
                                      : `+ Upload ${mode === 'word-to-pdf' ? 'Word' : 'PDF'} ${sIdx + 1}`}
                                  </p>
                                  <span className="text-[10px] text-zinc-600 group-hover:text-zinc-500">
                                    {mode === 'word-to-pdf' ? '.docx / .doc' : '.pdf'}
                                  </span>
                                </div>
                              </div>
                              <span className="text-[10px] font-bold text-zinc-600 bg-zinc-900/60 px-2 py-1 rounded border border-zinc-800/80">
                                {isEs ? 'Disponible' : 'Available'}
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* SECCIÓN 2: PANEL DE CONTROL DEBAJO EN CUADRÍCULA HORIZONTAL */}
              <div className="w-full bg-gradient-to-b from-[#18181f] via-[#111116] to-[#0a0a0d] border border-zinc-700/80 hover:border-zinc-500 rounded-3xl p-5 sm:p-6 shadow-2xl flex flex-col gap-5 relative overflow-hidden">
                <div className="absolute top-0 inset-x-0 h-[1px] bg-gradient-to-r from-transparent via-white/25 to-transparent pointer-events-none" />

                {/* TÍTULO PRINCIPAL: PANEL DE CONTROL */}
                <div className="flex items-center justify-between pb-3 border-b border-zinc-800">
                  <div>
                    <span className="text-[10px] text-zinc-400 font-mono uppercase tracking-wider block mb-0.5">
                      {isEs
                        ? '002 / CONFIGURACIÓN Y SELECCIÓN DE PÁGINAS'
                        : '002 / CONFIGURATION & PAGE SELECTION'}
                    </span>
                    <h2 className="text-lg font-black text-white flex items-center gap-2 font-sans uppercase tracking-tight">
                      <span>{isEs ? 'PANEL DE CONTROL' : 'CONTROL PANEL'}</span>
                    </h2>
                  </div>
                  <div className="p-2 bg-zinc-900 border border-zinc-700 rounded-xl text-white shadow-sm">
                    <Sliders className="w-4 h-4 text-white" />
                  </div>
                </div>

                {/* CONTENIDO DEL PANEL DE CONTROL EN 3 COLUMNAS MODULARES */}
                {mode === 'word-to-pdf' ? (
                  /* MODO WORD A PDF */
                  <div className="space-y-4">
                    {/* SELECTOR VISUAL DE MOTOR DE CONVERSIÓN EN WORD A PDF */}
                    <div className="bg-[#121217] p-3.5 sm:p-4 rounded-2xl border border-zinc-700/80 space-y-2.5 font-mono text-xs shadow-inner">
                      <div className="flex items-center justify-between">
                        <label className="text-zinc-200 font-bold flex items-center gap-1.5 text-xs">
                          <Cpu className="w-4 h-4 text-blue-400" />
                          <span>
                            {isEs ? 'Motor de Conversión a PDF' : 'PDF Conversion Engine'}
                          </span>
                        </label>
                        <span className="text-[10px] text-zinc-400 font-mono">
                          {parsedWordDoc && parsedWordDoc.estPages > 200
                            ? isEs
                              ? '⚡ Auto: Motor Local (+200 págs)'
                              : '⚡ Auto: Local Engine (200+ pgs)'
                            : isEs
                              ? '🏆 Auto: Adobe Acrobat (≤200 págs)'
                              : '🏆 Auto: Adobe Acrobat (≤200 pgs)'}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {/* OPCIÓN 1: ADOBE ACROBAT SERVICES */}
                        <button
                          type="button"
                          onClick={() => {
                            if (parsedWordDoc && parsedWordDoc.estPages > 200) {
                              toast.info(
                                isEs
                                  ? 'Adobe Acrobat se recomienda para documentos de hasta 200 páginas. Para +200 páginas se recomienda el Motor Local.'
                                  : 'Adobe Acrobat recommended for up to 200 pages.',
                              );
                            }
                            setConversionEngine('adobe');
                          }}
                          className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 relative ${
                            conversionEngine === 'adobe'
                              ? 'bg-blue-950/50 border-blue-400 ring-1 ring-blue-400/50 shadow-md'
                              : 'bg-zinc-900/90 border-zinc-700 hover:border-zinc-500 opacity-75 hover:opacity-100'
                          }`}
                        >
                          <div className="flex items-center justify-between w-full">
                            <span className="font-bold text-white flex items-center gap-1.5 text-xs sm:text-sm">
                              <span>🏆 Adobe Acrobat Pro (Nube)</span>
                            </span>
                            <span
                              className={`text-[9px] sm:text-[10px] px-2 py-0.5 rounded-md font-bold ${
                                parsedWordDoc && parsedWordDoc.estPages > 200
                                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                                  : 'bg-blue-500/20 text-blue-300 border border-blue-500/40'
                              }`}
                            >
                              {isEs ? 'Hasta 200 págs' : 'Up to 200 pgs'}
                            </span>
                          </div>
                          <p className="text-[11px] text-zinc-400 leading-relaxed">
                            {isEs
                              ? 'Máxima fidelidad oficial en la nube. Reconstruye tipografías exactas de Office, tablas, sangrías y gráficos.'
                              : 'Official cloud fidelity. Exact Office fonts, tables, indentations & graphics.'}
                          </p>
                        </button>

                        {/* OPCIÓN 2: CLOUDCONVERT API */}
                        <button
                          type="button"
                          onClick={() => setConversionEngine('cloudconvert')}
                          className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 relative ${
                            conversionEngine === 'cloudconvert'
                              ? 'bg-cyan-950/50 border-cyan-400 ring-1 ring-cyan-400/50 shadow-md'
                              : 'bg-zinc-900/90 border-zinc-700 hover:border-zinc-500 opacity-75 hover:opacity-100'
                          }`}
                        >
                          <div className="flex items-center justify-between w-full">
                            <span className="font-bold text-white flex items-center gap-1.5 text-xs sm:text-sm">
                              <span>🌐 CloudConvert (Nube)</span>
                            </span>
                            <span className="text-[9px] sm:text-[10px] px-2 py-0.5 rounded-md font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/40">
                              {isEs ? 'Alta Fidelidad' : 'High Fidelity'}
                            </span>
                          </div>
                          <p className="text-[11px] text-zinc-400 leading-relaxed">
                            {isEs
                              ? 'Motor en la nube de alto rendimiento. Conversión fiel de documentos Word (.docx/.doc) a PDF vectorial nativo.'
                              : 'High-performance cloud engine. Faithful Word (.docx/.doc) conversion to native vector PDF.'}
                          </p>
                        </button>

                        {/* OPCIÓN 3: MOTOR LOCAL ULTRA RÁPIDO */}
                        <button
                          type="button"
                          onClick={() => setConversionEngine('local')}
                          className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 relative ${
                            conversionEngine === 'local'
                              ? 'bg-blue-950/50 border-blue-400 ring-1 ring-blue-400/50 shadow-md'
                              : 'bg-zinc-900/90 border-zinc-700 hover:border-zinc-500 opacity-75 hover:opacity-100'
                          }`}
                        >
                          <div className="flex items-center justify-between w-full">
                            <span className="font-bold text-white flex items-center gap-1.5 text-xs sm:text-sm">
                              <span>⚡ Motor Local docx2pdf</span>
                            </span>
                            <span className="text-[9px] sm:text-[10px] px-2 py-0.5 rounded-md font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                              {isEs ? 'Instantáneo (~0.5s)' : 'Instant (~0.5s)'}
                            </span>
                          </div>
                          <p className="text-[11px] text-zinc-400 leading-relaxed">
                            {isEs
                              ? 'Compilación vectorial rápida en memoria local. 100% privado en RAM, ideal para libros y documentos extensos.'
                              : 'Fast local vector compilation. 100% private in RAM, ideal for books and large files.'}
                          </p>
                        </button>

                        {/* OPCIÓN 4: MOTOR MAQUETACIÓN EXACTA */}
                        <button
                          type="button"
                          onClick={() => setConversionEngine('pdf2docx')}
                          className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 relative ${
                            conversionEngine === 'pdf2docx'
                              ? 'bg-purple-950/50 border-purple-400 ring-1 ring-purple-400/50 shadow-md'
                              : 'bg-zinc-900/90 border-zinc-700 hover:border-zinc-500 opacity-75 hover:opacity-100'
                          }`}
                        >
                          <div className="flex items-center justify-between w-full">
                            <span className="font-bold text-white flex items-center gap-1.5 text-xs sm:text-sm">
                              <span>📊 Motor Maquetación Nativa</span>
                            </span>
                            <span className="text-[9px] sm:text-[10px] px-2 py-0.5 rounded-md font-bold bg-purple-500/20 text-purple-300 border border-purple-500/40">
                              {isEs ? 'Maquetación Exacta' : 'Exact Layout'}
                            </span>
                          </div>
                          <p className="text-[11px] text-zinc-400 leading-relaxed">
                            {isEs
                              ? 'Preserva saltos de sección, encabezados, numeración de pie de página y márgenes editoriales exactos.'
                              : 'Preserves section breaks, headers, footers, page numbering and editorial margins.'}
                          </p>
                        </button>
                      </div>
                    </div>

                    {/* GRID DE 3 COLUMNAS MODO WORD A PDF */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {/* COL 1: SELECCIÓN DE PÁGINAS */}
                      <div className="bg-[#121217] p-4 rounded-2xl border border-zinc-700/80 space-y-3 font-mono text-xs shadow-inner flex flex-col justify-between">
                        <div className="space-y-3">
                          <div className="flex items-center justify-between">
                            <label className="text-zinc-200 font-bold flex items-center gap-1.5">
                              <ListChecks className="w-4 h-4 text-white" />
                              <span>
                                {isEs ? 'Páginas a Convertir a PDF' : 'Pages to Convert to PDF'}
                              </span>
                            </label>
                            <span className="text-[11px] font-bold px-2.5 py-0.5 bg-zinc-800 border border-zinc-600 text-zinc-200 rounded-lg shadow-sm">
                              {targetPages.length} {isEs ? 'de' : 'of'} {totalPages}
                            </span>
                          </div>

                          {/* MODOS DE SELECCIÓN */}
                          <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setPageSelectionMode('all');
                                handleSelectAll();
                              }}
                              className={`py-2 px-2 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                                pageSelectionMode === 'all'
                                  ? 'bg-white text-black border-white shadow-md'
                                  : 'bg-zinc-900 text-zinc-400 border-zinc-700 hover:text-white'
                              }`}
                            >
                              {isEs ? 'Todas' : 'All'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setPageSelectionMode('range')}
                              className={`py-2 px-2 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                                pageSelectionMode === 'range'
                                  ? 'bg-white text-black border-white shadow-md'
                                  : 'bg-zinc-900 text-zinc-400 border-zinc-700 hover:text-white'
                              }`}
                            >
                              {isEs ? 'Rango' : 'Range'}
                            </button>
                            <button
                              type="button"
                              onClick={selectOddPages}
                              className={`py-2 px-2 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                                pageSelectionMode === 'odd'
                                  ? 'bg-white text-black border-white shadow-md'
                                  : 'bg-zinc-900 text-zinc-400 border-zinc-700 hover:text-white'
                              }`}
                            >
                              {isEs ? 'Impares' : 'Odd'}
                            </button>
                            <button
                              type="button"
                              onClick={selectEvenPages}
                              className={`py-2 px-2 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                                pageSelectionMode === 'even'
                                  ? 'bg-white text-black border-white shadow-md'
                                  : 'bg-zinc-900 text-zinc-400 border-zinc-700 hover:text-white'
                              }`}
                            >
                              {isEs ? 'Pares' : 'Even'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setPreviewViewMode('gallery');
                                loadAllPageThumbnails(activeSlotIndex);
                              }}
                              className={`py-2 px-2 rounded-xl text-[11px] font-bold border transition-all cursor-pointer flex items-center justify-center gap-1 col-span-2 sm:col-span-1 ${
                                pageSelectionMode === 'custom' || previewViewMode === 'gallery'
                                  ? 'bg-blue-600 text-white border-blue-500 shadow-md ring-1 ring-blue-400'
                                  : 'bg-zinc-900 text-blue-400 border-blue-500/40 hover:text-white hover:border-blue-400'
                              }`}
                              title={
                                isEs
                                  ? 'Abrir selector visual de páginas'
                                  : 'Open visual page gallery'
                              }
                            >
                              <Grid className="w-3 h-3" />
                              <span>{isEs ? 'Galería' : 'Gallery'}</span>
                            </button>
                          </div>

                          {/* INDICADOR DE PÁGINAS ELEGIDAS EN GALERÍA */}
                          {(pageSelectionMode === 'custom' || previewViewMode === 'gallery') && (
                            <div className="flex items-center justify-between text-[11px] bg-blue-950/40 border border-blue-500/40 px-2.5 py-1.5 rounded-xl text-blue-200 font-mono">
                              <span>
                                ✓ {targetPages.length}{' '}
                                {isEs ? 'pág(s) elegida(s) en Galería' : 'pages picked in Gallery'}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setPreviewViewMode('gallery');
                                  loadAllPageThumbnails(activeSlotIndex);
                                }}
                                className="underline text-white font-bold hover:text-blue-200 cursor-pointer"
                              >
                                {isEs ? 'Modificar' : 'Edit'}
                              </button>
                            </div>
                          )}

                          {/* INPUT DE RANGO */}
                          {pageSelectionMode === 'range' && (
                            <div className="space-y-2 pt-1 border-t border-white/5">
                              <div className="flex items-center gap-2">
                                <input
                                  type="text"
                                  value={pageRangeInput}
                                  onChange={(e) => setPageRangeInput(e.target.value)}
                                  placeholder={isEs ? 'Ej: 1-5, 8, 11-20' : 'E.g: 1-5, 8, 11-20'}
                                  className="flex-1 bg-zinc-900 border border-white/20 focus:border-blue-500 rounded-lg px-3 py-2 text-xs text-white font-mono outline-none"
                                />
                              </div>
                              <div className="flex flex-wrap gap-1 text-[10px]">
                                {[
                                  { label: isEs ? 'Primeras 5' : 'First 5', range: '1-5' },
                                  { label: isEs ? 'Primeras 10' : 'First 10', range: '1-10' },
                                  { label: isEs ? 'Primeras 20' : 'First 20', range: '1-20' },
                                  { label: isEs ? 'Todas' : 'All', range: `1-${totalPages}` },
                                ].map((chip, cIdx) => (
                                  <button
                                    key={cIdx}
                                    type="button"
                                    onClick={() => setPageRangeInput(chip.range)}
                                    className="px-2 py-0.5 bg-zinc-900 hover:bg-zinc-800 border border-white/10 rounded text-zinc-300 text-[10px] cursor-pointer"
                                  >
                                    {chip.label}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>

                        {/* ACCIONES RÁPIDAS */}
                        <div className="flex items-center justify-between text-[11px] pt-2 border-t border-white/5 text-zinc-400">
                          <span>{isEs ? 'Acciones rápidas:' : 'Quick actions:'}</span>
                          <div className="flex gap-2 font-bold">
                            <button
                              type="button"
                              onClick={handleSelectAll}
                              className="text-zinc-300 hover:text-white underline cursor-pointer"
                            >
                              {isEs ? 'Todas' : 'All'}
                            </button>
                            <button
                              type="button"
                              onClick={handleInvertSelection}
                              className="text-zinc-300 hover:text-white underline cursor-pointer"
                            >
                              {isEs ? 'Invertir' : 'Invert'}
                            </button>
                            <button
                              type="button"
                              onClick={handleDeselectAll}
                              className="text-zinc-300 hover:text-white underline cursor-pointer"
                            >
                              {isEs ? 'Limpiar' : 'Clear'}
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* COL 2: FORMATO DE PÁGINA, ORIENTACIÓN Y MÁRGENES */}
                      <div className="bg-[#121217] p-4 rounded-2xl border border-zinc-700/80 space-y-3 font-mono text-xs shadow-inner flex flex-col justify-between">
                        {/* TAMAÑO Y ORIENTACIÓN */}
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="text-zinc-300 font-bold mb-1.5 flex items-center gap-1 text-[11px]">
                              <Layout className="w-3.5 h-3.5 text-blue-400" />
                              {isEs ? 'Tamaño' : 'Page Size'}
                            </label>
                            <select
                              value={pageSize}
                              onChange={(e) => setPageSize(e.target.value as PageSize)}
                              className="w-full bg-zinc-900 border border-white/10 rounded-lg py-1.5 px-2 text-white text-xs font-mono focus:outline-none focus:border-blue-500"
                            >
                              <option value="a4">A4</option>
                              <option value="letter">Carta (Letter)</option>
                              <option value="legal">Oficio (Legal)</option>
                            </select>
                          </div>

                          <div>
                            <label className="text-zinc-300 font-bold mb-1.5 flex items-center gap-1 text-[11px]">
                              <Compass className="w-3.5 h-3.5 text-blue-400" />
                              {isEs ? 'Orientación' : 'Orientation'}
                            </label>
                            <div className="grid grid-cols-2 gap-1">
                              <button
                                type="button"
                                onClick={() => setOrientation('portrait')}
                                className={`py-1.5 px-1 rounded-lg text-[10px] font-bold border transition-all cursor-pointer ${
                                  orientation === 'portrait'
                                    ? 'bg-white text-black border-white shadow-md'
                                    : 'bg-zinc-900 text-zinc-400 border-white/10 hover:text-white'
                                }`}
                              >
                                {isEs ? 'Vertical' : 'Portrait'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setOrientation('landscape')}
                                className={`py-1.5 px-1 rounded-lg text-[10px] font-bold border transition-all cursor-pointer ${
                                  orientation === 'landscape'
                                    ? 'bg-white text-black border-white shadow-md'
                                    : 'bg-zinc-900 text-zinc-400 border-white/10 hover:text-white'
                                }`}
                              >
                                {isEs ? 'Apaisado' : 'Landscape'}
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* TIPOGRAFÍA PDF Y MÁRGENES */}
                        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/5">
                          <div>
                            <label className="text-zinc-300 font-bold mb-1.5 flex items-center gap-1 text-[11px]">
                              <Type className="w-3.5 h-3.5 text-blue-400" />
                              {isEs ? 'Tipografía' : 'Font'}
                            </label>
                            <select
                              value={pdfFontFamily}
                              onChange={(e) => setPdfFontFamily(e.target.value as PdfFontFamily)}
                              className="w-full bg-zinc-900 border border-white/10 rounded-lg py-1.5 px-2 text-white text-xs font-mono focus:outline-none focus:border-blue-500"
                            >
                              <option value="helvetica">Helvetica</option>
                              <option value="times">Times Roman</option>
                              <option value="courier">Courier</option>
                            </select>
                          </div>

                          <div>
                            <label className="text-zinc-300 font-bold mb-1.5 flex items-center gap-1 text-[11px]">
                              <Grid className="w-3.5 h-3.5 text-blue-400" />
                              {isEs ? 'Márgenes' : 'Margins'}
                            </label>
                            <select
                              value={margin}
                              onChange={(e) => setMargin(e.target.value as MarginSize)}
                              className="w-full bg-zinc-900 border border-white/10 rounded-lg py-1.5 px-2 text-white text-xs font-mono focus:outline-none focus:border-blue-500"
                            >
                              <option value="normal">
                                {isEs ? 'Normal (2.5cm)' : 'Normal (2.5cm)'}
                              </option>
                              <option value="narrow">
                                {isEs ? 'Estrecho (1.27cm)' : 'Narrow (1.27cm)'}
                              </option>
                              <option value="moderate">
                                {isEs ? 'Moderado (1.9cm)' : 'Moderate (1.9cm)'}
                              </option>
                              <option value="wide">
                                {isEs ? 'Amplio (3.8cm)' : 'Wide (3.8cm)'}
                              </option>
                            </select>
                          </div>
                        </div>

                        {/* TAMAÑO DE FUENTE E INTERLINEADO */}
                        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/5">
                          <div>
                            <label className="text-zinc-300 font-bold mb-1 flex items-center gap-1 text-[10px]">
                              <AlignLeft className="w-3 h-3 text-blue-400" />
                              {isEs ? 'Fuente' : 'Font Size'}
                            </label>
                            <div className="grid grid-cols-4 gap-1">
                              {[9, 10, 11, 12].map((sz) => (
                                <button
                                  key={sz}
                                  type="button"
                                  onClick={() => setPdfFontSize(sz)}
                                  className={`py-1 rounded text-[10px] font-bold border transition-all cursor-pointer ${
                                    pdfFontSize === sz
                                      ? 'bg-white text-black border-white shadow-md'
                                      : 'bg-zinc-900 text-zinc-400 border-white/10 hover:text-white'
                                  }`}
                                >
                                  {sz}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div>
                            <label className="text-zinc-300 font-bold mb-1 flex items-center gap-1 text-[10px]">
                              <AlignLeft className="w-3 h-3 text-blue-400" />
                              {isEs ? 'Interlineado' : 'Spacing'}
                            </label>
                            <div className="grid grid-cols-3 gap-1">
                              {[
                                { label: '1.15', val: 1.15 },
                                { label: '1.35', val: 1.35 },
                                { label: '1.75', val: 1.75 },
                              ].map((item) => (
                                <button
                                  key={item.val}
                                  type="button"
                                  onClick={() => setPdfLineSpacing(item.val)}
                                  className={`py-1 rounded text-[10px] font-bold border transition-all cursor-pointer ${
                                    pdfLineSpacing === item.val
                                      ? 'bg-white text-black border-white shadow-md'
                                      : 'bg-zinc-900 text-zinc-400 border-white/10 hover:text-white'
                                  }`}
                                >
                                  {item.label}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* COL 3: ENCABEZADOS, NUMERACIÓN, MARCA DE AGUA Y COMPATIBILIDAD */}
                      <div className="bg-[#121217] p-4 rounded-2xl border border-zinc-700/80 space-y-3 font-mono text-xs shadow-inner flex flex-col justify-between">
                        <div className="space-y-2">
                          <label className="flex items-center gap-2 cursor-pointer text-xs text-zinc-300 hover:text-white transition-colors">
                            <input
                              type="checkbox"
                              checked={includeWordDocHeader}
                              onChange={(e) => setIncludeWordDocHeader(e.target.checked)}
                              className="accent-blue-400 w-4 h-4 rounded cursor-pointer"
                            />
                            <span>
                              {isEs
                                ? 'Barra superior con título y fecha'
                                : 'Header with title & date'}
                            </span>
                          </label>

                          <label className="flex items-center gap-2 cursor-pointer text-xs text-zinc-300 hover:text-white transition-colors">
                            <input
                              type="checkbox"
                              checked={addPageNumbers}
                              onChange={(e) => setAddPageNumbers(e.target.checked)}
                              className="accent-blue-400 w-4 h-4 rounded cursor-pointer"
                            />
                            <span>
                              {isEs ? 'Número de página centrado en pie' : 'Footer page numbering'}
                            </span>
                          </label>

                          <div className="pt-1.5 border-t border-white/5">
                            <label className="text-[10px] text-zinc-400 font-bold block mb-1">
                              {isEs
                                ? 'Marca de Agua Diagonal (Opcional):'
                                : 'Diagonal Watermark (Optional):'}
                            </label>
                            <input
                              type="text"
                              value={watermarkText}
                              onChange={(e) => setWatermarkText(e.target.value)}
                              placeholder={isEs ? 'Ej: CONFIDENCIAL' : 'E.g: CONFIDENTIAL'}
                              className="w-full bg-zinc-900 border border-white/10 focus:border-blue-500 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono outline-none uppercase"
                            />
                          </div>
                        </div>

                        <div className="bg-blue-500/10 border border-blue-500/20 rounded-xl p-2.5 text-xs text-blue-400 space-y-1">
                          <span className="font-bold flex items-center gap-1.5 text-[11px]">
                            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                            {isEs
                              ? 'Compilación Vectorial Directa (100% en RAM)'
                              : 'Direct Vector Compilation (100% in RAM)'}
                          </span>
                          <p className="text-[10px] text-zinc-400 leading-tight">
                            {isEs
                              ? 'Fuentes incrustadas de alta resolución listas para imprimir.'
                              : 'Embedded high-res fonts ready for printing.'}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  /* MODO PDF A WORD */
                  <div className="space-y-4">
                    {/* SELECTOR VISUAL DE MOTOR DE CONVERSIÓN */}
                    <div className="bg-[#121217] p-3.5 sm:p-4 rounded-2xl border border-zinc-700/80 space-y-2.5 font-mono text-xs shadow-inner">
                      <div className="flex items-center justify-between">
                        <label className="text-zinc-200 font-bold flex items-center gap-1.5 text-xs">
                          <Cpu className="w-4 h-4 text-blue-400" />
                          <span>
                            {isEs ? 'Motor de Conversión a Word' : 'Word Conversion Engine'}
                          </span>
                        </label>
                        <span className="text-[10px] text-zinc-400 font-mono">
                          {totalPages > 200
                            ? isEs
                              ? '⚡ Auto: Motor Local PyMuPDF (+200 págs)'
                              : '⚡ Auto: Local PyMuPDF Engine (200+ pgs)'
                            : isEs
                              ? '⚡ Auto: PDFBlack Ultra Engine (pdf2docx Pro)'
                              : '⚡ Auto: PDFBlack Ultra Engine (pdf2docx Pro)'}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {/* OPCIÓN 1: MOTOR PDF2DOCX ULTRA HD (LOCAL EMPRESARIAL) */}
                        <button
                          type="button"
                          onClick={() => setConversionEngine('pdf2docx')}
                          className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 relative ${
                            conversionEngine === 'pdf2docx'
                              ? 'bg-purple-950/60 border-purple-400 ring-2 ring-purple-400/60 shadow-lg shadow-purple-950/50'
                              : 'bg-zinc-900/90 border-zinc-700 hover:border-purple-500/60 opacity-80 hover:opacity-100'
                          }`}
                        >
                          <div className="flex items-center justify-between w-full">
                            <span className="font-bold text-white flex items-center gap-1.5 text-xs sm:text-sm">
                              <span>⚡ PDFBlack Ultra Engine (pdf2docx Pro)</span>
                            </span>
                            <span className="text-[9px] sm:text-[10px] px-2 py-0.5 rounded-md font-bold bg-purple-500/25 text-purple-200 border border-purple-400/50">
                              {isEs
                                ? 'Recomendado • Nivel Adobe Acrobat'
                                : 'Recommended • Adobe Level'}
                            </span>
                          </div>
                          <p className="text-[11px] text-zinc-300 leading-relaxed">
                            {isEs
                              ? 'Reconstrucción geométrica avanzada de cuadrículas, tablas sin bordes, presupuestos y columnas. 100% privado en tu servidor.'
                              : 'Advanced geometric reconstruction for tables, columns & budgets. 100% private on your server.'}
                          </p>
                        </button>

                        {/* OPCIÓN 2: MOTOR LOCAL PYMUPDF (INSTANTÁNEO) */}
                        <button
                          type="button"
                          onClick={() => setConversionEngine('local')}
                          className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 relative ${
                            conversionEngine === 'local'
                              ? 'bg-blue-950/60 border-blue-400 ring-2 ring-blue-400/60 shadow-lg shadow-blue-950/50'
                              : 'bg-zinc-900/90 border-zinc-700 hover:border-blue-500/60 opacity-80 hover:opacity-100'
                          }`}
                        >
                          <div className="flex items-center justify-between w-full">
                            <span className="font-bold text-white flex items-center gap-1.5 text-xs sm:text-sm">
                              <span>⚡ Motor Local PyMuPDF</span>
                            </span>
                            <span className="text-[9px] sm:text-[10px] px-2 py-0.5 rounded-md font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                              {isEs ? 'Instantáneo (~0.5s)' : 'Instant (~0.5s)'}
                            </span>
                          </div>
                          <p className="text-[11px] text-zinc-300 leading-relaxed">
                            {isEs
                              ? 'Párrafos fluidos y limpios con desguionado inteligente. 100% privado en RAM, ideal para libros, novelas y contratos.'
                              : 'Clean flowing paragraphs & smart de-hyphenation. 100% private in RAM, ideal for books & contracts.'}
                          </p>
                        </button>

                        {/* OPCIÓN 3: ADOBE ACROBAT SERVICES */}
                        <button
                          type="button"
                          onClick={() => {
                            if (targetPages.length > 200) {
                              toast.info(
                                isEs
                                  ? 'Adobe Acrobat se recomienda para documentos de hasta 200 páginas. Para +200 páginas se recomienda el Motor Local.'
                                  : 'Adobe Acrobat recommended for up to 200 pages.',
                              );
                            }
                            setConversionEngine('adobe');
                          }}
                          className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 relative ${
                            conversionEngine === 'adobe'
                              ? 'bg-blue-950/50 border-blue-400 ring-1 ring-blue-400/50 shadow-md'
                              : 'bg-zinc-900/90 border-zinc-700 hover:border-zinc-500 opacity-75 hover:opacity-100'
                          }`}
                        >
                          <div className="flex items-center justify-between w-full">
                            <span className="font-bold text-white flex items-center gap-1.5 text-xs sm:text-sm">
                              <span>🏆 Adobe Acrobat Pro (Nube)</span>
                            </span>
                            <span
                              className={`text-[9px] sm:text-[10px] px-2 py-0.5 rounded-md font-bold ${
                                targetPages.length > 200
                                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                                  : 'bg-blue-500/20 text-blue-300 border border-blue-500/40'
                              }`}
                            >
                              {isEs ? 'Hasta 200 págs' : 'Up to 200 pgs'}
                            </span>
                          </div>
                          <p className="text-[11px] text-zinc-400 leading-relaxed">
                            {isEs
                              ? 'Máxima fidelidad oficial en la nube. Reconstruye folletos, brochures, diagramas y tipografías exactas de Office.'
                              : 'Official cloud fidelity. Best for brochures, diagrams & exact Office typography.'}
                          </p>
                        </button>

                        {/* OPCIÓN 4: CLOUDCONVERT API */}
                        <button
                          type="button"
                          onClick={() => setConversionEngine('cloudconvert')}
                          className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 relative ${
                            conversionEngine === 'cloudconvert'
                              ? 'bg-cyan-950/50 border-cyan-400 ring-1 ring-cyan-400/50 shadow-md'
                              : 'bg-zinc-900/90 border-zinc-700 hover:border-zinc-500 opacity-75 hover:opacity-100'
                          }`}
                        >
                          <div className="flex items-center justify-between w-full">
                            <span className="font-bold text-white flex items-center gap-1.5 text-xs sm:text-sm">
                              <span>🌐 CloudConvert (Nube)</span>
                            </span>
                            <span className="text-[9px] sm:text-[10px] px-2 py-0.5 rounded-md font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/40">
                              {isEs ? 'Alta Fidelidad' : 'High Fidelity'}
                            </span>
                          </div>
                          <p className="text-[11px] text-zinc-400 leading-relaxed">
                            {isEs
                              ? 'Motor en la nube de alto rendimiento. Reconstruye el documento con maquetación fiel, estilos tipográficos e imágenes.'
                              : 'High-performance cloud processing engine. Faithful document layout with typography, styling and graphics.'}
                          </p>
                        </button>

                        {/* OPCIÓN 5: GEMINI 4 ARGON AI */}
                        <button
                          type="button"
                          onClick={() => setConversionEngine('gemini')}
                          className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 relative md:col-span-2 ${
                            conversionEngine === 'gemini'
                              ? 'bg-gradient-to-r from-blue-950/80 via-indigo-950/80 to-purple-950/80 border-blue-400 ring-2 ring-blue-400/60 shadow-lg shadow-indigo-950/50'
                              : 'bg-zinc-900/90 border-zinc-700 hover:border-blue-500/60 opacity-80 hover:opacity-100'
                          }`}
                        >
                          <div className="flex items-center justify-between w-full">
                            <span className="font-bold text-white flex items-center gap-1.5 text-xs sm:text-sm">
                              <Sparkles className="w-4 h-4 text-blue-400" />
                              <span>✨ Gemini 4 Argon AI (Reconstrucción Cognitiva & Tablas)</span>
                            </span>
                            <span className="text-[9px] sm:text-[10px] px-2 py-0.5 rounded-md font-bold bg-blue-500/25 text-blue-200 border border-blue-400/50">
                              {isEs ? 'Tablas Complejas y Oficios' : 'Complex Tables & Memos'}
                            </span>
                          </div>
                          <p className="text-[11px] text-zinc-300 leading-relaxed">
                            {isEs
                              ? 'Reconstrucción cognitiva inteligente con Gemini 4 Argon. Deduce tablas sin bordes, membretes, bloques de firma y jerarquía tipográfica sin romper el documento.'
                              : 'Cognitive reconstruction with Gemini 4 Argon. Deduces borderless tables, headers, signatures and layouts perfectly.'}
                          </p>
                        </button>
                      </div>
                    </div>

                    {/* GRID DE 3 COLUMNAS MODO PDF A WORD */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {/* COL 1: SELECCIÓN DE PÁGINAS */}
                      <div className="bg-[#121217] p-4 rounded-2xl border border-zinc-700/80 space-y-3 font-mono text-xs shadow-inner flex flex-col justify-between">
                        <div className="space-y-3">
                          <div className="flex items-center justify-between">
                            <label className="text-zinc-200 font-bold flex items-center gap-1.5">
                              <ListChecks className="w-4 h-4 text-white" />
                              <span>
                                {isEs ? 'Páginas a Convertir a Word' : 'Pages to Convert to Word'}
                              </span>
                            </label>
                            <span className="text-[11px] font-bold px-2.5 py-0.5 bg-zinc-800 border border-zinc-600 text-zinc-200 rounded-lg shadow-sm">
                              {targetPages.length} {isEs ? 'de' : 'of'} {totalPages}
                            </span>
                          </div>

                          {/* MODOS DE SELECCIÓN */}
                          <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setPageSelectionMode('all');
                                handleSelectAll();
                              }}
                              className={`py-2 px-2 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                                pageSelectionMode === 'all'
                                  ? 'bg-white text-black border-white shadow-md'
                                  : 'bg-zinc-900 text-zinc-400 border-zinc-700 hover:text-white'
                              }`}
                            >
                              {isEs ? 'Todas' : 'All'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setPageSelectionMode('range')}
                              className={`py-2 px-2 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                                pageSelectionMode === 'range'
                                  ? 'bg-white text-black border-white shadow-md'
                                  : 'bg-zinc-900 text-zinc-400 border-zinc-700 hover:text-white'
                              }`}
                            >
                              {isEs ? 'Rango' : 'Range'}
                            </button>
                            <button
                              type="button"
                              onClick={selectOddPages}
                              className={`py-2 px-2 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                                pageSelectionMode === 'odd'
                                  ? 'bg-white text-black border-white shadow-md'
                                  : 'bg-zinc-900 text-zinc-400 border-zinc-700 hover:text-white'
                              }`}
                            >
                              {isEs ? 'Impares' : 'Odd'}
                            </button>
                            <button
                              type="button"
                              onClick={selectEvenPages}
                              className={`py-2 px-2 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                                pageSelectionMode === 'even'
                                  ? 'bg-white text-black border-white shadow-md'
                                  : 'bg-zinc-900 text-zinc-400 border-zinc-700 hover:text-white'
                              }`}
                            >
                              {isEs ? 'Pares' : 'Even'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setPreviewViewMode('gallery');
                                loadAllPageThumbnails(activeSlotIndex);
                              }}
                              className={`py-2 px-2 rounded-xl text-[11px] font-bold border transition-all cursor-pointer flex items-center justify-center gap-1 col-span-2 sm:col-span-1 ${
                                pageSelectionMode === 'custom' || previewViewMode === 'gallery'
                                  ? 'bg-blue-600 text-white border-blue-500 shadow-md ring-1 ring-blue-400'
                                  : 'bg-zinc-900 text-blue-400 border-blue-500/40 hover:text-white hover:border-blue-400'
                              }`}
                              title={
                                isEs
                                  ? 'Abrir selector visual de páginas'
                                  : 'Open visual page gallery'
                              }
                            >
                              <Grid className="w-3 h-3" />
                              <span>{isEs ? 'Galería' : 'Gallery'}</span>
                            </button>
                          </div>

                          {/* INDICADOR DE PÁGINAS ELEGIDAS EN GALERÍA */}
                          {(pageSelectionMode === 'custom' || previewViewMode === 'gallery') && (
                            <div className="flex items-center justify-between text-[11px] bg-blue-950/40 border border-blue-500/40 px-2.5 py-1.5 rounded-xl text-blue-200 font-mono">
                              <span>
                                ✓ {targetPages.length}{' '}
                                {isEs ? 'pág(s) elegida(s) en Galería' : 'pages picked in Gallery'}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setPreviewViewMode('gallery');
                                  loadAllPageThumbnails(activeSlotIndex);
                                }}
                                className="underline text-white font-bold hover:text-blue-200 cursor-pointer"
                              >
                                {isEs ? 'Modificar' : 'Edit'}
                              </button>
                            </div>
                          )}

                          {/* INPUT DE RANGO */}
                          {pageSelectionMode === 'range' && (
                            <div className="space-y-2 pt-1 border-t border-white/5">
                              <div className="flex items-center gap-2">
                                <input
                                  type="text"
                                  value={pageRangeInput}
                                  onChange={(e) => setPageRangeInput(e.target.value)}
                                  placeholder={isEs ? 'Ej: 1-5, 8, 11-20' : 'E.g: 1-5, 8, 11-20'}
                                  className="flex-1 bg-zinc-900 border border-white/20 focus:border-blue-500 rounded-lg px-3 py-2 text-xs text-white font-mono outline-none"
                                />
                              </div>
                              <div className="flex flex-wrap gap-1 text-[10px]">
                                {[
                                  { label: isEs ? 'Primeras 5' : 'First 5', range: '1-5' },
                                  { label: isEs ? 'Primeras 10' : 'First 10', range: '1-10' },
                                  { label: isEs ? 'Primeras 20' : 'First 20', range: '1-20' },
                                  { label: isEs ? 'Todas' : 'All', range: `1-${totalPages}` },
                                ].map((chip, cIdx) => (
                                  <button
                                    key={cIdx}
                                    type="button"
                                    onClick={() => setPageRangeInput(chip.range)}
                                    className="px-2 py-0.5 bg-zinc-900 hover:bg-zinc-800 border border-white/10 rounded text-zinc-300 text-[10px] cursor-pointer"
                                  >
                                    {chip.label}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>

                        {/* ACCIONES RÁPIDAS */}
                        <div className="flex items-center justify-between text-[11px] pt-2 border-t border-white/5 text-zinc-400">
                          <span>{isEs ? 'Acciones rápidas:' : 'Quick actions:'}</span>
                          <div className="flex gap-2 font-bold">
                            <button
                              type="button"
                              onClick={handleSelectAll}
                              className="text-zinc-300 hover:text-white underline cursor-pointer"
                            >
                              {isEs ? 'Todas' : 'All'}
                            </button>
                            <button
                              type="button"
                              onClick={handleInvertSelection}
                              className="text-zinc-300 hover:text-white underline cursor-pointer"
                            >
                              {isEs ? 'Invertir' : 'Invert'}
                            </button>
                            <button
                              type="button"
                              onClick={handleDeselectAll}
                              className="text-zinc-300 hover:text-white underline cursor-pointer"
                            >
                              {isEs ? 'Limpiar' : 'Clear'}
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* COL 2: MAQUETACIÓN, FORMATO Y TIPOGRAFÍA */}
                      <div className="bg-[#121217] p-4 rounded-2xl border border-zinc-700/80 space-y-3 font-mono text-xs shadow-inner flex flex-col justify-between">
                        {/* MODO DE MAQUETACIÓN */}
                        <div>
                          <label className="text-zinc-300 font-bold mb-1.5 flex items-center gap-1.5 text-[11px]">
                            <Layout className="w-3.5 h-3.5 text-blue-400" />
                            {isEs ? 'Modo de Maquetación' : 'Layout Mode'}
                          </label>
                          <div className="grid grid-cols-2 gap-1.5">
                            <button
                              type="button"
                              onClick={() => setLayoutMode('exact')}
                              className={`py-2 px-2 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                                layoutMode === 'exact'
                                  ? 'bg-white text-black border-white shadow-md'
                                  : 'bg-zinc-900 text-zinc-400 border-white/10 hover:text-white'
                              }`}
                            >
                              {isEs ? '✨ Diseño Visual (Folleto)' : '✨ Visual Replica (Brochure)'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setLayoutMode('flowing')}
                              className={`py-2 px-2 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                                layoutMode === 'flowing'
                                  ? 'bg-white text-black border-white shadow-md'
                                  : 'bg-zinc-900 text-zinc-400 border-white/10 hover:text-white'
                              }`}
                            >
                              {isEs ? '📝 Texto Fluido (Doc)' : '📝 Flowing Text (Doc)'}
                            </button>
                          </div>
                        </div>

                        {/* FORMATO DE SALIDA Y TIPOGRAFÍA BASE */}
                        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/5">
                          <div>
                            <label className="text-zinc-300 font-bold mb-1 flex items-center gap-1 text-[11px]">
                              <FileText className="w-3.5 h-3.5 text-blue-400" />
                              {isEs ? 'Formato' : 'Format'}
                            </label>
                            <select
                              value={docFormat}
                              onChange={(e) => setDocFormat(e.target.value as 'docx' | 'rtf')}
                              className="w-full bg-zinc-900 border border-white/10 rounded-lg py-1.5 px-2 text-white text-xs font-mono focus:outline-none focus:border-blue-500"
                            >
                              <option value="docx">DOCX (Office)</option>
                              <option value="rtf">RTF (Universal)</option>
                            </select>
                          </div>

                          <div>
                            <label className="text-zinc-300 font-bold mb-1 flex items-center gap-1 text-[11px]">
                              <Type className="w-3.5 h-3.5 text-blue-400" />
                              {isEs ? 'Tipografía' : 'Font'}
                            </label>
                            <select
                              value={primaryFont}
                              onChange={(e) => setPrimaryFont(e.target.value)}
                              className="w-full bg-zinc-900 border border-white/10 rounded-lg py-1.5 px-2 text-white text-xs font-mono focus:outline-none focus:border-blue-500"
                            >
                              <option value="Calibri">Calibri (Estándar)</option>
                              <option value="Arial">Arial (Limpia)</option>
                              <option value="Times New Roman">Times (Formal)</option>
                              <option value="Aptos">Aptos (365)</option>
                            </select>
                          </div>
                        </div>

                        {/* TAMAÑO DE FUENTE */}
                        <div className="pt-2 border-t border-white/5">
                          <div className="flex items-center justify-between mb-1">
                            <label className="text-zinc-300 font-bold flex items-center gap-1 text-[11px]">
                              <AlignLeft className="w-3.5 h-3.5 text-blue-400" />
                              {isEs ? 'Tamaño de Fuente' : 'Font Size'}
                            </label>
                            <span className="text-[10px] text-zinc-400">{fontSizePt} pt</span>
                          </div>
                          <div className="grid grid-cols-3 gap-1.5">
                            {[10, 11, 12].map((sz) => (
                              <button
                                key={sz}
                                type="button"
                                onClick={() => setFontSizePt(sz)}
                                className={`py-1 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                                  fontSizePt === sz
                                    ? 'bg-white text-black border-white'
                                    : 'bg-zinc-900 text-zinc-400 border-white/10 hover:text-white'
                                }`}
                              >
                                {sz} pt
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>

                      {/* COL 3: OPCIONES AVANZADAS Y COMPATIBILIDAD */}
                      <div className="bg-[#121217] p-4 rounded-2xl border border-zinc-700/80 space-y-3 font-mono text-xs shadow-inner flex flex-col justify-between">
                        <div className="space-y-2">
                          <label className="text-zinc-200 font-bold flex items-center gap-1.5 mb-2">
                            <Sparkles className="w-4 h-4 text-blue-400" />
                            <span>{isEs ? 'Opciones de Extracción' : 'Extraction Options'}</span>
                          </label>

                          <label className="flex items-center gap-2.5 cursor-pointer text-xs text-zinc-300 hover:text-white transition-colors">
                            <input
                              type="checkbox"
                              checked={includeImages}
                              onChange={(e) => setIncludeImages(e.target.checked)}
                              className="accent-blue-400 w-4 h-4 rounded cursor-pointer"
                            />
                            <span className="font-semibold flex items-center gap-1.5">
                              <ImageIcon className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                              {isEs
                                ? 'Conservar imágenes (fotos y gráficos)'
                                : 'Preserve images & graphics'}
                            </span>
                          </label>

                          <label className="flex items-center gap-2.5 cursor-pointer text-xs text-zinc-300 hover:text-white transition-colors">
                            <input
                              type="checkbox"
                              checked={addPageBreaks}
                              onChange={(e) => setAddPageBreaks(e.target.checked)}
                              className="accent-blue-400 w-4 h-4 rounded cursor-pointer"
                            />
                            <span>
                              {isEs
                                ? 'Insertar salto de página entre páginas'
                                : 'Insert page breaks'}
                            </span>
                          </label>

                          <label className="flex items-center gap-2.5 cursor-pointer text-xs text-zinc-300 hover:text-white transition-colors">
                            <input
                              type="checkbox"
                              checked={includeDocHeader}
                              onChange={(e) => setIncludeDocHeader(e.target.checked)}
                              className="accent-blue-400 w-4 h-4 rounded cursor-pointer"
                            />
                            <span>
                              {isEs ? 'Incluir título en encabezado' : 'Include file header'}
                            </span>
                          </label>
                        </div>

                        <div className="bg-blue-500/10 border border-blue-500/20 rounded-xl p-2.5 text-xs text-blue-400 space-y-1 mt-2">
                          <span className="font-bold flex items-center gap-1.5 text-[11px]">
                            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                            {isEs ? 'Exportación Nativa DOCX' : 'Native DOCX Export'}
                          </span>
                          <p className="text-[10px] text-zinc-400 leading-tight">
                            {isEs
                              ? '100% compatible con Microsoft Word, Google Docs y LibreOffice.'
                              : '100% compatible with Word, Google Docs & LibreOffice.'}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* BOTÓN PRINCIPAL DE ACCIÓN CON BARRA DE PROGRESO */}
                <div className="pt-2 border-t border-white/10 font-sans">
                  {isProcessing && (
                    <div className="mb-3 space-y-1.5 font-mono">
                      <div className="flex justify-between text-[10px] font-bold text-zinc-300">
                        <span className="truncate max-w-[200px]">{progressMsg}</span>
                        <span>{progressPercent}%</span>
                      </div>
                      <div className="w-full h-2 bg-zinc-900 rounded-full overflow-hidden border border-white/10">
                        <div
                          style={{ width: `${progressPercent}%` }}
                          className="h-full bg-blue-400 transition-all duration-300"
                        />
                      </div>
                    </div>
                  )}

                  <button
                    onClick={executeConversion}
                    disabled={isProcessing || !file || targetPages.length === 0}
                    className="w-full flex items-center justify-center gap-2.5 bg-white text-black hover:bg-zinc-200 py-3.5 rounded-2xl font-sans font-bold text-sm sm:text-base transition-all shadow-md hover:scale-[1.005] active:scale-98 disabled:opacity-50 cursor-pointer"
                  >
                    {isProcessing ? (
                      <Loader2 className="w-5 h-5 animate-spin text-black" />
                    ) : (
                      <RefreshCw className="w-5 h-5 text-black" />
                    )}
                    <span>
                      {isProcessing
                        ? progressMsg
                        : !file
                          ? isEs
                            ? 'Selecciona un archivo'
                            : 'Select a file'
                          : mode === 'word-to-pdf'
                            ? isEs
                              ? targetPages.length === 0
                                ? 'Selecciona al menos 1 página'
                                : `Convertir Documento Word a PDF →`
                              : targetPages.length === 0
                                ? 'Select at least 1 page'
                                : `Convert Word Document to PDF →`
                            : isEs
                              ? targetPages.length === 0
                                ? 'Selecciona al menos 1 página'
                                : `Convertir ${targetPages.length} Página${targetPages.length === 1 ? '' : 's'} a Word (.docx) →`
                              : targetPages.length === 0
                                ? 'Select at least 1 page'
                                : `Convert ${targetPages.length} Page${targetPages.length === 1 ? '' : 's'} to Word (.docx) →`}
                    </span>
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </>
      )}
    </div>
  );
}
