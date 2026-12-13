import { LongTailSolution } from './types';

export const OPTIMIZAR_SOLUTIONS_ES: Record<string, LongTailSolution> = {
  'comprimir-pdf-para-correo-gmail': {
    slug: 'comprimir-pdf-para-correo-gmail',
    category: 'optimizar',
    toolKey: 'comprimir',
    badge: 'Límite 25 MB de Correo',
    h1: 'Comprimir PDF para Enviar por Correo o Gmail — Menos de 5 MB o 10 MB',
    subtitle:
      'Reduce archivos PDF pesados para que no reboten en Gmail, Outlook o Yahoo Mail. Optimiza imágenes y flujos internos manteniendo texto y firmas perfectamente legibles.',
    metaTitle: 'Comprimir PDF para Enviar por Correo o Gmail Online Gratis | PDFBlack',
    metaDescription:
      'Reduce el tamaño de tu PDF para adjuntarlo sin problemas en Gmail, Outlook o webmail. Compresión local-first en tu navegador con modo cloud opcional.',
    keywords: [
      'comprimir pdf para enviar por correo',
      'reducir pdf para gmail',
      'comprimir pdf para outlook',
      'bajar peso a pdf para adjuntar',
      'comprimir pdf a menos de 10mb',
    ],
    parentPath: '/optimizar/comprimir',
    parentName: 'Comprimir PDF',
    specifications: [
      {
        feature: 'Límite estándar',
        value: '≤ 10 MB / 5 MB',
        note: 'Pasa holgadamente el tope de 25 MB de Gmail',
      },
      {
        feature: 'Tecnología',
        value: 'Deflate Nivel 9 + Resampling',
        note: 'Equilibrio perfecto entre nitidez y ligereza',
      },
      {
        feature: 'Seguridad',
        value: 'Local por defecto (RAM)',
        note: 'Modo local en navegador; opción servidor TLS efímero si se selecciona',
      },
      {
        feature: 'Compatibilidad',
        value: 'Móviles y computadoras',
        note: 'Se visualiza perfecto en la app de correo',
      },
    ],
    steps: [
      {
        step: 1,
        title: 'Arrastra tu PDF pesado',
        desc: 'Carga el documento de 20 MB o más que fue rechazado por el correo.',
      },
      {
        step: 2,
        title: 'Selecciona compresión recomendada',
        desc: 'El algoritmo ajusta la densidad de imágenes sin degradar el texto.',
      },
      {
        step: 3,
        title: 'Descarga y adjunta',
        desc: 'Obtén un archivo ligero listo para enviar sin recurrir a enlaces de Google Drive.',
      },
    ],
    benefits: [
      {
        title: 'Evita Enlaces Externos de Drive o WeTransfer',
        desc: 'Tus destinatarios recibirán el archivo adjunto directamente en su bandeja.',
      },
      {
        title: 'Apertura Rápida en Celulares',
        desc: 'Permite que clientes con redes móviles descarguen el documento en un segundo.',
      },
    ],
    faqs: [
      {
        q: '¿Cuánto puede reducirse el tamaño de un documento típico?',
        a: 'En documentos con imágenes escaneadas o catálogos, la reducción suele ser del 60% al 85%.',
      },
      {
        q: '¿El texto o las firmas escaneadas se vuelven borrosos?',
        a: 'No. El texto vectorial no se altera y las firmas se preservan con contraste nítido.',
      },
    ],
    relatedSolutions: [
      'comprimir-pdf-a-1mb',
      'comprimir-pdf-a-200kb',
      'unir-pdf-para-licitaciones-y-tramites',
    ],
    esEquivalentSlug: 'comprimir-pdf-para-correo-gmail',
    enEquivalentSlug: 'compress-pdf-for-email-attachment',
  },
};

export const OPTIMIZAR_SOLUTIONS_EN: Record<string, LongTailSolution> = {
  'compress-pdf-for-email-attachment': {
    slug: 'compress-pdf-for-email-attachment',
    category: 'optimizar',
    toolKey: 'comprimir',
    badge: '25 MB Email Size Cap',
    h1: 'Compress PDF for Email & Gmail — Reduce Below 5 MB or 10 MB',
    subtitle:
      'Downsize bulky PDF documents to bypass attachment rejection on Gmail, Outlook, or Yahoo Mail. Optimizes images and internal streams while keeping text and signatures razor-sharp.',
    metaTitle: 'Compress PDF for Email and Gmail Online Free | PDFBlack',
    metaDescription:
      'Reduce PDF file size to attach easily in Gmail, Outlook, or webmail. Local-first browser RAM compression with optional cloud mode.',
    keywords: [
      'compress pdf for email',
      'reduce pdf size for gmail',
      'compress pdf for outlook attachment',
      'shrink pdf for email free',
      'compress pdf below 10mb',
    ],
    parentPath: '/en/compress-pdf',
    parentName: 'Compress PDF',
    specifications: [
      {
        feature: 'Target File Size',
        value: '≤ 10 MB / 5 MB',
        note: 'Easily complies with Gmail’s 25 MB hard limit',
      },
      {
        feature: 'Technology',
        value: 'Deflate Level 9 + Resampling',
        note: 'Optimal balance between sharpness and small footprint',
      },
      {
        feature: 'Privacy',
        value: 'Local-First (WASM RAM)',
        note: 'Browser memory by default; ephemeral TLS mode available optionally',
      },
      {
        feature: 'Compatibility',
        value: 'Desktops, tablets & mobile',
        note: 'Renders immediately in default email viewer apps',
      },
    ],
    steps: [
      {
        step: 1,
        title: 'Upload your heavy PDF',
        desc: 'Drop the 20 MB+ file that was rejected by your email client.',
      },
      {
        step: 2,
        title: 'Choose recommended compression',
        desc: 'The algorithm adjusts image density without degrading vector text.',
      },
      {
        step: 3,
        title: 'Download and attach',
        desc: 'Get a lightweight PDF ready to send directly as an inline attachment.',
      },
    ],
    benefits: [
      {
        title: 'Skip External Google Drive / WeTransfer Links',
        desc: 'Recipients get the file directly in their inbox without third-party download links.',
      },
      {
        title: 'Instant Mobile Downloads',
        desc: 'Enables mobile colleagues to open attachments on cellular data in under a second.',
      },
    ],
    faqs: [
      {
        q: 'How much size reduction can I expect?',
        a: 'Documents with scanned graphics or high-res photos typically shrink by 60% to 85%.',
      },
      {
        q: 'Will signatures or small legal text become blurry?',
        a: 'No. Vector typography remains unrasterized and signatures retain crisp contrast.',
      },
    ],
    relatedSolutions: [
      'compress-pdf-to-1mb',
      'compress-pdf-to-200kb',
      'merge-pdf-for-court-filings-and-bids',
    ],
    esEquivalentSlug: 'comprimir-pdf-para-correo-gmail',
    enEquivalentSlug: 'compress-pdf-for-email-attachment',
  },
};

export const OPTIMIZAR_PAIRS: Record<string, string> = {
  'comprimir-pdf-para-correo-gmail': 'compress-pdf-for-email-attachment',
};
