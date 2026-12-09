'use client';
/* eslint-disable @next/next/no-img-element */

import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { ToolPageHeading } from '@/components/ToolSeoHelpers';
import {
  PenTool,
  Loader2,
  ShieldCheck,
  FileText,
  Trash2,
  Plus,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Sliders,
  UploadCloud,
  Lock,
  Unlock,
  Move,
  BadgeCheck,
  Edit3,
  Layers,
  Eye,
  EyeOff,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Minimize2,
  ArrowLeft,
  CopyPlus,
  Sparkles,
  PanelRightClose,
  PanelRightOpen,
} from 'lucide-react';
import { useFileStore } from '@/store/useFileStore';
import { useLanguage } from '@/context/LanguageContext';
import { toast } from 'sonner';
import Link from 'next/link';
import { motion } from 'framer-motion';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  SignWorkerMessageIn,
  SignWorkerMessageOut,
  Position9,
  ExtraSignPlacement,
} from '@/workers/pdf-sign.worker';
import {
  StampMode,
  computeDocumentShortHash,
  computeSignatureStampLayout,
  computeVoBoBoxLayout,
  resolveSignPageTargets,
} from '@/lib/pdf-sign-layout';
import {
  buildLocalPdfjsParams,
  computeCappedViewportScale,
  destroyPdfDocument,
  getPdfjsAssetBaseUrl,
} from '@/lib/pdfjs-client';
import FoliarSuccessView from '@/components/FoliarSuccessView';
import PdfSignatureDrawPad, {
  NormalizedStroke,
  RenderedSignatureImage,
  trimCanvasWhitespace,
} from '@/components/PdfSignatureDrawPad';
import {
  PdfSignatureStampOverlay,
  PdfVoBoPreviewOverlay,
} from '@/components/PdfSignatureStampOverlay';
import PdfSignedPreviewModal from '@/components/PdfSignedPreviewModal';

type CreationTab = 'type' | 'draw' | 'image' | 'audit_box';
type FontStyleOption = 'cursive' | 'calligraphy' | 'modern' | 'serif';
type ZoomMode = 'fit-width' | 'fit-page' | 'manual';

interface ExtraPlacementState extends ExtraSignPlacement {
  id: string;
}

const FONT_CONFIG: Record<
  FontStyleOption,
  {
    family: string;
    cssCheck: string;
    weight: string;
    style: string;
    labelEs: string;
    labelEn: string;
  }
> = {
  cursive: {
    family: '"Great Vibes", "Brush Script MT", "Segoe Script", cursive',
    cssCheck: '48px "Great Vibes"',
    weight: '400',
    style: 'normal',
    labelEs: 'Cursiva Real',
    labelEn: 'Classic Script',
  },
  calligraphy: {
    family: '"Dancing Script", "Brush Script MT", cursive',
    cssCheck: '700 48px "Dancing Script"',
    weight: '700',
    style: 'normal',
    labelEs: 'Caligrafía Formal',
    labelEn: 'Formal Calligraphy',
  },
  modern: {
    family: '"Caveat", "Segoe Print", cursive',
    cssCheck: '700 48px "Caveat"',
    weight: '700',
    style: 'normal',
    labelEs: 'Manuscrito Ágil',
    labelEn: 'Modern Handwritten',
  },
  serif: {
    family: '"Playfair Display", "Times New Roman", Georgia, serif',
    cssCheck: 'italic 600 48px "Playfair Display"',
    weight: '600',
    style: 'italic',
    labelEs: 'Sello Serif',
    labelEn: 'Editorial Serif',
  },
};

export default function PdfSigner() {
  const { lang } = useLanguage();
  const isEs = lang === 'es';

  const globalFile = useFileStore((state) => state.globalFile);
  const setGlobalFile = useFileStore((state) => state.setGlobalFile);

  const [file, setFile] = useState<File | null>(globalFile);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progressMsg, setProgressMsg] = useState<string>('');
  const [progressPercent, setProgressPercent] = useState<number>(0);

  const [completedResult, setCompletedResult] = useState<{
    downloadUrl: string;
    filename: string;
    fileSize?: string;
    outputFormat: 'pdf';
    rawBlob?: Blob;
  } | null>(null);

  // ESTADO DE ENCRIPTACIÓN / CONTRASEÑA
  const [isEncrypted, setIsEncrypted] = useState<boolean>(false);
  const [isUnlocked, setIsUnlocked] = useState<boolean>(false);
  const [passwordInput, setPasswordInput] = useState<string>('');
  const [unlockedPassword, setUnlockedPassword] = useState<string | undefined>(undefined);

  // NAVEGACIÓN, HASH REAL Y VISOR HI-RES
  const [totalPages, setTotalPages] = useState<number>(0);
  const [targetPage, setTargetPage] = useState<number>(1);
  const [pageInput, setPageInput] = useState<string>('1');
  const [pageThumbnails, setPageThumbnails] = useState<string[]>([]);
  const [viewerHiResImage, setViewerHiResImage] = useState<string | null>(null);
  const [isRenderingPage, setIsRenderingPage] = useState<boolean>(false);
  const [pageDimsPt, setPageDimsPt] = useState<{ width: number; height: number }>({
    width: 595,
    height: 842,
  });
  const [docHash, setDocHash] = useState<string>('');

  // CONTROLES DEL VISOR (ZOOM, FULLSCREEN, VISTA LIMPIA, SIDEBAR)
  const [zoomMode, setZoomMode] = useState<ZoomMode>('fit-width');
  const [manualScale, setManualScale] = useState<number>(1.3);
  const [viewerViewport, setViewerViewport] = useState<{ width: number; height: number }>({
    width: 820,
    height: 680,
  });
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [cleanPreviewMode, setCleanPreviewMode] = useState<boolean>(false);
  const [showControlsInFullscreen, setShowControlsInFullscreen] = useState<boolean>(false);

  // CREACIÓN DE FIRMA (ESTADO SEPARADO POR PESTAÑA)
  const [creationTab, setCreationTab] = useState<CreationTab>('type');
  const [fontStyle, setFontStyle] = useState<FontStyleOption>('cursive');
  const [strokeColor, setStrokeColor] = useState<string>('#003366');
  const [strokeWidth, setStrokeWidth] = useState<number>(3.5);
  const [drawStrokes, setDrawStrokes] = useState<NormalizedStroke[]>([]);

  const [typedSignature, setTypedSignature] = useState<RenderedSignatureImage | null>(null);
  const [drawnSignature, setDrawnSignature] = useState<RenderedSignatureImage | null>(null);
  const [uploadedRawUrl, setUploadedRawUrl] = useState<string | null>(null);
  const [uploadedSignature, setUploadedSignature] = useState<RenderedSignatureImage | null>(null);

  const [removeBgEnabled, setRemoveBgEnabled] = useState<boolean>(true);
  const [bgThreshold, setBgThreshold] = useState<number>(215);

  // ESTILO DE ESTAMPADO Y METADATOS (SIN DATOS FALSOS PRECARGADOS)
  const [stampMode, setStampMode] = useState<StampMode>('signature_only');
  const [fullName, setFullName] = useState<string>('');
  const [signerRole, setSignerRole] = useState<string>('');
  const [signerId, setSignerId] = useState<string>('');
  const [signerLocation, setSignerLocation] = useState<string>('');
  const [signatureReason, setSignatureReason] = useState<string>('Aprobado y Conforme');
  const [showPrintedName, setShowPrintedName] = useState<boolean>(false);
  const [includeDate, setIncludeDate] = useState<boolean>(false);
  const [includeHash, setIncludeHash] = useState<boolean>(false);
  const [showAuditAdvanced, setShowAuditAdvanced] = useState<boolean>(false);

  // ALCANCE DE PÁGINAS Y POSICIONAMIENTO
  const [pageScope, setPageScope] = useState<'current' | 'all' | 'custom' | 'vobo'>('current');
  const [customPageRange, setCustomPageRange] = useState<string>('1');
  const [initialsText, setInitialsText] = useState<string>('');
  const [freeX, setFreeX] = useState<number>(74);
  const [freeY, setFreeY] = useState<number>(82);
  const [scale, setScale] = useState<number>(100);
  const [extraPlacements, setExtraPlacements] = useState<ExtraPlacementState[]>([]);
  const [selectedPlacementId, setSelectedPlacementId] = useState<string | null>('primary');
  const [filePrefix, setFilePrefix] = useState<string>(() =>
    globalFile
      ? globalFile.name.replace(/\.[^/.]+$/, '') + (isEs ? '_Firmado' : '_Signed')
      : 'Documento_Firmado',
  );

  // MODAL VISTA PREVIA REAL DEL PDF FIRMADO
  const [previewPdfState, setPreviewPdfState] = useState<{
    buffer: ArrayBuffer;
    filename: string;
    totalPages: number;
  } | null>(null);
  const [isGeneratingPreview, setIsGeneratingPreview] = useState<boolean>(false);

  // REFS
  const fileInputRef = useRef<HTMLInputElement>(null);
  const stampInputRef = useRef<HTMLInputElement>(null);
  const viewerScrollRef = useRef<HTMLDivElement>(null);
  const pageSurfaceRef = useRef<HTMLDivElement>(null);
  const topContainerRef = useRef<HTMLDivElement>(null);
  const successContainerRef = useRef<HTMLDivElement>(null);
  const pdfDocRef = useRef<PDFDocumentProxy | null>(null);
  const cancelThumbRenderRef = useRef<boolean>(false);
  const pageCacheRef = useRef<Map<string, { url: string; widthPt: number; heightPt: number }>>(
    new Map(),
  );
  const completedUrlRef = useRef<string | null>(null);
  const justInteractedRef = useRef<boolean>(false);
  const loadedFileRef = useRef<File | null>(null);

  const [interactionState, setInteractionState] = useState<
    | {
        mode: 'drag';
        targetId: string;
        offsetXPct: number;
        offsetYPct: number;
      }
    | {
        mode: 'resize';
        targetId: string;
        startClientX: number;
        startScale: number;
      }
    | null
  >(null);

  const INK_COLORS = [
    { label: isEs ? 'Azul Notarial' : 'Legal Blue', hex: '#003366', bg: 'bg-[#003366]' },
    { label: isEs ? 'Negro Tinta' : 'Ink Black', hex: '#09090b', bg: 'bg-[#09090b]' },
    { label: isEs ? 'Rojo Revisión' : 'Review Red', hex: '#dc2626', bg: 'bg-[#dc2626]' },
    { label: isEs ? 'Verde Aprobado' : 'Approval Green', hex: '#059669', bg: 'bg-[#059669]' },
  ];

  // Formato de fecha consistente entre WYSIWYG y Worker
  const liveDateFormatted = useMemo(() => {
    const now = new Date();
    const locale = isEs ? 'es-ES' : 'en-US';
    return `${now.toLocaleDateString(locale, {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    })} ${now.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}`;
  }, [isEs]);

  const shortDateFormatted = useMemo(() => {
    return new Date().toLocaleDateString(isEs ? 'es-ES' : 'en-US');
  }, [isEs]);

  // Revocar URL al reemplazar o desmontar
  useEffect(() => {
    const prev = completedUrlRef.current;
    const next = completedResult?.downloadUrl ?? null;
    if (prev && prev !== next) {
      URL.revokeObjectURL(prev);
    }
    completedUrlRef.current = next;
  }, [completedResult]);

  useEffect(() => {
    return () => {
      cancelThumbRenderRef.current = true;
      if (completedUrlRef.current) {
        URL.revokeObjectURL(completedUrlRef.current);
      }
      const doc = pdfDocRef.current;
      pdfDocRef.current = null;
      void destroyPdfDocument(doc);
    };
  }, []);

  // Scroll automático hacia cabecera al completar
  useEffect(() => {
    if (completedResult && topContainerRef.current) {
      topContainerRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [completedResult]);

  // Medir contenedor del visor con ResizeObserver para Fit-Width / Fit-Page reales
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
  }, [file, isFullscreen, showControlsInFullscreen]);

  // Escala efectiva de visualización en pantalla (px per PDF point)
  const effectiveScale = useMemo(() => {
    const padW = viewerViewport.width < 640 ? 20 : 44;
    const padH = 36;
    const fitWScale = Math.max(0.45, (viewerViewport.width - padW) / Math.max(1, pageDimsPt.width));
    const fitPScale = Math.max(
      0.35,
      Math.min(fitWScale, (viewerViewport.height - padH) / Math.max(1, pageDimsPt.height)),
    );

    if (zoomMode === 'fit-width') {
      return Math.min(2.4, fitWScale);
    }
    if (zoomMode === 'fit-page') {
      return Math.min(2.4, fitPScale);
    }
    return Math.max(0.4, Math.min(2.6, manualScale));
  }, [zoomMode, manualScale, viewerViewport, pageDimsPt]);

  const displayWidthPx = Math.round(pageDimsPt.width * effectiveScale);
  const displayHeightPx = Math.round(pageDimsPt.height * effectiveScale);

  // Filtro de eliminación de fondo blanco con sensibilidad configurable y recorte
  const processImageTransparency = useCallback(
    (
      imgSrc: string,
      applyTransparency: boolean,
      threshold: number,
    ): Promise<RenderedSignatureImage | null> => {
      return new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth || img.width;
          canvas.height = img.naturalHeight || img.height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve({
              dataUrl: imgSrc,
              width: img.naturalWidth || 400,
              height: img.naturalHeight || 120,
            });
            return;
          }

          ctx.drawImage(img, 0, 0);
          if (applyTransparency) {
            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const data = imgData.data;

            for (let i = 0; i < data.length; i += 4) {
              const r = data[i];
              const g = data[i + 1];
              const b = data[i + 2];
              const brightness = 0.299 * r + 0.587 * g + 0.114 * b;
              if (brightness > threshold) {
                data[i + 3] = 0;
              } else {
                // Transición suave cerca del umbral para bordes limpios sin sierra
                if (brightness > threshold - 22) {
                  const alphaRatio = (threshold - brightness) / 22;
                  data[i + 3] = Math.round(data[i + 3] * Math.max(0.15, alphaRatio));
                }
                const factor = 1.28;
                data[i] = Math.max(0, Math.min(255, (r - 128) * factor + 128));
                data[i + 1] = Math.max(0, Math.min(255, (g - 128) * factor + 128));
                data[i + 2] = Math.max(0, Math.min(255, (b - 128) * factor + 128));
              }
            }
            ctx.putImageData(imgData, 0, 0);
          }

          const trimmed = trimCanvasWhitespace(canvas, 8);
          resolve(
            trimmed || {
              dataUrl: canvas.toDataURL('image/png'),
              width: canvas.width,
              height: canvas.height,
            },
          );
        };
        img.onerror = () => resolve(null);
        img.src = imgSrc;
      });
    },
    [],
  );

  // Reprocesar imagen subida cuando cambie el toggle o umbral
  useEffect(() => {
    if (!uploadedRawUrl) return;
    let active = true;
    void processImageTransparency(uploadedRawUrl, removeBgEnabled, bgThreshold).then((res) => {
      if (active) setUploadedSignature(res);
    });
    return () => {
      active = false;
    };
  }, [uploadedRawUrl, removeBgEnabled, bgThreshold, processImageTransparency]);

  // Generador de firma tipográfica en alta definición con fuentes cargadas y recorte automático
  const renderTypedSignatureImage = useCallback(
    async (
      text: string,
      color: string,
      style: FontStyleOption,
    ): Promise<RenderedSignatureImage | null> => {
      const trimmed = text.trim();
      if (!trimmed) return null;

      const cfg = FONT_CONFIG[style];
      if (typeof document !== 'undefined' && document.fonts?.load) {
        try {
          await Promise.race([
            document.fonts.load(cfg.cssCheck, trimmed),
            new Promise((r) => setTimeout(r, 700)),
          ]);
        } catch {
          // ignore font loading timeout
        }
      }

      const offCanvas = document.createElement('canvas');
      const width = 1280;
      const height = 360;
      offCanvas.width = width;
      offCanvas.height = height;
      const ctx = offCanvas.getContext('2d');
      if (!ctx) return null;

      ctx.clearRect(0, 0, width, height);

      let fontSize = style === 'serif' ? 88 : 112;
      const buildFont = (sz: number) => `${cfg.style} ${cfg.weight} ${sz}px ${cfg.family}`;
      ctx.font = buildFont(fontSize);

      let metrics = ctx.measureText(trimmed);
      while (metrics.width > width - 120 && fontSize > 32) {
        fontSize -= 4;
        ctx.font = buildFont(fontSize);
        metrics = ctx.measureText(trimmed);
      }

      ctx.fillStyle = color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(trimmed, width / 2, height / 2);

      const trimmedImg = trimCanvasWhitespace(offCanvas, 16);
      return (
        trimmedImg || {
          dataUrl: offCanvas.toDataURL('image/png'),
          width,
          height,
        }
      );
    },
    [],
  );

  // Generador de Sello Corporativo de alta resolución (memorizado, sin efectos síncronos)
  const sealSignature: RenderedSignatureImage | null = useMemo(() => {
    if (creationTab !== 'audit_box' || typeof document === 'undefined') return null;

    const offCanvas = document.createElement('canvas');
    const width = 960;
    const height = 330;
    offCanvas.width = width;
    offCanvas.height = height;
    const ctx = offCanvas.getContext('2d');
    if (!ctx) return null;

    ctx.clearRect(0, 0, width, height);

    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fillRect(14, 14, width - 28, height - 28);

    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 4.5;
    ctx.strokeRect(14, 14, width - 28, height - 28);

    ctx.lineWidth = 1.5;
    ctx.strokeRect(24, 24, width - 48, height - 48);

    ctx.fillStyle = strokeColor;
    ctx.fillRect(24, 24, width - 48, 52);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      isEs
        ? 'SELLO OFICIAL DE VALIDACIÓN DIGITAL • PDFBLACK'
        : 'OFFICIAL DIGITAL VALIDATION SEAL • PDFBLACK',
      width / 2,
      50,
    );

    ctx.fillStyle = strokeColor;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';

    ctx.font = 'bold 28px Inter, system-ui, sans-serif';
    ctx.fillText(fullName.trim() || (isEs ? 'Firma Autorizada' : 'Authorized Signature'), 52, 122);

    ctx.font = '20px Inter, system-ui, sans-serif';
    let yCursor = 162;
    if (signerRole.trim()) {
      ctx.fillText(`${isEs ? 'Cargo' : 'Role'}: ${signerRole.trim()}`, 52, yCursor);
      yCursor += 32;
    }
    if (signerId.trim()) {
      ctx.fillText(`ID: ${signerId.trim()}`, 52, yCursor);
      yCursor += 32;
    }
    if (signatureReason.trim()) {
      ctx.fillText(`${isEs ? 'Motivo' : 'Reason'}: ${signatureReason.trim()}`, 52, yCursor);
    }

    ctx.font = 'italic 16px Inter, system-ui, sans-serif';
    ctx.fillText(
      `${new Date().toISOString().replace('T', ' ').substring(0, 19)} UTC | SHA-256 Verified`,
      52,
      height - 44,
    );

    return {
      dataUrl: offCanvas.toDataURL('image/png'),
      width,
      height,
    };
  }, [creationTab, fullName, signerRole, signerId, signatureReason, strokeColor, isEs]);

  // Firma activa según pestaña
  const activeSignature: RenderedSignatureImage | null = useMemo(() => {
    switch (creationTab) {
      case 'type':
        return fullName.trim() ? typedSignature : null;
      case 'draw':
        return drawStrokes.length > 0 ? drawnSignature : null;
      case 'image':
        return uploadedRawUrl ? uploadedSignature : null;
      case 'audit_box':
        return sealSignature;
    }
  }, [
    creationTab,
    fullName,
    typedSignature,
    drawStrokes.length,
    drawnSignature,
    uploadedRawUrl,
    uploadedSignature,
    sealSignature,
  ]);

  // Actualizar firma tipográfica al cambiar texto, color o fuente
  useEffect(() => {
    if (!fullName.trim()) return;
    let cancelled = false;
    void renderTypedSignatureImage(fullName, strokeColor, fontStyle).then((img) => {
      if (!cancelled && img) setTypedSignature(img);
    });
    return () => {
      cancelled = true;
    };
  }, [fullName, strokeColor, fontStyle, renderTypedSignatureImage]);

  // Refrescar firma tipográfica si las fuentes terminan de cargarse
  useEffect(() => {
    if (typeof document === 'undefined' || !document.fonts?.addEventListener) return;
    const onDone = () => {
      if (!fullName.trim()) return;
      void renderTypedSignatureImage(fullName, strokeColor, fontStyle).then((img) => {
        if (img) setTypedSignature(img);
      });
    };
    document.fonts.addEventListener('loadingdone', onDone);
    return () => document.fonts.removeEventListener('loadingdone', onDone);
  }, [fullName, strokeColor, fontStyle, renderTypedSignatureImage]);

  // Abrir PDF una sola vez + generar miniaturas streaming usando assets locales /pdfjs
  const loadPdfAndThumbnails = useCallback(
    async (selectedFile: File, pass?: string) => {
      cancelThumbRenderRef.current = true;
      await new Promise((r) => setTimeout(r, 25));
      cancelThumbRenderRef.current = false;

      setPageThumbnails([]);
      pageCacheRef.current.clear();
      setViewerHiResImage(null);
      setExtraPlacements([]);

      if (pdfDocRef.current) {
        const prev = pdfDocRef.current;
        pdfDocRef.current = null;
        await destroyPdfDocument(prev);
      }

      try {
        const buffer = await selectedFile.arrayBuffer();
        const computedHash = await computeDocumentShortHash(buffer);
        setDocHash(computedHash);

        const pdfjsLib = await import('pdfjs-dist');
        const baseUrl = getPdfjsAssetBaseUrl();
        pdfjsLib.GlobalWorkerOptions.workerSrc = `${baseUrl}/pdf.worker.min.mjs`;

        const params = {
          ...buildLocalPdfjsParams(buffer, baseUrl),
          ...(pass ? { password: pass } : {}),
        };

        const pdfDoc = await pdfjsLib.getDocument(params).promise;
        pdfDocRef.current = pdfDoc;

        const total = pdfDoc.numPages;
        setTotalPages(total);
        setTargetPage(1);
        setPageInput('1');
        setIsEncrypted(false);
        setIsUnlocked(true);

        // Obtener dimensiones exactas de la página 1 inmediatamente
        const firstPage = await pdfDoc.getPage(1);
        const vp1 = firstPage.getViewport({ scale: 1 });
        setPageDimsPt({ width: vp1.width, height: vp1.height });

        const thumbsArray: string[] = new Array(total).fill('');
        setPageThumbnails([...thumbsArray]);

        const BATCH_SIZE = 6;
        for (let i = 1; i <= total; i += BATCH_SIZE) {
          if (cancelThumbRenderRef.current) break;
          const endPage = Math.min(i + BATCH_SIZE - 1, total);

          await Promise.all(
            Array.from({ length: endPage - i + 1 }, async (_, offset) => {
              const pageNum = i + offset;
              if (cancelThumbRenderRef.current) return;
              try {
                const page = await pdfDoc.getPage(pageNum);
                const viewport = page.getViewport({ scale: 0.32 });
                const canvas = document.createElement('canvas');
                const ctx = canvas.getContext('2d', { alpha: false });
                if (!ctx) return;
                canvas.width = Math.max(1, Math.round(viewport.width));
                canvas.height = Math.max(1, Math.round(viewport.height));
                ctx.fillStyle = '#FFFFFF';
                ctx.fillRect(0, 0, canvas.width, canvas.height);

                await page.render({
                  canvasContext: ctx,
                  viewport,
                } as unknown as Parameters<typeof page.render>[0]).promise;
                thumbsArray[pageNum - 1] = canvas.toDataURL('image/jpeg', 0.68);
                canvas.width = 0;
                canvas.height = 0;
                page.cleanup();
              } catch {
                // ignore single thumbnail error
              }
            }),
          );

          if (!cancelThumbRenderRef.current) {
            setPageThumbnails([...thumbsArray]);
          }
          await new Promise((r) => setTimeout(r, 12));
        }

        toast.success(
          isEs
            ? `Documento cargado (${total} ${total === 1 ? 'página' : 'páginas'})`
            : `Document loaded (${total} ${total === 1 ? 'page' : 'pages'})`,
        );
      } catch (err: unknown) {
        const pdfErr = err as { name?: string; code?: number };
        if (pdfErr?.name === 'PasswordException' || pdfErr?.code === 1) {
          setIsEncrypted(true);
          setIsUnlocked(false);
          toast.warning(
            isEs ? 'El archivo requiere contraseña para abrirse' : 'File requires password to open',
          );
        } else {
          console.error('Error al cargar PDF:', err);
          toast.error(isEs ? 'Error al cargar el PDF' : 'Error loading PDF');
        }
      }
    },
    [isEs],
  );

  // Carga automática al recibir o seleccionar un archivo PDF (una sola vez por File)
  useEffect(() => {
    if (file && loadedFileRef.current !== file && !isEncrypted) {
      loadedFileRef.current = file;
      const timer = setTimeout(() => {
        void loadPdfAndThumbnails(file);
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [file, isEncrypted, loadPdfAndThumbnails]);

  // Bucket de resolución para renderizar página activa con nitidez HiDPI al hacer zoom
  const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
  const renderResolutionTier = useMemo(() => {
    const target = effectiveScale * dpr;
    if (target <= 1.8) return 1.8;
    if (target <= 2.4) return 2.4;
    return 3.2;
  }, [effectiveScale, dpr]);

  // Renderizado Hi-Res de la página activa desde pdfDocRef reutilizado
  useEffect(() => {
    const pdfDoc = pdfDocRef.current;
    if (!pdfDoc || !file || totalPages === 0 || targetPage < 1 || !isUnlocked) {
      return;
    }

    setPageInput(targetPage.toString());
    const cacheKey = `${targetPage}@${renderResolutionTier}`;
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
        const page = await pdfDoc.getPage(targetPage);
        if (!isMounted) return;

        const baseVp = page.getViewport({ scale: 1 });
        setPageDimsPt({ width: baseVp.width, height: baseVp.height });

        const safeScale = computeCappedViewportScale(
          baseVp.width,
          baseVp.height,
          renderResolutionTier,
          3200,
        );
        const viewport = page.getViewport({ scale: safeScale });
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d', { alpha: false });
        if (!ctx) return;

        canvas.width = Math.max(1, Math.round(viewport.width));
        canvas.height = Math.max(1, Math.round(viewport.height));
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        await page.render({
          canvasContext: ctx,
          viewport,
        } as unknown as Parameters<typeof page.render>[0]).promise;

        if (isMounted) {
          const dataUrl = canvas.toDataURL('image/png');
          if (pageCacheRef.current.size > 16) {
            const oldestKey = pageCacheRef.current.keys().next().value;
            if (oldestKey) pageCacheRef.current.delete(oldestKey);
          }
          pageCacheRef.current.set(cacheKey, {
            url: dataUrl,
            widthPt: baseVp.width,
            heightPt: baseVp.height,
          });
          setViewerHiResImage(dataUrl);
        }
        canvas.width = 0;
        canvas.height = 0;
        page.cleanup();
      } catch (err) {
        console.error('Error renderizando página activa:', err);
      } finally {
        if (isMounted) setIsRenderingPage(false);
      }
    })();

    return () => {
      isMounted = false;
    };
  }, [file, targetPage, totalPages, isUnlocked, renderResolutionTier]);

  const handleStampImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const f = e.target.files[0];
      const reader = new FileReader();
      reader.onload = (ev) => {
        if (typeof ev.target?.result === 'string') {
          setUploadedRawUrl(ev.target.result);
          toast.success(isEs ? 'Imagen de firma cargada' : 'Signature image loaded');
        }
      };
      reader.readAsDataURL(f);
    }
    e.target.value = '';
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const selected = e.target.files[0];
      setFile(selected);
      setGlobalFile(selected);
      setIsEncrypted(false);
      setFilePrefix(selected.name.replace(/\.[^/.]+$/, '') + (isEs ? '_Firmado' : '_Signed'));
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFile(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const dropped = e.dataTransfer.files[0];
      if (dropped.type === 'application/pdf' || dropped.name.toLowerCase().endsWith('.pdf')) {
        setFile(dropped);
        setGlobalFile(dropped);
        setIsEncrypted(false);
        setFilePrefix(dropped.name.replace(/\.[^/.]+$/, '') + (isEs ? '_Firmado' : '_Signed'));
      } else {
        toast.error(isEs ? 'Solo se permiten archivos PDF' : 'Only PDF files are supported');
      }
    }
  };

  const unlockFileWithPassword = async () => {
    if (!file || !passwordInput) return;
    setUnlockedPassword(passwordInput);
    await loadPdfAndThumbnails(file, passwordInput);
  };

  const formatFileSize = (bytes: number) => {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const handleRemoveFile = () => {
    cancelThumbRenderRef.current = true;
    loadedFileRef.current = null;
    const doc = pdfDocRef.current;
    pdfDocRef.current = null;
    void destroyPdfDocument(doc);

    setFile(null);
    setGlobalFile(null);
    setCompletedResult(null);
    setPreviewPdfState(null);
    setPageThumbnails([]);
    setTotalPages(0);
    setTargetPage(1);
    setPageInput('1');
    setViewerHiResImage(null);
    pageCacheRef.current.clear();
    setIsEncrypted(false);
    setIsUnlocked(false);
    setPasswordInput('');
    setUnlockedPassword(undefined);
    setExtraPlacements([]);
    setDocHash('');
  };

  const handleStartOver = () => {
    handleRemoveFile();
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // Posiciones rápidas
  const handleGridPositionSelect = (pos: Position9) => {
    let nextX = 50;
    let nextY = 50;
    switch (pos) {
      case 'top-left':
        nextX = 20;
        nextY = 14;
        break;
      case 'top-center':
        nextX = 50;
        nextY = 14;
        break;
      case 'top-right':
        nextX = 80;
        nextY = 14;
        break;
      case 'center-left':
        nextX = 20;
        nextY = 50;
        break;
      case 'center':
        nextX = 50;
        nextY = 50;
        break;
      case 'center-right':
        nextX = 80;
        nextY = 50;
        break;
      case 'bottom-left':
        nextX = 22;
        nextY = 84;
        break;
      case 'bottom-center':
        nextX = 50;
        nextY = 84;
        break;
      case 'bottom-right':
        nextX = 78;
        nextY = 84;
        break;
    }

    if (selectedPlacementId && selectedPlacementId !== 'primary') {
      setExtraPlacements((prev) =>
        prev.map((p) => (p.id === selectedPlacementId ? { ...p, freeX: nextX, freeY: nextY } : p)),
      );
    } else {
      setFreeX(nextX);
      setFreeY(nextY);
      setSelectedPlacementId('primary');
    }
  };

  // Manejo de Drag (sin salto al centro) y Resize directo en esquina
  const handleStampDragStart = useCallback(
    (
      e: React.PointerEvent<HTMLDivElement>,
      targetId: string,
      currentX: number,
      currentY: number,
    ) => {
      if (cleanPreviewMode) return;
      const surface = pageSurfaceRef.current;
      if (!surface) return;
      e.preventDefault();
      e.stopPropagation();

      const rect = surface.getBoundingClientRect();
      const pointerXPct = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100;
      const pointerYPct = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100;

      setInteractionState({
        mode: 'drag',
        targetId,
        offsetXPct: pointerXPct - currentX,
        offsetYPct: pointerYPct - currentY,
      });
    },
    [cleanPreviewMode],
  );

  const handleStampResizeStart = useCallback(
    (e: React.PointerEvent<HTMLDivElement>, targetId: string, currentScale: number) => {
      if (cleanPreviewMode) return;
      e.preventDefault();
      e.stopPropagation();
      setInteractionState({
        mode: 'resize',
        targetId,
        startClientX: e.clientX,
        startScale: currentScale,
      });
    },
    [cleanPreviewMode],
  );

  useEffect(() => {
    if (!interactionState) return;

    const handleMove = (e: PointerEvent) => {
      const surface = pageSurfaceRef.current;
      if (!surface) return;
      const rect = surface.getBoundingClientRect();

      if (interactionState.mode === 'drag') {
        const pointerXPct = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100;
        const pointerYPct = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100;
        const nextX =
          Math.round(Math.max(4, Math.min(96, pointerXPct - interactionState.offsetXPct)) * 10) /
          10;
        const nextY =
          Math.round(Math.max(4, Math.min(96, pointerYPct - interactionState.offsetYPct)) * 10) /
          10;

        if (interactionState.targetId === 'primary') {
          setFreeX(nextX);
          setFreeY(nextY);
        } else {
          setExtraPlacements((prev) =>
            prev.map((p) =>
              p.id === interactionState.targetId ? { ...p, freeX: nextX, freeY: nextY } : p,
            ),
          );
        }
      } else if (interactionState.mode === 'resize') {
        const dx = e.clientX - interactionState.startClientX;
        const deltaScale = (dx / Math.max(160, rect.width)) * 320;
        const nextScale = Math.round(
          Math.max(35, Math.min(220, interactionState.startScale + deltaScale)),
        );

        if (interactionState.targetId === 'primary') {
          setScale(nextScale);
        } else {
          setExtraPlacements((prev) =>
            prev.map((p) => (p.id === interactionState.targetId ? { ...p, scale: nextScale } : p)),
          );
        }
      }
    };

    const handleUp = () => {
      justInteractedRef.current = true;
      setTimeout(() => {
        justInteractedRef.current = false;
      }, 60);
      setInteractionState(null);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
    };
  }, [interactionState]);

  // Ajuste fino con flechas del teclado cuando hay firma seleccionada
  useEffect(() => {
    if (!file || !activeSignature || !selectedPlacementId) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'Escape' && isFullscreen) {
        setIsFullscreen(false);
        return;
      }

      const step = e.shiftKey ? 2.5 : 0.5;
      let dx = 0;
      let dy = 0;
      if (e.key === 'ArrowLeft') dx = -step;
      else if (e.key === 'ArrowRight') dx = step;
      else if (e.key === 'ArrowUp') dy = -step;
      else if (e.key === 'ArrowDown') dy = step;
      else return;

      e.preventDefault();
      if (selectedPlacementId === 'primary') {
        setFreeX((x) => Math.max(4, Math.min(96, +(x + dx).toFixed(1))));
        setFreeY((y) => Math.max(4, Math.min(96, +(y + dy).toFixed(1))));
      } else {
        setExtraPlacements((prev) =>
          prev.map((p) =>
            p.id === selectedPlacementId
              ? {
                  ...p,
                  freeX: Math.max(4, Math.min(96, +(p.freeX + dx).toFixed(1))),
                  freeY: Math.max(4, Math.min(96, +(p.freeY + dy).toFixed(1))),
                }
              : p,
          ),
        );
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [file, activeSignature, selectedPlacementId, isFullscreen]);

  // Zoom con Ctrl + Rueda sobre el visor (listener non-passive para evitar zoom del navegador)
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

  // Conversión DataURL -> ArrayBuffer sin fetch
  const parseSignatureUrl = async (url: string): Promise<{ buffer: ArrayBuffer; mime: string }> => {
    if (url.startsWith('data:')) {
      const commaIdx = url.indexOf(',');
      const header = url.substring(0, commaIdx);
      const rawBase64 = url.substring(commaIdx + 1);
      const mimeMatch = header.match(/data:(.*?);/);
      const mime = mimeMatch ? mimeMatch[1] : 'image/png';

      const binaryStr = atob(rawBase64);
      const len = binaryStr.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
        bytes[i] = binaryStr.charCodeAt(i);
      }
      return { buffer: bytes.buffer, mime };
    }
    const res = await fetch(url);
    const blob = await res.blob();
    const buffer = await blob.arrayBuffer();
    return { buffer, mime: blob.type || 'image/png' };
  };

  // Ejecutar Worker de firma (reutilizado tanto para Previsualizar PDF Final como para Firmar)
  const runSigningWorker = async (): Promise<{
    buffer: ArrayBuffer;
    totalPages: number;
  } | null> => {
    if (!file) {
      toast.error(isEs ? 'Sube un archivo PDF primero.' : 'Upload a PDF file first.');
      return null;
    }
    if (isEncrypted && !isUnlocked) {
      toast.error(
        isEs
          ? 'Desbloquea el PDF con su contraseña antes de continuar.'
          : 'Unlock PDF with password before proceeding.',
      );
      return null;
    }
    if (!activeSignature) {
      toast.error(
        isEs
          ? 'Primero escribe tu nombre, dibuja tu trazo o sube una firma.'
          : 'First type your name, draw your signature, or upload one.',
      );
      return null;
    }

    const buffer = await file.arrayBuffer();
    const bufferCopy = buffer.slice(0);
    const parsedSig = await parseSignatureUrl(activeSignature.dataUrl);

    const worker = new Worker(new URL('../workers/pdf-sign.worker.ts', import.meta.url), {
      type: 'module',
    });

    const payload: SignWorkerMessageIn = {
      action: 'sign',
      arrayBuffer: bufferCopy,
      password: unlockedPassword,
      options: {
        filePrefix: filePrefix.trim() || (isEs ? 'Documento_Firmado' : 'Signed_Document'),
        signatureBuffer: parsedSig.buffer,
        signatureMime: parsedSig.mime,
        pageScope,
        customPageRange,
        targetPage,
        freeX,
        freeY,
        scale,
        signerName: fullName,
        signerRole,
        signerId,
        signerLocation,
        signatureReason,
        sealStyle: stampMode === 'audit_box' ? 'audit_box' : 'clean',
        stampMode,
        initialsText,
        showPrintedName,
        includeDate,
        includeHash,
        dateFormatted: liveDateFormatted,
        lang: isEs ? 'es' : 'en',
        extraPlacements: extraPlacements.map(
          ({ page, freeX: ex, freeY: ey, scale: es, stampMode: em }) => ({
            page,
            freeX: ex,
            freeY: ey,
            scale: es,
            stampMode: em,
          }),
        ),
      },
    };

    try {
      const result = await new Promise<{ buffer: ArrayBuffer; totalPages: number }>(
        (resolve, reject) => {
          worker.onmessage = (e: MessageEvent<SignWorkerMessageOut>) => {
            const msg = e.data;
            if (msg.type === 'progress') {
              setProgressPercent(msg.percent);
              setProgressMsg(msg.message);
            } else if (msg.type === 'result') {
              resolve({ buffer: msg.buffer, totalPages: msg.totalPages });
            } else if (msg.type === 'error') {
              reject(new Error(msg.message));
            }
          };
          worker.onerror = (err) => reject(err);
          worker.postMessage(payload, [bufferCopy, parsedSig.buffer]);
        },
      );
      return result;
    } finally {
      worker.terminate();
    }
  };

  const finalizeSignedBuffer = (result: { buffer: ArrayBuffer; totalPages: number }) => {
    const blob = new Blob([result.buffer], { type: 'application/pdf' });
    const localUrl = URL.createObjectURL(blob);
    const outName = `${filePrefix.trim() || (isEs ? 'Documento_Firmado' : 'Signed_Document')}.pdf`;

    setCompletedResult({
      downloadUrl: localUrl,
      filename: outName,
      fileSize: formatFileSize(blob.size),
      outputFormat: 'pdf',
      rawBlob: blob,
    });
    setPreviewPdfState(null);
    setIsFullscreen(false);
    setProgressPercent(100);

    toast.success(
      isEs
        ? '¡Documento PDF firmado con éxito! Listo para descargar.'
        : 'PDF document signed successfully! Ready to download.',
    );
  };

  const executeSignPdf = async () => {
    setIsProcessing(true);
    setProgressPercent(10);
    setProgressMsg(
      isEs ? 'Iniciando motor de firma forense...' : 'Starting forensic signature engine...',
    );

    try {
      const result = await runSigningWorker();
      if (result) finalizeSignedBuffer(result);
    } catch (err: unknown) {
      console.error(err);
      toast.error(
        err instanceof Error ? err.message : isEs ? 'Error al firmar PDF' : 'Failed to sign PDF',
      );
    } finally {
      setIsProcessing(false);
      setProgressMsg('');
    }
  };

  const handleOpenRealPdfPreview = async () => {
    setIsGeneratingPreview(true);
    try {
      const result = await runSigningWorker();
      if (result) {
        const outName = `${filePrefix.trim() || (isEs ? 'Documento_Firmado' : 'Signed_Document')}.pdf`;
        setPreviewPdfState({
          buffer: result.buffer,
          filename: outName,
          totalPages: result.totalPages,
        });
      }
    } catch (err: unknown) {
      console.error(err);
      toast.error(
        err instanceof Error
          ? err.message
          : isEs
            ? 'No se pudo generar la vista previa'
            : 'Could not generate preview',
      );
    } finally {
      setIsGeneratingPreview(false);
      setProgressMsg('');
      setProgressPercent(0);
    }
  };

  // Páginas que reciben firma principal y VoBo
  const { fullSignPages, voboPages } = useMemo(
    () => resolveSignPageTargets(pageScope, targetPage, totalPages, customPageRange),
    [pageScope, targetPage, totalPages, customPageRange],
  );

  // Layouts 1:1 WYSIWYG para la página actual
  const primaryStampLayout = useMemo(() => {
    if (!activeSignature || !fullSignPages.has(targetPage)) return null;
    return computeSignatureStampLayout({
      pageWidthPt: pageDimsPt.width,
      pageHeightPt: pageDimsPt.height,
      sigNaturalWidth: activeSignature.width,
      sigNaturalHeight: activeSignature.height,
      freeX,
      freeY,
      scale,
      stampMode,
      signerName: fullName,
      signerRole,
      signerId,
      signerLocation,
      signatureReason,
      showPrintedName,
      includeDate,
      includeHash,
      dateFormatted: liveDateFormatted,
      docHash,
      lang: isEs ? 'es' : 'en',
    });
  }, [
    activeSignature,
    fullSignPages,
    targetPage,
    pageDimsPt,
    freeX,
    freeY,
    scale,
    stampMode,
    fullName,
    signerRole,
    signerId,
    signerLocation,
    signatureReason,
    showPrintedName,
    includeDate,
    includeHash,
    liveDateFormatted,
    docHash,
    isEs,
  ]);

  const currentPageExtras = useMemo(() => {
    if (!activeSignature) return [];
    return extraPlacements
      .filter((p) => p.page === targetPage)
      .map((extra) => ({
        extra,
        layout: computeSignatureStampLayout({
          pageWidthPt: pageDimsPt.width,
          pageHeightPt: pageDimsPt.height,
          sigNaturalWidth: activeSignature.width,
          sigNaturalHeight: activeSignature.height,
          freeX: extra.freeX,
          freeY: extra.freeY,
          scale: extra.scale,
          stampMode: extra.stampMode ?? stampMode,
          signerName: fullName,
          signerRole,
          signerId,
          signerLocation,
          signatureReason,
          showPrintedName,
          includeDate,
          includeHash,
          dateFormatted: liveDateFormatted,
          docHash,
          lang: isEs ? 'es' : 'en',
        }),
      }));
  }, [
    activeSignature,
    extraPlacements,
    targetPage,
    pageDimsPt,
    stampMode,
    fullName,
    signerRole,
    signerId,
    signerLocation,
    signatureReason,
    showPrintedName,
    includeDate,
    includeHash,
    liveDateFormatted,
    docHash,
    isEs,
  ]);

  const currentPageVoBo = useMemo(() => {
    if (!voboPages.has(targetPage)) return null;
    return computeVoBoBoxLayout(
      pageDimsPt.width,
      pageDimsPt.height,
      initialsText,
      fullName,
      shortDateFormatted,
      isEs ? 'es' : 'en',
    );
  }, [voboPages, targetPage, pageDimsPt, initialsText, fullName, shortDateFormatted, isEs]);

  const handleAddExtraPlacement = () => {
    if (!activeSignature) {
      toast.info(isEs ? 'Primero crea o dibuja tu firma' : 'Create or draw a signature first');
      return;
    }
    const id = `extra-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const offset = (extraPlacements.length % 4) * 6;
    setExtraPlacements((prev) => [
      ...prev,
      {
        id,
        page: targetPage,
        freeX: Math.min(85, Math.max(15, 50 + offset)),
        freeY: Math.min(85, Math.max(15, 50 + offset)),
        scale,
        stampMode,
      },
    ]);
    setSelectedPlacementId(id);
    setCleanPreviewMode(false);
    toast.success(
      isEs
        ? `Firma adicional añadida en Pág. ${targetPage}`
        : `Additional signature added on Pg. ${targetPage}`,
    );
  };

  const cycleStampMode = () => {
    const order: StampMode[] = ['signature_only', 'notarial_line', 'audit_box'];
    const next = order[(order.indexOf(stampMode) + 1) % order.length];
    setStampMode(next);
    if (next === 'notarial_line') {
      setShowPrintedName(true);
    }
  };

  const applySampleSignature = () => {
    setCreationTab('type');
    setFullName(isEs ? 'Ana García López' : 'Jane Doe');
    setFontStyle('cursive');
    setSelectedPlacementId('primary');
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
      <input
        type="file"
        accept="image/png, image/jpeg, image/jpg, image/webp"
        className="hidden"
        ref={stampInputRef}
        onChange={handleStampImageChange}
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
                ? '005 / FIRMA DIGITAL & AUDITORÍA FORENSE'
                : '005 / DIGITAL SIGNATURE & AUDIT SEAL'}
            </span>
            <ToolPageHeading className="text-lg sm:text-xl md:text-2xl font-extrabold text-white tracking-tight flex items-center gap-2.5 font-sans uppercase">
              <PenTool className="w-6 h-6 text-white flex-shrink-0" />
              {isEs ? 'FIRMAR DOCUMENTOS PDF' : 'SIGN PDF DOCUMENTS'}
            </ToolPageHeading>
          </div>
        </div>

        {file && (
          <div className="flex items-center gap-2.5">
            <div className="bg-zinc-900 border border-zinc-700 px-3.5 py-2 rounded-xl flex items-center gap-2.5 shadow-sm text-xs font-mono text-white">
              <FileText className="w-4 h-4 text-zinc-300 shrink-0" />
              <span className="truncate max-w-[170px] sm:max-w-[260px] font-semibold">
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

      {completedResult ? (
        <div ref={successContainerRef} className="w-full">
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
            totalPages={totalPages}
            modeText={
              isEs
                ? includeHash || stampMode === 'audit_box'
                  ? 'Firma Forense SHA-256'
                  : 'Firma Vectorial Limpia'
                : includeHash || stampMode === 'audit_box'
                  ? 'Forensic SHA-256 Signature'
                  : 'Clean Vector Signature'
            }
            toolName={isEs ? 'Firma Digital PDF' : 'Digital PDF Signature'}
            badgeText={isEs ? 'Firma Completada' : 'Signature Completed'}
            successTitle={isEs ? '¡Documento Firmado con Éxito!' : 'Document Signed Successfully!'}
            downloadButtonText={isEs ? 'Descargar PDF Firmado' : 'Download Signed PDF'}
            shareSubject={isEs ? 'documento firmado' : 'signed document'}
            fallbackUrl={
              isEs ? 'https://pdf-black.com/editar/firmar' : 'https://pdf-black.com/en/sign-pdf'
            }
            metricBadge={
              file && completedResult?.rawBlob ? (
                <span className="px-2 py-0.5 bg-blue-500/10 border border-blue-500/30 text-blue-300 rounded font-bold font-mono">
                  {formatFileSize(file.size)} → {formatFileSize(completedResult.rawBlob.size)}
                </span>
              ) : null
            }
            onReset={handleStartOver}
          />
        </div>
      ) : !file ? (
        /* DROPZONE DE CARGA */
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDraggingFile(true);
          }}
          onDragEnter={(e) => {
            e.preventDefault();
            setIsDraggingFile(true);
          }}
          onDragLeave={() => setIsDraggingFile(false)}
          onDrop={handleDrop}
          className={`w-full bg-gradient-to-b from-[#18181f] via-[#111116] to-[#0a0a0d] border ${
            isDraggingFile ? 'border-white bg-zinc-900/50' : 'border-zinc-600 hover:border-white'
          } rounded-3xl p-10 sm:p-14 flex flex-col items-center justify-center text-center shadow-2xl relative overflow-hidden group cursor-pointer transition-all duration-300 min-h-[480px]`}
        >
          <div className="absolute top-0 inset-x-0 h-[1px] bg-gradient-to-r from-transparent via-white/25 to-transparent pointer-events-none" />

          <div className="bg-zinc-900 p-6 rounded-2xl border border-zinc-700 group-hover:border-white group-hover:scale-105 transition-all text-white mb-6 shadow-md">
            <PenTool className="w-12 h-12 text-white" />
          </div>

          <div className="inline-flex items-center gap-2 px-3 py-1 bg-zinc-800 border border-zinc-600 rounded-full text-zinc-300 text-xs font-mono mb-4">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>
              {isEs
                ? 'Motor de Firma Digital Criptográfica v5.1 • 100% Local'
                : 'Cryptographic Digital Signature Engine v5.1 • 100% Local'}
            </span>
          </div>

          <h2 className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-white tracking-tight mb-3 font-sans max-w-3xl leading-tight uppercase">
            {isEs ? 'FIRMA DIGITAL DE DOCUMENTOS PDF' : 'DIGITAL SIGNATURE OF PDF DOCUMENTS'}
          </h2>

          <p className="text-zinc-400 text-xs sm:text-sm font-mono mb-8 max-w-xl leading-relaxed">
            {isEs
              ? 'Visualiza tus páginas en tamaño amplio, escribe o dibuja tu firma con trazo fluido, colócala con precisión milimétrica y previsualiza el resultado exacto 100% en tu navegador.'
              : 'View pages in a wide high-res canvas, type or draw fluid signatures, place them with millimeter accuracy, and preview the exact result 100% locally.'}
          </p>

          <button
            type="button"
            className="bg-white text-black hover:bg-zinc-100 font-bold px-8 py-3.5 rounded-full font-sans text-xs sm:text-sm transition-all shadow-[0_0_20px_rgba(255,255,255,0.2)] flex items-center gap-2 cursor-pointer hover:scale-105"
          >
            <Plus className="w-4 h-4 text-black" />
            <span>{isEs ? 'Seleccionar Archivo PDF' : 'Select PDF File'}</span>
          </button>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-10 w-full max-w-3xl font-mono text-left">
            <div className="bg-[#121217] p-3.5 rounded-xl border border-zinc-800">
              <span className="text-emerald-400 font-bold text-xs block mb-1">
                {isEs ? '✓ Visor Amplio & Zoom HD' : '✓ Wide HD Zoom Viewer'}
              </span>
              <span className="text-zinc-400 text-[11px] leading-tight">
                {isEs
                  ? 'Lee cada cláusula claramente con ajuste automático al ancho y vista previa 1:1 real de tu firma.'
                  : 'Read every clause clearly with automatic fit-to-width and true 1:1 signature preview.'}
              </span>
            </div>
            <div className="bg-[#121217] p-3.5 rounded-xl border border-zinc-800">
              <span className="text-emerald-400 font-bold text-xs block mb-1">
                {isEs ? '✓ Privacidad Zero-Knowledge' : '✓ Zero-Knowledge Privacy'}
              </span>
              <span className="text-zinc-400 text-[11px] leading-tight">
                {isEs
                  ? 'Tus contratos confidenciales permanecen 100% en la memoria RAM de tu navegador sin subir archivos.'
                  : 'Confidential contracts stay 100% inside your local browser RAM with zero cloud uploads.'}
              </span>
            </div>
            <div className="bg-[#121217] p-3.5 rounded-xl border border-zinc-800">
              <span className="text-emerald-400 font-bold text-xs block mb-1">
                {isEs ? '✓ Firma Limpia o Sello SHA-256' : '✓ Clean Sig or SHA-256 Seal'}
              </span>
              <span className="text-zinc-400 text-[11px] leading-tight">
                {isEs
                  ? 'Estampa solo tu rúbrica limpia, añade datos notariales o aplica Visto Bueno automático.'
                  : 'Stamp a clean signature alone, add notarial details, or apply automated multi-page VoBo.'}
              </span>
            </div>
          </div>
        </motion.div>
      ) : (
        /* ── STUDIO WORKSPACE LADO A LADO (VISOR AMPLIO + PANEL STICKY) ── */
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className={
            isFullscreen
              ? 'fixed inset-0 z-[100] bg-[#09090b] p-3 sm:p-4 flex flex-col gap-3 overflow-hidden'
              : 'w-full grid grid-cols-1 xl:grid-cols-12 gap-5 items-start'
          }
        >
          {/* 1. COLUMNA PRINCIPAL: VISOR DE DOCUMENTO AMPLIO E INTERACTIVO */}
          <div
            className={`${
              isFullscreen ? 'flex-1 min-h-0 flex flex-row gap-4' : 'xl:col-span-8 flex flex-col'
            }`}
          >
            <div className="w-full flex-1 min-w-0 bg-gradient-to-b from-[#18181f] via-[#111116] to-[#0a0a0d] border border-zinc-700/80 rounded-3xl p-3.5 sm:p-5 shadow-2xl relative overflow-hidden flex flex-col">
              <div className="absolute top-0 inset-x-0 h-[1px] bg-gradient-to-r from-transparent via-white/25 to-transparent pointer-events-none" />

              {/* BARRA SUPERIOR DEL VISOR: PAGINACIÓN, ZOOM, VISTA LIMPIA, PANTALLA COMPLETA */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 mb-3 pb-3 border-b border-zinc-800 font-mono text-xs shrink-0">
                {/* Navegación de páginas */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  <div className="flex items-center gap-0.5 bg-zinc-900 border border-zinc-700 px-2 py-1 rounded-xl text-white">
                    <button
                      type="button"
                      disabled={targetPage <= 1}
                      onClick={() => setTargetPage(1)}
                      className="p-1 hover:bg-zinc-800 rounded-lg disabled:opacity-30 cursor-pointer"
                      title={isEs ? 'Primera página' : 'First page'}
                    >
                      <ChevronsLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={targetPage <= 1}
                      onClick={() => setTargetPage((p) => Math.max(1, p - 1))}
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
                            setTargetPage(val);
                          } else {
                            setPageInput(targetPage.toString());
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            const val = parseInt(pageInput, 10);
                            if (!isNaN(val) && val >= 1 && val <= totalPages) {
                              setTargetPage(val);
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
                      disabled={targetPage >= totalPages}
                      onClick={() => setTargetPage((p) => Math.min(totalPages, p + 1))}
                      className="p-1 hover:bg-zinc-800 rounded-lg disabled:opacity-30 cursor-pointer"
                      title={isEs ? 'Página siguiente' : 'Next page'}
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={targetPage >= totalPages}
                      onClick={() => setTargetPage(totalPages)}
                      className="p-1 hover:bg-zinc-800 rounded-lg disabled:opacity-30 cursor-pointer"
                      title={isEs ? 'Última página' : 'Last page'}
                    >
                      <ChevronsRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Estado de firma en esta página */}
                  {activeSignature ? (
                    fullSignPages.has(targetPage) || currentPageExtras.length > 0 ? (
                      <span className="px-2.5 py-1 bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 rounded-xl text-[10px] font-bold flex items-center gap-1">
                        <Check className="w-3 h-3" />
                        {isEs ? 'Firma visible aquí' : 'Signature active here'}
                      </span>
                    ) : voboPages.has(targetPage) ? (
                      <span className="px-2.5 py-1 bg-sky-500/15 border border-sky-500/30 text-sky-300 rounded-xl text-[10px] font-bold">
                        {isEs ? 'Sello Vo.Bo. en esta pág.' : 'Vo.Bo. on this page'}
                      </span>
                    ) : (
                      <span className="px-2.5 py-1 bg-amber-500/15 border border-amber-500/30 text-amber-300 rounded-xl text-[10px] font-bold">
                        {isEs ? 'Sin firma en esta pág.' : 'Unsigned page'}
                      </span>
                    )
                  ) : (
                    <span className="px-2.5 py-1 bg-sky-500/15 border border-sky-500/40 text-sky-300 rounded-xl text-[10px] font-bold animate-pulse">
                      {isEs
                        ? '← Crea tu firma para verla aquí'
                        : 'Create your signature to place →'}
                    </span>
                  )}
                </div>

                {/* Controles de Zoom + Vista Limpia + Pantalla Completa */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  <div className="flex items-center bg-zinc-900 border border-zinc-700 rounded-xl p-0.5 gap-0.5">
                    <button
                      type="button"
                      onClick={() => setZoomMode('fit-width')}
                      className={`px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer transition-colors ${
                        zoomMode === 'fit-width'
                          ? 'bg-white text-black'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                      title={
                        isEs ? 'Ajustar página al ancho del visor' : 'Fit page to viewer width'
                      }
                    >
                      {isEs ? 'Ancho' : 'Width'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setZoomMode('fit-page')}
                      className={`px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer transition-colors ${
                        zoomMode === 'fit-page'
                          ? 'bg-white text-black'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                      title={isEs ? 'Ver página completa' : 'Fit whole page'}
                    >
                      {isEs ? 'Página' : 'Page'}
                    </button>
                    <div className="w-px h-4 bg-zinc-700 mx-0.5" />
                    <button
                      type="button"
                      onClick={() => {
                        setZoomMode('manual');
                        setManualScale(Math.max(0.45, +(effectiveScale - 0.18).toFixed(2)));
                      }}
                      className="p-1 text-zinc-300 hover:text-white rounded cursor-pointer"
                      title={isEs ? 'Alejar (Ctrl + Rueda)' : 'Zoom out (Ctrl + Wheel)'}
                    >
                      <ZoomOut className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-[10px] font-bold text-zinc-200 min-w-[40px] text-center">
                      {Math.round(effectiveScale * 100)}%
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setZoomMode('manual');
                        setManualScale(Math.min(2.6, +(effectiveScale + 0.18).toFixed(2)));
                      }}
                      className="p-1 text-zinc-300 hover:text-white rounded cursor-pointer"
                      title={isEs ? 'Acercar (Ctrl + Rueda)' : 'Zoom in (Ctrl + Wheel)'}
                    >
                      <ZoomIn className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Vista Limpia (oculta guías para ver 100% cómo queda) */}
                  <button
                    type="button"
                    onClick={() => setCleanPreviewMode((v) => !v)}
                    className={`px-2.5 py-1.5 rounded-xl border text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-all ${
                      cleanPreviewMode
                        ? 'bg-emerald-500 text-black border-emerald-400 shadow-md'
                        : 'bg-zinc-900 border-zinc-700 text-zinc-300 hover:text-white'
                    }`}
                    title={
                      isEs
                        ? 'Ocultar bordes de selección para ver el resultado limpio sobre el papel'
                        : 'Hide selection guides to preview clean final look'
                    }
                  >
                    {cleanPreviewMode ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                    <span className="hidden sm:inline">
                      {cleanPreviewMode
                        ? isEs
                          ? 'Editar guías'
                          : 'Edit guides'
                        : isEs
                          ? 'Vista limpia'
                          : 'Clean view'}
                    </span>
                  </button>

                  {/* Pantalla completa */}
                  <button
                    type="button"
                    onClick={() => {
                      setIsFullscreen((v) => !v);
                      setShowControlsInFullscreen(false);
                    }}
                    className="p-1.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 rounded-xl cursor-pointer"
                    title={
                      isFullscreen
                        ? isEs
                          ? 'Salir de pantalla completa (Esc)'
                          : 'Exit fullscreen (Esc)'
                        : isEs
                          ? 'Ampliar visor a pantalla completa'
                          : 'Expand viewer fullscreen'
                    }
                  >
                    {isFullscreen ? (
                      <Minimize2 className="w-4 h-4" />
                    ) : (
                      <Maximize2 className="w-4 h-4" />
                    )}
                  </button>

                  {isFullscreen && (
                    <button
                      type="button"
                      onClick={() => setShowControlsInFullscreen((v) => !v)}
                      className="px-2.5 py-1.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 rounded-xl text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      {showControlsInFullscreen ? (
                        <PanelRightClose className="w-3.5 h-3.5" />
                      ) : (
                        <PanelRightOpen className="w-3.5 h-3.5" />
                      )}
                      <span>{isEs ? 'Panel' : 'Panel'}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* WIDGET CONTRASEÑA SI PDF ENCRIPTADO */}
              {isEncrypted && !isUnlocked && (
                <div className="p-3.5 bg-amber-500/10 border border-amber-500/30 rounded-2xl mb-3 space-y-2 font-mono text-xs shrink-0">
                  <div className="flex items-center gap-2 text-amber-400 font-bold">
                    <Lock className="w-4 h-4" />
                    <span>
                      {isEs
                        ? 'Este PDF está protegido con contraseña'
                        : 'This PDF is password protected'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="password"
                      placeholder={isEs ? 'Ingresa la contraseña...' : 'Enter password...'}
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && void unlockFileWithPassword()}
                      className="flex-1 bg-zinc-900 border border-zinc-700 rounded-xl py-1.5 px-3 text-xs text-white outline-none focus:border-white font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => void unlockFileWithPassword()}
                      className="px-3.5 py-1.5 bg-white text-black font-bold rounded-xl text-xs cursor-pointer flex items-center gap-1"
                    >
                      <Unlock className="w-3.5 h-3.5" />
                      <span>{isEs ? 'Desbloquear' : 'Unlock'}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* TIRA DE MINIATURAS CON INDICADOR DE PÁGINAS FIRMADAS */}
              {totalPages > 1 && (
                <div className="w-full mb-3 pb-2 overflow-x-auto custom-scrollbar shrink-0">
                  <div className="flex items-center gap-2 min-w-max">
                    {Array.from({ length: totalPages }).map((_, idx) => {
                      const pageNum = idx + 1;
                      const isCurrent = targetPage === pageNum;
                      const hasMain = fullSignPages.has(pageNum);
                      const hasExtra = extraPlacements.some((p) => p.page === pageNum);
                      const hasVoBo = voboPages.has(pageNum);
                      const thumb = pageThumbnails[idx];

                      return (
                        <button
                          key={pageNum}
                          type="button"
                          onClick={() => setTargetPage(pageNum)}
                          className={`relative rounded-xl border p-1 transition-all cursor-pointer flex flex-col items-center gap-0.5 ${
                            isCurrent
                              ? 'border-white ring-2 ring-white/30 bg-zinc-800 shadow-md'
                              : hasMain || hasExtra || hasVoBo
                                ? 'border-zinc-700 hover:border-zinc-500 bg-zinc-900/80 opacity-85 hover:opacity-100'
                                : 'border-zinc-800/80 hover:border-zinc-600 bg-zinc-950/60 opacity-50 hover:opacity-100'
                          }`}
                        >
                          {(hasMain || hasExtra) && (
                            <span
                              title={isEs ? 'Firma aplicada' : 'Signed page'}
                              className="absolute -top-1 -right-1 z-20 w-4 h-4 rounded-full bg-emerald-500 text-black flex items-center justify-center shadow"
                            >
                              <PenTool className="w-2.5 h-2.5" />
                            </span>
                          )}
                          {!hasMain && !hasExtra && hasVoBo && (
                            <span
                              title="Vo.Bo."
                              className="absolute -top-1 -right-1 z-20 px-1 py-0.2 rounded bg-sky-500 text-black text-[7px] font-bold shadow"
                            >
                              VoBo
                            </span>
                          )}
                          <div className="w-11 h-14 bg-white rounded flex items-center justify-center overflow-hidden">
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

              {/* AVISO SI LA PÁGINA ACTUAL NO ESTÁ EN EL ALCANCE */}
              {activeSignature &&
                !fullSignPages.has(targetPage) &&
                currentPageExtras.length === 0 &&
                !voboPages.has(targetPage) && (
                  <div className="mb-3 px-3.5 py-2 bg-amber-500/10 border border-amber-500/30 rounded-xl flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-amber-200 shrink-0">
                    <span>
                      {isEs
                        ? `Estás viendo la página ${targetPage}, pero el alcance actual aplica la firma solo a otro rango.`
                        : `You are viewing page ${targetPage}, outside the current signature page scope.`}
                    </span>
                    <div className="flex items-center gap-2">
                      {pageScope === 'custom' && (
                        <button
                          type="button"
                          onClick={() =>
                            setCustomPageRange((prev) =>
                              prev.trim() ? `${prev.trim()}, ${targetPage}` : `${targetPage}`,
                            )
                          }
                          className="px-2.5 py-1 bg-zinc-900 hover:bg-zinc-800 text-amber-200 border border-amber-500/40 font-bold rounded-lg text-[10px] cursor-pointer"
                        >
                          {isEs ? `Incluir Pág. ${targetPage}` : `Include Pg. ${targetPage}`}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleAddExtraPlacement}
                        className="px-2.5 py-1 bg-amber-400 hover:bg-amber-300 text-black font-bold rounded-lg text-[10px] cursor-pointer"
                      >
                        {isEs
                          ? `+ Añadir firma en Pág. ${targetPage}`
                          : `+ Add signature to Pg. ${targetPage}`}
                      </button>
                    </div>
                  </div>
                )}

              {/* VISOR AMPLIO CON SCROLL Y RENDERIZACIÓN CRISP HI-RES */}
              <div
                ref={viewerScrollRef}
                onClick={() => setSelectedPlacementId(null)}
                className={`w-full bg-[#09090d] rounded-2xl border border-zinc-800 overflow-auto custom-scrollbar relative select-none ${
                  isFullscreen
                    ? 'flex-1 min-h-0 p-4 sm:p-6'
                    : 'h-[72vh] min-h-[560px] max-h-[860px] p-3 sm:p-6'
                }`}
              >
                {viewerHiResImage ? (
                  <div
                    ref={pageSurfaceRef}
                    style={{
                      width: `${displayWidthPx}px`,
                      height: `${displayHeightPx}px`,
                      minWidth: `${displayWidthPx}px`,
                      minHeight: `${displayHeightPx}px`,
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (justInteractedRef.current || cleanPreviewMode) return;
                      if (!activeSignature) {
                        toast.info(
                          isEs
                            ? 'Primero escribe tu nombre o dibuja tu firma en el panel derecho.'
                            : 'First type your name or draw your signature in the right panel.',
                        );
                        return;
                      }

                      const rect = e.currentTarget.getBoundingClientRect();
                      const clickXPct =
                        Math.round(
                          Math.max(5, Math.min(95, ((e.clientX - rect.left) / rect.width) * 100)) *
                            10,
                        ) / 10;
                      const clickYPct =
                        Math.round(
                          Math.max(5, Math.min(95, ((e.clientY - rect.top) / rect.height) * 100)) *
                            10,
                        ) / 10;

                      if (
                        selectedPlacementId &&
                        selectedPlacementId !== 'primary' &&
                        extraPlacements.some(
                          (p) => p.id === selectedPlacementId && p.page === targetPage,
                        )
                      ) {
                        setExtraPlacements((prev) =>
                          prev.map((p) =>
                            p.id === selectedPlacementId
                              ? { ...p, freeX: clickXPct, freeY: clickYPct }
                              : p,
                          ),
                        );
                      } else {
                        setFreeX(clickXPct);
                        setFreeY(clickYPct);
                        setSelectedPlacementId('primary');
                      }
                    }}
                    className={`relative mx-auto shadow-[0_20px_60px_rgba(0,0,0,0.9)] rounded-sm border border-zinc-700 bg-white ${
                      cleanPreviewMode ? 'cursor-default' : 'cursor-crosshair'
                    }`}
                  >
                    <img
                      src={viewerHiResImage}
                      alt={`${isEs ? 'Página' : 'Page'} ${targetPage}`}
                      draggable={false}
                      className="w-full h-full object-contain pointer-events-none block select-none"
                    />

                    {/* Indicador sutil si se está actualizando resolución al hacer zoom */}
                    {isRenderingPage && (
                      <div className="absolute top-2.5 right-2.5 bg-zinc-950/85 text-white px-2.5 py-1 rounded-full text-[10px] font-mono flex items-center gap-1.5 border border-zinc-700 pointer-events-none z-40">
                        <Loader2 className="w-3 h-3 animate-spin" />
                        <span>HD</span>
                      </div>
                    )}

                    {/* Mensaje guía si el usuario aún no ha creado firma */}
                    {!activeSignature && (
                      <div className="absolute inset-x-0 top-6 flex justify-center pointer-events-none z-20 px-4">
                        <div className="bg-zinc-950/90 text-white border border-sky-500/60 px-4 py-2 rounded-2xl shadow-xl text-xs font-mono flex items-center gap-2 backdrop-blur-sm">
                          <PenTool className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                          <span>
                            {isEs
                              ? 'Escribe tu nombre o dibuja tu firma en el panel derecho para verla aquí'
                              : 'Type your name or draw your signature in the right panel to place it here'}
                          </span>
                        </div>
                      </div>
                    )}

                    {/* OVERLAY 1:1 WYSIWYG DE FIRMA PRINCIPAL */}
                    {activeSignature && primaryStampLayout && (
                      <PdfSignatureStampOverlay
                        layout={primaryStampLayout}
                        pageWidthPt={pageDimsPt.width}
                        pageHeightPt={pageDimsPt.height}
                        displayWidthPx={displayWidthPx}
                        signatureDataUrl={activeSignature.dataUrl}
                        stampMode={stampMode}
                        scale={scale}
                        isSelected={selectedPlacementId === 'primary'}
                        cleanPreviewMode={cleanPreviewMode}
                        isEs={isEs}
                        onSelect={() => setSelectedPlacementId('primary')}
                        onDragStart={(e) => handleStampDragStart(e, 'primary', freeX, freeY)}
                        onResizeStart={(e) => handleStampResizeStart(e, 'primary', scale)}
                        onScaleDelta={(delta) =>
                          setScale((s) => Math.max(35, Math.min(220, s + delta)))
                        }
                        onStampModeCycle={cycleStampMode}
                      />
                    )}

                    {/* OVERLAYS 1:1 DE FIRMAS ADICIONALES EN ESTA PÁGINA */}
                    {activeSignature &&
                      currentPageExtras.map(({ extra, layout }) => (
                        <PdfSignatureStampOverlay
                          key={extra.id}
                          layout={layout}
                          pageWidthPt={pageDimsPt.width}
                          pageHeightPt={pageDimsPt.height}
                          displayWidthPx={displayWidthPx}
                          signatureDataUrl={activeSignature.dataUrl}
                          stampMode={extra.stampMode ?? stampMode}
                          scale={extra.scale}
                          isSelected={selectedPlacementId === extra.id}
                          cleanPreviewMode={cleanPreviewMode}
                          isExtra
                          isEs={isEs}
                          onSelect={() => setSelectedPlacementId(extra.id)}
                          onDragStart={(e) =>
                            handleStampDragStart(e, extra.id, extra.freeX, extra.freeY)
                          }
                          onResizeStart={(e) => handleStampResizeStart(e, extra.id, extra.scale)}
                          onScaleDelta={(delta) =>
                            setExtraPlacements((prev) =>
                              prev.map((p) =>
                                p.id === extra.id
                                  ? {
                                      ...p,
                                      scale: Math.max(35, Math.min(220, p.scale + delta)),
                                    }
                                  : p,
                              ),
                            )
                          }
                          onDeleteExtra={() => {
                            setExtraPlacements((prev) => prev.filter((p) => p.id !== extra.id));
                            setSelectedPlacementId('primary');
                          }}
                        />
                      ))}

                    {/* PREVISUALIZACIÓN REAL DEL SELLO VoBo EN PÁGINAS SECUNDARIAS */}
                    {currentPageVoBo && (
                      <PdfVoBoPreviewOverlay
                        vobo={currentPageVoBo}
                        pageWidthPt={pageDimsPt.width}
                        pageHeightPt={pageDimsPt.height}
                        displayWidthPx={displayWidthPx}
                      />
                    )}
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center gap-3 font-mono py-24 m-auto">
                    <Loader2 className="w-8 h-8 animate-spin text-white" />
                    <p className="text-zinc-400 text-xs">
                      {isEs
                        ? 'Cargando página en alta definición...'
                        : 'Loading high-definition page...'}
                    </p>
                  </div>
                )}
              </div>

              {/* BARRA INFERIOR DE ALINEACIÓN RÁPIDA Y ACCIONES SOBRE EL LIENZO */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 mt-3 pt-3 border-t border-zinc-800 text-[11px] font-mono shrink-0">
                <div className="flex items-center gap-2 text-zinc-400">
                  <Move className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span>
                    {isEs
                      ? 'Haz clic en la página para colocar, arrastra para mover o usa la esquina para redimensionar.'
                      : 'Click page to place, drag to move, or drag corner handle to resize.'}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => handleGridPositionSelect('bottom-left')}
                    className="px-2 py-1 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white border border-zinc-700 rounded-lg text-[10px] cursor-pointer"
                  >
                    {isEs ? 'Abajo Izq.' : 'Bottom L'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleGridPositionSelect('bottom-center')}
                    className="px-2 py-1 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white border border-zinc-700 rounded-lg text-[10px] cursor-pointer"
                  >
                    {isEs ? 'Abajo Centro' : 'Bottom C'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleGridPositionSelect('bottom-right')}
                    className="px-2 py-1 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white border border-zinc-700 rounded-lg text-[10px] cursor-pointer"
                  >
                    {isEs ? 'Abajo Der.' : 'Bottom R'}
                  </button>
                  <button
                    type="button"
                    onClick={handleAddExtraPlacement}
                    disabled={!activeSignature}
                    className="px-2.5 py-1 bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 text-sky-300 border border-sky-500/40 rounded-lg text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                    title={
                      isEs
                        ? 'Añadir otra firma independiente en esta página'
                        : 'Add another independent signature on this page'
                    }
                  >
                    <CopyPlus className="w-3 h-3" />
                    <span>{isEs ? '+ Otra firma aquí' : '+ Add another'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* 2. PANEL DERECHO STICKY: ESTUDIO DE FIRMA Y CONTROLES SIN SCROLL PING-PONG */}
          {(!isFullscreen || showControlsInFullscreen) && (
            <div
              className={`${
                isFullscreen
                  ? 'w-full max-w-[380px] h-full overflow-y-auto custom-scrollbar shrink-0'
                  : 'xl:col-span-4 xl:sticky xl:top-4'
              } bg-gradient-to-b from-[#18181f] via-[#111116] to-[#0a0a0d] border border-zinc-700/80 rounded-3xl p-5 shadow-2xl relative font-mono text-xs space-y-5`}
            >
              <div className="absolute top-0 inset-x-0 h-[1px] bg-gradient-to-r from-transparent via-white/25 to-transparent pointer-events-none" />

              {/* SECCIÓN 1: CREAR TU FIRMA */}
              <div className="space-y-3.5">
                <div className="flex items-center justify-between pb-2 border-b border-zinc-800">
                  <div className="flex items-center gap-2 text-white font-bold text-xs uppercase tracking-wider">
                    <Edit3 className="w-4 h-4 text-sky-400" />
                    <span>{isEs ? '1. Crea tu Firma' : '1. Create Signature'}</span>
                  </div>
                  {!fullName.trim() && creationTab === 'type' && (
                    <button
                      type="button"
                      onClick={applySampleSignature}
                      className="text-[10px] text-sky-400 hover:text-sky-300 underline cursor-pointer"
                    >
                      {isEs ? 'Probar ejemplo' : 'Try sample'}
                    </button>
                  )}
                </div>

                {/* Pestañas de creación */}
                <div className="grid grid-cols-4 gap-1 p-1 bg-zinc-900 border border-zinc-800 rounded-xl">
                  {(
                    [
                      { id: 'type', label: isEs ? 'Escribir' : 'Type' },
                      { id: 'draw', label: isEs ? 'Dibujar' : 'Draw' },
                      { id: 'image', label: isEs ? 'Subir' : 'Upload' },
                      { id: 'audit_box', label: isEs ? 'Sello' : 'Seal' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setCreationTab(tab.id)}
                      className={`py-2 px-1 rounded-lg text-center text-[10px] font-bold transition-all cursor-pointer ${
                        creationTab === tab.id
                          ? 'bg-white text-black shadow-md'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {/* Color de tinta oficial */}
                <div className="flex items-center justify-between gap-2 bg-zinc-900/70 border border-zinc-800 rounded-xl px-3 py-2">
                  <span className="text-[10px] text-zinc-400 uppercase font-bold">
                    {isEs ? 'Tinta:' : 'Ink:'}
                  </span>
                  <div className="flex items-center gap-2">
                    {INK_COLORS.map((c) => (
                      <button
                        key={c.hex}
                        type="button"
                        onClick={() => setStrokeColor(c.hex)}
                        title={c.label}
                        className={`w-6 h-6 rounded-full ${c.bg} border-2 transition-transform cursor-pointer flex items-center justify-center ${
                          strokeColor === c.hex
                            ? 'border-white scale-110 ring-2 ring-white/30'
                            : 'border-zinc-700 hover:scale-105'
                        }`}
                      >
                        {strokeColor === c.hex && <Check className="w-3 h-3 text-white" />}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Contenido por pestaña */}
                {creationTab === 'type' && (
                  <div className="space-y-3">
                    <div>
                      <label className="text-[10px] text-zinc-400 uppercase tracking-wider block mb-1 font-bold">
                        {isEs ? 'Escribe tu nombre o firma:' : 'Type your name or signature:'}
                      </label>
                      <input
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder={isEs ? 'Ej: Ana García López' : 'e.g. Jane Doe'}
                        className="w-full p-2.5 bg-zinc-900 border border-zinc-600 focus:border-white rounded-xl text-xs font-bold text-white outline-none shadow-inner font-sans"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-1.5">
                      {(Object.keys(FONT_CONFIG) as FontStyleOption[]).map((key) => {
                        const cfg = FONT_CONFIG[key];
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => setFontStyle(key)}
                            className={`p-2 rounded-xl border transition-all cursor-pointer text-left ${
                              fontStyle === key
                                ? 'bg-zinc-800 border-white text-white'
                                : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-white'
                            }`}
                          >
                            <span
                              style={{ fontFamily: cfg.family }}
                              className="block text-base leading-tight text-white truncate"
                            >
                              {fullName.trim() || (isEs ? 'Tu Firma' : 'Signature')}
                            </span>
                            <span className="text-[9px] text-zinc-400 font-mono">
                              {isEs ? cfg.labelEs : cfg.labelEn}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {creationTab === 'draw' && (
                  <PdfSignatureDrawPad
                    strokeColor={strokeColor}
                    strokeWidth={strokeWidth}
                    onStrokeWidthChange={setStrokeWidth}
                    strokes={drawStrokes}
                    onStrokesChange={setDrawStrokes}
                    onSignatureExport={setDrawnSignature}
                    isEs={isEs}
                  />
                )}

                {creationTab === 'image' && (
                  <div className="space-y-3">
                    <div
                      onClick={() => stampInputRef.current?.click()}
                      className="border border-dashed border-zinc-700 hover:border-white p-4 rounded-2xl text-center bg-zinc-900/50 hover:bg-zinc-900 cursor-pointer transition-all"
                    >
                      <UploadCloud className="w-7 h-7 text-zinc-400 mx-auto mb-1.5" />
                      <p className="text-xs font-bold text-white mb-0.5">
                        {uploadedRawUrl
                          ? isEs
                            ? 'Cambiar imagen de firma'
                            : 'Replace signature image'
                          : isEs
                            ? 'Sube foto o PNG de tu firma'
                            : 'Upload photo or PNG'}
                      </p>
                      <p className="text-[10px] text-zinc-500">
                        {isEs ? 'PNG, JPG, WebP o foto en papel' : 'PNG, JPG, WebP or paper photo'}
                      </p>
                    </div>

                    <label className="flex items-center justify-between gap-2 p-2.5 bg-zinc-900 border border-zinc-800 rounded-xl cursor-pointer">
                      <span className="text-[11px] text-zinc-300">
                        {isEs
                          ? 'Eliminar fondo blanco automáticamente'
                          : 'Auto-remove white background'}
                      </span>
                      <input
                        type="checkbox"
                        checked={removeBgEnabled}
                        onChange={(e) => setRemoveBgEnabled(e.target.checked)}
                        className="w-4 h-4 accent-white"
                      />
                    </label>

                    {removeBgEnabled && uploadedRawUrl && (
                      <div>
                        <div className="flex justify-between text-[10px] text-zinc-400 mb-1">
                          <span>{isEs ? 'Limpieza de fondo:' : 'Background cleanup:'}</span>
                          <span className="text-white font-bold">{bgThreshold}</span>
                        </div>
                        <input
                          type="range"
                          min={160}
                          max={245}
                          value={bgThreshold}
                          onChange={(e) => setBgThreshold(Number(e.target.value))}
                          className="w-full accent-white cursor-pointer"
                        />
                      </div>
                    )}
                  </div>
                )}

                {creationTab === 'audit_box' && (
                  <div className="space-y-2.5">
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder={
                        isEs ? 'Nombre del firmante o empresa' : 'Signer or company name'
                      }
                      className="w-full p-2.5 bg-zinc-900 border border-zinc-700 rounded-xl text-xs font-bold text-white outline-none focus:border-white font-sans"
                    />
                    <p className="text-[10px] text-zinc-400 leading-relaxed bg-zinc-900/80 p-2.5 rounded-xl border border-zinc-800">
                      {isEs
                        ? 'Genera un sello rectangular corporativo con borde doble, motivo, fecha UTC y verificación SHA-256.'
                        : 'Generates a formal corporate seal with double border, reason, UTC timestamp and SHA-256 verification.'}
                    </p>
                  </div>
                )}

                {/* Swatch de firma sobre papel blanco */}
                {activeSignature && (
                  <div className="bg-white rounded-xl p-2.5 border border-zinc-700 shadow-inner flex flex-col items-center justify-center relative">
                    <span className="absolute top-1 left-2 text-[8px] font-mono uppercase text-zinc-400">
                      {isEs ? 'Vista en papel' : 'Ink preview'}
                    </span>
                    <img
                      src={activeSignature.dataUrl}
                      alt={isEs ? 'Vista previa de firma' : 'Signature preview'}
                      className="max-h-14 w-auto object-contain"
                    />
                  </div>
                )}
              </div>

              {/* SECCIÓN 2: FORMATO EN PÁGINA & METADATOS */}
              <div className="space-y-3 pt-1 border-t border-zinc-800">
                <div className="flex items-center justify-between pt-2">
                  <div className="flex items-center gap-2 text-white font-bold text-xs uppercase tracking-wider">
                    <BadgeCheck className="w-4 h-4 text-emerald-400" />
                    <span>{isEs ? '2. Cómo queda en la página' : '2. Stamp Appearance'}</span>
                  </div>
                </div>

                {/* Selector 3 modos */}
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      {
                        id: 'signature_only',
                        label: isEs ? 'Solo Firma' : 'Clean Sig',
                      },
                      {
                        id: 'notarial_line',
                        label: isEs ? 'Firma + Datos' : 'Sig + Info',
                      },
                      {
                        id: 'audit_box',
                        label: isEs ? 'Sello Auditoría' : 'Audit Box',
                      },
                    ] as const
                  ).map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => {
                        setStampMode(mode.id);
                        if (mode.id === 'notarial_line') {
                          setShowPrintedName(true);
                          setShowAuditAdvanced(true);
                        } else if (mode.id === 'audit_box') {
                          setIncludeDate(true);
                          setIncludeHash(true);
                          setShowAuditAdvanced(true);
                        }
                      }}
                      className={`py-2 px-1.5 rounded-xl border text-[10px] font-bold transition-all cursor-pointer text-center ${
                        stampMode === mode.id
                          ? 'bg-white text-black border-white shadow'
                          : 'bg-zinc-900 border-zinc-700 text-zinc-400 hover:text-white'
                      }`}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>

                {/* Escala de firma */}
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <span className="text-[10px] text-zinc-400 uppercase font-bold">
                      {isEs ? 'Tamaño de la firma:' : 'Signature size:'}
                    </span>
                    <span className="text-white font-bold text-xs">{scale}%</span>
                  </div>
                  <input
                    type="range"
                    min={35}
                    max={220}
                    value={scale}
                    onChange={(e) => setScale(Number(e.target.value))}
                    className="w-full accent-white cursor-pointer"
                  />
                </div>

                {/* Toggles rápidos visibles 1:1 */}
                <div className="grid grid-cols-1 gap-1.5">
                  <label className="flex items-center justify-between px-3 py-2 bg-zinc-900/80 border border-zinc-800 rounded-xl cursor-pointer">
                    <span className="text-[11px] text-zinc-300">
                      {isEs ? 'Mostrar nombre impreso debajo' : 'Show printed name below'}
                    </span>
                    <input
                      type="checkbox"
                      checked={showPrintedName}
                      onChange={(e) => setShowPrintedName(e.target.checked)}
                      className="w-4 h-4 accent-white"
                    />
                  </label>
                  <label className="flex items-center justify-between px-3 py-2 bg-zinc-900/80 border border-zinc-800 rounded-xl cursor-pointer">
                    <span className="text-[11px] text-zinc-300">
                      {isEs ? 'Mostrar fecha y hora en página' : 'Show date & time on page'}
                    </span>
                    <input
                      type="checkbox"
                      checked={includeDate}
                      onChange={(e) => setIncludeDate(e.target.checked)}
                      className="w-4 h-4 accent-white"
                    />
                  </label>
                  <label className="flex items-center justify-between px-3 py-2 bg-zinc-900/80 border border-zinc-800 rounded-xl cursor-pointer">
                    <span className="text-[11px] text-zinc-300">
                      {isEs ? 'Mostrar sello Hash SHA-256' : 'Show SHA-256 checksum'}
                    </span>
                    <input
                      type="checkbox"
                      checked={includeHash}
                      onChange={(e) => setIncludeHash(e.target.checked)}
                      className="w-4 h-4 accent-white"
                    />
                  </label>
                </div>

                {/* Datos adicionales desplegables */}
                <button
                  type="button"
                  onClick={() => setShowAuditAdvanced((v) => !v)}
                  className="w-full py-2 px-3 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 rounded-xl text-[10px] font-bold text-zinc-300 flex items-center justify-between cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <Sliders className="w-3.5 h-3.5 text-zinc-400" />
                    {isEs
                      ? 'Datos opcionales (Nombre, Cargo, DNI, Lugar)'
                      : 'Optional metadata (Name, Role, ID, Location)'}
                  </span>
                  <span>{showAuditAdvanced ? '▲' : '▼'}</span>
                </button>

                {showAuditAdvanced && (
                  <div className="space-y-2.5 p-3 bg-zinc-950/70 border border-zinc-800 rounded-2xl">
                    {creationTab !== 'type' && creationTab !== 'audit_box' && (
                      <input
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder={isEs ? 'Nombre completo (opcional)' : 'Full name (optional)'}
                        className="w-full p-2 bg-zinc-900 border border-zinc-700 rounded-xl text-xs text-white outline-none focus:border-white font-sans"
                      />
                    )}
                    <input
                      type="text"
                      value={signerRole}
                      onChange={(e) => setSignerRole(e.target.value)}
                      placeholder={
                        isEs ? 'Cargo / Empresa (opcional)' : 'Role / Organization (optional)'
                      }
                      className="w-full p-2 bg-zinc-900 border border-zinc-700 rounded-xl text-xs text-white outline-none focus:border-white font-sans"
                    />
                    <input
                      type="text"
                      value={signerId}
                      onChange={(e) => setSignerId(e.target.value)}
                      placeholder={isEs ? 'DNI / NIF / ID (opcional)' : 'ID / Passport (optional)'}
                      className="w-full p-2 bg-zinc-900 border border-zinc-700 rounded-xl text-xs text-white outline-none focus:border-white font-sans"
                    />
                    <input
                      type="text"
                      value={signerLocation}
                      onChange={(e) => setSignerLocation(e.target.value)}
                      placeholder={
                        isEs ? 'Ciudad / Lugar (opcional)' : 'City / Location (optional)'
                      }
                      className="w-full p-2 bg-zinc-900 border border-zinc-700 rounded-xl text-xs text-white outline-none focus:border-white font-sans"
                    />
                    <select
                      value={signatureReason}
                      onChange={(e) => setSignatureReason(e.target.value)}
                      className="w-full p-2 bg-zinc-900 border border-zinc-700 rounded-xl text-xs text-white outline-none focus:border-white font-sans cursor-pointer"
                    >
                      <option value="">{isEs ? 'Sin motivo impreso' : 'No printed reason'}</option>
                      <option value="Aprobado y Conforme">Aprobado y Conforme</option>
                      <option value="Revisado y Validado">Revisado y Validado</option>
                      <option value="Autorizado">Autorizado</option>
                      <option value="Copia Fiel del Original">Copia Fiel del Original</option>
                      <option value="Firma Digital">Firma Digital</option>
                    </select>
                  </div>
                )}
              </div>

              {/* SECCIÓN 3: ALCANCE DE PÁGINAS & EJECUCIÓN */}
              <div className="space-y-3 pt-1 border-t border-zinc-800">
                <div className="flex items-center gap-2 text-white font-bold text-xs uppercase tracking-wider pt-2">
                  <Layers className="w-4 h-4 text-amber-400" />
                  <span>{isEs ? '3. Páginas y Descarga' : '3. Pages & Export'}</span>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPageScope('current')}
                    className={`p-2 rounded-xl border text-[10px] font-bold transition-all cursor-pointer text-left ${
                      pageScope === 'current'
                        ? 'bg-white text-black border-white shadow'
                        : 'bg-zinc-900 border-zinc-700 text-zinc-400 hover:text-white'
                    }`}
                  >
                    {isEs ? `Solo Pág. ${targetPage}` : `Page ${targetPage} only`}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPageScope('all')}
                    className={`p-2 rounded-xl border text-[10px] font-bold transition-all cursor-pointer text-left ${
                      pageScope === 'all'
                        ? 'bg-white text-black border-white shadow'
                        : 'bg-zinc-900 border-zinc-700 text-zinc-400 hover:text-white'
                    }`}
                  >
                    {isEs ? 'Todas las Págs.' : 'All Pages'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPageScope('vobo')}
                    className={`p-2 rounded-xl border text-[10px] font-bold transition-all cursor-pointer text-left ${
                      pageScope === 'vobo'
                        ? 'bg-white text-black border-white shadow'
                        : 'bg-zinc-900 border-zinc-700 text-zinc-400 hover:text-white'
                    }`}
                  >
                    {isEs ? 'Expediente + VoBo' : 'File + VoBo'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPageScope('custom')}
                    className={`p-2 rounded-xl border text-[10px] font-bold transition-all cursor-pointer text-left ${
                      pageScope === 'custom'
                        ? 'bg-white text-black border-white shadow'
                        : 'bg-zinc-900 border-zinc-700 text-zinc-400 hover:text-white'
                    }`}
                  >
                    {isEs ? 'Rango Manual' : 'Custom Range'}
                  </button>
                </div>

                {pageScope === 'custom' && (
                  <input
                    type="text"
                    value={customPageRange}
                    onChange={(e) => setCustomPageRange(e.target.value)}
                    placeholder="1-3, 5"
                    className="w-full p-2 bg-zinc-900 border border-zinc-700 rounded-xl text-xs font-bold text-white outline-none focus:border-white font-mono"
                  />
                )}

                {pageScope === 'vobo' && (
                  <div className="space-y-1">
                    <input
                      type="text"
                      value={initialsText}
                      onChange={(e) => setInitialsText(e.target.value)}
                      placeholder={
                        isEs
                          ? 'Iniciales Vo.Bo. (ej: A.G.L. - Vo.Bo.)'
                          : 'Initials (e.g. J.D. - OK)'
                      }
                      className="w-full p-2 bg-zinc-900 border border-zinc-700 rounded-xl text-xs font-bold text-white outline-none focus:border-white font-mono"
                    />
                    <p className="text-[10px] text-zinc-500">
                      {isEs
                        ? `Firma principal en Pág. ${targetPage} y Vo.Bo. automático en las demás.`
                        : `Primary signature on Pg. ${targetPage}, VoBo on all other pages.`}
                    </p>
                  </div>
                )}

                {extraPlacements.length > 0 && (
                  <div className="p-2.5 bg-zinc-950 border border-zinc-800 rounded-xl space-y-1.5">
                    <div className="flex items-center justify-between text-[10px] text-sky-400 font-bold">
                      <span>
                        {isEs
                          ? `Firmas adicionales (${extraPlacements.length})`
                          : `Additional signatures (${extraPlacements.length})`}
                      </span>
                      <button
                        type="button"
                        onClick={() => setExtraPlacements([])}
                        className="text-red-400 hover:text-red-300 cursor-pointer"
                      >
                        {isEs ? 'Limpiar' : 'Clear'}
                      </button>
                    </div>
                    <div className="space-y-1 max-h-28 overflow-y-auto">
                      {extraPlacements.map((ep, idx) => (
                        <div
                          key={ep.id}
                          className="flex items-center justify-between text-[10px] bg-zinc-900 px-2 py-1 rounded-lg border border-zinc-800"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setTargetPage(ep.page);
                              setSelectedPlacementId(ep.id);
                            }}
                            className="text-zinc-200 hover:text-white cursor-pointer text-left truncate"
                          >
                            #{idx + 1} • {isEs ? `Pág. ${ep.page}` : `Pg. ${ep.page}`} ({ep.scale}%)
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setExtraPlacements((prev) => prev.filter((p) => p.id !== ep.id))
                            }
                            className="text-zinc-500 hover:text-red-400 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <label className="text-[10px] text-zinc-400 uppercase tracking-wider block mb-1 font-bold">
                    {isEs ? 'Nombre del archivo final:' : 'Output file name:'}
                  </label>
                  <input
                    type="text"
                    value={filePrefix}
                    onChange={(e) => setFilePrefix(e.target.value)}
                    className="w-full p-2 bg-zinc-900 border border-zinc-700 rounded-xl text-xs font-bold text-white outline-none focus:border-white font-mono"
                  />
                </div>

                {/* BOTONES DE PREVISUALIZACIÓN REAL Y FIRMA */}
                <div className="space-y-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void handleOpenRealPdfPreview()}
                    disabled={isProcessing || isGeneratingPreview || !activeSignature}
                    className="w-full py-2.5 px-4 bg-zinc-900 hover:bg-zinc-800 text-sky-300 border border-sky-500/40 font-bold rounded-xl text-xs transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {isGeneratingPreview ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>{isEs ? 'Generando vista previa...' : 'Rendering preview...'}</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4" />
                        <span>{isEs ? 'Previsualizar PDF Real' : 'Preview Final PDF'}</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => void executeSignPdf()}
                    disabled={isProcessing || isGeneratingPreview || !activeSignature}
                    className="w-full py-3.5 px-5 bg-white hover:bg-zinc-200 text-black font-extrabold rounded-2xl text-sm transition-all shadow-[0_0_20px_rgba(255,255,255,0.2)] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed font-sans uppercase tracking-tight"
                  >
                    {isProcessing ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin text-black" />
                        <span>{isEs ? 'Firmando Documento...' : 'Signing Document...'}</span>
                      </>
                    ) : (
                      <>
                        <PenTool className="w-5 h-5 text-black" />
                        <span>{isEs ? 'FIRMAR DOCUMENTO PDF' : 'SIGN PDF DOCUMENT'}</span>
                      </>
                    )}
                  </button>
                </div>

                {isProcessing && (
                  <div className="space-y-1.5 pt-1">
                    <div className="flex justify-between text-[11px] font-mono">
                      <span className="text-zinc-400 truncate">{progressMsg}</span>
                      <span className="text-white font-bold">{progressPercent}%</span>
                    </div>
                    <div className="w-full h-2 bg-zinc-900 rounded-full overflow-hidden border border-zinc-700">
                      <div
                        className="h-full bg-white transition-all duration-300"
                        style={{ width: `${progressPercent}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </motion.div>
      )}

      {/* MODAL DE VISTA PREVIA REAL DEL PDF FIRMADO */}
      {previewPdfState && (
        <PdfSignedPreviewModal
          pdfBuffer={previewPdfState.buffer}
          filename={previewPdfState.filename}
          initialPage={targetPage}
          isEs={isEs}
          onClose={() => setPreviewPdfState(null)}
          onConfirmDownload={() =>
            finalizeSignedBuffer({
              buffer: previewPdfState.buffer,
              totalPages: previewPdfState.totalPages,
            })
          }
        />
      )}
    </div>
  );
}
