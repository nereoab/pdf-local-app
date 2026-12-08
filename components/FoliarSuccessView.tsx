'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Download,
  CheckCircle2,
  Share2,
  Copy,
  Check,
  Eye,
  X,
  RotateCcw,
  Sparkles,
  Loader2,
  ShieldCheck,
  Pencil,
  FileText,
  Layers,
  Lock,
  PenTool,
  Zap,
  Globe,
  Monitor,
  Smartphone,
  ArrowRight,
  ChevronDown,
  Scissors,
  Link2,
} from 'lucide-react';
import {
  WhatsAppIcon,
  TelegramIcon,
  GoogleDriveIcon,
  FacebookIcon,
  GmailIcon,
  QrBrandIcon,
  SystemShareBrandIcon,
} from '@/components/ShareBrandIcons';
import { AnimatedCheckmark, triggerLuxuryConfetti } from '@/components/ui/AnimatedSuccessCheck';
import { useLanguage } from '@/context/LanguageContext';
import { useFileStore } from '@/store/useFileStore';
import { useRouter, usePathname } from 'next/navigation';
import { toast } from 'sonner';
import { trackToolEvent } from '@/lib/analytics';
import { getUrlForLanguage } from '@/lib/routes-config';
import { createShareLink, generateShareId, buildShareUrl } from '@/lib/share-service';
import {
  requestDriveAccessToken,
  uploadFileToDrive,
  type DriveUploadResult,
} from '@/lib/google-drive';

export interface FoliarSuccessViewProps {
  completedResult: {
    downloadUrl: string;
    filename: string;
    fileSize?: string;
    rawBlob?: Blob;
  };
  totalPages?: number;
  numberedCount?: number;
  modeText?: string;
  onReset: () => void;
  // Extensibilidad para otras herramientas (e.g. Editar Texto)
  toolName?: string;
  badgeText?: string;
  successTitle?: string;
  downloadButtonText?: string;
  shareSubject?: string;
  fallbackUrl?: string;
  metricBadge?: React.ReactNode;
  extraActions?: React.ReactNode;
  engineBadge?: string;
  isCloudEngine?: boolean;
  pageCountLabel?: string;
  extraFileActions?: React.ReactNode;
  telemetryFooter?: React.ReactNode;
  currentToolId?: string;
}

export default function FoliarSuccessView({
  completedResult,
  totalPages = 1,
  numberedCount,
  modeText,
  onReset,
  toolName,
  badgeText,
  successTitle,
  downloadButtonText,
  shareSubject,
  fallbackUrl,
  metricBadge,
  extraActions,
  engineBadge,
  isCloudEngine = false,
  pageCountLabel,
  extraFileActions,
  telemetryFooter,
  currentToolId,
}: FoliarSuccessViewProps) {
  const { lang } = useLanguage();
  const isEs = lang === 'es';
  const router = useRouter();
  const pathname = usePathname();
  const setGlobalFile = useFileStore((s) => s.setGlobalFile);

  // Estados interactivos
  const [downloaded, setDownloaded] = useState(false);
  const [copiedFile, setCopiedFile] = useState(false);
  const [isEditingName, setIsEditingName] = useState(false);
  const [customFilename, setCustomFilename] = useState(completedResult.filename);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [showQRModal, setShowQRModal] = useState(false);
  const [showWhatsAppModal, setShowWhatsAppModal] = useState(false);
  const [showShareMenu, setShowShareMenu] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const shareMenuRef = useRef<HTMLDivElement>(null);
  const hasInitializedSuccessRef = useRef(false);

  const MAX_TEMP_SHARE_BYTES = 50 * 1024 * 1024;
  const isOverShareLimit = (completedResult.rawBlob?.size ?? 0) >= MAX_TEMP_SHARE_BYTES;

  // ID determinístico y enlace oficial instantáneo (0ms)
  const [shareId] = useState<string>(() => generateShareId());
  const instantShareUrl = buildShareUrl(shareId);
  const [shareUrl, setShareUrl] = useState<string>(instantShareUrl);
  const [uploadStatus, setUploadStatus] = useState<'idle' | 'uploading' | 'ready' | 'error'>(
    'idle',
  );
  const uploadPromiseRef = useRef<Promise<string> | null>(null);

  // Google Drive modal states
  const [showDriveModal, setShowDriveModal] = useState(false);
  const [driveStatus, setDriveStatus] = useState<'auth' | 'uploading' | 'success' | 'error'>(
    'auth',
  );
  const [driveError, setDriveError] = useState<string | null>(null);
  const [driveResult, setDriveResult] = useState<DriveUploadResult | null>(null);

  const activeFilename = customFilename.trim() || completedResult.filename;

  // Iniciar subida segura en segundo plano sin bloquear la UI
  const ensureUploadStarted = useCallback(
    (forceRetry: boolean = false): Promise<string> => {
      if (!forceRetry && uploadPromiseRef.current) return uploadPromiseRef.current;
      const blob = completedResult.rawBlob;
      if (!blob) {
        setUploadStatus('ready');
        return Promise.resolve(instantShareUrl);
      }

      setUploadStatus('uploading');
      const promise = (async () => {
        try {
          const resolvedToolName = toolName || (isEs ? 'Foliado de PDF' : 'PDF Numbering');
          const res = await createShareLink(blob, activeFilename, resolvedToolName, shareId);
          setUploadStatus('ready');
          if (res?.shareUrl) {
            setShareUrl(res.shareUrl);
            return res.shareUrl;
          }
          return instantShareUrl;
        } catch (err) {
          console.warn('[FoliarSuccessView] Sincronización en segundo plano reportó error:', err);
          setUploadStatus('error');
          uploadPromiseRef.current = null;
          throw err;
        }
      })();

      uploadPromiseRef.current = promise;
      return promise;
    },
    [completedResult.rawBlob, activeFilename, shareId, toolName, isEs, instantShareUrl],
  );

  // Disparar confetti y analítica una sola vez; no subir archivo en background salvo acción explícita
  useEffect(() => {
    if (hasInitializedSuccessRef.current) return;
    hasInitializedSuccessRef.current = true;
    try {
      triggerLuxuryConfetti();
      trackToolEvent(toolName || 'pdf_tool', 'tool_completed', { filename: activeFilename });
    } catch {
      // no-op si no está disponible
    }
  }, [toolName, activeFilename]);

  // Cerrar menú desplegable de compartir al hacer clic fuera o pulsar Escape
  useEffect(() => {
    if (!showShareMenu) return;
    const handleOutside = (e: MouseEvent) => {
      if (shareMenuRef.current && !shareMenuRef.current.contains(e.target as Node)) {
        setShowShareMenu(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowShareMenu(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [showShareMenu]);

  // Recuperar enlace de descarga oficial de PDFBlack bajo demanda
  const getOrCreateShareLink = async (channel: string = 'compartir'): Promise<string> => {
    if (uploadStatus === 'ready') return shareUrl;

    if (isOverShareLimit) {
      toast.error(
        isEs
          ? 'Los enlaces temporales de 24 h admiten archivos menores a 50 MB. Usa Descargar, Guardar en Drive o Más Apps.'
          : 'Temporary 24 h share links support files under 50 MB. Use Download, Save to Drive, or More Apps.',
        { duration: 6000 },
      );
      throw new Error('File exceeds 50 MB temporary share limit');
    }

    const toastId = toast.loading(
      isEs
        ? `Preparando enlace temporal (24 h) para ${channel}...`
        : `Preparing temporary 24 h link for ${channel}...`,
    );

    try {
      const confirmedUrl = await ensureUploadStarted(uploadStatus === 'error');
      toast.dismiss(toastId);
      return confirmedUrl;
    } catch (err) {
      const customMsg = err instanceof Error ? err.message : '';
      toast.error(
        customMsg ||
          (isEs
            ? `No se pudo preparar el enlace para ${channel}. Haz clic para reintentar.`
            : `Could not prepare link for ${channel}. Click to retry.`),
        { id: toastId },
      );
      throw new Error('Upload not ready');
    }
  };

  // Helper universal para copiar al portapapeles con fallback para evitar restricciones de permisos del navegador
  const copyToClipboard = async (text: string): Promise<boolean> => {
    try {
      if (
        typeof navigator !== 'undefined' &&
        navigator.clipboard &&
        typeof navigator.clipboard.writeText === 'function'
      ) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (e) {
      console.warn('navigator.clipboard.writeText falló o fue bloqueado, ejecutando fallback', e);
    }

    try {
      const textArea = document.createElement('textarea');
      textArea.value = text;
      textArea.style.position = 'fixed';
      textArea.style.top = '0';
      textArea.style.left = '0';
      textArea.style.width = '2em';
      textArea.style.height = '2em';
      textArea.style.padding = '0';
      textArea.style.border = 'none';
      textArea.style.outline = 'none';
      textArea.style.boxShadow = 'none';
      textArea.style.background = 'transparent';
      textArea.setAttribute('readonly', '');
      document.body.appendChild(textArea);
      textArea.focus();
      textArea.select();
      const successful = document.execCommand('copy');
      document.body.removeChild(textArea);
      return successful;
    } catch (err) {
      console.error('Fallback execCommand copy falló', err);
      return false;
    }
  };

  // Generar QR dinámico para el modal apuntando al enlace oficial del documento
  useEffect(() => {
    if (!showQRModal) return;

    let isMounted = true;
    (async () => {
      try {
        const QRCode = await import('qrcode');
        const targetUrl = await getOrCreateShareLink();
        const url = await QRCode.toDataURL(targetUrl, {
          width: 280,
          margin: 1.5,
          color: {
            dark: '#000000',
            light: '#FAF6EE',
          },
        });
        if (isMounted) setQrDataUrl(url);
      } catch (err) {
        console.warn('QR Code load fallback', err);
      }
    })();

    return () => {
      isMounted = false;
    };
  }, [showQRModal]);

  // 1. Descarga manual con confetti
  const handleManualDownload = () => {
    if (!completedResult.downloadUrl) return;
    const link = document.createElement('a');
    link.href = completedResult.downloadUrl;
    link.download = activeFilename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    trackToolEvent(toolName || 'pdf_tool', 'file_downloaded', { filename: activeFilename });
    setDownloaded(true);
    triggerLuxuryConfetti();
    toast.success(isEs ? '¡Descarga iniciada con éxito!' : 'Download started successfully!');
  };

  // 2. Copiar enlace oficial al portapapeles
  const handleCopyShareLink = async () => {
    try {
      const targetUrl = await getOrCreateShareLink(isEs ? 'copiar enlace' : 'copy link');
      const ok = await copyToClipboard(targetUrl);
      if (ok) {
        trackToolEvent(toolName || 'pdf_tool', 'file_shared', { method: 'copy_link' });
        setCopiedFile(true);
        setTimeout(() => setCopiedFile(false), 3000);
        toast.success(
          isEs
            ? '¡Enlace oficial de PDFBlack copiado al portapapeles!'
            : 'Official PDFBlack link copied to clipboard!',
        );
      }
    } catch {
      // Error notificado en getOrCreateShareLink
    }
  };

  // 3. Compartir en WhatsApp - Abrir selector Web vs Escritorio (sube solo al elegir WhatsApp)
  const handleShareWhatsApp = () => {
    if (isOverShareLimit) {
      toast.error(
        isEs
          ? 'Los enlaces web de WhatsApp admiten archivos menores a 50 MB. Usa Descargar, Guardar en Drive o Más Apps.'
          : 'WhatsApp web links support files under 50 MB. Use Download, Save to Drive, or More Apps.',
        { duration: 6000 },
      );
      return;
    }
    setShowShareMenu(false);
    setShowWhatsAppModal(true);
    if (uploadStatus === 'error') {
      ensureUploadStarted(true).catch(() => {});
    } else if (uploadStatus === 'idle') {
      ensureUploadStarted().catch(() => {});
    }
  };

  const handleLaunchWhatsAppWeb = async () => {
    try {
      const baseLink = await getOrCreateShareLink('WhatsApp');
      const link = `${baseLink}?utm_source=whatsapp&utm_medium=social_share&utm_campaign=document_p2p`;
      const subject = shareSubject || (isEs ? 'documento' : 'document');
      const text = encodeURIComponent(
        isEs
          ? `📄 Hola, te comparto el ${subject}: *${activeFilename}*\n\n🔗 Puedes descargarlo o verlo aquí:\n${link}\n\n✨ Procesado con PDFBlack: https://pdf-black.com`
          : `📄 Hi, sharing the ${subject}: *${activeFilename}*\n\n🔗 View and download it here:\n${link}\n\n✨ Processed with PDFBlack: https://pdf-black.com`,
      );
      trackToolEvent(toolName || 'pdf_tool', 'file_shared', {
        method: 'whatsapp_web',
        tool: toolName,
      });
      window.open(`https://api.whatsapp.com/send?text=${text}`, '_blank', 'noopener,noreferrer');
      setShowWhatsAppModal(false);
      toast.success(
        isEs
          ? '¡Elige tu contacto en WhatsApp para enviarle el enlace!'
          : 'Choose your contact in WhatsApp to send the link!',
        { duration: 5000 },
      );
    } catch {
      // Error notificado en getOrCreateShareLink
    }
  };

  const handleLaunchWhatsAppDesktop = async () => {
    try {
      const baseLink = await getOrCreateShareLink('WhatsApp');
      const link = `${baseLink}?utm_source=whatsapp&utm_medium=social_share&utm_campaign=document_p2p`;
      const subject = shareSubject || (isEs ? 'documento' : 'document');
      const text = encodeURIComponent(
        isEs
          ? `📄 Hola, te comparto el ${subject}: *${activeFilename}*\n\n🔗 Puedes descargarlo o verlo aquí:\n${link}\n\n✨ Procesado con PDFBlack: https://pdf-black.com`
          : `📄 Hi, sharing the ${subject}: *${activeFilename}*\n\n🔗 View and download it here:\n${link}\n\n✨ Processed with PDFBlack: https://pdf-black.com`,
      );
      trackToolEvent(toolName || 'pdf_tool', 'file_shared', {
        method: 'whatsapp_desktop',
        tool: toolName,
      });
      window.location.href = `whatsapp://send?text=${text}`;
      setShowWhatsAppModal(false);
      toast.success(
        isEs
          ? '¡Elige tu contacto en WhatsApp para enviarle el enlace!'
          : 'Choose your contact in WhatsApp to send the link!',
        { duration: 5000 },
      );
    } catch {
      // Error notificado en getOrCreateShareLink
    }
  };

  const handleDirectMobileShareWhatsApp = async () => {
    try {
      const baseLink = await getOrCreateShareLink('WhatsApp');
      const link = `${baseLink}?utm_source=whatsapp&utm_medium=social_share&utm_campaign=document_p2p`;
      const subject = shareSubject || (isEs ? 'documento' : 'document');
      if (completedResult.rawBlob && typeof navigator !== 'undefined' && navigator.canShare) {
        const file = new File([completedResult.rawBlob], activeFilename, {
          type: 'application/pdf',
        });
        if (navigator.canShare({ files: [file] })) {
          try {
            await navigator.share({
              files: [file],
              title: activeFilename,
              url: link,
              text: isEs
                ? `Te comparto el ${subject}: ${activeFilename} (${link})`
                : `Sharing ${subject}: ${activeFilename} (${link})`,
            });
            trackToolEvent(toolName || 'pdf_tool', 'file_shared', {
              method: 'whatsapp_native',
              tool: toolName,
            });
            setShowWhatsAppModal(false);
            toast.success(isEs ? '¡Archivo enviado a WhatsApp!' : 'File sent to WhatsApp!');
            return;
          } catch (e) {
            if ((e as Error).name === 'AbortError') return;
          }
        }
      }
      handleLaunchWhatsAppDesktop();
    } catch {
      // Error notificado en getOrCreateShareLink
    }
  };

  // 4. Compartir en Telegram (con atribución exacta de analítica)
  const handleShareTelegram = async () => {
    try {
      const baseLink = await getOrCreateShareLink('Telegram');
      const link = `${baseLink}?utm_source=telegram&utm_medium=social_share&utm_campaign=document_p2p`;
      const sizeStr = completedResult.fileSize ? ` (${completedResult.fileSize})` : '';
      const text = encodeURIComponent(
        isEs
          ? `📁 *${activeFilename}*${sizeStr}\n⚡ Documento optimizado con PDFBlack\n🔗 Descárgalo o visualízalo aquí:`
          : `📁 *${activeFilename}*${sizeStr}\n⚡ Document processed with PDFBlack\n🔗 Download or view it here:`,
      );
      const url = encodeURIComponent(link);
      trackToolEvent(toolName || 'pdf_tool', 'file_shared', { method: 'telegram', tool: toolName });
      window.open(
        `https://t.me/share/url?url=${url}&text=${text}`,
        '_blank',
        'noopener,noreferrer',
      );
      toast.success(isEs ? 'Abriendo Telegram...' : 'Opening Telegram...');
    } catch {
      // Error notificado en getOrCreateShareLink
    }
  };

  // 5. Guardar en Google Drive (OAuth + Upload directo)
  const handleShareGoogleDrive = useCallback(async () => {
    const clientId =
      process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
      '878586961850-po91701o6f8610hbdl3t3cc668nf95vb.apps.googleusercontent.com';

    // Recuperar blob directo o mediante URL de descarga si no está en memoria
    let blob = completedResult.rawBlob;
    if (!blob && completedResult.downloadUrl) {
      try {
        const res = await fetch(completedResult.downloadUrl);
        blob = await res.blob();
      } catch (fetchErr) {
        console.warn('[Google Drive] No se pudo recuperar blob desde downloadUrl:', fetchErr);
      }
    }

    if (!blob) {
      toast.error(
        isEs
          ? 'No se encontró el archivo para subir. Intenta descargar primero.'
          : 'File not found for upload. Try downloading first.',
      );
      return;
    }

    // Abrir modal y comenzar flujo OAuth
    setShowDriveModal(true);
    setDriveStatus('auth');
    setDriveError(null);
    setDriveResult(null);

    try {
      // Paso 1: OAuth popup — el usuario elige su cuenta de Google
      const accessToken = await requestDriveAccessToken(clientId);

      // Paso 2: Subir archivo
      setDriveStatus('uploading');
      const result = await uploadFileToDrive(blob, activeFilename, accessToken);

      // Paso 3: ¡Éxito!
      setDriveResult(result);
      setDriveStatus('success');
      toast.success(
        isEs
          ? '¡Archivo guardado en Google Drive con éxito!'
          : 'File saved to Google Drive successfully!',
      );
    } catch (err) {
      console.error('[Google Drive] Upload error:', err);
      const message = err instanceof Error ? err.message : 'Unknown error';

      // Si el usuario cerró el popup de OAuth o fue bloqueado
      if (message.includes('popup') || message.includes('closed') || message.includes('blocked')) {
        setShowDriveModal(false);
        toast.info(
          isEs
            ? 'Ventana de Google cerrada o bloqueada por el navegador.'
            : 'Google popup closed or blocked by browser.',
        );
        return;
      }

      setDriveError(message);
      setDriveStatus('error');
    }
  }, [completedResult.rawBlob, completedResult.downloadUrl, activeFilename, isEs]);

  // 6. Compartir en Facebook
  const handleShareFacebook = async () => {
    try {
      const baseLink = await getOrCreateShareLink('Facebook');
      const link = `${baseLink}?utm_source=facebook&utm_medium=social_share&utm_campaign=document_p2p`;
      const url = encodeURIComponent(link);
      trackToolEvent(toolName || 'pdf_tool', 'file_shared', { method: 'facebook', tool: toolName });
      window.open(
        `https://www.facebook.com/sharer/sharer.php?u=${url}`,
        '_blank',
        'noopener,noreferrer,width=600,height=500',
      );
    } catch {
      // Error notificado en getOrCreateShareLink
    }
  };

  // 7. Enviar por Correo / Gmail
  const handleShareEmail = async () => {
    try {
      const baseLink = await getOrCreateShareLink(isEs ? 'correo' : 'email');
      const link = `${baseLink}?utm_source=email&utm_medium=share_email&utm_campaign=document_p2p`;
      const subjectTitle = shareSubject || (isEs ? 'documento procesado' : 'processed document');
      const capitalizedSubject = subjectTitle.charAt(0).toUpperCase() + subjectTitle.slice(1);
      const subject = encodeURIComponent(`${capitalizedSubject}: ${activeFilename} - PDFBlack`);
      const body = encodeURIComponent(
        isEs
          ? `Hola,\n\nTe comparto el ${subjectTitle} "${activeFilename}" procesado de forma segura mediante PDFBlack.\n\nPuedes previsualizarlo o descargarlo directamente aquí:\n${link}\n\nSaludos,\nPDFBlack Suite`
          : `Hi,\n\nSharing the ${subjectTitle} "${activeFilename}" processed securely via PDFBlack.\n\nYou can preview or download it directly here:\n${link}\n\nRegards,\nPDFBlack Suite`,
      );
      trackToolEvent(toolName || 'pdf_tool', 'file_shared', { method: 'email', tool: toolName });
      const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&su=${subject}&body=${body}`;
      window.open(gmailUrl, '_blank', 'noopener,noreferrer');
      toast.success(isEs ? 'Abriendo Gmail...' : 'Opening Gmail...');
    } catch {
      // Error notificado en getOrCreateShareLink
    }
  };

  // 8. Compartir del Sistema / Más Apps (AirDrop, Bluetooth, etc.)
  const handleNativeShare = async () => {
    const subjectTitle = shareSubject || (isEs ? 'documento procesado' : 'processed document');
    if (completedResult.rawBlob && typeof navigator !== 'undefined' && navigator.canShare) {
      const file = new File([completedResult.rawBlob], activeFilename, {
        type: 'application/pdf',
      });
      if (navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({
            files: [file],
            title: activeFilename,
            text: isEs
              ? `${subjectTitle}: ${activeFilename}`
              : `${subjectTitle}: ${activeFilename}`,
          });
          toast.success(isEs ? '¡Compartido!' : 'Shared successfully!');
          return;
        } catch (e) {
          if ((e as Error).name === 'AbortError') return;
        }
      }
    }

    if (navigator.share) {
      try {
        await navigator.share({
          title: activeFilename,
          text: `${subjectTitle}: ${activeFilename}`,
          url: 'https://pdf-black.com',
        });
        return;
      } catch (e) {
        if ((e as Error).name === 'AbortError') return;
      }
    }

    handleCopyShareLink();
  };

  // 9. Encadenamiento suave hacia otra herramienta
  const handleNavigateToTool = async (targetPath: string) => {
    try {
      if (completedResult.rawBlob) {
        const fileToPass = new File([completedResult.rawBlob], activeFilename, {
          type: 'application/pdf',
        });
        setGlobalFile(fileToPass);
        toast.info(
          isEs
            ? `Cargando ${activeFilename} en la siguiente herramienta...`
            : `Loading ${activeFilename} into next tool...`,
        );
      }
      router.push(targetPath);
    } catch (err) {
      console.error(err);
      router.push(targetPath);
    }
  };

  const activeRouteRef = `${pathname || ''} ${fallbackUrl || ''}`.toLowerCase();
  const allChainTools = [
    {
      id: 'comprimir',
      match: ['comprimir', 'compress'],
      name: isEs ? 'Comprimir PDF' : 'Compress PDF',
      icon: Zap,
      path: getUrlForLanguage('/optimizar/comprimir', lang),
    },
    {
      id: 'firma',
      match: ['firmar', 'firma', 'sign'],
      name: isEs ? 'Firmar PDF' : 'Sign PDF',
      icon: PenTool,
      path: getUrlForLanguage('/editar/firmar', lang),
    },
    {
      id: 'proteger',
      match: ['proteger', 'protect'],
      name: isEs ? 'Proteger' : 'Protect',
      icon: Lock,
      path: getUrlForLanguage('/optimizar/proteger', lang),
    },
    {
      id: 'dividir',
      match: ['dividir', 'split'],
      name: isEs ? 'Dividir PDF' : 'Split PDF',
      icon: Scissors,
      path: getUrlForLanguage('/organizar/dividir', lang),
    },
    {
      id: 'unir',
      match: ['unir', 'merge'],
      name: isEs ? 'Unir PDF' : 'Merge PDF',
      icon: Layers,
      path: getUrlForLanguage('/organizar/unir', lang),
    },
  ];
  const chainTools = allChainTools
    .filter((tool) => {
      if (currentToolId && tool.id === currentToolId) return false;
      return !tool.match.some((kw) => activeRouteRef.includes(kw));
    })
    .slice(0, 4);

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      className="w-full max-w-4xl mx-auto my-6 font-sans space-y-4"
    >
      {/* ── MASTER COCKPIT: ESTADO, ARCHIVO Y DASHBOARD DE TELEMETRÍA (DISEÑO LINEAR / GEMINI 4 ARGON) ── */}
      <div className="bg-gradient-to-b from-[#14151C] via-[#111217] to-[#0D0E12] border border-zinc-700/80 rounded-3xl p-5 sm:p-6 backdrop-blur-md shadow-2xl relative overflow-hidden space-y-4">
        {/* Línea de brillo superior platino champagne */}
        <div className="absolute top-0 inset-x-0 h-[1px] bg-gradient-to-r from-transparent via-[#FAF6EE]/30 to-transparent pointer-events-none" />

        {/* 1. FILA DE ESTADO SUPERIOR (CABECERA ELEGANTE UNIFICADA) */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-zinc-800/80">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-zinc-900 border border-[#E8DFCF]/40 rounded-xl text-[#FAF6EE] shadow-[0_0_15px_rgba(232,223,207,0.2)] flex-shrink-0">
              <AnimatedCheckmark size={22} />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap mb-0.5">
                <span className="flex items-center gap-1.5 px-2.5 py-0.5 bg-[#FAF6EE]/10 border border-[#E8DFCF]/30 text-[#E8DFCF] font-bold text-[10px] font-mono rounded-full uppercase tracking-wider">
                  <Sparkles className="w-3 h-3 text-[#FAF6EE]" />
                  {badgeText || (isEs ? 'Proceso Completado' : 'Process Completed')}
                </span>
                <span className="flex items-center gap-1 px-2.5 py-0.5 bg-zinc-900 border border-zinc-700 rounded-full text-zinc-300 text-[10px] font-mono">
                  <ShieldCheck className="w-3 h-3 text-emerald-400" />
                  {isCloudEngine
                    ? isEs
                      ? 'Procesamiento Cloud'
                      : 'Cloud Processing'
                    : isEs
                      ? '100% Local & Privado'
                      : '100% Local & Private'}
                </span>
              </div>
              <h2 className="text-base sm:text-lg md:text-xl font-extrabold text-white tracking-tight uppercase">
                {successTitle ||
                  (isEs ? '¡Documento Listo para Descargar!' : 'Document Ready for Download!')}
              </h2>
            </div>
          </div>

          <button
            onClick={onReset}
            className="flex items-center gap-1.5 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white px-3.5 py-2 rounded-xl text-xs font-mono border border-zinc-700 hover:border-[#E8DFCF]/50 transition-all cursor-pointer shadow-sm self-stretch sm:self-auto justify-center flex-shrink-0"
            title={isEs ? 'Procesar otro archivo' : 'Process another file'}
          >
            <RotateCcw className="w-3.5 h-3.5 text-white" />
            <span>{isEs ? 'Procesar otro archivo' : 'Process another file'}</span>
          </button>
        </div>

        {/* 2. CUERPO MODULAR (OPCIÓN 2: FOCO EN EL AHORRO / LINEAR DASHBOARD) */}
        <div
          className={`grid grid-cols-1 ${metricBadge ? 'lg:grid-cols-12' : ''} gap-3.5 items-stretch`}
        >
          {/* LADO IZQUIERDO: ARCHIVO + ACCIONES RÁPIDAS */}
          <div
            className={`${
              metricBadge ? 'lg:col-span-6 xl:col-span-7' : 'w-full'
            } flex flex-col justify-between bg-black/40 border border-zinc-800/80 rounded-2xl p-4 space-y-3.5`}
          >
            <div className="flex items-start gap-3 min-w-0">
              <div className="bg-zinc-800 border border-zinc-600 p-2.5 rounded-xl flex-shrink-0">
                <FileText className="w-5 h-5 text-white" />
              </div>
              <div className="min-w-0 flex-1">
                {isEditingName ? (
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={customFilename}
                      onChange={(e) => setCustomFilename(e.target.value)}
                      onBlur={() => setIsEditingName(false)}
                      onKeyDown={(e) => e.key === 'Enter' && setIsEditingName(false)}
                      autoFocus
                      className="bg-black/60 border border-[#E8DFCF] rounded-lg px-2.5 py-1 text-sm text-white font-mono focus:outline-none focus:ring-1 focus:ring-[#FAF6EE] w-full"
                    />
                    <button
                      onClick={() => setIsEditingName(false)}
                      className="p-1.5 bg-zinc-800 hover:bg-zinc-700 rounded-lg text-emerald-400 flex-shrink-0"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <span className="text-white font-bold text-sm sm:text-base truncate font-mono">
                      {activeFilename}
                    </span>
                    <button
                      onClick={() => setIsEditingName(true)}
                      className="p-1 hover:bg-zinc-800 rounded text-zinc-400 hover:text-white transition-colors cursor-pointer flex-shrink-0"
                      title={isEs ? 'Renombrar archivo' : 'Rename file'}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                <div className="flex items-center gap-2 text-xs text-zinc-400 font-mono mt-1.5 flex-wrap">
                  <span className="px-2 py-0.5 bg-zinc-800 border border-zinc-700 rounded text-zinc-200 font-bold uppercase text-[10px]">
                    {(() => {
                      const lower = activeFilename.toLowerCase();
                      if (lower.endsWith('.zip')) return 'ZIP';
                      if (lower.endsWith('.docx') || lower.endsWith('.doc')) return 'DOCX';
                      if (
                        lower.endsWith('.xlsx') ||
                        lower.endsWith('.xls') ||
                        lower.endsWith('.csv')
                      )
                        return 'XLSX';
                      if (lower.endsWith('.pptx') || lower.endsWith('.ppt')) return 'PPTX';
                      if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'JPG';
                      if (lower.endsWith('.png')) return 'PNG';
                      if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'HTML';
                      if (lower.endsWith('.txt')) return 'TXT';
                      return 'PDF';
                    })()}
                  </span>
                  {!metricBadge && completedResult.fileSize && (
                    <span>• {completedResult.fileSize}</span>
                  )}
                  {pageCountLabel ? (
                    <span className="text-zinc-300">• {pageCountLabel}</span>
                  ) : numberedCount !== undefined && totalPages !== undefined ? (
                    <span className="text-zinc-300">
                      • {numberedCount} {isEs ? 'de' : 'of'} {totalPages} {isEs ? 'págs' : 'pages'}
                    </span>
                  ) : totalPages !== undefined && totalPages > 0 ? (
                    <span className="text-zinc-300">
                      • {totalPages}{' '}
                      {totalPages === 1 ? (isEs ? 'página' : 'page') : isEs ? 'páginas' : 'pages'}
                    </span>
                  ) : null}
                  {modeText && !metricBadge && (
                    <span className="text-zinc-500 hidden sm:inline">• {modeText}</span>
                  )}
                </div>
              </div>
            </div>

            {/* Acciones directas integradas del archivo */}
            <div className="flex items-center flex-wrap gap-2 pt-2.5 border-t border-zinc-800/60">
              {(() => {
                const lower = activeFilename.toLowerCase();
                const isNonViewableOfficeOrArchive =
                  lower.endsWith('.zip') ||
                  lower.endsWith('.docx') ||
                  lower.endsWith('.doc') ||
                  lower.endsWith('.xlsx') ||
                  lower.endsWith('.xls') ||
                  lower.endsWith('.csv') ||
                  lower.endsWith('.pptx') ||
                  lower.endsWith('.ppt');
                if (isNonViewableOfficeOrArchive) return null;
                return (
                  <button
                    onClick={() => setShowPreviewModal(true)}
                    className="flex items-center justify-center gap-1.5 px-3 py-1.5 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 hover:text-white rounded-xl text-xs font-mono border border-zinc-700 hover:border-zinc-500 transition-all cursor-pointer shadow-sm"
                  >
                    <Eye className="w-3.5 h-3.5 text-[#FAF6EE]" />
                    <span>{isEs ? 'Vista Previa' : 'Preview'}</span>
                  </button>
                );
              })()}
              {extraFileActions}
            </div>
          </div>

          {/* LADO DERECHO: WIDGET DASHBOARD TELEMETRÍA */}
          {metricBadge && (
            <div className="lg:col-span-6 xl:col-span-5 bg-gradient-to-br from-[#121715] via-[#0e1311] to-[#0a0d10] border border-emerald-500/25 rounded-2xl p-4 flex flex-col justify-between shadow-inner space-y-3">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-emerald-500/15">
                <span className="flex items-center gap-1.5 text-[10px] font-mono font-bold text-emerald-400 uppercase tracking-wider">
                  <Zap className="w-3.5 h-3.5 text-emerald-400" />
                  {isEs ? 'Telemetría de Ahorro' : 'Savings Telemetry'}
                </span>
                <span className="text-[9px] font-mono text-emerald-400/80 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded font-bold whitespace-nowrap">
                  {engineBadge || (isEs ? 'Motor Local RAM' : 'Local RAM Engine')}
                </span>
              </div>

              <div className="flex-1 flex items-center">{metricBadge}</div>

              {telemetryFooter && (
                <div className="pt-2 border-t border-emerald-500/15">{telemetryFooter}</div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ── 3. EL CUADRO DE LA SOLUCIÓN (DESCARGA ARRIBA + COMPARTIR DEBAJO) ── */}
      <div className="relative w-full rounded-3xl p-[1.5px] overflow-hidden shadow-2xl">
        {/* Haz de luz láser perimetral animado */}
        <div className="absolute -inset-[150%] animate-[spin_6s_linear_infinite] bg-[conic-gradient(from_0deg,transparent_0_310deg,#FAF6EE_345deg,#E8DFCF_360deg)] pointer-events-none opacity-85" />
        {/* Resplandor ambiental de lujo */}
        <div className="absolute -inset-4 bg-gradient-to-r from-[#E8DFCF]/15 via-[#FAF6EE]/10 to-[#DFD5C2]/15 rounded-3xl blur-2xl pointer-events-none" />

        {/* Contenedor principal de acción */}
        <div className="relative w-full bg-gradient-to-b from-[#18181f] via-[#111116] to-[#0a0a0d] rounded-2xl sm:rounded-3xl p-5 sm:p-7 space-y-6">
          <div className="absolute top-0 inset-x-0 h-[1px] bg-gradient-to-r from-transparent via-[#FAF6EE]/40 to-transparent pointer-events-none" />

          {/* ── A) BOTÓN DE DESCARGA PRINCIPAL (ARRIBA) ── */}
          <div className="space-y-2">
            <motion.button
              whileHover={{ scale: 1.015 }}
              whileTap={{ scale: 0.985 }}
              onClick={handleManualDownload}
              className={`w-full relative overflow-hidden flex flex-col sm:flex-row items-center justify-center gap-3 px-6 py-3.5 sm:py-4 rounded-xl sm:rounded-2xl font-sans font-bold text-base sm:text-lg transition-all cursor-pointer shadow-xl group border ${
                downloaded
                  ? 'bg-gradient-to-r from-[#FAF6EE] to-[#E8DFCF] text-black border-[#FAF6EE] shadow-[0_0_35px_rgba(250,246,238,0.5)]'
                  : 'bg-gradient-to-r from-[#FAF6EE] via-[#E8DFCF] to-[#DFD5C2] text-black shadow-[0_0_30px_rgba(232,223,207,0.35)] hover:shadow-[0_0_45px_rgba(250,246,238,0.65)] border-[#FAF6EE]'
              }`}
            >
              {/* Shimmer sweep infinito */}
              <span className="absolute inset-0 w-full h-full bg-gradient-to-r from-transparent via-white/70 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000 ease-in-out pointer-events-none" />

              <div className="flex items-center gap-2.5">
                {downloaded ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-800 flex-shrink-0 stroke-[2.5]" />
                ) : (
                  <Download className="w-5 h-5 text-black group-hover:translate-y-0.5 transition-transform flex-shrink-0 stroke-[2.5]" />
                )}
                <span className="tracking-tight">
                  {downloaded
                    ? isEs
                      ? 'Descargar de nuevo'
                      : 'Download again'
                    : downloadButtonText || (isEs ? 'Descargar PDF' : 'Download PDF')}
                </span>
              </div>

              {completedResult.fileSize && (
                <span className="text-xs font-mono font-semibold bg-black/10 px-2.5 py-0.5 rounded-full text-black/85">
                  {completedResult.fileSize}
                </span>
              )}
            </motion.button>
          </div>

          {/* ── ACCIONES ADICIONALES (OPCIONAL: WORD / COPIAR TEXTO) ── */}
          {extraActions && <div className="pt-2 border-t border-zinc-800/80">{extraActions}</div>}

          {/* ── B) BARRA COMPACTA DE COMPARTIR Y GUARDAR (BAJO DEMANDA) ── */}
          <div ref={shareMenuRef} className="space-y-2.5 pt-2 border-t border-zinc-800/80">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-stretch">
              {/* 1. Botón desplegable Compartir archivo */}
              <button
                type="button"
                onClick={() => setShowShareMenu((v) => !v)}
                aria-expanded={showShareMenu}
                className={`w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-mono font-semibold transition-all cursor-pointer shadow-sm border ${
                  showShareMenu
                    ? 'bg-zinc-800 text-white border-[#E8DFCF]/60'
                    : 'bg-zinc-900 hover:bg-zinc-800 text-zinc-200 hover:text-white border-zinc-700 hover:border-zinc-500'
                }`}
              >
                <Share2 className="w-3.5 h-3.5 text-[#FAF6EE]" />
                <span>{isEs ? 'Compartir archivo' : 'Share file'}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-zinc-400 transition-transform ${showShareMenu ? 'rotate-180' : ''}`}
                />
              </button>

              {/* 2. Guardar directo en Google Drive */}
              <button
                type="button"
                onClick={handleShareGoogleDrive}
                className="flex items-center justify-center gap-2 px-4 py-2.5 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 hover:text-white border border-zinc-700 hover:border-amber-500/50 rounded-xl text-xs font-mono font-semibold transition-all cursor-pointer shadow-sm"
              >
                <GoogleDriveIcon className="w-4 h-4 flex-shrink-0" />
                <span>{isEs ? 'Guardar en Drive' : 'Save to Drive'}</span>
              </button>

              {/* 3. Generar / Copiar enlace temporal bajo demanda */}
              <button
                type="button"
                onClick={handleCopyShareLink}
                disabled={uploadStatus === 'uploading'}
                className="flex items-center justify-center gap-2 px-4 py-2.5 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 hover:text-white border border-zinc-700 hover:border-[#E8DFCF]/60 rounded-xl text-xs font-mono font-semibold transition-all cursor-pointer shadow-sm disabled:opacity-60"
              >
                {uploadStatus === 'uploading' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />
                ) : copiedFile ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Link2 className="w-3.5 h-3.5 text-[#FAF6EE]" />
                )}
                <span className="truncate">
                  {uploadStatus === 'uploading'
                    ? isEs
                      ? 'Generando enlace...'
                      : 'Generating link...'
                    : copiedFile
                      ? isEs
                        ? '¡Enlace copiado!'
                        : 'Link copied!'
                      : uploadStatus === 'ready'
                        ? isEs
                          ? 'Copiar enlace (24 h)'
                          : 'Copy link (24 h)'
                        : isEs
                          ? 'Generar enlace privado'
                          : 'Generate private link'}
                </span>
              </button>
            </div>

            {/* Cajón desplegable inline (sin clipping dentro de overflow-hidden) */}
            <AnimatePresence>
              {showShareMenu && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden"
                >
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 p-2.5 bg-black/50 border border-zinc-800 rounded-2xl font-sans">
                    <button
                      type="button"
                      onClick={handleShareWhatsApp}
                      className="flex items-center gap-2 px-3 py-2 rounded-xl bg-zinc-900/90 hover:bg-emerald-500/15 border border-zinc-800 hover:border-emerald-500/40 text-left text-xs text-zinc-200 hover:text-white transition-all cursor-pointer"
                    >
                      <WhatsAppIcon className="w-4 h-4 flex-shrink-0" />
                      <div className="min-w-0">
                        <span className="font-semibold block truncate">WhatsApp</span>
                        <span className="text-[9px] font-mono text-zinc-500 block">
                          {isOverShareLimit ? '< 50 MB' : 'Chat'}
                        </span>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowShareMenu(false);
                        handleShareTelegram();
                      }}
                      className="flex items-center gap-2 px-3 py-2 rounded-xl bg-zinc-900/90 hover:bg-sky-500/15 border border-zinc-800 hover:border-sky-500/40 text-left text-xs text-zinc-200 hover:text-white transition-all cursor-pointer"
                    >
                      <TelegramIcon className="w-4 h-4 flex-shrink-0" />
                      <div className="min-w-0">
                        <span className="font-semibold block truncate">Telegram</span>
                        <span className="text-[9px] font-mono text-zinc-500 block">
                          {isOverShareLimit ? '< 50 MB' : isEs ? 'Canal' : 'Channel'}
                        </span>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowShareMenu(false);
                        handleShareEmail();
                      }}
                      className="flex items-center gap-2 px-3 py-2 rounded-xl bg-zinc-900/90 hover:bg-rose-500/15 border border-zinc-800 hover:border-rose-500/40 text-left text-xs text-zinc-200 hover:text-white transition-all cursor-pointer"
                    >
                      <GmailIcon className="w-4 h-4 flex-shrink-0" />
                      <div className="min-w-0">
                        <span className="font-semibold block truncate">Gmail</span>
                        <span className="text-[9px] font-mono text-zinc-500 block">
                          {isOverShareLimit ? '< 50 MB' : isEs ? 'Correo' : 'Email'}
                        </span>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowShareMenu(false);
                        if (isOverShareLimit) {
                          toast.error(
                            isEs
                              ? 'El código QR usa enlace temporal (< 50 MB). Para archivos grandes usa Más Apps o Descargar.'
                              : 'QR transfer requires a temporary link (< 50 MB). Use More Apps or Download for large files.',
                            { duration: 6000 },
                          );
                          return;
                        }
                        setShowQRModal(true);
                      }}
                      className="flex items-center gap-2 px-3 py-2 rounded-xl bg-zinc-900/90 hover:bg-[#FAF6EE]/10 border border-zinc-800 hover:border-[#E8DFCF]/40 text-left text-xs text-zinc-200 hover:text-white transition-all cursor-pointer"
                    >
                      <QrBrandIcon className="w-4 h-4 flex-shrink-0" />
                      <div className="min-w-0">
                        <span className="font-semibold block truncate">
                          {isEs ? 'Código QR' : 'QR Code'}
                        </span>
                        <span className="text-[9px] font-mono text-zinc-500 block">
                          {isOverShareLimit ? '< 50 MB' : isEs ? 'Móvil' : 'Mobile'}
                        </span>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowShareMenu(false);
                        handleShareFacebook();
                      }}
                      className="flex items-center gap-2 px-3 py-2 rounded-xl bg-zinc-900/90 hover:bg-blue-500/15 border border-zinc-800 hover:border-blue-500/40 text-left text-xs text-zinc-200 hover:text-white transition-all cursor-pointer"
                    >
                      <FacebookIcon className="w-4 h-4 flex-shrink-0" />
                      <div className="min-w-0">
                        <span className="font-semibold block truncate">Facebook</span>
                        <span className="text-[9px] font-mono text-zinc-500 block">
                          {isOverShareLimit ? '< 50 MB' : 'Feed'}
                        </span>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowShareMenu(false);
                        handleNativeShare();
                      }}
                      className="flex items-center gap-2 px-3 py-2 rounded-xl bg-zinc-900/90 hover:bg-purple-500/15 border border-zinc-800 hover:border-purple-500/40 text-left text-xs text-zinc-200 hover:text-white transition-all cursor-pointer"
                    >
                      <SystemShareBrandIcon className="w-4 h-4 flex-shrink-0" />
                      <div className="min-w-0">
                        <span className="font-semibold block truncate">
                          {isEs ? 'Más Apps' : 'More Apps'}
                        </span>
                        <span className="text-[9px] font-mono text-emerald-400 block">
                          {isEs ? 'Directo' : 'Direct'}
                        </span>
                      </div>
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Nota discreta de privacidad / estado */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-zinc-400 px-0.5">
              {uploadStatus === 'uploading' ? (
                <span className="inline-flex items-center gap-1.5 text-amber-300">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  {isEs
                    ? 'Subiendo copia cifrada temporal (24 h)...'
                    : 'Uploading temporary 24 h link...'}
                </span>
              ) : uploadStatus === 'ready' ? (
                <span className="inline-flex items-center gap-1.5 text-emerald-400">
                  <Check className="w-3 h-3" />
                  {isEs
                    ? 'Enlace temporal (24 h) listo para compartir'
                    : 'Temporary 24 h link ready'}
                </span>
              ) : uploadStatus === 'error' ? (
                <button
                  type="button"
                  onClick={() => ensureUploadStarted(true).catch(() => {})}
                  className="inline-flex items-center gap-1.5 text-rose-400 hover:text-rose-300 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  {isEs ? 'Error al generar enlace. Reintentar' : 'Link failed. Retry'}
                </button>
              ) : isOverShareLimit ? (
                <span className="inline-flex items-center gap-1.5 text-zinc-400">
                  <ShieldCheck className="w-3 h-3 text-emerald-400 flex-shrink-0" />
                  {isEs
                    ? 'Archivo > 50 MB: sin subida en nube; usa Descargar, Drive o Compartir → Más Apps.'
                    : 'File > 50 MB: zero cloud upload; use Download, Drive, or Share → More Apps.'}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-zinc-400">
                  <ShieldCheck className="w-3 h-3 text-emerald-400 flex-shrink-0" />
                  {isEs
                    ? 'Sin subidas automáticas: el enlace temporal (24 h) solo se crea si decides compartirlo.'
                    : 'No background upload: a temporary 24 h link is only created if you choose to share.'}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── 4. TIRA DISCRETA DE ENCADENAMIENTO DE OTRAS HERRAMIENTAS ── */}
      <div className="bg-[#111116] border border-zinc-800 rounded-2xl p-3.5 sm:p-4 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-md font-mono text-xs">
        <div className="flex items-center gap-2 text-zinc-400">
          <Sparkles className="w-3.5 h-3.5 text-[#FAF6EE]" />
          <span>
            {isEs ? '¿Deseas continuar editando este archivo?' : 'Continue editing this file?'}
          </span>
        </div>
        <div className="flex items-center gap-2 flex-wrap justify-center sm:justify-end">
          {chainTools.map((tool) => {
            const Icon = tool.icon;
            return (
              <button
                key={tool.id}
                onClick={() => handleNavigateToTool(tool.path)}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 hover:text-white border border-zinc-700 hover:border-[#E8DFCF]/60 rounded-xl transition-all cursor-pointer text-xs"
              >
                <Icon className="w-3.5 h-3.5 text-[#FAF6EE]" />
                <span>{tool.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ── MODAL FLOTANTE 1: VISTA PREVIA RÁPIDA ── */}
      <AnimatePresence>
        {showPreviewModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/85 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="relative w-full max-w-4xl h-[85vh] bg-[#121217] border border-[#E8DFCF]/40 rounded-3xl overflow-hidden shadow-2xl flex flex-col"
            >
              {/* Barra superior del modal */}
              <div className="flex items-center justify-between px-5 py-3.5 border-b border-zinc-800 bg-zinc-900/90">
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileText className="w-4 h-4 text-[#FAF6EE]" />
                  <span className="text-white text-xs sm:text-sm font-mono font-bold truncate">
                    {activeFilename}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleManualDownload}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-[#FAF6EE] text-black rounded-lg text-xs font-bold hover:bg-[#E8DFCF] transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{isEs ? 'Descargar' : 'Download'}</span>
                  </button>
                  <button
                    onClick={() => setShowPreviewModal(false)}
                    className="p-1.5 text-zinc-400 hover:text-white hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Visor de PDF embebido */}
              <div className="flex-1 w-full bg-zinc-950 relative">
                {completedResult.downloadUrl ? (
                  <iframe
                    src={completedResult.downloadUrl}
                    title="PDF Preview"
                    className="w-full h-full border-none"
                  />
                ) : (
                  <div className="flex items-center justify-center h-full text-zinc-500 font-mono text-xs">
                    {isEs ? 'No se pudo cargar la vista previa' : 'Could not load preview'}
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ── MODAL FLOTANTE 2: CÓDIGO QR PARA TRANSFERIR AL MÓVIL ── */}
      <AnimatePresence>
        {showQRModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="relative w-full max-w-sm bg-[#121217] border border-[#E8DFCF]/50 rounded-3xl p-6 shadow-2xl flex flex-col items-center text-center space-y-4 font-sans"
            >
              <button
                onClick={() => setShowQRModal(false)}
                className="absolute top-4 right-4 p-1.5 text-zinc-400 hover:text-white hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="p-2 bg-zinc-900 border border-[#E8DFCF]/30 rounded-2xl text-[#FAF6EE] shadow-[0_0_15px_rgba(232,223,207,0.2)]">
                <QrBrandIcon className="w-10 h-10" />
              </div>

              <div>
                <h3 className="text-base font-extrabold text-white tracking-tight uppercase">
                  {isEs ? 'Transferir a tu Smartphone' : 'Transfer to your Smartphone'}
                </h3>
                <p className="text-xs text-zinc-400 font-mono mt-1">
                  {isEs
                    ? 'Escanea con la cámara para abrir en tu móvil'
                    : 'Scan with camera to open on your phone'}
                </p>
              </div>

              {/* Contenedor del QR */}
              <div className="p-3.5 bg-white rounded-2xl shadow-xl flex items-center justify-center">
                {qrDataUrl ? (
                  <img src={qrDataUrl} alt="QR Code" className="w-48 h-48 rounded-lg" />
                ) : (
                  <div className="w-48 h-48 flex items-center justify-center text-black font-mono text-xs">
                    <QrBrandIcon className="w-16 h-16 animate-pulse text-zinc-400" />
                  </div>
                )}
              </div>

              <div className="text-[11px] text-zinc-400 font-mono space-y-1">
                <p className="text-emerald-400 font-bold">
                  ✓ {isEs ? '100% Directo y Privado' : '100% Direct and Private'}
                </p>
                <p>
                  {isEs
                    ? 'También puedes enviártelo directo por WhatsApp Web a tu chat personal.'
                    : 'You can also send it to your personal chat on WhatsApp Web.'}
                </p>
              </div>

              <button
                onClick={handleShareWhatsApp}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl text-xs transition-colors cursor-pointer shadow-md"
              >
                <WhatsAppIcon className="w-4 h-4" />
                <span>{isEs ? 'Enviar a mi WhatsApp' : 'Send to my WhatsApp'}</span>
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ── MODAL FLOTANTE 3: GUARDAR EN GOOGLE DRIVE ── */}
      <AnimatePresence>
        {showDriveModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="relative w-full max-w-md bg-[#121217] border border-[#E8DFCF]/40 rounded-3xl p-6 sm:p-8 shadow-2xl flex flex-col items-center text-center space-y-5 font-sans"
            >
              {/* Botón cerrar */}
              <button
                onClick={() => setShowDriveModal(false)}
                className="absolute top-4 right-4 p-1.5 text-zinc-400 hover:text-white hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer z-10"
              >
                <X className="w-5 h-5" />
              </button>

              {/* Título con ícono de Drive */}
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-zinc-900 border border-amber-500/40 rounded-2xl">
                  <GoogleDriveIcon className="w-8 h-8" />
                </div>
                <h3 className="text-lg font-extrabold text-white tracking-tight">
                  {isEs ? 'Guardar en Drive' : 'Save to Drive'}
                </h3>
              </div>

              {/* Estados del flujo */}
              {(driveStatus === 'auth' || driveStatus === 'uploading') && (
                <div className="flex flex-col items-center gap-4 py-4">
                  {/* Spinner animado estilo iLovePDF */}
                  <div className="relative w-20 h-20">
                    <div className="absolute inset-0 rounded-full border-4 border-zinc-700" />
                    <div className="absolute inset-0 rounded-full border-4 border-transparent border-t-[#E8DFCF] border-r-[#FAF6EE] animate-spin" />
                    <div className="absolute inset-2 rounded-full border-4 border-transparent border-b-amber-500/60 animate-[spin_1.5s_linear_infinite_reverse]" />
                  </div>
                  <p className="text-sm text-zinc-300 font-mono">
                    {driveStatus === 'auth'
                      ? isEs
                        ? 'Esperando autorización de Google...'
                        : 'Waiting for Google authorization...'
                      : isEs
                        ? 'Subiendo archivo a Google Drive...'
                        : 'Uploading file to Google Drive...'}
                  </p>
                  <p className="text-xs text-zinc-500 font-mono">
                    {isEs ? 'Un momento por favor...' : 'Wait a moment, please...'}
                  </p>
                </div>
              )}

              {driveStatus === 'success' && driveResult && (
                <div className="flex flex-col items-center gap-4 py-4">
                  {/* Check animado */}
                  <motion.div
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ type: 'spring', stiffness: 250, damping: 15 }}
                    className="w-20 h-20 rounded-full bg-emerald-500/15 border-2 border-emerald-400 flex items-center justify-center"
                  >
                    <CheckCircle2 className="w-10 h-10 text-emerald-400 stroke-[2.5]" />
                  </motion.div>
                  <div className="space-y-1">
                    <p className="text-base font-bold text-white">
                      {isEs ? '¡Guardado con éxito!' : 'Saved successfully!'}
                    </p>
                    <p className="text-xs text-zinc-400 font-mono">{driveResult.fileName}</p>
                  </div>
                  {/* Abrir en Drive */}
                  <button
                    onClick={() =>
                      window.open(
                        driveResult.webViewLink ||
                          `https://drive.google.com/file/d/${driveResult.fileId}/view`,
                        '_blank',
                        'noopener,noreferrer',
                      )
                    }
                    className="flex items-center gap-2 px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 hover:text-white border border-zinc-700 hover:border-[#E8DFCF]/50 rounded-xl text-xs font-mono transition-all cursor-pointer"
                  >
                    <GoogleDriveIcon className="w-4 h-4" />
                    <span>{isEs ? 'Abrir en Google Drive' : 'Open in Google Drive'}</span>
                  </button>
                  {/* Botón Ok principal */}
                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={() => setShowDriveModal(false)}
                    className="w-full px-6 py-3 bg-gradient-to-r from-[#FAF6EE] via-[#E8DFCF] to-[#DFD5C2] text-black font-extrabold rounded-2xl text-sm uppercase tracking-wide shadow-lg hover:shadow-xl transition-all cursor-pointer"
                  >
                    Ok
                  </motion.button>
                </div>
              )}

              {driveStatus === 'error' && (
                <div className="flex flex-col items-center gap-4 py-4">
                  <div className="w-20 h-20 rounded-full bg-rose-500/15 border-2 border-rose-400 flex items-center justify-center">
                    <X className="w-10 h-10 text-rose-400 stroke-[2.5]" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-base font-bold text-white">
                      {isEs ? 'Error al guardar' : 'Save failed'}
                    </p>
                    <p className="text-xs text-rose-400 font-mono max-w-[300px] break-words">
                      {driveError}
                    </p>
                  </div>
                  <div className="flex flex-col gap-2 w-full">
                    <div className="flex gap-2 w-full">
                      <button
                        onClick={() => {
                          setShowDriveModal(false);
                          setTimeout(() => handleShareGoogleDrive(), 300);
                        }}
                        className="flex-1 flex items-center justify-center gap-1.5 px-4 py-2.5 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 hover:text-white border border-zinc-700 rounded-xl text-xs font-mono transition-all cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{isEs ? 'Reintentar' : 'Retry'}</span>
                      </button>
                      <button
                        onClick={() => setShowDriveModal(false)}
                        className="flex-1 px-4 py-2.5 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 hover:text-white border border-zinc-700 rounded-xl text-xs font-mono transition-all cursor-pointer"
                      >
                        {isEs ? 'Cerrar' : 'Close'}
                      </button>
                    </div>
                    <button
                      onClick={() => {
                        setShowDriveModal(false);
                        handleManualDownload();
                        window.open(
                          'https://drive.google.com/drive/my-drive',
                          '_blank',
                          'noopener,noreferrer',
                        );
                      }}
                      className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-zinc-900/90 hover:bg-zinc-800 text-zinc-400 hover:text-zinc-200 border border-zinc-800 rounded-xl text-[11px] font-mono transition-all cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>
                        {isEs
                          ? 'Descargar y subir a Drive manualmente'
                          : 'Download & upload to Drive manually'}
                      </span>
                    </button>
                  </div>
                </div>
              )}

              {/* Nota de seguridad */}
              <div className="text-[10px] text-zinc-500 font-mono flex items-center gap-1.5 pt-1">
                <ShieldCheck className="w-3 h-3 text-emerald-400 flex-shrink-0" />
                <span>
                  {isEs
                    ? 'Solo se accede a guardar este archivo. No leemos tu Drive.'
                    : 'Only saves this file. We never read your Drive.'}
                </span>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ── MODAL FLOTANTE 4: SELECTOR DE WHATSAPP WEB VS ESCRITORIO ── */}
      <AnimatePresence>
        {showWhatsAppModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="relative w-full max-w-md bg-[#121217] border border-emerald-500/40 rounded-3xl p-6 sm:p-7 shadow-2xl flex flex-col space-y-5 font-sans"
            >
              <button
                onClick={() => setShowWhatsAppModal(false)}
                className="absolute top-4 right-4 p-1.5 text-zinc-400 hover:text-white hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="flex items-center gap-3.5">
                <div className="p-2.5 bg-emerald-500/10 border border-emerald-500/30 rounded-2xl flex-shrink-0">
                  <WhatsAppIcon className="w-8 h-8 drop-shadow-[0_2px_10px_rgba(37,211,102,0.45)]" />
                </div>
                <div>
                  <h3 className="text-lg font-extrabold text-white tracking-tight uppercase">
                    {isEs ? 'Compartir por WhatsApp' : 'Share via WhatsApp'}
                  </h3>
                  <p className="text-xs text-zinc-400 font-mono mt-0.5">
                    {isEs
                      ? 'Elige cómo prefieres enviar tu enlace de PDFBlack:'
                      : 'Choose how you prefer to send your PDFBlack link:'}
                  </p>
                </div>
              </div>

              {/* Caja de Enlace PDFBlack */}
              <div className="p-3 bg-black/60 border border-emerald-500/30 rounded-2xl flex items-center justify-between gap-2.5 font-mono text-xs shadow-inner">
                <div className="min-w-0 flex items-center gap-2">
                  <Globe className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-zinc-400 block font-sans">
                        {isEs ? 'Enlace con tu marca:' : 'Link with your brand:'}
                      </span>
                      {uploadStatus === 'uploading' ? (
                        <span className="text-[9px] text-amber-400/90 font-mono flex items-center gap-1">
                          <Loader2 className="w-2.5 h-2.5 animate-spin" />
                          {isEs ? 'Sincronizando...' : 'Syncing...'}
                        </span>
                      ) : uploadStatus === 'ready' ? (
                        <span className="text-[9px] text-emerald-400 font-mono flex items-center gap-1">
                          <CheckCircle2 className="w-2.5 h-2.5" />
                          {isEs ? 'Listo' : 'Ready'}
                        </span>
                      ) : null}
                    </div>
                    <span className="text-[#FAF6EE] font-bold truncate text-[11px] block">
                      {shareUrl}
                    </span>
                  </div>
                </div>
                <button
                  onClick={handleCopyShareLink}
                  className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-[#FAF6EE] rounded-xl text-[10px] font-bold transition-all cursor-pointer flex-shrink-0 border border-zinc-700 hover:border-[#E8DFCF]/50 flex items-center gap-1.5"
                >
                  {copiedFile ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span className="text-emerald-400">{isEs ? '¡Copiado!' : 'Copied!'}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-[#FAF6EE]" />
                      <span>{isEs ? 'Copiar Enlace' : 'Copy Link'}</span>
                    </>
                  )}
                </button>
              </div>

              {/* Opciones de apertura */}
              <div className="space-y-2.5 pt-0.5">
                {/* Opción A: WhatsApp Web */}
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={handleLaunchWhatsAppWeb}
                  className="w-full bg-gradient-to-r from-[#17231b] via-[#121c15] to-[#0c140f] hover:from-[#1d2f23] hover:to-[#111e15] border border-emerald-500/40 hover:border-emerald-400 p-3.5 sm:p-4 rounded-2xl flex items-center justify-between gap-3.5 transition-all text-left cursor-pointer group shadow-md"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="p-2.5 bg-emerald-500/15 border border-emerald-500/30 rounded-xl text-emerald-400 flex-shrink-0 group-hover:scale-110 transition-transform">
                      <Globe className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-white group-hover:text-emerald-300">
                          WhatsApp Web
                        </span>
                        <span className="px-2 py-0.5 bg-emerald-500/20 text-emerald-300 rounded text-[10px] font-mono font-bold">
                          {isEs ? 'Navegador' : 'Browser'}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-400 font-mono mt-0.5 leading-snug">
                        {isEs
                          ? 'Abre WhatsApp Web con el enlace de descarga de PDFBlack listo para enviar a tu contacto.'
                          : 'Opens WhatsApp Web with your official PDFBlack link ready to send.'}
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-zinc-500 group-hover:text-emerald-400 group-hover:translate-x-1 transition-all flex-shrink-0" />
                </motion.button>

                {/* Opción B: WhatsApp App de Escritorio */}
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={handleLaunchWhatsAppDesktop}
                  className="w-full bg-gradient-to-r from-[#17231b] via-[#121c15] to-[#0c140f] hover:from-[#1d2f23] hover:to-[#111e15] border border-emerald-500/40 hover:border-emerald-400 p-3.5 sm:p-4 rounded-2xl flex items-center justify-between gap-3.5 transition-all text-left cursor-pointer group shadow-md"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="p-2.5 bg-emerald-500/15 border border-emerald-500/30 rounded-xl text-emerald-400 flex-shrink-0 group-hover:scale-110 transition-transform">
                      <Monitor className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-white group-hover:text-emerald-300">
                          {isEs ? 'App de Escritorio' : 'Desktop App'}
                        </span>
                        <span className="px-2 py-0.5 bg-emerald-500/20 text-emerald-300 rounded text-[10px] font-mono font-bold">
                          Windows / Mac
                        </span>
                      </div>
                      <p className="text-xs text-zinc-400 font-mono mt-0.5 leading-snug">
                        {isEs
                          ? 'Abre la app de escritorio en búsqueda de contactos con el enlace de PDFBlack listo.'
                          : 'Opens the desktop app with the PDFBlack link ready to send.'}
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-zinc-500 group-hover:text-emerald-400 group-hover:translate-x-1 transition-all flex-shrink-0" />
                </motion.button>

                {/* Opción C: Compartir directo (Móvil / Tablet) */}
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={handleDirectMobileShareWhatsApp}
                  className="w-full bg-gradient-to-r from-[#17231b] via-[#121c15] to-[#0c140f] hover:from-[#1d2f23] hover:to-[#111e15] border border-emerald-500/30 hover:border-emerald-400 p-3 sm:p-3.5 rounded-2xl flex items-center justify-between gap-3.5 transition-all text-left cursor-pointer group shadow-sm"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="p-2 bg-emerald-500/15 border border-emerald-500/30 rounded-xl text-emerald-400 flex-shrink-0 group-hover:scale-110 transition-transform">
                      <Smartphone className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-white group-hover:text-emerald-300">
                          {isEs ? 'Compartir directo al móvil' : 'Direct mobile share'}
                        </span>
                        <span className="px-1.5 py-0.2 bg-emerald-500/20 text-emerald-300 rounded text-[9px] font-mono font-bold">
                          Android / iOS
                        </span>
                      </div>
                      <p className="text-[10px] text-zinc-400 font-mono mt-0.5 leading-snug">
                        {isEs
                          ? 'Abre WhatsApp en el celular con el enlace y el archivo PDF adjunto.'
                          : 'Opens WhatsApp on mobile with link and PDF attached.'}
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-zinc-500 group-hover:text-emerald-400 group-hover:translate-x-1 transition-all flex-shrink-0" />
                </motion.button>
              </div>

              {/* Guía explicativa: ¿Dónde y cómo se carga el archivo? */}
              <div className="bg-[#18181f] border border-emerald-500/30 rounded-2xl p-3.5 space-y-2 font-mono text-xs shadow-inner">
                <div className="flex items-center gap-1.5 text-emerald-400 font-bold text-[10px] uppercase tracking-wider">
                  <Sparkles className="w-3 h-3" />
                  <span>
                    {isEs ? 'Beneficio de compartir con PDFBlack' : 'PDFBlack Share Benefits'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-[10px]">
                  <div className="bg-black/40 border border-zinc-800 p-2.5 rounded-xl">
                    <span className="text-[#FAF6EE] font-bold block">
                      {isEs ? '1. Enlace Oficial' : '1. Official Link'}
                    </span>
                    <span className="text-zinc-400 block mt-0.5 leading-relaxed">
                      {isEs
                        ? 'Tu contacto recibe el link con la dirección oficial de la web.'
                        : 'Your contact receives the link showing the official web address.'}
                    </span>
                  </div>
                  <div className="bg-black/40 border border-zinc-800 p-2.5 rounded-xl">
                    <span className="text-[#FAF6EE] font-bold block">
                      {isEs ? '2. Descarga en 1 Clic' : '2. 1-Click Download'}
                    </span>
                    <span className="text-zinc-400 block mt-0.5 leading-relaxed">
                      {isEs
                        ? 'Abre el visor del PDF y permite descargarlo sin registros.'
                        : 'Opens the PDF viewer and allows direct download without sign-up.'}
                    </span>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
