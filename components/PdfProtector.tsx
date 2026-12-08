'use client';

import Link from 'next/link';
import { ToolPageHeading } from '@/components/ToolSeoHelpers';
import { useState, useRef, useEffect, useCallback } from 'react';
import {
  ArrowLeft,
  ShieldCheck,
  Lock,
  Loader2,
  FileText,
  X,
  Eye,
  EyeOff,
  Settings,
  Shield,
  KeyRound,
  SlidersHorizontal,
  Package,
  Sparkles,
  Trash2,
  Plus,
  Maximize2,
} from 'lucide-react';
import { toast } from 'sonner';
import { useLanguage } from '../context/LanguageContext';
import { useFileStore } from '../store/useFileStore';
import { useUIStore } from '../store/useUIStore';
import { motion, AnimatePresence } from 'framer-motion';
import FoliarSuccessView from './FoliarSuccessView';
import OptimizarFileGrid from './OptimizarFileGrid';

import type { ProtectProgress, ProtectResult, ProtectError } from '../workers/pdf-protect.worker';

export default function PdfProtector() {
  const { lang } = useLanguage();
  const isEs = lang === 'es';
  const fileInputRef = useRef<HTMLInputElement>(null);
  const topHeaderRef = useRef<HTMLDivElement>(null);
  const successContainerRef = useRef<HTMLDivElement>(null);
  const workerRef = useRef<Worker | null>(null);
  const { globalFile, setGlobalFile } = useFileStore();
  const setHeaderHidden = useUIStore((s) => s.setHeaderHidden);

  // === SISTEMA DE 3 CAJAS AISLADAS (ESTÁNDAR CONVERTIR) ===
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

  // === PREVISUALIZACIÓN / MINIATURAS ===
  const [previewPageNum, setPreviewPageNum] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [thumbnails, setThumbnails] = useState<{ pageNum: number; dataUrl: string }[]>([]);
  const [isLoadingThumbnails, setIsLoadingThumbnails] = useState<boolean>(false);
  const [zoomModalImage, setZoomModalImage] = useState<string | null>(null);
  const [showPreviewModal, setShowPreviewModal] = useState<boolean>(false);
  const controlPanelRef = useRef<HTMLDivElement>(null);

  // === CONTRASEÑAS ===
  const [userPassword, setUserPassword] = useState('');
  const [confirmUserPassword, setConfirmUserPassword] = useState('');
  const [showUserPassword, setShowUserPassword] = useState(false);

  const [ownerPassword, setOwnerPassword] = useState('');
  const [confirmOwnerPassword, setConfirmOwnerPassword] = useState('');
  const [showOwnerPassword, setShowOwnerPassword] = useState(false);

  // === PERMISOS GRANULARES ===
  const [allowPrinting, setAllowPrinting] = useState(true);
  const [allowHighQualityPrint, setAllowHighQualityPrint] = useState(true);
  const [allowCopying, setAllowCopying] = useState(true);
  const [allowExtraction, setAllowExtraction] = useState(true);
  const [allowModifying, setAllowModifying] = useState(true);
  const [allowAnnotating, setAllowAnnotating] = useState(true);
  const [allowFillingForms, setAllowFillingForms] = useState(true);
  const [allowAssembly, setAllowAssembly] = useState(true);

  // Preset rápido: "Máxima protección"
  const applyMaxProtection = () => {
    setAllowPrinting(false);
    setAllowHighQualityPrint(false);
    setAllowCopying(false);
    setAllowExtraction(false);
    setAllowModifying(false);
    setAllowAnnotating(false);
    setAllowFillingForms(false);
    setAllowAssembly(false);
  };

  // Preset rápido: "Solo lectura"
  const applyReadOnly = () => {
    setAllowPrinting(true);
    setAllowHighQualityPrint(true);
    setAllowCopying(false);
    setAllowExtraction(false);
    setAllowModifying(false);
    setAllowAnnotating(false);
    setAllowFillingForms(false);
    setAllowAssembly(false);
    toast.info(
      isEs ? 'Perfil aplicado: Solo Lectura + Impresión' : 'Profile applied: Read Only + Print',
    );
  };

  const generateStrongPassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*';
    let pwd = '';
    for (let i = 0; i < 14; i++) {
      pwd += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setUserPassword(pwd);
    setConfirmUserPassword(pwd);
    setShowUserPassword(true);
    navigator.clipboard.writeText(pwd);
    toast.success(
      isEs
        ? '¡Contraseña generada y copiada al portapapeles!'
        : 'Password generated and copied to clipboard!',
    );
  };

  // === OPCIONES ===
  const [enableRasterize, setEnableRasterize] = useState(false);
  const [customSuffix, setCustomSuffix] = useState('_Protegido');

  // === ESTADO DE PROCESAMIENTO ===
  const [isProcessing, setIsProcessing] = useState(false);
  const [progressMsg, setProgressMsg] = useState('');
  const [progressPercent, setProgressPercent] = useState(0);
  const [currentFileIndex, setCurrentFileIndex] = useState(0);
  const [totalFilesCount, setTotalFilesCount] = useState(0);

  // === RESULTADOS ===
  const [, setResults] = useState<ProtectResult[]>([]);

  // Estado de éxito para pantalla de descarga
  const [completedResult, setCompletedResult] = useState<{
    downloadUrl: string;
    filename: string;
    fileSize: string;
    rawBlob?: Blob;
    originalSize: number;
    protectedSize: number;
    pageCount: number;
    restrictions: string[];
  } | null>(null);

  // === EFECTOS ===
  // Ocultar barra superior global y posicionar la vista en el tope de la página
  useEffect(() => {
    if (completedResult) {
      setHeaderHidden(true);

      // Posicionar en el tope absoluto (y = 0) para mantener el margen y vista completa del título
      window.scrollTo(0, 0);
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;

      const raf = requestAnimationFrame(() => {
        window.scrollTo(0, 0);
        document.documentElement.scrollTop = 0;
      });

      const timer = setTimeout(() => {
        window.scrollTo({ top: 0, behavior: 'instant' });
      }, 50);

      return () => {
        cancelAnimationFrame(raf);
        clearTimeout(timer);
      };
    } else {
      setHeaderHidden(false);
    }
  }, [completedResult, setHeaderHidden]);

  // Restaurar barra superior al desmontar
  useEffect(() => {
    return () => {
      setHeaderHidden(false);
    };
  }, [setHeaderHidden]);

  useEffect(() => {
    if (globalFile) {
      queueMicrotask(() => {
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
      });
    }
  }, [globalFile]);

  useEffect(() => {
    return () => {
      workerRef.current?.terminate();
    };
  }, []);

  // === GENERACIÓN DE MINIATURAS ===
  const loadFileThumbnails = useCallback(async (pdfFile: File) => {
    setIsLoadingThumbnails(true);
    setThumbnails([]);
    try {
      const pdfjsLib = await import('pdfjs-dist');
      pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;
      const arrayBuffer = await pdfFile.arrayBuffer();
      const pdfDoc = await pdfjsLib.getDocument({
        data: arrayBuffer.slice(0),
        cMapUrl: `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/cmaps/`,
        cMapPacked: true,
      }).promise;

      const total = pdfDoc.numPages;
      setTotalPages(total);

      const generated: { pageNum: number; dataUrl: string }[] = [];
      const maxThumbnails = Math.min(total, 60);

      for (let pn = 1; pn <= maxThumbnails; pn++) {
        const page = await pdfDoc.getPage(pn);
        const viewport = page.getViewport({ scale: 0.5 });
        const canvas = document.createElement('canvas');
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          await page.render({ canvasContext: ctx, viewport } as unknown as Parameters<
            typeof page.render
          >[0]).promise;
          generated.push({ pageNum: pn, dataUrl: canvas.toDataURL('image/jpeg', 0.85) });
        }
      }
      setThumbnails(generated);
    } catch {
      setThumbnails([]);
    } finally {
      setIsLoadingThumbnails(false);
    }
  }, []);

  useEffect(() => {
    if (activeFile) {
      queueMicrotask(() => {
        setPreviewPageNum(1);
        loadFileThumbnails(activeFile);
      });
    } else {
      queueMicrotask(() => {
        setThumbnails([]);
        setTotalPages(1);
      });
    }
  }, [activeFile, loadFileThumbnails]);

  // === SISTEMA DE CARGA Y SLOTS ===
  const loadSingleFileIntoSlot = (slotIdx: number, newFile: File) => {
    setSlots((prev) => {
      const next = [...prev];
      next[slotIdx] = { ...next[slotIdx], file: newFile };
      return next;
    });
    setActiveSlotIndex(slotIdx);
  };

  const handleSlotFileChange = (index: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const uploadedFiles = e.target.files;
    if (!uploadedFiles || uploadedFiles.length === 0) return;
    const selected = uploadedFiles[0];
    e.target.value = '';
    loadSingleFileIntoSlot(index, selected);
  };

  const handleRemoveSlot = (index: number, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setSlots((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], file: null };
      return next;
    });
    const remaining = slots
      .map((s, idx) => ({ s, idx }))
      .filter((item) => item.idx !== index && item.s.file !== null);
    if (remaining.length > 0) {
      setActiveSlotIndex(remaining[0].idx);
    } else {
      setActiveSlotIndex(0);
      setGlobalFile(null);
    }
  };

  const handleRemoveAllFiles = () => {
    setSlots([
      { id: 'slot-1', file: null },
      { id: 'slot-2', file: null },
      { id: 'slot-3', file: null },
    ]);
    setActiveSlotIndex(0);
    setCompletedResult(null);
    setResults([]);
    setGlobalFile(null);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const newFiles = Array.from(e.target.files).filter((f) => f.type === 'application/pdf');
      if (newFiles.length === 0) {
        toast.error(isEs ? 'Selecciona archivos PDF válidos' : 'Select valid PDF files');
        e.target.value = '';
        return;
      }
      setSlots((prev) => {
        const next = [...prev];
        let addedIdx = 0;
        for (let i = 0; i < next.length && addedIdx < newFiles.length; i++) {
          if (!next[i].file) {
            next[i] = { ...next[i], file: newFiles[addedIdx++] };
          }
        }
        return next;
      });
      setResults([]);
      setCompletedResult(null);
      toast.success(
        isEs ? `${newFiles.length} PDF(s) añadido(s)` : `${newFiles.length} PDF(s) added`,
      );
    }
    e.target.value = '';
  };

  // === MEDIDOR DE FUERZA DE CONTRASEÑA ===
  const passwordStrength = (pwd: string): { score: number; label: string; color: string } => {
    if (!pwd) return { score: 0, label: '', color: 'bg-zinc-700' };
    let score = 0;
    if (pwd.length >= 8) score++;
    if (pwd.length >= 12) score++;
    if (/[A-Z]/.test(pwd)) score++;
    if (/[a-z]/.test(pwd)) score++;
    if (/[0-9]/.test(pwd)) score++;
    if (/[^A-Za-z0-9]/.test(pwd)) score++;

    if (score <= 2) return { score: 1, label: isEs ? 'Débil' : 'Weak', color: 'bg-red-500' };
    if (score <= 3) return { score: 2, label: isEs ? 'Regular' : 'Fair', color: 'bg-amber-500' };
    if (score <= 4) return { score: 3, label: isEs ? 'Buena' : 'Good', color: 'bg-emerald-500' };
    return { score: 4, label: isEs ? 'Fuerte' : 'Strong', color: 'bg-emerald-400' };
  };

  const hasAnyRestriction =
    !allowPrinting ||
    !allowHighQualityPrint ||
    !allowCopying ||
    !allowExtraction ||
    !allowModifying ||
    !allowAnnotating ||
    !allowFillingForms ||
    !allowAssembly;

  // === EJECUTAR PROTECCIÓN (WEB WORKER) ===
  const executeProtect = async () => {
    if (files.length === 0) {
      toast.error(isEs ? 'Selecciona al menos un archivo PDF' : 'Select at least one PDF file');
      return;
    }

    if (userPassword && userPassword !== confirmUserPassword) {
      toast.error(
        isEs ? 'Las contraseñas de apertura no coinciden' : 'User passwords do not match',
      );
      return;
    }

    if (ownerPassword && ownerPassword !== confirmOwnerPassword) {
      toast.error(
        isEs ? 'Las contraseñas de propietario no coinciden' : 'Owner passwords do not match',
      );
      return;
    }

    if (!userPassword && !ownerPassword && !hasAnyRestriction && !enableRasterize) {
      toast.warning(
        isEs
          ? 'Debes establecer al menos una contraseña o restricción'
          : 'Set at least one password or restriction',
      );
      return;
    }

    if (workerRef.current) {
      workerRef.current.terminate();
    }

    setIsProcessing(true);
    setProgressPercent(0);
    setResults([]);
    setTotalFilesCount(files.length);
    setCurrentFileIndex(0);

    try {
      const fileBuffers: ArrayBuffer[] = [];
      const fileNames: string[] = [];

      for (const f of files) {
        const buffer = await f.arrayBuffer();
        fileBuffers.push(buffer);
        fileNames.push(f.name);
      }

      const workerUrl = new URL('../workers/pdf-protect.worker.ts', import.meta.url);
      const worker = new Worker(workerUrl, { type: 'module' });
      workerRef.current = worker;

      const newResults: ProtectResult[] = [];

      worker.onmessage = (event: MessageEvent) => {
        const msg = event.data;

        if (msg.type === 'progress') {
          const p = msg as ProtectProgress;
          setProgressPercent(p.percent);
          setProgressMsg(p.message);
          if (p.currentFile) setCurrentFileIndex(p.currentFile);
          if (p.totalFiles) setTotalFilesCount(p.totalFiles);
        } else if (msg.type === 'result') {
          const r = msg as ProtectResult;
          const blob = new Blob([r.protectedBytes], { type: 'application/pdf' });
          const url = URL.createObjectURL(blob);
          (r as unknown as Record<string, unknown>).downloadUrl = url;
          newResults.push(r);
          setResults([...newResults]);

          // Mostrar pantalla de éxito
          const originalName = r.fileName.replace(/\.[^/.]+$/, '');
          const suffix = customSuffix || '_Protegido';
          setCompletedResult({
            downloadUrl: url,
            filename: `${originalName}${suffix}.pdf`,
            fileSize: formatFileSize(blob.size),
            rawBlob: blob,
            originalSize: files.find((f) => f.name === r.fileName)?.size || 0,
            protectedSize: blob.size,
            pageCount: r.pageCount,
            restrictions: r.restrictions,
          });

          toast.success(
            isEs
              ? `${r.fileName}: ¡Protegido con AES-256! ${r.restrictions.length} restricciones aplicadas.`
              : `${r.fileName}: Protected with AES-256! ${r.restrictions.length} restrictions applied.`,
          );
        } else if (msg.type === 'error') {
          const e = msg as ProtectError;
          toast.error(e.message);
        }
      };

      worker.onerror = (error) => {
        console.error('Worker error:', error);
        toast.error(isEs ? 'Error en el motor de cifrado' : 'Encryption engine error');
        setIsProcessing(false);
      };

      worker.postMessage({
        fileBuffers,
        fileNames,
        options: {
          userPassword,
          ownerPassword,
          allowPrinting,
          allowHighQualityPrint,
          allowModifying,
          allowCopying,
          allowExtraction,
          allowAnnotating,
          allowFillingForms,
          allowAssembly,
          enableRasterize,
          customSuffix,
        },
      });

      const checkCompletion = setInterval(() => {
        if (progressPercent >= 100 || newResults.length >= files.length) {
          clearInterval(checkCompletion);
          setIsProcessing(false);
          worker.terminate();
          workerRef.current = null;

          if (newResults.length > 1) {
            toast.success(
              isEs
                ? `¡${newResults.length} PDFs protegidos con éxito!`
                : `${newResults.length} PDFs protected successfully!`,
            );
          }
        }
      }, 300);
    } catch (error) {
      console.error('Protect error:', error);
      toast.error(isEs ? 'Error al iniciar la protección' : 'Error starting protection');
      setIsProcessing(false);
    }
  };

  const formatFileSize = (bytes: number) => {
    if (!bytes || bytes === 0) return '0 KB';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const userPwdStrength = passwordStrength(userPassword);

  return (
    <div className="w-full max-w-7xl mx-auto">
      <input
        type="file"
        accept=".pdf"
        multiple
        className="hidden"
        onChange={handleFileChange}
        ref={fileInputRef}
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
            href="/optimizar"
            className="flex items-center gap-2 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 hover:text-white px-3.5 py-2 rounded-xl text-xs font-mono transition-all border border-zinc-700"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-white" />
            <span>{isEs ? 'Volver' : 'Back'}</span>
          </Link>

          <div className="hidden sm:block h-5 w-px bg-zinc-700" />

          <div>
            <span className="text-[10px] text-zinc-400 font-mono uppercase tracking-wider block">
              004 / PROTECCIÓN Y CIFRADO DE ARCHIVOS PDF
            </span>
            <ToolPageHeading className="text-lg sm:text-xl md:text-2xl font-extrabold text-white tracking-tight flex items-center gap-2.5 font-sans uppercase">
              <Lock className="w-6 h-6 text-white flex-shrink-0" />
              <span>
                {isEs
                  ? 'PROTEGER Y CIFRAR DOCUMENTOS PDF CON CONTRASEÑA'
                  : 'PROTECT AND ENCRYPT PDF DOCUMENTS WITH PASSWORD'}
              </span>
            </ToolPageHeading>
          </div>
        </div>

        {completedResult && (
          <div className="flex items-center gap-2.5 bg-zinc-900 border border-zinc-700 px-4 py-2 rounded-xl text-xs font-mono text-white">
            <Lock className="w-4 h-4 text-zinc-300" />
            <span className="font-bold truncate max-w-[200px] sm:max-w-[300px]">
              {completedResult.filename}
            </span>
            <button
              onClick={() => {
                setCompletedResult(null);
                setResults([]);
                handleRemoveAllFiles();
              }}
              className="p-1 hover:bg-red-500/20 text-zinc-400 hover:text-red-400 rounded transition-all cursor-pointer"
              title={isEs ? 'Quitar archivo' : 'Remove file'}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {files.length > 0 && !completedResult && (
          <div className="flex items-center gap-2">
            <div className="bg-zinc-900 border border-zinc-700 px-3 py-2 rounded-xl text-xs text-white font-mono">
              <Package className="w-3.5 h-3.5 inline mr-1.5 text-zinc-300" />
              <span className="font-bold">{files.length}</span> {isEs ? 'archivo(s)' : 'file(s)'}
            </div>
            <button
              onClick={handleRemoveAllFiles}
              disabled={isProcessing}
              className="p-2 bg-zinc-900 hover:bg-red-500/20 text-zinc-400 hover:text-red-400 border border-zinc-700 rounded-xl transition-all cursor-pointer"
              title={isEs ? 'Quitar todos' : 'Remove all'}
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {files.length === 0 ? (
        /* DROPZONE SIN ARCHIVOS */
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          onClick={() => fileInputRef.current?.click()}
          className="w-full bg-gradient-to-b from-[#18181f] via-[#111116] to-[#0a0a0d] border border-zinc-600 hover:border-white rounded-3xl p-12 lg:p-16 flex flex-col items-center justify-center text-center shadow-2xl relative overflow-hidden group cursor-pointer transition-all duration-300 min-h-[500px]"
        >
          <div className="absolute top-0 inset-x-0 h-[1px] bg-gradient-to-r from-transparent via-white/25 to-transparent pointer-events-none" />
          <div className="bg-zinc-900 p-6 rounded-2xl border border-zinc-700 group-hover:border-white group-hover:scale-105 transition-all text-white mb-6 shadow-md">
            <Lock className="w-12 h-12 text-white" />
          </div>

          <div className="inline-flex items-center gap-2 px-3 py-1 bg-zinc-800 border border-zinc-600 rounded-full text-zinc-300 text-xs font-mono mb-4">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>
              {isEs
                ? 'Cifrado Militar AES-256 • 100% Local'
                : 'Military-Grade AES-256 Encryption • 100% Local'}
            </span>
          </div>

          <h2 className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-white tracking-tight mb-3 font-sans max-w-3xl leading-tight uppercase">
            {isEs
              ? 'PROTEGE Y CIFRA TUS DOCUMENTOS PDF CON CONTRASEÑA'
              : 'PROTECT AND ENCRYPT YOUR PDF DOCUMENTS WITH PASSWORD'}
          </h2>
          <p className="text-zinc-400 text-xs sm:text-sm font-mono mb-8 max-w-xl leading-relaxed">
            {isEs
              ? 'Añade contraseñas de apertura (User) y gestión (Owner) con restricción granular de impresión, copia y edición sin enviar tus claves ni archivos a servidores externos.'
              : 'Add opening (User) and permissions (Owner) passwords with granular printing, copying, and editing restrictions without sending keys or files to servers.'}
          </p>

          <button
            type="button"
            className="bg-white text-black hover:bg-zinc-100 font-bold px-8 py-3.5 rounded-full font-sans text-xs sm:text-sm transition-all shadow-[0_0_20px_rgba(255,255,255,0.2)] flex items-center gap-2 cursor-pointer hover:scale-105"
          >
            <Plus className="w-4 h-4 text-black" />
            {isEs ? 'Seleccionar Archivos PDF para Proteger' : 'Select PDF Files to Protect'}
          </button>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-10 w-full max-w-2xl font-mono text-left">
            <div className="bg-[#121217] p-3.5 rounded-xl border border-zinc-800">
              <span className="text-emerald-400 font-bold text-xs block mb-1">
                {isEs ? '✓ Cifrado AES-256' : '✓ AES-256 Encryption'}
              </span>
              <span className="text-zinc-400 text-[11px] leading-tight">
                {isEs
                  ? 'Algoritmo estándar bancario e industrial para máxima confidencialidad.'
                  : 'Banking and defense standard algorithm for maximum confidentiality.'}
              </span>
            </div>
            <div className="bg-[#121217] p-3.5 rounded-xl border border-zinc-800">
              <span className="text-emerald-400 font-bold text-xs block mb-1">
                {isEs ? '✓ Permisos Granulares' : '✓ Granular Permissions'}
              </span>
              <span className="text-zinc-400 text-[11px] leading-tight">
                {isEs
                  ? 'Control independiente de impresión, copia de texto y edición.'
                  : 'Independent control over printing, text copying, and editing.'}
              </span>
            </div>
            <div className="bg-[#121217] p-3.5 rounded-xl border border-zinc-800">
              <span className="text-emerald-400 font-bold text-xs block mb-1">
                {isEs ? '✓ Privacidad Estricta' : '✓ Strict Privacy'}
              </span>
              <span className="text-zinc-400 text-[11px] leading-tight">
                {isEs
                  ? 'Procesamiento en memoria RAM local sin enviar datos a servidores.'
                  : 'Local RAM processing without sending data to servers.'}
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
            totalPages={completedResult.pageCount || 1}
            modeText={
              isEs
                ? 'Motor Criptográfico AES-256 de Protección'
                : 'AES-256 Cryptographic Protection Engine'
            }
            toolName={isEs ? 'Proteger PDF' : 'Protect PDF'}
            badgeText={isEs ? 'Cifrado AES-256 Activo' : 'AES-256 Encrypted'}
            successTitle={
              isEs ? '¡Documento Protegido con Éxito!' : 'Document Protected Successfully!'
            }
            downloadButtonText={isEs ? 'Descargar PDF Protegido' : 'Download Protected PDF'}
            shareSubject={isEs ? 'documento protegido' : 'protected document'}
            fallbackUrl="https://pdf-black.com/optimizar/proteger"
            metricBadge={
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 rounded-md font-bold font-mono text-xs">
                  {isEs
                    ? `Cifrado AES-256 • ${completedResult.restrictions.length} restricciones`
                    : `AES-256 • ${completedResult.restrictions.length} restrictions`}
                </span>
                <span className="px-2.5 py-0.5 bg-blue-500/10 border border-blue-500/30 text-blue-300 rounded-md font-bold font-mono text-xs">
                  {completedResult.pageCount} {isEs ? 'páginas' : 'pages'}
                </span>
                <span className="px-2.5 py-0.5 bg-zinc-800 border border-zinc-700 text-zinc-300 rounded-md font-mono text-xs">
                  {formatFileSize(completedResult.protectedSize)}
                </span>
              </div>
            }
            onReset={() => {
              setCompletedResult(null);
              setResults([]);
              handleRemoveAllFiles();
            }}
          />
        </div>
      ) : (
        <div className="w-full flex flex-col gap-6 font-sans mb-6">
          {/* Inputs ocultos por slot */}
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

          {/* SECCIÓN 001: GRID DE DOCUMENTOS MODELO ORGANIZAR */}
          <OptimizarFileGrid
            slots={slots}
            activeSlotIndex={activeSlotIndex}
            onSelectSlot={(idx) => setActiveSlotIndex(idx)}
            onRemoveSlot={handleRemoveSlot}
            onAddMoreClick={(nextEmptyIdx) => getSlotInputRef(nextEmptyIdx).current?.click()}
            onDropFiles={(droppedFiles) => {
              const pdfs = droppedFiles.slice(0, 3);
              if (pdfs.length === 0) return;
              if (pdfs.length === 1) {
                const emptyIdx = slots.findIndex((s) => s.file === null);
                loadSingleFileIntoSlot(emptyIdx !== -1 ? emptyIdx : activeSlotIndex, pdfs[0]);
              } else {
                setSlots((prev) => {
                  const next = [...prev];
                  pdfs.forEach((f, idx) => {
                    if (idx < 3) next[idx] = { ...next[idx], file: f };
                  });
                  return next;
                });
                setActiveSlotIndex(0);
                setResults([]);
                setCompletedResult(null);
                toast.success(
                  isEs ? `${pdfs.length} PDF(s) añadido(s)` : `${pdfs.length} PDF(s) added`,
                );
              }
            }}
            onClearAll={handleRemoveAllFiles}
            onInspectSlot={(idx) => {
              setActiveSlotIndex(idx);
              setShowPreviewModal(true);
            }}
            sectionLabel={isEs ? '001 / ARCHIVOS A PROTEGER' : '001 / FILES TO PROTECT'}
            tipText={
              isEs
                ? 'Configura tus contraseñas y permisos granulares debajo para cifrar los documentos con AES-256'
                : 'Set passwords and granular permissions below to encrypt documents with AES-256'
            }
            isEs={isEs}
            securityBadgeText={isEs ? 'Cifrado AES-256 · 100% Local' : 'AES-256 · 100% Local'}
            renderCardBadge={() => (
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                  userPassword || ownerPassword
                    ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                    : 'bg-zinc-900 border-zinc-700 text-zinc-400'
                }`}
              >
                {userPassword || ownerPassword ? 'AES-256' : isEs ? 'Permisos' : 'Permissions'}
              </span>
            )}
          >
            {activeFile && (
              <div className="bg-[#0e0e13] border border-zinc-800 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3 font-mono text-xs">
                <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                  <Lock className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="font-bold text-white truncate max-w-[200px] sm:max-w-[320px]">
                    {activeFile.name}
                  </span>
                  <span className="text-zinc-500">({formatFileSize(activeFile.size)})</span>
                  <span className="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-700 text-zinc-300 text-[10px] font-bold">
                    {userPassword
                      ? isEs
                        ? 'Clave de apertura activa'
                        : 'Open pwd active'
                      : isEs
                        ? 'Apertura libre'
                        : 'Open free'}
                  </span>
                  {hasAnyRestriction && (
                    <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[10px] font-bold">
                      {isEs ? 'Restricciones activas' : 'Restrictions active'}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setShowPreviewModal(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold bg-white/10 hover:bg-white/20 border border-white/20 text-white transition-colors cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>
                    {isEs ? `Vista previa (${totalPages} págs.)` : `Preview (${totalPages} pgs)`}
                  </span>
                </button>
              </div>
            )}
          </OptimizarFileGrid>

          {/* SECCIÓN 002: PANEL DE CONFIGURACIÓN DE 3 COLUMNAS (MODELO ORGANIZAR) */}
          <div
            ref={controlPanelRef}
            className="w-full bg-gradient-to-b from-[#18181f] via-[#111116] to-[#0a0a0d] border border-zinc-700/80 hover:border-zinc-500 rounded-3xl p-5 sm:p-6 shadow-2xl flex flex-col gap-6 relative overflow-hidden font-sans"
          >
            <div className="absolute top-0 inset-x-0 h-[1px] bg-gradient-to-r from-transparent via-white/25 to-transparent pointer-events-none" />

            {/* Cabecera Sección 002 */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-800 pb-4">
              <div>
                <span className="text-[10px] text-zinc-400 font-mono tracking-wider uppercase font-semibold block mb-1">
                  {isEs ? '002 / CONFIGURACIÓN DE PROTECCIÓN' : '002 / PROTECTION CONFIGURATION'}
                </span>
                <h2 className="text-xl font-bold text-white tracking-tight flex items-center gap-2 font-sans uppercase">
                  <Lock className="w-5 h-5 text-white" />
                  <span>
                    {isEs ? 'PARÁMETROS DE CIFRADO Y PERMISOS' : 'ENCRYPTION AND PERMISSIONS'}
                  </span>
                </h2>
              </div>
              <div className="flex items-center gap-2 font-mono text-[11px] text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-3 py-1.5 rounded-full self-start sm:self-auto">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{isEs ? 'Cifrado 100% en RAM local' : '100% Local RAM Encryption'}</span>
              </div>
            </div>

            {/* 3 COLUMNAS DE CONFIGURACIÓN */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 font-mono">
              {/* COLUMNA 1: CONTRASEÑAS */}
              <div className="bg-zinc-950/70 p-4 rounded-2xl border border-white/10 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-white" />
                    {isEs ? '1. CONTRASEÑAS' : '1. PASSWORDS'}
                  </label>
                  <button
                    type="button"
                    onClick={generateStrongPassword}
                    className="flex items-center gap-1 px-2.5 py-1 bg-white text-black hover:bg-zinc-200 font-bold rounded-lg text-[10px] transition-all cursor-pointer"
                    title={
                      isEs
                        ? 'Generar y copiar contraseña segura aleatoria'
                        : 'Generate and copy random strong password'
                    }
                  >
                    <Sparkles className="w-3 h-3 text-black" />
                    <span>{isEs ? 'Generar' : 'Generate'}</span>
                  </button>
                </div>

                {/* User Password */}
                <div className="space-y-2">
                  <span className="text-[10px] font-bold text-zinc-300 uppercase block">
                    {isEs ? 'Contraseña de Apertura' : 'User Password (Open)'}
                  </span>
                  <div className="relative">
                    <input
                      type={showUserPassword ? 'text' : 'password'}
                      value={userPassword}
                      onChange={(e) => setUserPassword(e.target.value)}
                      placeholder={isEs ? 'Contraseña de apertura' : 'User password'}
                      className="w-full bg-zinc-900 border border-zinc-700 focus:border-white rounded-xl py-2 px-3 text-xs text-white placeholder-zinc-500 focus:outline-none transition-colors pr-9"
                    />
                    <button
                      type="button"
                      onClick={() => setShowUserPassword(!showUserPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white cursor-pointer"
                    >
                      {showUserPassword ? (
                        <EyeOff className="w-3.5 h-3.5" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                  <input
                    type={showUserPassword ? 'text' : 'password'}
                    value={confirmUserPassword}
                    onChange={(e) => setConfirmUserPassword(e.target.value)}
                    placeholder={isEs ? 'Confirmar apertura' : 'Confirm open password'}
                    className="w-full bg-zinc-900 border border-zinc-700 focus:border-white rounded-xl py-2 px-3 text-xs text-white placeholder-zinc-500 focus:outline-none transition-colors"
                  />
                  {userPassword && (
                    <div className="flex items-center gap-2 pt-0.5">
                      <div className="flex-1 bg-zinc-900 rounded-full h-1.5 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${userPwdStrength.color}`}
                          style={{ width: `${(userPwdStrength.score / 4) * 100}%` }}
                        />
                      </div>
                      <span className="text-[10px] font-bold text-zinc-300">
                        {userPwdStrength.label}
                      </span>
                    </div>
                  )}
                </div>

                {/* Owner Password */}
                <div className="space-y-2 pt-2 border-t border-white/10">
                  <span className="text-[10px] font-bold text-zinc-300 uppercase flex items-center gap-1.5">
                    <Shield className="w-3 h-3 text-zinc-400" />
                    {isEs ? 'Contraseña de Propietario' : 'Owner Password'}
                  </span>
                  <div className="relative">
                    <input
                      type={showOwnerPassword ? 'text' : 'password'}
                      value={ownerPassword}
                      onChange={(e) => setOwnerPassword(e.target.value)}
                      placeholder={
                        isEs ? 'Contraseña maestra (opcional)' : 'Owner password (optional)'
                      }
                      className="w-full bg-zinc-900 border border-zinc-700 focus:border-white rounded-xl py-2 px-3 text-xs text-white placeholder-zinc-500 focus:outline-none transition-colors pr-9"
                    />
                    <button
                      type="button"
                      onClick={() => setShowOwnerPassword(!showOwnerPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white cursor-pointer"
                    >
                      {showOwnerPassword ? (
                        <EyeOff className="w-3.5 h-3.5" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                  <input
                    type={showOwnerPassword ? 'text' : 'password'}
                    value={confirmOwnerPassword}
                    onChange={(e) => setConfirmOwnerPassword(e.target.value)}
                    placeholder={isEs ? 'Confirmar maestra' : 'Confirm owner'}
                    className="w-full bg-zinc-900 border border-zinc-700 focus:border-white rounded-xl py-2 px-3 text-xs text-white placeholder-zinc-500 focus:outline-none transition-colors"
                  />
                </div>
              </div>

              {/* COLUMNA 2: POLÍTICAS DE SEGURIDAD */}
              <div className="bg-zinc-950/70 p-4 rounded-2xl border border-white/10 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider flex items-center gap-1.5">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-white" />
                    {isEs ? '2. PERMISOS Y POLÍTICAS' : '2. PERMISSIONS'}
                  </label>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={applyReadOnly}
                      className="text-[9px] font-bold px-2 py-1 rounded-lg bg-zinc-800 text-white border border-zinc-600 hover:bg-zinc-700 transition-all cursor-pointer"
                    >
                      {isEs ? 'Solo lectura' : 'Read-only'}
                    </button>
                    <button
                      type="button"
                      onClick={applyMaxProtection}
                      className="text-[9px] font-bold px-2 py-1 rounded-lg bg-zinc-800 text-white border border-zinc-600 hover:bg-zinc-700 transition-all cursor-pointer"
                    >
                      {isEs ? 'Máx. prot.' : 'Max prot.'}
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  {/* Impresión */}
                  <div className="bg-zinc-900/80 rounded-xl p-2.5 border border-white/5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-white font-sans">
                        {isEs ? 'Permitir impresión' : 'Allow printing'}
                      </span>
                      <div
                        onClick={() => {
                          setAllowPrinting(!allowPrinting);
                          if (!allowPrinting) setAllowHighQualityPrint(false);
                        }}
                        className={`w-9 h-5 rounded-full relative transition-all cursor-pointer shrink-0 ${allowPrinting ? 'bg-white' : 'bg-zinc-700'}`}
                      >
                        <div
                          className={`absolute top-0.5 w-4 h-4 rounded-full bg-black transition-all ${allowPrinting ? 'left-4' : 'left-0.5'}`}
                        />
                      </div>
                    </div>
                    {allowPrinting && (
                      <div className="mt-2 pt-2 border-t border-white/10 flex items-center justify-between">
                        <span className="text-[10px] text-zinc-400">
                          {isEs ? 'Impresión alta calidad' : 'High quality print'}
                        </span>
                        <div
                          onClick={() => setAllowHighQualityPrint(!allowHighQualityPrint)}
                          className={`w-8 h-4 rounded-full relative transition-all cursor-pointer shrink-0 ${allowHighQualityPrint ? 'bg-white' : 'bg-zinc-700'}`}
                        >
                          <div
                            className={`absolute top-0.5 w-3 h-3 rounded-full bg-black transition-all ${allowHighQualityPrint ? 'left-4' : 'left-0.5'}`}
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Copia */}
                  <div className="bg-zinc-900/80 rounded-xl p-2.5 border border-white/5 flex items-center justify-between">
                    <span className="text-[11px] font-bold text-white font-sans">
                      {isEs ? 'Permitir copia de texto' : 'Allow copying text'}
                    </span>
                    <div
                      onClick={() => {
                        setAllowCopying(!allowCopying);
                        setAllowExtraction(!allowCopying);
                      }}
                      className={`w-9 h-5 rounded-full relative transition-all cursor-pointer shrink-0 ${allowCopying ? 'bg-white' : 'bg-zinc-700'}`}
                    >
                      <div
                        className={`absolute top-0.5 w-4 h-4 rounded-full bg-black transition-all ${allowCopying ? 'left-4' : 'left-0.5'}`}
                      />
                    </div>
                  </div>

                  {/* Modificación */}
                  <div className="bg-zinc-900/80 rounded-xl p-2.5 border border-white/5 flex items-center justify-between">
                    <span className="text-[11px] font-bold text-white font-sans">
                      {isEs ? 'Permitir edición de páginas' : 'Allow page edits'}
                    </span>
                    <div
                      onClick={() => {
                        setAllowModifying(!allowModifying);
                        setAllowAssembly(!allowModifying);
                      }}
                      className={`w-9 h-5 rounded-full relative transition-all cursor-pointer shrink-0 ${allowModifying ? 'bg-white' : 'bg-zinc-700'}`}
                    >
                      <div
                        className={`absolute top-0.5 w-4 h-4 rounded-full bg-black transition-all ${allowModifying ? 'left-4' : 'left-0.5'}`}
                      />
                    </div>
                  </div>

                  {/* Formularios */}
                  <div className="bg-zinc-900/80 rounded-xl p-2.5 border border-white/5 flex items-center justify-between">
                    <span className="text-[11px] font-bold text-white font-sans">
                      {isEs ? 'Llenado de formularios' : 'Allow form filling'}
                    </span>
                    <div
                      onClick={() => setAllowFillingForms(!allowFillingForms)}
                      className={`w-9 h-5 rounded-full relative transition-all cursor-pointer shrink-0 ${allowFillingForms ? 'bg-white' : 'bg-zinc-700'}`}
                    >
                      <div
                        className={`absolute top-0.5 w-4 h-4 rounded-full bg-black transition-all ${allowFillingForms ? 'left-4' : 'left-0.5'}`}
                      />
                    </div>
                  </div>

                  {/* Anotaciones */}
                  <div className="bg-zinc-900/80 rounded-xl p-2.5 border border-white/5 flex items-center justify-between">
                    <span className="text-[11px] font-bold text-white font-sans">
                      {isEs ? 'Anotaciones / comentarios' : 'Allow annotations'}
                    </span>
                    <div
                      onClick={() => setAllowAnnotating(!allowAnnotating)}
                      className={`w-9 h-5 rounded-full relative transition-all cursor-pointer shrink-0 ${allowAnnotating ? 'bg-white' : 'bg-zinc-700'}`}
                    >
                      <div
                        className={`absolute top-0.5 w-4 h-4 rounded-full bg-black transition-all ${allowAnnotating ? 'left-4' : 'left-0.5'}`}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* COLUMNA 3: SEGURIDAD AVANZADA Y SALIDA */}
              <div className="bg-zinc-950/70 p-4 rounded-2xl border border-white/10 space-y-4 flex flex-col justify-between md:col-span-2 lg:col-span-1">
                <div className="space-y-3">
                  <label className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider flex items-center gap-1.5">
                    <Settings className="w-3.5 h-3.5 text-white" />
                    {isEs ? '3. PROTECCIÓN Y SALIDA' : '3. HARDENING & OUTPUT'}
                  </label>

                  <div
                    onClick={() => setEnableRasterize(!enableRasterize)}
                    className="flex items-center justify-between p-3 bg-zinc-900 rounded-xl border border-white/8 cursor-pointer hover:border-white/20 transition"
                  >
                    <div className="pr-2">
                      <p className="text-[11px] font-bold text-white font-sans">
                        {isEs ? 'Rasterizar contenido (anti-copia)' : 'Rasterize content'}
                      </p>
                      <p className="text-[10px] text-zinc-500">
                        {isEs
                          ? 'Convierte a imagen no seleccionable'
                          : 'Non-editable, non-searchable image'}
                      </p>
                    </div>
                    <div
                      className={`w-9 h-5 rounded-full relative transition-all shrink-0 ${enableRasterize ? 'bg-white' : 'bg-zinc-700'}`}
                    >
                      <div
                        className={`absolute top-0.5 w-4 h-4 rounded-full bg-black transition-all ${enableRasterize ? 'left-4' : 'left-0.5'}`}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-[10px] text-zinc-400 block mb-1.5">
                      {isEs ? 'Sufijo del archivo de salida:' : 'Output file suffix:'}
                    </label>
                    <input
                      type="text"
                      value={customSuffix}
                      onChange={(e) => setCustomSuffix(e.target.value)}
                      className="w-full bg-zinc-900 border border-white/15 text-white text-[11px] placeholder-zinc-600 rounded-lg px-3 py-2 focus:outline-none focus:border-white/40 transition"
                    />
                    <p className="text-[10px] text-zinc-500 mt-1 truncate">
                      {activeFile?.name?.replace(/\.[^/.]+$/, '') ?? 'archivo'}
                      {customSuffix}.pdf
                    </p>
                  </div>

                  {hasAnyRestriction && (
                    <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl p-2.5 text-[10px] text-amber-300">
                      <span className="font-bold block mb-1">
                        {isEs ? 'Restricciones bloqueadas:' : 'Blocked permissions:'}
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {!allowPrinting && (
                          <span className="px-1.5 py-0.5 bg-amber-500/20 rounded">
                            {isEs ? 'Impresión' : 'Print'}
                          </span>
                        )}
                        {!allowCopying && (
                          <span className="px-1.5 py-0.5 bg-amber-500/20 rounded">
                            {isEs ? 'Copia' : 'Copy'}
                          </span>
                        )}
                        {!allowModifying && (
                          <span className="px-1.5 py-0.5 bg-amber-500/20 rounded">
                            {isEs ? 'Edición' : 'Edit'}
                          </span>
                        )}
                        {!allowFillingForms && (
                          <span className="px-1.5 py-0.5 bg-amber-500/20 rounded">
                            {isEs ? 'Formularios' : 'Forms'}
                          </span>
                        )}
                        {!allowAnnotating && (
                          <span className="px-1.5 py-0.5 bg-amber-500/20 rounded">
                            {isEs ? 'Anotaciones' : 'Annotations'}
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <div className="pt-2 border-t border-white/10 flex items-center justify-between text-[11px] text-zinc-400">
                  <span>{isEs ? 'Estándar AES-256' : 'AES-256 Standard'}</span>
                  <span className="text-white font-bold">
                    {files.length} {isEs ? 'archivo(s)' : 'file(s)'}
                  </span>
                </div>
              </div>
            </div>

            {/* BARRA DE PROGRESO */}
            <AnimatePresence>
              {isProcessing && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="font-mono"
                >
                  <div className="flex justify-between items-center text-xs text-zinc-300 mb-1.5">
                    <span className="truncate mr-2">{progressMsg}</span>
                    <span className="font-bold tabular-nums">{progressPercent}%</span>
                  </div>
                  <div className="w-full bg-zinc-900 rounded-full h-2.5 overflow-hidden border border-white/10">
                    <motion.div
                      className="bg-gradient-to-r from-zinc-300 via-white to-zinc-400 h-full rounded-full"
                      initial={{ width: 0 }}
                      animate={{ width: `${progressPercent}%` }}
                      transition={{ ease: 'easeInOut', duration: 0.3 }}
                    />
                  </div>
                  {totalFilesCount > 1 && (
                    <p className="text-[9px] text-zinc-500 mt-1 text-center">
                      {isEs
                        ? `Archivo ${currentFileIndex} de ${totalFilesCount}`
                        : `File ${currentFileIndex} of ${totalFilesCount}`}
                    </p>
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            {/* BOTÓN PRINCIPAL ANCHO COMPLETO */}
            <button
              onClick={executeProtect}
              disabled={isProcessing || files.length === 0}
              className="w-full py-4 bg-white hover:bg-zinc-200 text-black font-bold rounded-xl transition-all shadow-xl flex items-center justify-center gap-2 font-sans text-base cursor-pointer disabled:opacity-40"
            >
              {isProcessing ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin text-black" />
                  <span>{isEs ? 'Cifrando...' : 'Encrypting...'}</span>
                </>
              ) : (
                <>
                  <Lock className="w-5 h-5 text-black" />
                  <span>
                    {isEs
                      ? files.length > 1
                        ? `Proteger ${files.length} archivos PDF`
                        : 'Proteger PDF'
                      : files.length > 1
                        ? `Protect ${files.length} PDF files`
                        : 'Protect PDF'}
                  </span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* MODAL DE VISTA PREVIA DEL DOCUMENTO */}
      <AnimatePresence>
        {showPreviewModal && activeFile && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6"
            onClick={() => setShowPreviewModal(false)}
          >
            <motion.div
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-3xl max-h-[90vh] bg-[#121217] border border-zinc-700 rounded-2xl overflow-hidden shadow-2xl flex flex-col font-mono"
            >
              <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-zinc-800 bg-zinc-900/70">
                <div className="flex items-center gap-2 min-w-0">
                  <FileText className="w-4 h-4 text-white shrink-0" />
                  <span className="text-xs font-bold text-white truncate max-w-[240px] sm:max-w-[380px]">
                    {activeFile.name}
                  </span>
                  <span className="text-[10px] text-zinc-400">
                    ({formatFileSize(activeFile.size)})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPreviewModal(false)}
                  className="p-1.5 hover:bg-zinc-800 text-zinc-400 hover:text-white rounded-lg transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-auto p-5 bg-[#0a0a0d] flex flex-col items-center justify-center gap-4">
                <div className="relative bg-white rounded-xl shadow-2xl border border-zinc-400/80 overflow-hidden flex items-center justify-center max-w-[360px] min-h-[380px] group">
                  {isLoadingThumbnails ? (
                    <div className="flex flex-col items-center justify-center text-zinc-500 gap-2 p-8">
                      <Loader2 className="w-6 h-6 animate-spin text-zinc-700" />
                      <span className="text-[11px] font-bold">
                        {isEs ? 'Generando visor...' : 'Generating viewer...'}
                      </span>
                    </div>
                  ) : thumbnails.find((t) => t.pageNum === previewPageNum) ? (
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={thumbnails.find((t) => t.pageNum === previewPageNum)?.dataUrl}
                        alt={`Pág ${previewPageNum}`}
                        className="max-h-[420px] w-auto object-contain select-none"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setZoomModalImage(
                            thumbnails.find((t) => t.pageNum === previewPageNum)?.dataUrl || null,
                          )
                        }
                        className="absolute top-2 right-2 p-1.5 bg-black/70 hover:bg-black text-white rounded-lg opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer shadow-md"
                        title={isEs ? 'Ampliar' : 'Zoom'}
                      >
                        <Maximize2 className="w-4 h-4" />
                      </button>
                    </>
                  ) : (
                    <div className="flex flex-col items-center justify-center text-zinc-500 gap-2 p-8 text-center">
                      <FileText className="w-8 h-8 text-zinc-400" />
                      <span className="text-[11px]">
                        {isEs ? 'Vista previa no disponible' : 'Preview not available'}
                      </span>
                    </div>
                  )}
                </div>

                {totalPages > 1 && (
                  <div className="flex items-center gap-3 bg-zinc-900 border border-zinc-700/80 px-4 py-1.5 rounded-full text-xs text-zinc-300 shadow-md">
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
          </motion.div>
        )}
      </AnimatePresence>

      {/* MODAL DE ZOOM DE MINIATURA */}
      {zoomModalImage && (
        <div
          onClick={() => setZoomModalImage(null)}
          className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#121217] border border-zinc-700 rounded-3xl p-4 max-w-2xl max-h-[85vh] flex flex-col items-center relative shadow-2xl"
          >
            <button
              onClick={() => setZoomModalImage(null)}
              className="absolute top-3 right-3 p-1.5 bg-zinc-800 hover:bg-zinc-700 text-white rounded-full transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <span className="text-xs font-mono text-zinc-400 mb-3">
              {isEs ? 'Vista previa de página' : 'Page preview'}
            </span>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={zoomModalImage}
              alt="Zoom preview"
              className="max-h-[70vh] object-contain rounded-xl border border-zinc-800"
            />
          </div>
        </div>
      )}
    </div>
  );
}
