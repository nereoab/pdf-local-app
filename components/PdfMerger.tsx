'use client';

import { useState, useRef, useEffect } from 'react';
import { ToolPageHeading } from '@/components/ToolSeoHelpers';
import { PDFDocument } from 'pdf-lib';
import {
  Merge,
  FileText,
  Trash2,
  Loader2,
  ArrowUp,
  ArrowDown,
  Plus,
  Sliders,
  ShieldCheck,
  ArrowLeft,
  Sparkles,
  LayoutGrid,
  GripVertical,
  Eye,
  RotateCw,
  X,
  CheckSquare,
  Square,
  Lock,
  Unlock,
  List,
  ArrowDownAZ,
  ArrowUpDown,
  BookOpen,
} from 'lucide-react';
import { toast } from 'sonner';
import { useLanguage } from '@/context/LanguageContext';
import { useFileStore } from '@/store/useFileStore';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';

import FoliarSuccessView from '@/components/FoliarSuccessView';
import { useUIStore } from '@/store/useUIStore';
import { trackFileLoaded } from '@/lib/analytics';

import type {
  WorkerMessageOut,
  PageOrientation,
  PageSizeOption,
  SeparatorOption,
  PageNumberFormat,
  PageNumberPosition,
} from '../workers/pdf-merge.worker';

export interface PageDetail {
  pageIndex: number;
  rotation: number;
  included: boolean;
  thumbnailUrl?: string;
}

interface FileItem {
  id: string;
  file: File;
  pageCount: number;
  pageRange: string; // e.g. "all" or "1-3, 5"
  thumbnailUrl?: string;
  pagesDetail?: PageDetail[];
  isEncrypted?: boolean;
  needsPassword?: boolean;
  password?: string;
}

interface CompletedMergeResult {
  downloadUrl: string;
  filename: string;
  fileSize: string;
  filesCount: number;
  totalPages: number;
  rawBlob: Blob;
}

export default function PdfMerger() {
  const { lang } = useLanguage();
  const isEs = lang === 'es';
  const setHeaderHidden = useUIStore((s) => s.setHeaderHidden);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const addMoreInputRef = useRef<HTMLInputElement>(null);
  const controlPanelRef = useRef<HTMLDivElement>(null);
  const topHeaderRef = useRef<HTMLDivElement>(null);
  const successContainerRef = useRef<HTMLDivElement>(null);

  const [files, setFiles] = useState<FileItem[]>([]);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [completedResult, setCompletedResult] = useState<CompletedMergeResult | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleDropzoneDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDropzoneDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDropzoneDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const selected = Array.from(e.dataTransfer.files).filter((f) => f.type === 'application/pdf');
      if (selected.length === 0) {
        toast.error(
          isEs ? 'Por favor, selecciona archivos PDF válidos' : 'Please select valid PDF files',
        );
        return;
      }
      toast.info(isEs ? 'Analizando páginas de los archivos...' : 'Analyzing file pages...');
      await processAndAddFileList(selected);
      toast.success(
        isEs ? `${selected.length} archivo(s) añadido(s)` : `${selected.length} file(s) added`,
      );
    }
  };

  // Ocultar barra superior global y scroll automático suave hacia la cabecera de la herramienta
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

  // Asegurar restauración de barra superior al desmontar
  useEffect(() => {
    return () => {
      setHeaderHidden(false);
    };
  }, [setHeaderHidden]);

  const [isProcessing, setIsProcessing] = useState(false);
  const [progressMsg, setProgressMsg] = useState('');
  const [progressPercent, setProgressPercent] = useState(0);
  const [passwordsMap, setPasswordsMap] = useState<Record<string, string>>({});
  const [, setDownloadUrl] = useState<string | null>(null);

  // METADATA STATE
  const [docTitle, setDocTitle] = useState<string>('');
  const [docAuthor, setDocAuthor] = useState<string>('');
  const [docSubject, setDocSubject] = useState<string>('');

  // QUICK SORT ACTIONS
  const sortFilesAz = () => {
    setFiles((prev) =>
      [...prev].sort((a, b) =>
        a.file.name.localeCompare(b.file.name, undefined, { numeric: true, sensitivity: 'base' }),
      ),
    );
    toast.success(isEs ? 'Archivos ordenados A-Z' : 'Files sorted A-Z');
  };

  const reverseFilesOrder = () => {
    setFiles((prev) => [...prev].reverse());
    toast.success(isEs ? 'Orden de archivos invertido' : 'Files order inverted');
  };

  const rotateAllFiles90 = () => {
    setFiles((prev) =>
      prev.map((f) => {
        if (f.pagesDetail && f.pagesDetail.length > 0) {
          return {
            ...f,
            pagesDetail: f.pagesDetail.map((p) => ({
              ...p,
              rotation: (p.rotation + 90) % 360,
            })),
          };
        }
        const details: PageDetail[] = Array.from({ length: f.pageCount }, (_, i) => ({
          pageIndex: i,
          rotation: 90,
          included: true,
          thumbnailUrl: i === 0 ? f.thumbnailUrl : undefined,
        }));
        return { ...f, pagesDetail: details };
      }),
    );
    toast.success(isEs ? 'Todas las páginas rotadas 90°' : 'All pages rotated 90°');
  };

  // TOTAL PAGES CALCULATION
  const totalMergedPages = files.reduce((acc, f) => {
    if (f.pagesDetail && f.pagesDetail.length > 0) {
      return acc + f.pagesDetail.filter((p) => p.included).length;
    }
    return acc + (f.pageCount || 1);
  }, 0);

  // DRAG AND DROP REORDERING STATE
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  const handleDragStart = (e: React.DragEvent<HTMLDivElement>, index: number) => {
    setDraggedIndex(index);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', index.toString());
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>, index: number) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverIndex !== index) {
      setDragOverIndex(index);
    }
  };

  const handleDragEnd = () => {
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>, targetIndex: number) => {
    e.preventDefault();
    if (draggedIndex === null || draggedIndex === targetIndex) {
      setDraggedIndex(null);
      setDragOverIndex(null);
      return;
    }

    setFiles((prev) => {
      const updated = [...prev];
      const [movedItem] = updated.splice(draggedIndex, 1);
      updated.splice(targetIndex, 0, movedItem);
      return updated;
    });

    setDownloadUrl(null);
    setDraggedIndex(null);
    setDragOverIndex(null);
    toast.info(isEs ? 'Orden de unión actualizado' : 'Merge order updated');
  };

  // PAGE INSPECTION MODAL STATE
  const [inspectingFileId, setInspectingFileId] = useState<string | null>(null);
  const [isLoadingInspectorPages, setIsLoadingInspectorPages] = useState<boolean>(false);

  const openPageInspector = async (item: FileItem) => {
    setInspectingFileId(item.id);
    if (!item.pagesDetail || item.pagesDetail.length === 0) {
      setIsLoadingInspectorPages(true);
      try {
        const pdfjsLib = await import('pdfjs-dist');
        pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;

        const buffer = await item.file.arrayBuffer();
        const pdfjsDoc = await pdfjsLib.getDocument({ data: new Uint8Array(buffer.slice(0)) })
          .promise;

        const details: PageDetail[] = [];
        for (let i = 1; i <= item.pageCount; i++) {
          let thumbUrl: string | undefined = undefined;
          try {
            const page = await pdfjsDoc.getPage(i);
            const viewport = page.getViewport({ scale: 0.25 });
            const canvas = document.createElement('canvas');
            const context = canvas.getContext('2d');
            canvas.height = viewport.height;
            canvas.width = viewport.width;
            if (context) {
              await page.render({ canvasContext: context, viewport, canvas } as any).promise;
              thumbUrl = canvas.toDataURL();
            }
          } catch {
            console.warn(`Could not render thumbnail for page ${i}`);
          }

          details.push({
            pageIndex: i - 1,
            rotation: 0,
            included: true,
            thumbnailUrl: thumbUrl,
          });
        }

        setFiles((prev) =>
          prev.map((f) => (f.id === item.id ? { ...f, pagesDetail: details } : f)),
        );
      } catch {
        toast.error(
          isEs ? 'Error al cargar páginas del documento' : 'Error loading document pages',
        );
      } finally {
        setIsLoadingInspectorPages(false);
      }
    }
  };

  const togglePageIncluded = (fileId: string, pageIndex: number) => {
    setFiles((prev) =>
      prev.map((f) => {
        if (f.id !== fileId || !f.pagesDetail) return f;
        const updatedDetails = f.pagesDetail.map((p) =>
          p.pageIndex === pageIndex ? { ...p, included: !p.included } : p,
        );
        return { ...f, pagesDetail: updatedDetails };
      }),
    );
  };

  const rotatePageClockwise = (fileId: string, pageIndex: number) => {
    setFiles((prev) =>
      prev.map((f) => {
        if (f.id !== fileId || !f.pagesDetail) return f;
        const updatedDetails = f.pagesDetail.map((p) =>
          p.pageIndex === pageIndex ? { ...p, rotation: (p.rotation + 90) % 360 } : p,
        );
        return { ...f, pagesDetail: updatedDetails };
      }),
    );
  };

  const toggleAllPages = (fileId: string, includeAll: boolean) => {
    setFiles((prev) =>
      prev.map((f) => {
        if (f.id !== fileId || !f.pagesDetail) return f;
        const updatedDetails = f.pagesDetail.map((p) => ({ ...p, included: includeAll }));
        return { ...f, pagesDetail: updatedDetails };
      }),
    );
  };

  // OPCIONES AVANZADAS DE UNIÓN
  const [orientation, setOrientation] = useState<PageOrientation>('original');
  const [pageSize, setPageSize] = useState<PageSizeOption>('original');
  const [separatorMode, setSeparatorMode] = useState<SeparatorOption>('none');
  const [addPageNumbers, setAddPageNumbers] = useState<boolean>(true);
  const [pageNumberFormat, setPageNumberFormat] = useState<PageNumberFormat>('ratio');
  const [pageNumberPosition, setPageNumberPosition] = useState<PageNumberPosition>('bottom_center');
  const [skipFirstPageNumber, setSkipFirstPageNumber] = useState<boolean>(false);
  const [generateToc, setGenerateToc] = useState<boolean>(false);
  const [tocTitle, setTocTitle] = useState<string>('');
  const [batesPrefix, setBatesPrefix] = useState<string>('EXP');
  const [duplexMode, setDuplexMode] = useState<boolean>(false);

  const { globalFiles, globalFile } = useFileStore();
  const loadedFromStoreRef = useRef(false);

  const unlockFileWithPassword = async (id: string, passwordInput: string) => {
    const item = files.find((f) => f.id === id);
    if (!item) return;

    try {
      const buffer = await item.file.arrayBuffer();
      const pdfDoc = await PDFDocument.load(buffer, {
        password: passwordInput,
        ignoreEncryption: true,
      } as any);
      const count = pdfDoc.getPageCount();

      let thumbUrl: string | undefined = undefined;
      try {
        const pdfjsLib = await import('pdfjs-dist');
        pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;
        const pdfjsDoc = await pdfjsLib.getDocument({
          data: new Uint8Array(buffer.slice(0)),
          password: passwordInput,
        }).promise;
        const page = await pdfjsDoc.getPage(1);
        const viewport = page.getViewport({ scale: 0.3 });
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        canvas.height = viewport.height;
        canvas.width = viewport.width;
        if (context) {
          await page.render({ canvasContext: context, viewport, canvas } as any).promise;
          thumbUrl = canvas.toDataURL();
        }
      } catch {
        console.warn('Could not generate thumbnail after unlock:', item.file.name);
      }

      setFiles((prev) =>
        prev.map((f) => {
          if (f.id === id) {
            return {
              ...f,
              isEncrypted: true,
              needsPassword: false,
              password: passwordInput,
              pageCount: count,
              thumbnailUrl: thumbUrl,
            };
          }
          return f;
        }),
      );

      toast.success(
        isEs ? '¡Archivo PDF desbloqueado correctamente!' : 'PDF file unlocked successfully!',
      );
    } catch {
      toast.error(
        isEs
          ? 'Contraseña incorrecta. Inténtalo de nuevo.'
          : 'Incorrect password. Please try again.',
      );
    }
  };

  const processAndAddFileList = async (fileList: File[]) => {
    const selected = fileList.filter((f) => f.type === 'application/pdf');
    if (selected.length === 0) return;

    trackFileLoaded(selected, 'unir');

    const newItems: FileItem[] = [];
    const pdfjsLib = await import('pdfjs-dist');
    pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;

    for (const f of selected) {
      try {
        const buffer = await f.arrayBuffer();
        const pdfjsDoc = await pdfjsLib.getDocument({
          data: new Uint8Array(buffer.slice(0)),
          cMapUrl: `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/cmaps/`,
          cMapPacked: true,
        }).promise;
        const count = pdfjsDoc.numPages;

        let thumbUrl: string | undefined = undefined;
        const isEncrypted = false;
        try {
          const page = await pdfjsDoc.getPage(1);
          const viewport = page.getViewport({ scale: 0.3 });
          const canvas = document.createElement('canvas');
          const context = canvas.getContext('2d');
          canvas.height = viewport.height;
          canvas.width = viewport.width;
          if (context) {
            await page.render({ canvasContext: context, viewport, canvas } as any).promise;
            thumbUrl = canvas.toDataURL();
          }
        } catch {
          console.warn('Could not generate thumbnail for file:', f.name);
        }

        newItems.push({
          id: `${f.name}-${Date.now()}-${Math.random()}`,
          file: f,
          pageCount: count,
          pageRange: 'all',
          thumbnailUrl: thumbUrl,
          isEncrypted,
        });
      } catch {
        newItems.push({
          id: `${f.name}-${Date.now()}-${Math.random()}`,
          file: f,
          pageCount: 1,
          pageRange: 'all',
        });
      }
    }

    setFiles((prev) => [...prev, ...newItems]);
    setDownloadUrl(null);
  };

  useEffect(() => {
    if (!loadedFromStoreRef.current && files.length === 0) {
      const filesToLoad =
        globalFiles && globalFiles.length > 0 ? globalFiles : globalFile ? [globalFile] : [];

      if (filesToLoad.length > 0) {
        loadedFromStoreRef.current = true;
        processAndAddFileList(filesToLoad);
      }
    }
  }, [globalFiles, globalFile, files.length]);

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const selected = Array.from(e.target.files).filter((f) => f.type === 'application/pdf');
      if (selected.length === 0) {
        toast.error(
          isEs ? 'Por favor, selecciona archivos PDF válidos' : 'Please select valid PDF files',
        );
        return;
      }

      toast.info(isEs ? 'Analizando páginas de los archivos...' : 'Analyzing file pages...');
      await processAndAddFileList(selected);
      toast.success(
        isEs ? `${selected.length} archivo(s) añadido(s)` : `${selected.length} file(s) added`,
      );
    }
    e.target.value = '';
  };

  const removeFile = (id: string) => {
    setFiles((prev) => prev.filter((item) => item.id !== id));
  };

  const handleRemoveAllFiles = () => {
    setFiles([]);
  };

  const moveFile = (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= files.length) return;
    setFiles((prev) => {
      const updated = [...prev];
      const temp = updated[index];
      updated[index] = updated[targetIndex];
      updated[targetIndex] = temp;
      return updated;
    });
  };

  const updatePageRange = (id: string, range: string) => {
    setFiles((prev) => prev.map((item) => (item.id === id ? { ...item, pageRange: range } : item)));
  };

  const executeMerge = async () => {
    if (files.length < 2) {
      toast.error(
        isEs
          ? 'Debes agregar al menos 2 archivos PDF para unirlos.'
          : 'You must add at least 2 PDF files to merge.',
      );
      return;
    }

    const lockedFile = files.find((f) => f.needsPassword);
    if (lockedFile) {
      toast.error(
        isEs
          ? `Por favor ingresa la contraseña de "${lockedFile.file.name}" antes de unir.`
          : `Please enter password for "${lockedFile.file.name}" before merging.`,
      );
      return;
    }

    setIsProcessing(true);
    setProgressPercent(5);
    setProgressMsg(isEs ? 'Iniciando Web Worker...' : 'Starting Web Worker...');

    try {
      const worker = new Worker(new URL('../workers/pdf-merge.worker.ts', import.meta.url), {
        type: 'module',
      });

      const filePayloads = await Promise.all(
        files.map(async (item) => ({
          id: item.id,
          name: item.file.name,
          size: item.file.size,
          arrayBuffer: await item.file.arrayBuffer(),
          pageCount: item.pageCount,
          pageRange: item.pageRange,
          password: item.password,
          pagesDetail: item.pagesDetail
            ? item.pagesDetail.map((p) => ({
                pageIndex: p.pageIndex,
                rotation: p.rotation,
                included: p.included,
              }))
            : undefined,
        })),
      );

      const transferableBuffers = filePayloads.map((f) => f.arrayBuffer);

      const mergedBuffer = await new Promise<ArrayBuffer>((resolve, reject) => {
        worker.onmessage = (e: MessageEvent<WorkerMessageOut>) => {
          const msg = e.data;
          if (msg.type === 'progress') {
            setProgressPercent(msg.percent);
            setProgressMsg(msg.message);
          } else if (msg.type === 'result') {
            resolve(msg.mergedBytes);
          } else if (msg.type === 'error') {
            reject(new Error(msg.message));
          }
        };

        worker.onerror = (err) => {
          reject(err);
        };

        worker.postMessage(
          {
            action: 'merge',
            files: filePayloads,
            options: {
              orientation,
              pageSize,
              separatorMode,
              addPageNumbers,
              pageNumberFormat,
              pageNumberPosition,
              skipFirstPageNumber,
              generateToc,
              tocTitle: tocTitle.trim() || undefined,
              batesPrefix: batesPrefix.trim() || undefined,
              duplexMode,
              metadata: {
                title: docTitle.trim() || undefined,
                author: docAuthor.trim() || undefined,
                subject: docSubject.trim() || undefined,
              },
            },
          },
          transferableBuffers,
        );
      });

      worker.terminate();

      const blob = new Blob([mergedBuffer], { type: 'application/pdf' });
      const localUrl = URL.createObjectURL(blob);
      const finalName = docTitle.trim()
        ? `${docTitle.trim().replace(/\s+/g, '_')}.pdf`
        : 'Documento_Unificado.pdf';
      const sizeFormatted = formatFileSize(blob.size);

      setDownloadUrl(localUrl);
      setCompletedResult({
        downloadUrl: localUrl,
        filename: finalName,
        fileSize: sizeFormatted,
        filesCount: files.length,
        totalPages: totalMergedPages,
        rawBlob: blob,
      });

      setProgressPercent(100);
      toast.success(isEs ? '¡Archivos PDF unidos con éxito!' : 'PDF files merged successfully!');
    } catch (error: any) {
      console.error(error);
      toast.error(
        isEs
          ? `Error al unir los archivos: ${error?.message || 'Error desconocido'}`
          : `Error merging files: ${error?.message || 'Unknown error'}`,
      );
    } finally {
      setIsProcessing(false);
      setProgressMsg('');
    }
  };

  const handleReset = () => {
    setCompletedResult(null);
    setDownloadUrl(null);
    setFiles([]);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (addMoreInputRef.current) addMoreInputRef.current.value = '';
  };

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  return (
    <div className="w-full max-w-7xl mx-auto min-h-[calc(100vh-100px)] flex flex-col justify-start">
      <input
        type="file"
        accept=".pdf"
        multiple
        className="hidden"
        ref={fileInputRef}
        onChange={handleFilesSelected}
        disabled={isProcessing}
      />
      <input
        type="file"
        accept=".pdf"
        multiple
        className="hidden"
        ref={addMoreInputRef}
        onChange={handleFilesSelected}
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
            href="/organizar"
            className="flex items-center gap-2 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 hover:text-white px-3.5 py-2 rounded-xl text-xs font-mono transition-all border border-zinc-700"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-white" />
            <span>{isEs ? 'Volver' : 'Back'}</span>
          </Link>

          <div className="hidden sm:block h-5 w-px bg-zinc-700" />

          <div>
            <span className="text-[10px] text-zinc-400 font-mono uppercase tracking-wider block">
              {isEs
                ? '002 / ORGANIZACIÓN Y FUSIÓN DE ARCHIVOS PDF'
                : '002 / PDF ORGANIZATION & FUSION'}
            </span>
            <ToolPageHeading className="text-lg sm:text-xl md:text-2xl font-extrabold text-white tracking-tight flex items-center gap-2.5 font-sans uppercase">
              <Merge className="w-6 h-6 text-white flex-shrink-0" />
              <span>
                {isEs
                  ? 'UNIR ARCHIVOS PDF (COMBINAR Y FUSIONAR DOCUMENTOS)'
                  : 'MERGE PDF FILES (COMBINE AND JOIN DOCUMENTS)'}
              </span>
            </ToolPageHeading>
          </div>
        </div>

        {completedResult && (
          <div className="flex items-center gap-2.5 bg-zinc-900 border border-zinc-700 px-4 py-2 rounded-xl text-xs font-mono text-white">
            <FileText className="w-4 h-4 text-zinc-300" />
            <span className="font-bold truncate max-w-[200px] sm:max-w-[300px]">
              {completedResult.filename}
            </span>
            <button
              onClick={handleReset}
              className="p-1 hover:bg-red-500/20 text-zinc-400 hover:text-red-400 rounded transition-all cursor-pointer"
              title={isEs ? 'Quitar archivo' : 'Remove file'}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {files.length > 0 && !completedResult && (
          <div className="flex items-center gap-2">
            <button
              onClick={() => addMoreInputRef.current?.click()}
              disabled={isProcessing}
              className="flex items-center gap-1.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 hover:border-zinc-500 text-zinc-200 hover:text-white px-3 py-2 rounded-xl text-xs font-mono transition-all cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-white" />
              <span>{isEs ? 'Añadir más' : 'Add more'}</span>
            </button>
            <div className="bg-zinc-900 border border-zinc-700 px-3 py-2 rounded-xl text-xs text-white font-mono">
              <FileText className="w-3.5 h-3.5 inline mr-1.5 text-zinc-300" />
              <span className="font-bold">{files.length}</span> {isEs ? 'archivo(s)' : 'file(s)'}
            </div>
            <button
              onClick={handleRemoveAllFiles}
              disabled={isProcessing}
              className="p-2 bg-zinc-900 hover:bg-red-500/20 text-zinc-400 hover:text-red-400 border border-zinc-700 rounded-xl transition-all cursor-pointer"
              title={isEs ? 'Quitar todos los archivos' : 'Remove all files'}
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {completedResult ? (
        /* ── PANTALLA DEDICADA DE ÉXITO ULTRA-PREMIUM CON COMPARTIR EN WHATSAPP / TELEGRAM / DRIVE ── */
        <div ref={successContainerRef} className="w-full">
          <FoliarSuccessView
            completedResult={{
              downloadUrl: completedResult.downloadUrl,
              filename: completedResult.filename,
              fileSize: completedResult.fileSize,
              rawBlob: completedResult.rawBlob,
            }}
            totalPages={completedResult.totalPages}
            modeText={isEs ? 'Motor Vectorial de Fusión' : 'Vector Merge Engine'}
            toolName={isEs ? 'Unir PDF' : 'Merge PDF'}
            badgeText={isEs ? 'Fusión Completada' : 'Merge Completed'}
            successTitle={
              isEs ? '¡Documentos Combinados con Éxito!' : 'Documents Merged Successfully!'
            }
            downloadButtonText={isEs ? 'Descargar PDF Combinado' : 'Download Merged PDF'}
            shareSubject={isEs ? 'documento combinado' : 'merged document'}
            fallbackUrl="https://pdf-black.com/organizar/unir"
            metricBadge={
              <span className="px-2 py-0.5 bg-blue-500/10 border border-blue-500/30 text-blue-300 rounded font-bold font-mono">
                {completedResult.filesCount} {isEs ? 'archivos' : 'files'} →{' '}
                {completedResult.totalPages} {isEs ? 'págs' : 'pages'}
              </span>
            }
            onReset={handleReset}
          />
        </div>
      ) : files.length === 0 ? (
        /* DROPZONE SIN ARCHIVOS (MODELO REFERENCIA COMPRIMIR / ORGANIZAR) */
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          onDragOver={handleDropzoneDragOver}
          onDragLeave={handleDropzoneDragLeave}
          onDrop={handleDropzoneDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`w-full bg-gradient-to-b from-[#18181f] via-[#111116] to-[#0a0a0d] border rounded-3xl p-12 lg:p-16 flex flex-col items-center justify-center text-center shadow-2xl relative overflow-hidden group cursor-pointer transition-all duration-300 min-h-[500px] ${
            isDragging
              ? 'border-white ring-4 ring-white/20 bg-zinc-900/90 scale-[1.01]'
              : 'border-zinc-600 hover:border-white'
          }`}
        >
          <div className="absolute top-0 inset-x-0 h-[1px] bg-gradient-to-r from-transparent via-white/25 to-transparent pointer-events-none" />
          <div className="bg-zinc-900 p-6 rounded-2xl border border-zinc-700 group-hover:border-white group-hover:scale-105 transition-all text-white mb-6 shadow-md">
            <Merge className="w-12 h-12 text-white" />
          </div>

          <div className="inline-flex items-center gap-2 px-3 py-1 bg-zinc-800 border border-zinc-600 rounded-full text-zinc-300 text-xs font-mono mb-4">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>
              {isEs
                ? 'Motor de Fusión Zero-Knowledge v5.0 • 100% Local'
                : 'Zero-Knowledge Merge Engine v5.0 • 100% Local'}
            </span>
          </div>

          <h2 className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-white tracking-tight mb-3 font-sans max-w-3xl leading-tight uppercase">
            {isEs
              ? 'UNE Y COMBINA TUS ARCHIVOS PDF EN UN SOLO DOCUMENTO'
              : 'MERGE AND COMBINE YOUR PDF FILES INTO ONE'}
          </h2>
          <p className="text-zinc-400 text-xs sm:text-sm font-mono mb-8 max-w-xl leading-relaxed">
            {isEs
              ? 'Fusiona múltiples documentos PDF en el orden exacto que desees, sin subir tus archivos a internet ni comprometer la nitidez tipográfica ni vectorial.'
              : 'Merge multiple PDF documents in the exact sequence you need without uploading your files to the web or compromising vector and text clarity.'}
          </p>

          <button
            type="button"
            className="bg-white text-black hover:bg-zinc-100 font-bold px-8 py-3.5 rounded-full font-sans text-xs sm:text-sm transition-all shadow-[0_0_20px_rgba(255,255,255,0.2)] flex items-center gap-2 cursor-pointer hover:scale-105"
          >
            <Plus className="w-4 h-4 text-black" />
            <span>{isEs ? 'Seleccionar Archivos PDF para Unir' : 'Select PDF Files to Merge'}</span>
          </button>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-10 w-full max-w-2xl font-mono text-left">
            <div className="bg-[#121217] p-3.5 rounded-xl border border-zinc-800">
              <span className="text-emerald-400 font-bold text-xs block mb-1">
                {isEs ? '✓ Fusión Vectorial 100%' : '✓ 100% Lossless Vector'}
              </span>
              <span className="text-zinc-400 text-[11px] leading-tight">
                {isEs
                  ? 'Copia matemática de fuentes y vectores sin rasterización ni pérdida de resolución.'
                  : 'Lossless vector copying of fonts, coordinates, and pages with zero rasterization.'}
              </span>
            </div>
            <div className="bg-[#121217] p-3.5 rounded-xl border border-zinc-800">
              <span className="text-emerald-400 font-bold text-xs block mb-1">
                {isEs ? '✓ Índice y Foliado Bates' : '✓ TOC & Bates Stamping'}
              </span>
              <span className="text-zinc-400 text-[11px] leading-tight">
                {isEs
                  ? 'Índice TOC automático, numeración continua formal y modo dúplex para imprenta.'
                  : 'Auto Table of Contents, continuous page numbering, and smart duplex mode.'}
              </span>
            </div>
            <div className="bg-[#121217] p-3.5 rounded-xl border border-zinc-800">
              <span className="text-emerald-400 font-bold text-xs block mb-1">
                {isEs ? '✓ Privacidad Estricta' : '✓ Strict Privacy'}
              </span>
              <span className="text-zinc-400 text-[11px] leading-tight">
                {isEs
                  ? 'Procesamiento en memoria RAM local sin enviar datos a servidores remotos.'
                  : 'Local RAM processing without sending data or telemetry to remote servers.'}
              </span>
            </div>
          </div>
        </motion.div>
      ) : (
        /* VISTA PRINCIPAL CON PANEL DE CONTROL Y VISTA PREVIA DE ARCHIVOS */
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full flex flex-col gap-6"
        >
          {/* PANEL SUPERIOR: REJILLA DE ARCHIVOS Y VISTA PREVIA */}
          <div className="w-full bg-gradient-to-b from-[#18181f] via-[#111116] to-[#0a0a0d] border border-zinc-700/80 hover:border-zinc-500 rounded-3xl p-5 sm:p-6 shadow-2xl flex flex-col relative overflow-hidden">
            <div className="absolute top-0 inset-x-0 h-[1px] bg-gradient-to-r from-transparent via-white/25 to-transparent pointer-events-none" />
            {/* BARRA SUPERIOR DE HERRAMIENTAS Y ORDENAMIENTO */}
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3 pb-3 border-b border-zinc-800 font-mono text-xs text-zinc-400">
              <div className="flex items-center gap-2 text-zinc-200 font-bold">
                <LayoutGrid className="w-4 h-4 text-white" />
                <span>{isEs ? `001 / ARCHIVOS A UNIR` : `001 / FILES TO MERGE`}</span>
                <span className="bg-zinc-800 text-white text-[11px] px-2.5 py-0.5 rounded-full border border-zinc-600 font-mono shadow-sm">
                  {files.length} {isEs ? 'Archivos' : 'Files'} • ~{totalMergedPages}{' '}
                  {isEs ? 'Páginas' : 'Pages'}
                </span>
              </div>

              <div className="flex items-center gap-2">
                {/* BOTONES DE ORDENAMIENTO RÁPIDO */}
                <div className="flex items-center gap-1 bg-zinc-900 p-1 rounded-xl border border-zinc-700 shadow-inner">
                  <button
                    type="button"
                    onClick={sortFilesAz}
                    className="flex items-center gap-1 px-2 py-1 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 hover:text-white rounded-lg text-[10px] font-mono transition-colors cursor-pointer"
                    title={isEs ? 'Ordenar alfabéticamente A-Z' : 'Sort files A-Z'}
                  >
                    <ArrowDownAZ className="w-3 h-3 text-zinc-400" />
                    <span>A-Z</span>
                  </button>
                  <button
                    type="button"
                    onClick={reverseFilesOrder}
                    className="p-1 hover:bg-zinc-800 text-zinc-400 hover:text-white rounded-lg transition-colors cursor-pointer"
                    title={isEs ? 'Invertir orden de los archivos' : 'Invert files order'}
                  >
                    <ArrowUpDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={rotateAllFiles90}
                    className="flex items-center gap-1 px-2 py-1 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 hover:text-white rounded-lg text-[10px] font-mono transition-colors cursor-pointer"
                    title={isEs ? 'Rotar todas las páginas 90°' : 'Rotate all pages 90°'}
                  >
                    <RotateCw className="w-3 h-3 text-zinc-400" />
                    <span className="hidden sm:inline">90°</span>
                  </button>
                </div>

                {/* SELECTOR DE VISTA (CUADRÍCULA / LISTA) */}
                <div className="flex items-center bg-zinc-900 p-1 rounded-xl border border-white/10">
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${viewMode === 'grid' ? 'bg-white/20 text-white' : 'text-zinc-400 hover:text-white'}`}
                    title={isEs ? 'Vista en Cuadrícula' : 'Grid View'}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${viewMode === 'list' ? 'bg-white/20 text-white' : 'text-zinc-400 hover:text-white'}`}
                    title={isEs ? 'Vista en Lista Compacta' : 'Compact List View'}
                  >
                    <List className="w-3.5 h-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => addMoreInputRef.current?.click()}
                  className="flex items-center gap-1 bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-bold px-3 py-1.5 rounded-xl border border-white/10 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-white" />
                  {isEs ? 'Añadir más' : 'Add more'}
                </button>
              </div>
            </div>

            <div className="mb-3 px-3 py-1.5 bg-zinc-900/60 border border-white/5 rounded-xl flex items-center justify-between text-[11px] font-mono text-zinc-400">
              <div className="flex items-center gap-2">
                <GripVertical className="w-3.5 h-3.5 text-zinc-300" />
                <span>
                  {isEs
                    ? 'Arrastra y suelta los documentos para cambiar el orden de unión'
                    : 'Drag and drop documents to change merge order'}
                </span>
              </div>
              <div className="hidden sm:flex items-center gap-1.5 text-emerald-400 text-[10px]">
                <ShieldCheck className="w-3 h-3" /> 100% Local
              </div>
            </div>

            {/* CONTENEDOR CON SCROLL INTERNO DINÁMICO */}
            <div className="w-full overflow-y-auto max-h-[600px] pr-1 space-y-3 custom-scrollbar">
              {viewMode === 'grid' ? (
                /* ── MODO 1: CUADRÍCULA DE TARJETAS ── */
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                  <AnimatePresence>
                    {files.map((item, index) => {
                      const isDraggingThis = draggedIndex === index;
                      const isDragOverThis = dragOverIndex === index && draggedIndex !== index;

                      return (
                        <motion.div
                          key={item.id}
                          initial={{ opacity: 0, scale: 0.95 }}
                          animate={{
                            opacity: isDraggingThis ? 0.4 : 1,
                            scale: isDragOverThis ? 1.03 : 1,
                            borderColor: isDragOverThis ? '#3b82f6' : undefined,
                          }}
                          exit={{ opacity: 0, scale: 0.95 }}
                          draggable={!isProcessing}
                          onDragStart={(e) =>
                            handleDragStart(e as unknown as React.DragEvent<HTMLDivElement>, index)
                          }
                          onDragOver={(e) =>
                            handleDragOver(e as unknown as React.DragEvent<HTMLDivElement>, index)
                          }
                          onDragEnd={handleDragEnd}
                          onDrop={(e) =>
                            handleDrop(e as unknown as React.DragEvent<HTMLDivElement>, index)
                          }
                          className={`relative group bg-zinc-950 border ${isDragOverThis ? 'border-blue-500 shadow-blue-500/20 ring-2 ring-blue-500/30' : 'border-white/10 hover:border-white/30'} rounded-2xl p-3.5 flex flex-col justify-between transition-all shadow-xl font-mono cursor-grab active:cursor-grabbing`}
                        >
                          {/* ORDEN DE UNIÓN Y ARRASTRE HEADER */}
                          <div className="flex items-center justify-between mb-2.5">
                            <div className="flex items-center gap-1">
                              <span
                                className="cursor-grab active:cursor-grabbing text-zinc-500 group-hover:text-zinc-300 p-0.5 rounded hover:bg-white/10 transition-colors"
                                title={isEs ? 'Arrastra para reordenar' : 'Drag to reorder'}
                              >
                                <GripVertical className="w-3.5 h-3.5" />
                              </span>
                              <span className="bg-zinc-800 text-white font-mono font-bold text-xs px-2.5 py-0.5 rounded-lg border border-zinc-600 shadow-sm">
                                #{index + 1}
                              </span>
                              {item.password && (
                                <span
                                  className="bg-zinc-800 text-zinc-200 font-mono text-[9px] px-2 py-0.5 rounded-md border border-zinc-600 flex items-center gap-1 shadow-sm font-bold"
                                  title={isEs ? 'PDF desbloqueado' : 'PDF unlocked'}
                                >
                                  <Unlock className="w-2.5 h-2.5 text-white" />{' '}
                                  {isEs ? 'Desbloqueado' : 'Unlocked'}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => moveFile(index, 'up')}
                                disabled={index === 0}
                                className="p-1 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 disabled:opacity-30 rounded-lg border border-white/10 transition-colors cursor-pointer"
                                title={isEs ? 'Mover arriba' : 'Move up'}
                              >
                                <ArrowUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => moveFile(index, 'down')}
                                disabled={index === files.length - 1}
                                className="p-1 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 disabled:opacity-30 rounded-lg border border-white/10 transition-colors cursor-pointer"
                                title={isEs ? 'Mover abajo' : 'Move down'}
                              >
                                <ArrowDown className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => removeFile(item.id)}
                                className="p-1 bg-zinc-900 hover:bg-red-500/20 text-zinc-400 hover:text-red-400 rounded-lg border border-white/10 transition-colors cursor-pointer"
                                title={isEs ? 'Eliminar' : 'Remove'}
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>

                          {/* VISTA PREVIA O WIDGET DE CONTRASEÑA */}
                          <div className="w-full aspect-[4/3] bg-zinc-900/80 rounded-xl mb-2.5 flex items-center justify-center overflow-hidden border border-white/5 relative">
                            {item.needsPassword ? (
                              <div className="flex flex-col items-center justify-center p-2 text-center gap-1 bg-amber-950/20 rounded-xl border border-amber-500/30 w-full h-full">
                                <Lock className="w-5 h-5 text-amber-400 animate-pulse" />
                                <span className="text-[9px] font-bold text-amber-400 uppercase tracking-wider">
                                  {isEs ? 'PDF Protegido' : 'Protected'}
                                </span>
                                <div className="flex items-center gap-1 w-full mt-0.5">
                                  <input
                                    type="password"
                                    placeholder={isEs ? 'Clave...' : 'Password...'}
                                    value={passwordsMap[item.id] || ''}
                                    onChange={(e) =>
                                      setPasswordsMap((prev) => ({
                                        ...prev,
                                        [item.id]: e.target.value,
                                      }))
                                    }
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter')
                                        unlockFileWithPassword(
                                          item.id,
                                          passwordsMap[item.id] || '',
                                        );
                                    }}
                                    className="w-full bg-zinc-900 border border-amber-500/30 rounded px-1.5 py-0.5 text-white text-[9px] outline-none focus:border-amber-400 font-mono"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      unlockFileWithPassword(item.id, passwordsMap[item.id] || '')
                                    }
                                    className="bg-amber-500 hover:bg-amber-400 text-black px-2 py-0.5 rounded text-[9px] font-bold transition-all cursor-pointer flex-shrink-0 flex items-center"
                                  >
                                    <Unlock className="w-2.5 h-2.5" />
                                  </button>
                                </div>
                              </div>
                            ) : item.thumbnailUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={item.thumbnailUrl}
                                alt={item.file.name}
                                className="w-full h-full object-contain p-1.5 rounded-xl bg-white select-none pointer-events-none"
                              />
                            ) : (
                              <div className="flex flex-col items-center gap-1.5 text-zinc-500 font-mono select-none">
                                <FileText className="w-8 h-8 text-zinc-400" />
                                <span className="text-[9px] font-bold uppercase">
                                  {item.pageCount} {isEs ? 'Págs' : 'Pages'}
                                </span>
                              </div>
                            )}
                          </div>

                          {/* NOMBRE Y DETALLES */}
                          <div className="space-y-1.5">
                            <h4
                              className="text-white font-bold text-xs truncate max-w-full font-sans"
                              title={item.file.name}
                            >
                              {item.file.name}
                            </h4>
                            <div className="flex items-center justify-between text-[10px] text-zinc-400">
                              <span>{formatFileSize(item.file.size)}</span>
                              <span>
                                {item.pageCount} {isEs ? 'páginas' : 'pages'}
                              </span>
                            </div>

                            <div className="pt-1.5 border-t border-white/5 flex items-center justify-between gap-1.5 text-[10px]">
                              <button
                                type="button"
                                onClick={() => openPageInspector(item)}
                                className="flex items-center gap-1 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white px-2 py-1 rounded-lg border border-white/10 text-[9px] font-mono transition-colors cursor-pointer"
                                title={
                                  isEs
                                    ? 'Inspeccionar y organizar páginas individuales'
                                    : 'Inspect and organize individual pages'
                                }
                              >
                                <Eye className="w-3 h-3 text-zinc-400" />
                                <span>{isEs ? 'Páginas' : 'Pages'}</span>
                                {item.pagesDetail && (
                                  <span className="ml-1 px-2 py-0.5 bg-zinc-800 text-zinc-200 border border-zinc-600 rounded-full text-[9px] font-bold shadow-sm">
                                    {item.pagesDetail.filter((p) => p.included).length}/
                                    {item.pagesDetail.length}
                                  </span>
                                )}
                              </button>

                              <div className="flex items-center gap-1">
                                <span className="text-zinc-500 text-[9px]">
                                  {isEs ? 'Rango:' : 'Range:'}
                                </span>
                                <input
                                  type="text"
                                  placeholder="all"
                                  value={item.pageRange}
                                  onChange={(e) => updatePageRange(item.id, e.target.value)}
                                  className="w-14 bg-zinc-900 border border-white/10 rounded-lg py-0.5 px-1.5 text-white text-[9px] font-mono outline-none focus:border-white/30"
                                />
                              </div>
                            </div>
                          </div>
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>

                  {/* TARJETA INTERACTIVA '+' PARA AÑADIR EL SIGUIENTE DOCUMENTO DE INMEDIATO */}
                  <button
                    type="button"
                    onClick={() => addMoreInputRef.current?.click()}
                    disabled={isProcessing}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'copy';
                    }}
                    onDrop={async (e) => {
                      e.preventDefault();
                      if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                        const selected = Array.from(e.dataTransfer.files).filter(
                          (f) => f.type === 'application/pdf',
                        );
                        if (selected.length > 0) {
                          toast.info(isEs ? 'Analizando páginas...' : 'Analyzing pages...');
                          await processAndAddFileList(selected);
                          toast.success(
                            isEs
                              ? `${selected.length} archivo(s) añadido(s)`
                              : `${selected.length} file(s) added`,
                          );
                        }
                      }
                    }}
                    className="relative group border-2 border-dashed border-zinc-700 hover:border-white bg-zinc-950/40 hover:bg-zinc-900/80 rounded-2xl p-4 flex flex-col items-center justify-center text-center transition-all duration-300 shadow-xl hover:shadow-2xl hover:scale-[1.02] cursor-pointer min-h-[220px]"
                    title={
                      isEs
                        ? 'Hacer clic para añadir el siguiente documento PDF'
                        : 'Click to add next PDF document'
                    }
                  >
                    <div className="w-14 h-14 rounded-2xl bg-zinc-900 border border-zinc-700 group-hover:border-white group-hover:bg-white text-zinc-300 group-hover:text-black flex items-center justify-center transition-all duration-300 shadow-lg group-hover:scale-110 mb-3">
                      <Plus className="w-7 h-7 transition-transform group-hover:rotate-90 duration-300" />
                    </div>
                    <span className="text-white font-bold text-xs font-sans group-hover:text-white transition-colors">
                      {isEs ? 'Añadir siguiente PDF' : 'Add next PDF'}
                    </span>
                    <span className="text-zinc-500 group-hover:text-zinc-400 text-[10px] font-mono mt-1 leading-tight">
                      {isEs ? 'Clic o arrastra aquí' : 'Click or drop here'}
                    </span>
                    <div className="mt-3 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-zinc-900 text-zinc-400 group-hover:text-zinc-200 border border-zinc-800 text-[9px] font-mono">
                      <Plus className="w-2.5 h-2.5" />
                      <span>PDF</span>
                    </div>
                  </button>
                </div>
              ) : (
                /* ── MODO 2: LISTA COMPACTA CON FILAS REORDENABLES ── */
                <div className="space-y-2">
                  <AnimatePresence>
                    {files.map((item, index) => {
                      const isDraggingThis = draggedIndex === index;
                      const isDragOverThis = dragOverIndex === index && draggedIndex !== index;

                      return (
                        <motion.div
                          key={item.id}
                          initial={{ opacity: 0, y: 5 }}
                          animate={{
                            opacity: isDraggingThis ? 0.4 : 1,
                            scale: isDragOverThis ? 1.01 : 1,
                            borderColor: isDragOverThis ? '#3b82f6' : undefined,
                          }}
                          exit={{ opacity: 0, y: -5 }}
                          draggable={!isProcessing}
                          onDragStart={(e) =>
                            handleDragStart(e as unknown as React.DragEvent<HTMLDivElement>, index)
                          }
                          onDragOver={(e) =>
                            handleDragOver(e as unknown as React.DragEvent<HTMLDivElement>, index)
                          }
                          onDragEnd={handleDragEnd}
                          onDrop={(e) =>
                            handleDrop(e as unknown as React.DragEvent<HTMLDivElement>, index)
                          }
                          className={`relative group bg-zinc-950 border ${isDragOverThis ? 'border-blue-500 ring-2 ring-blue-500/30' : 'border-white/10 hover:border-white/30'} rounded-xl p-2.5 sm:p-3 flex items-center justify-between gap-3 transition-all shadow-lg font-mono cursor-grab active:cursor-grabbing`}
                        >
                          {/* GRIP + ÍNDICE + MINIATURA + NOMBRE */}
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <span
                              className="text-zinc-600 group-hover:text-zinc-300 cursor-grab"
                              title={isEs ? 'Arrastrar para reordenar' : 'Drag to reorder'}
                            >
                              <GripVertical className="w-4 h-4" />
                            </span>
                            <span className="bg-white/10 text-white font-mono font-bold text-xs px-2 py-1 rounded-lg border border-white/10 flex-shrink-0">
                              #{index + 1}
                            </span>
                            <div className="w-10 h-10 bg-zinc-900 rounded-lg overflow-hidden border border-white/10 flex items-center justify-center flex-shrink-0">
                              {item.thumbnailUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={item.thumbnailUrl}
                                  alt={item.file.name}
                                  className="w-full h-full object-contain bg-white"
                                />
                              ) : (
                                <FileText className="w-5 h-5 text-zinc-400" />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <h4
                                className="text-white font-bold text-xs truncate max-w-full font-sans"
                                title={item.file.name}
                              >
                                {item.file.name}
                              </h4>
                              <div className="flex items-center gap-3 text-[10px] text-zinc-400 mt-0.5">
                                <span>{formatFileSize(item.file.size)}</span>
                                <span>•</span>
                                <span>
                                  {item.pageCount} {isEs ? 'páginas' : 'pages'}
                                </span>
                                {item.password && (
                                  <span className="bg-emerald-500/20 text-emerald-400 font-mono text-[9px] px-1 rounded border border-emerald-500/30 flex items-center gap-1">
                                    <Unlock className="w-2.5 h-2.5" />{' '}
                                    {isEs ? 'Desbloqueado' : 'Unlocked'}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* ACCIONES Y BOTONES DE FILA */}
                          <div className="flex items-center gap-2 flex-shrink-0">
                            <button
                              type="button"
                              onClick={() => openPageInspector(item)}
                              className="flex items-center gap-1 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white px-2 py-1 rounded-lg border border-white/10 text-[10px] font-mono transition-colors cursor-pointer"
                              title={isEs ? 'Inspeccionar páginas' : 'Inspect pages'}
                            >
                              <Eye className="w-3 h-3 text-zinc-400" />
                              <span className="hidden sm:inline">{isEs ? 'Páginas' : 'Pages'}</span>
                            </button>

                            <div className="hidden sm:flex items-center gap-1">
                              <span className="text-zinc-500 text-[9px]">
                                {isEs ? 'Rango:' : 'Range:'}
                              </span>
                              <input
                                type="text"
                                placeholder="all"
                                value={item.pageRange}
                                onChange={(e) => updatePageRange(item.id, e.target.value)}
                                className="w-14 bg-zinc-900 border border-white/10 rounded-lg py-1 px-1.5 text-white text-[10px] font-mono outline-none focus:border-white/30"
                              />
                            </div>

                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => moveFile(index, 'up')}
                                disabled={index === 0}
                                className="p-1.5 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 disabled:opacity-30 rounded-lg border border-white/10 transition-colors cursor-pointer"
                                title={isEs ? 'Mover arriba' : 'Move up'}
                              >
                                <ArrowUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => moveFile(index, 'down')}
                                disabled={index === files.length - 1}
                                className="p-1.5 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 disabled:opacity-30 rounded-lg border border-white/10 transition-colors cursor-pointer"
                                title={isEs ? 'Mover abajo' : 'Move down'}
                              >
                                <ArrowDown className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => removeFile(item.id)}
                                className="p-1.5 bg-zinc-900 hover:bg-red-500/20 text-zinc-400 hover:text-red-400 rounded-lg border border-white/10 transition-colors cursor-pointer"
                                title={isEs ? 'Eliminar' : 'Remove'}
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>

                  {/* BOTÓN / FILA '+' PARA AÑADIR EL SIGUIENTE DOCUMENTO EN VISTA LISTA */}
                  <button
                    type="button"
                    onClick={() => addMoreInputRef.current?.click()}
                    disabled={isProcessing}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'copy';
                    }}
                    onDrop={async (e) => {
                      e.preventDefault();
                      if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                        const selected = Array.from(e.dataTransfer.files).filter(
                          (f) => f.type === 'application/pdf',
                        );
                        if (selected.length > 0) {
                          toast.info(isEs ? 'Analizando páginas...' : 'Analyzing pages...');
                          await processAndAddFileList(selected);
                          toast.success(
                            isEs
                              ? `${selected.length} archivo(s) añadido(s)`
                              : `${selected.length} file(s) added`,
                          );
                        }
                      }
                    }}
                    className="w-full border-2 border-dashed border-zinc-800 hover:border-zinc-500 bg-zinc-950/30 hover:bg-zinc-900/60 rounded-xl p-3 flex items-center justify-center gap-2.5 text-zinc-400 hover:text-white transition-all cursor-pointer font-mono text-xs group"
                  >
                    <div className="w-6 h-6 rounded-lg bg-zinc-900 border border-zinc-700 group-hover:bg-white group-hover:text-black flex items-center justify-center transition-all">
                      <Plus className="w-3.5 h-3.5" />
                    </div>
                    <span className="font-bold">
                      {isEs ? 'Añadir siguiente documento PDF' : 'Add next PDF document'}
                    </span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* PANEL INFERIOR: PANEL DE CONTROL DE UNIÓN Y CONFIGURACIÓN */}
          <div
            ref={controlPanelRef}
            className="w-full bg-gradient-to-b from-[#18181f] via-[#111116] to-[#0a0a0d] border border-zinc-700/80 hover:border-zinc-500 rounded-3xl p-6 sm:p-8 shadow-2xl flex flex-col space-y-6 relative overflow-hidden"
          >
            <div className="absolute top-0 inset-x-0 h-[1px] bg-gradient-to-r from-transparent via-white/25 to-transparent pointer-events-none" />

            {/* HEADER DEL PANEL DE CONTROL */}
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-zinc-800">
              <div>
                <span className="text-[10px] text-zinc-400 font-mono uppercase tracking-wider block mb-1">
                  {isEs ? '002 / CONFIGURACIÓN DE UNIÓN' : '002 / MERGE CONFIGURATION'}
                </span>
                <h2 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2.5 font-sans uppercase tracking-tight">
                  <Sliders className="w-5 h-5 text-white" />
                  <span>
                    {isEs ? 'PARÁMETROS Y OPCIONES DE FUSIÓN' : 'MERGE PARAMETERS & OPTIONS'}
                  </span>
                </h2>
              </div>
              <div className="flex items-center gap-2 text-xs font-mono text-zinc-400 bg-zinc-900/80 px-3.5 py-1.5 rounded-xl border border-zinc-800 shadow-sm">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span>{isEs ? 'Compilación 100% en RAM local' : '100% Local RAM Compilation'}</span>
              </div>
            </div>

            {/* CUERPO DEL PANEL DE CONTROL EN 3 COLUMNAS */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 font-mono">
              {/* COLUMNA 1: SEPARADORES E ÍNDICE TOC */}
              <div className="space-y-4 flex flex-col justify-between">
                <div>
                  <label className="text-[11px] text-zinc-400 uppercase tracking-wider block font-bold mb-2">
                    {isEs ? '1. Separadores y Carátula' : '1. Separators & Cover Page'}
                  </label>
                  <select
                    value={separatorMode}
                    onChange={(e) => setSeparatorMode(e.target.value as SeparatorOption)}
                    className="w-full p-2.5 bg-zinc-900 border border-white/10 rounded-xl text-xs font-bold text-white outline-none cursor-pointer focus:border-white/30"
                  >
                    <option value="none">
                      {isEs ? 'Sin separadores (Fusión directa)' : 'None (Direct merge)'}
                    </option>
                    <option value="executive_cover">
                      {isEs
                        ? 'Carátula Ejecutiva Institucional (Inicio)'
                        : 'Executive Master Cover (Start)'}
                    </option>
                    <option value="title_page">
                      {isEs ? 'Separador por cada documento' : 'Section divider per file'}
                    </option>
                    <option value="blank">
                      {isEs ? 'Página en blanco entre documentos' : 'Blank page between files'}
                    </option>
                  </select>
                </div>

                {/* ÍNDICE DE CONTENIDOS AUTOMÁTICO (TOC) */}
                <div className="bg-zinc-950/70 p-4 rounded-2xl border border-white/10 space-y-3 flex-1 flex flex-col justify-center">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs font-bold text-white">
                      <BookOpen className="w-4 h-4 text-emerald-400" />
                      <span>{isEs ? 'Índice de Contenidos (TOC)' : 'Table of Contents (TOC)'}</span>
                    </div>
                    <span className="text-[9px] px-2 py-0.5 bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 rounded font-bold">
                      {isEs ? 'Empresarial' : 'Enterprise'}
                    </span>
                  </div>

                  <label className="flex items-center gap-2.5 text-xs font-bold text-zinc-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={generateToc}
                      onChange={(e) => setGenerateToc(e.target.checked)}
                      className="accent-white w-4 h-4 rounded"
                    />
                    <span>
                      {isEs
                        ? 'Generar Índice visual y Marcadores de Acrobat'
                        : 'Generate visual TOC and Acrobat Bookmarks'}
                    </span>
                  </label>

                  {generateToc && (
                    <div className="pt-1">
                      <label className="text-[10px] text-zinc-400 block mb-1">
                        {isEs ? 'Título del Índice:' : 'TOC Title:'}
                      </label>
                      <input
                        type="text"
                        placeholder={isEs ? 'ÍNDICE GENERAL DEL EXPEDIENTE' : 'TABLE OF CONTENTS'}
                        value={tocTitle}
                        onChange={(e) => setTocTitle(e.target.value)}
                        className="w-full bg-zinc-900 border border-white/10 rounded-lg py-1.5 px-2.5 text-[11px] text-white outline-none focus:border-white/30 font-mono"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* COLUMNA 2: FOLIADO, NUMERACIÓN BATES Y MODO DÚPLEX */}
              <div className="bg-zinc-950/70 p-4 rounded-2xl border border-white/10 space-y-3 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-[11px] text-zinc-400 uppercase tracking-wider block font-bold">
                      {isEs ? '2. Foliado y Numeración Bates' : '2. Bates & Page Numbering'}
                    </label>
                    <span className="text-[9px] px-2 py-0.5 bg-zinc-800 text-zinc-300 border border-zinc-700 rounded font-bold">
                      {isEs ? 'Judicial / Notarial' : 'Court Ready'}
                    </span>
                  </div>

                  <label className="flex items-center gap-2.5 text-xs font-bold text-zinc-300 cursor-pointer mb-2">
                    <input
                      type="checkbox"
                      checked={addPageNumbers}
                      onChange={(e) => setAddPageNumbers(e.target.checked)}
                      className="accent-white w-4 h-4 rounded"
                    />
                    <span>
                      {isEs ? 'Activar numeración continua' : 'Enable continuous numbering'}
                    </span>
                  </label>

                  {addPageNumbers && (
                    <div className="space-y-2.5 pt-1 pl-3 sm:pl-4 border-l-2 border-zinc-800 my-2">
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-[9px] text-zinc-400 block mb-1">
                            {isEs ? 'Formato:' : 'Format:'}
                          </label>
                          <select
                            value={pageNumberFormat}
                            onChange={(e) =>
                              setPageNumberFormat(e.target.value as PageNumberFormat)
                            }
                            className="w-full p-1.5 bg-zinc-900 border border-zinc-700 rounded-lg text-[10px] font-bold text-white outline-none"
                          >
                            <option value="ratio">1 / N</option>
                            <option value="formal">{isEs ? 'Página X de Y' : 'Page X of Y'}</option>
                            <option value="short">{isEs ? 'Pág. X' : 'P. X'}</option>
                            <option value="bates">
                              {isEs ? 'Foliado Bates' : 'Bates Stamping'}
                            </option>
                          </select>
                        </div>
                        <div>
                          <label className="text-[9px] text-zinc-400 block mb-1">
                            {isEs ? 'Posición:' : 'Position:'}
                          </label>
                          <select
                            value={pageNumberPosition}
                            onChange={(e) =>
                              setPageNumberPosition(e.target.value as PageNumberPosition)
                            }
                            className="w-full p-1.5 bg-zinc-900 border border-zinc-700 rounded-lg text-[10px] font-bold text-white outline-none"
                          >
                            <option value="bottom_center">
                              {isEs ? 'Inferior Centro' : 'Bottom Center'}
                            </option>
                            <option value="bottom_right">
                              {isEs ? 'Inferior Derecha' : 'Bottom Right'}
                            </option>
                            <option value="top_right">
                              {isEs ? 'Superior Derecha' : 'Top Right'}
                            </option>
                          </select>
                        </div>
                      </div>

                      {pageNumberFormat === 'bates' && (
                        <div>
                          <label className="text-[9px] text-zinc-400 block mb-1">
                            {isEs ? 'Prefijo de Expediente / Folio:' : 'Dossier / Bates Prefix:'}
                          </label>
                          <input
                            type="text"
                            value={batesPrefix}
                            onChange={(e) => setBatesPrefix(e.target.value)}
                            placeholder="EXP"
                            className="w-full bg-zinc-900 border border-zinc-700 rounded-lg py-1 px-2 text-[10px] text-white outline-none font-mono"
                          />
                        </div>
                      )}

                      <label className="flex items-center gap-2 text-[11px] text-zinc-400 cursor-pointer pt-0.5">
                        <input
                          type="checkbox"
                          checked={skipFirstPageNumber}
                          onChange={(e) => setSkipFirstPageNumber(e.target.checked)}
                          className="accent-white w-3.5 h-3.5 rounded"
                        />
                        <span>
                          {isEs
                            ? 'Omitir número en carátula e índice'
                            : 'Skip number on cover & index'}
                        </span>
                      </label>
                    </div>
                  )}
                </div>

                <div className="pt-2 border-t border-white/5 space-y-2">
                  <label className="flex items-center gap-2.5 text-xs font-bold text-zinc-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={duplexMode}
                      onChange={(e) => setDuplexMode(e.target.checked)}
                      className="accent-white w-4 h-4 rounded"
                    />
                    <span>
                      {isEs
                        ? 'Modo Dúplex (Inicio en página impar)'
                        : 'Duplex mode (Start on odd page)'}
                    </span>
                  </label>
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <div>
                      <label className="text-[9px] text-zinc-400 uppercase tracking-wider block mb-1">
                        {isEs ? 'Orientación:' : 'Orientation:'}
                      </label>
                      <select
                        value={orientation}
                        onChange={(e) => setOrientation(e.target.value as PageOrientation)}
                        className="w-full p-1.5 bg-zinc-900 border border-white/10 rounded-lg text-[10px] font-bold text-white outline-none cursor-pointer"
                      >
                        <option value="original">{isEs ? 'Original' : 'Original'}</option>
                        <option value="portrait">{isEs ? 'Vertical' : 'Portrait'}</option>
                        <option value="landscape">{isEs ? 'Horizontal' : 'Landscape'}</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[9px] text-zinc-400 uppercase tracking-wider block mb-1">
                        {isEs ? 'Papel:' : 'Paper Size:'}
                      </label>
                      <select
                        value={pageSize}
                        onChange={(e) => setPageSize(e.target.value as PageSizeOption)}
                        className="w-full p-1.5 bg-zinc-900 border border-white/10 rounded-lg text-[10px] font-bold text-white outline-none cursor-pointer"
                      >
                        <option value="original">{isEs ? 'Original' : 'Original'}</option>
                        <option value="a4">A4</option>
                        <option value="letter">Carta</option>
                      </select>
                    </div>
                  </div>
                </div>
              </div>

              {/* COLUMNA 3: METADATOS DEL DOCUMENTO RESULTANTE */}
              <div className="bg-zinc-950/70 p-4 rounded-2xl border border-white/10 space-y-3 flex flex-col justify-between">
                <div>
                  <label className="text-[11px] text-zinc-400 uppercase tracking-wider block font-bold mb-2">
                    {isEs ? '3. Metadatos del PDF Resultante' : '3. Output PDF Metadata'}
                  </label>
                  <div className="space-y-2.5">
                    <div>
                      <label className="text-[10px] text-zinc-400 block mb-1">
                        {isEs ? 'Título del Documento:' : 'Document Title:'}
                      </label>
                      <input
                        type="text"
                        placeholder={
                          isEs ? 'Ej: Documento_Unificado_2026' : 'Ex: Unified_Document_2026'
                        }
                        value={docTitle}
                        onChange={(e) => setDocTitle(e.target.value)}
                        className="w-full bg-zinc-900 border border-white/10 rounded-lg py-1.5 px-2.5 text-[11px] text-white outline-none focus:border-white/30 font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-zinc-400 block mb-1">
                        {isEs ? 'Autor / Organización:' : 'Author / Organization:'}
                      </label>
                      <input
                        type="text"
                        placeholder={isEs ? 'Ej: Mi Empresa S.A.' : 'Ex: Company Inc.'}
                        value={docAuthor}
                        onChange={(e) => setDocAuthor(e.target.value)}
                        className="w-full bg-zinc-900 border border-white/10 rounded-lg py-1.5 px-2.5 text-[11px] text-white outline-none focus:border-white/30 font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-zinc-400 block mb-1">
                        {isEs ? 'Asunto / Descripción:' : 'Subject / Description:'}
                      </label>
                      <input
                        type="text"
                        placeholder={
                          isEs
                            ? 'Ej: Fusión de expedientes corporativos'
                            : 'Ex: Merged corporate records'
                        }
                        value={docSubject}
                        onChange={(e) => setDocSubject(e.target.value)}
                        className="w-full bg-zinc-900 border border-white/10 rounded-lg py-1.5 px-2.5 text-[11px] text-white outline-none focus:border-white/30 font-mono"
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t border-white/5 text-[10px] text-zinc-500 font-mono flex items-center justify-between">
                  <span>{isEs ? 'Fusión ISO 32000-1 nativa' : 'Native ISO 32000-1'}</span>
                  <span className="text-zinc-400 font-bold">
                    ~{totalMergedPages} {isEs ? 'páginas estimadas' : 'estimated pages'}
                  </span>
                </div>
              </div>
            </div>

            {/* BOTÓN PRINCIPAL DE ACCIÓN CON BARRA DE PROGRESO */}
            <div className="pt-4 border-t border-zinc-800 font-sans">
              {isProcessing && (
                <div className="mb-3 space-y-1.5 font-mono">
                  <div className="flex justify-between text-[10px] font-bold text-zinc-300">
                    <span className="truncate max-w-[200px]">{progressMsg}</span>
                    <span>{progressPercent}%</span>
                  </div>
                  <div className="w-full h-2.5 bg-zinc-900 rounded-full overflow-hidden border border-white/10">
                    <div
                      style={{ width: `${progressPercent}%` }}
                      className="h-full bg-white transition-all duration-300"
                    />
                  </div>
                </div>
              )}

              <button
                onClick={executeMerge}
                disabled={isProcessing || files.length < 2}
                className="w-full flex items-center justify-center gap-3 bg-white text-black hover:bg-zinc-200 py-4 sm:py-4.5 rounded-2xl font-sans font-extrabold text-base sm:text-lg transition-all shadow-xl hover:scale-[1.005] active:scale-[0.99] disabled:opacity-50 cursor-pointer"
              >
                {isProcessing ? (
                  <Loader2 className="w-5 h-5 animate-spin text-black" />
                ) : (
                  <Sparkles className="w-5 h-5 text-black" />
                )}
                <span>
                  {isProcessing
                    ? progressMsg
                    : files.length < 2
                      ? isEs
                        ? 'Selecciona al menos 2 archivos PDF para unir'
                        : 'Select at least 2 PDF files to merge'
                      : isEs
                        ? `Unir ${files.length} Archivos PDF (${totalMergedPages} Páginas) →`
                        : `Merge ${files.length} PDF Files (${totalMergedPages} Pages) →`}
                </span>
              </button>
            </div>
          </div>
        </motion.div>
      )}
      {/* MODAL DE INSPECCIÓN Y ORGANIZACIÓN DE PÁGINAS */}
      <AnimatePresence>
        {inspectingFileId &&
          (() => {
            const activeItem = files.find((f) => f.id === inspectingFileId);
            if (!activeItem) return null;

            const details = activeItem.pagesDetail || [];
            const includedCount = details.filter((p) => p.included).length;

            return (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md font-mono"
                onClick={() => setInspectingFileId(null)}
              >
                <motion.div
                  initial={{ scale: 0.95, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.95, opacity: 0 }}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-4xl max-h-[85vh] bg-gradient-to-b from-[#18181f] via-[#111116] to-[#0a0a0d] border border-zinc-700/80 rounded-3xl p-6 shadow-2xl flex flex-col justify-between overflow-hidden relative"
                >
                  <div className="absolute top-0 inset-x-0 h-[1px] bg-gradient-to-r from-transparent via-white/25 to-transparent pointer-events-none" />
                  {/* MODAL HEADER */}
                  <div className="flex items-center justify-between pb-4 border-b border-zinc-800">
                    <div className="flex items-center gap-3">
                      <div className="bg-zinc-800 p-2.5 rounded-xl border border-zinc-700 text-white shadow-sm">
                        <Eye className="w-5 h-5 text-white" />
                      </div>
                      <div>
                        <h3 className="text-base font-extrabold text-white truncate max-w-md font-sans">
                          {activeItem.file.name}
                        </h3>
                        <p className="text-xs text-zinc-400 font-mono">
                          {isEs
                            ? `Organizando páginas (${includedCount} de ${activeItem.pageCount} incluidas)`
                            : `Organizing pages (${includedCount} of ${activeItem.pageCount} included)`}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => toggleAllPages(activeItem.id, true)}
                        className="px-3 py-1.5 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 text-xs rounded-xl border border-zinc-700 transition-colors cursor-pointer font-bold"
                      >
                        {isEs ? 'Incluir todas' : 'Include all'}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleAllPages(activeItem.id, false)}
                        className="px-3 py-1.5 bg-zinc-900 hover:bg-zinc-800 text-zinc-400 text-xs rounded-xl border border-zinc-700 transition-colors cursor-pointer font-bold"
                      >
                        {isEs ? 'Excluir todas' : 'Exclude all'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setInspectingFileId(null)}
                        className="p-2 bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white rounded-xl border border-zinc-700 transition-colors cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* MODAL BODY: PAGE THUMBNAILS GRID */}
                  <div className="flex-1 overflow-y-auto py-6 my-2 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 pr-1 custom-scrollbar">
                    {isLoadingInspectorPages ? (
                      <div className="col-span-full py-16 flex flex-col items-center justify-center gap-3 text-zinc-400">
                        <Loader2 className="w-8 h-8 animate-spin text-white" />
                        <span className="text-xs font-bold">
                          {isEs
                            ? 'Generando vista previa de páginas...'
                            : 'Generating page preview...'}
                        </span>
                      </div>
                    ) : (
                      details.map((page) => (
                        <div
                          key={page.pageIndex}
                          className={`relative bg-[#121217] border ${page.included ? 'border-zinc-600' : 'border-zinc-800 opacity-40'} rounded-2xl p-3 flex flex-col justify-between transition-all shadow-inner`}
                        >
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-[10px] font-bold text-zinc-300 bg-zinc-800 border border-zinc-700 px-2 py-0.5 rounded-md">
                              #{page.pageIndex + 1}
                            </span>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => rotatePageClockwise(activeItem.id, page.pageIndex)}
                                className="p-1 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 rounded-md border border-zinc-700 transition-colors cursor-pointer"
                                title={isEs ? 'Rotar 90°' : 'Rotate 90°'}
                              >
                                <RotateCw className="w-3 h-3 text-white" />
                              </button>
                              <button
                                type="button"
                                onClick={() => togglePageIncluded(activeItem.id, page.pageIndex)}
                                className={`p-1 ${page.included ? 'bg-white text-black border-white shadow-sm' : 'bg-zinc-900 text-zinc-600 border-zinc-800'} rounded-md border transition-colors cursor-pointer`}
                                title={
                                  page.included
                                    ? isEs
                                      ? 'Excluir página'
                                      : 'Exclude page'
                                    : isEs
                                      ? 'Incluir página'
                                      : 'Include page'
                                }
                              >
                                {page.included ? (
                                  <CheckSquare className="w-3 h-3 text-black" />
                                ) : (
                                  <Square className="w-3 h-3" />
                                )}
                              </button>
                            </div>
                          </div>

                          <div className="w-full aspect-[3/4] bg-zinc-900 rounded-xl overflow-hidden flex items-center justify-center border border-white/5 mb-2 relative">
                            {page.thumbnailUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={page.thumbnailUrl}
                                alt={`Página ${page.pageIndex + 1}`}
                                style={{ transform: `rotate(${page.rotation}deg)` }}
                                className="w-full h-full object-contain p-1 transition-transform duration-300"
                              />
                            ) : (
                              <span className="text-[10px] text-zinc-500 font-bold">
                                {page.pageIndex + 1}
                              </span>
                            )}

                            {page.rotation > 0 && (
                              <span className="absolute bottom-1 right-1 bg-black/80 text-white text-[9px] px-1.5 py-0.5 rounded font-mono font-bold">
                                {page.rotation}°
                              </span>
                            )}
                          </div>

                          <div className="flex items-center justify-between text-[10px]">
                            <span
                              className={
                                page.included
                                  ? 'text-emerald-400 font-bold'
                                  : 'text-red-400 line-through'
                              }
                            >
                              {page.included
                                ? isEs
                                  ? 'Incluida'
                                  : 'Included'
                                : isEs
                                  ? 'Excluida'
                                  : 'Excluded'}
                            </span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  {/* MODAL FOOTER */}
                  <div className="pt-4 border-t border-white/10 flex items-center justify-between">
                    <span className="text-xs text-zinc-400">
                      {isEs
                        ? `${includedCount} páginas seleccionadas para la fusión`
                        : `${includedCount} pages selected for merging`}
                    </span>
                    <button
                      type="button"
                      onClick={() => setInspectingFileId(null)}
                      className="bg-white text-black hover:bg-zinc-200 px-6 py-2.5 rounded-xl text-xs font-bold font-sans transition-all cursor-pointer"
                    >
                      {isEs ? 'Aplicar y Cerrar' : 'Apply & Close'}
                    </button>
                  </div>
                </motion.div>
              </motion.div>
            );
          })()}
      </AnimatePresence>
    </div>
  );
}
