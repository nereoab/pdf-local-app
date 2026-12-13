export * from './long-tail/types';
import type { LongTailSolution } from './long-tail/types';
import { LONG_TAIL_ENRICHMENT } from './long-tail/enrichment';

import {
  ORGANIZAR_SOLUTIONS_ES,
  ORGANIZAR_SOLUTIONS_EN,
  ORGANIZAR_PAIRS,
} from './long-tail/organizar';
import {
  OPTIMIZAR_SOLUTIONS_ES,
  OPTIMIZAR_SOLUTIONS_EN,
  OPTIMIZAR_PAIRS,
} from './long-tail/optimizar';
import { EDITAR_SOLUTIONS_ES, EDITAR_SOLUTIONS_EN, EDITAR_PAIRS } from './long-tail/editar';
import {
  CONVERTIR_SOLUTIONS_ES,
  CONVERTIR_SOLUTIONS_EN,
  CONVERTIR_PAIRS,
} from './long-tail/convertir';

const INITIAL_LONG_TAIL_SOLUTIONS: Record<string, LongTailSolution> = {
  'comprimir-pdf-a-200kb': {
    slug: 'comprimir-pdf-a-200kb',
    category: 'optimizar',
    toolKey: 'comprimir',
    badge: 'Límite Oficial para Trámites',
    h1: 'Comprimir PDF a 200 KB o menos — Gratis y 100% Privado',
    subtitle:
      'Reduce el tamaño de tu archivo PDF a menos de 200 KB para cumplir con los requisitos de mesas de partes, juzgados, convocatorias públicas (CAS) y trámites gubernamentales sin perder nitidez de texto ni firmas.',
    metaTitle: 'Comprimir PDF a 200KB Gratis Online sin Límites | PDFBlack',
    metaDescription:
      'Bájale el peso a tu PDF a 200 KB para juzgados, visas y convocatorias públicas. 100% privado en memoria de tu navegador, sin límites ni registro.',
    keywords: [
      'como bajarle el peso a un pdf',
      'bajar peso pdf a 200kb',
      'comprimir pdf a 200 kb',
      'comprimir pdf a 200kb',
      'reducir pdf a menos de 200 kb',
      'comprimir pdf para poder judicial',
      'comprimir pdf para convocatorias cas',
      'comprimir pdf a 200kb gratis',
    ],
    parentPath: '/optimizar/comprimir',
    parentName: 'Comprimir PDF',
    specifications: [
      {
        feature: 'Límite objetivo',
        value: '≤ 200 KB',
        note: 'Optimización selectiva de flujos y fuentes',
      },
      {
        feature: 'Privacidad',
        value: 'Local por defecto (RAM)',
        note: 'Procesa en navegador WebAssembly; modo servidor TLS opcional sin guardado',
      },
      {
        feature: 'Legibilidad de texto',
        value: 'Vectorial intacta',
        note: 'Firmas y textos se mantienen nítidos',
      },
      {
        feature: 'Uso típico',
        value: 'Trámites oficiales',
        note: 'Mesas de partes, SUNAT, Poder Judicial, Visas',
      },
    ],
    steps: [
      {
        step: 1,
        title: 'Selecciona tu documento',
        desc: 'Arrastra tu archivo PDF pesado o selecciónalo desde tu dispositivo. No hay límite de tamaño inicial.',
      },
      {
        step: 2,
        title: 'Aplica la compresión óptima',
        desc: 'El motor WebAssembly analizará el documento y comprimirá imágenes y estructuras internas para aproximarse a los 200 KB.',
      },
      {
        step: 3,
        title: 'Descarga instantánea',
        desc: 'Descarga tu documento comprimido inmediatamente, listo para subir a cualquier plataforma oficial sin errores de peso.',
      },
    ],
    benefits: [
      {
        title: 'Control local en documentos sensibles',
        desc: 'Por defecto el modo Local WASM optimiza tu PDF en la memoria RAM del navegador; los modos cloud opcionales no retienen archivos.',
      },
      {
        title: 'Aceptación garantizada en plataformas públicas',
        desc: 'El PDF resultante cumple los estándares ISO 32000-1 exigidos por las plataformas del Estado.',
      },
      {
        title: 'Sin límites de documentos diarios',
        desc: 'Comprime tantos archivos como necesites sin pantallas de cobro ni suscripciones.',
      },
    ],
    faqs: [
      {
        q: '¿Por qué tantas plataformas exigen que el PDF pese menos de 200 KB?',
        a: 'La mayoría de sistemas de gestión documental del Estado y juzgados tienen cuotas de almacenamiento estrictas por expediente para evitar saturar sus bases de datos.',
      },
      {
        q: '¿Se vuelven ilegibles las firmas y sellos al comprimir a 200 KB?',
        a: 'No. PDFBlack preserva la capa vectorial de textos y firmas, aplicando compresión inteligente únicamente en imágenes rasterizadas y metadatos innecesarios.',
      },
      {
        q: '¿Qué hago si mi PDF original tiene más de 100 páginas y no baja de 200 KB?',
        a: 'En documentos extremadamente largos, se recomienda usar primero nuestra herramienta de "Dividir PDF" para separar el expediente en tomos o anexos antes de comprimir.',
      },
    ],
    relatedSolutions: [
      'comprimir-pdf-a-1mb',
      'comprimir-pdf-para-correo-gmail',
      'quitar-hojas-en-blanco-pdf',
    ],
  },

  'comprimir-pdf-a-1mb': {
    slug: 'comprimir-pdf-a-1mb',
    category: 'optimizar',
    toolKey: 'comprimir',
    badge: 'Estándar Universitario y Laboral',
    h1: 'Cómo Bajarle el Peso a un PDF a 1 MB o Menos — Mantener Calidad',
    subtitle:
      'Reduce archivos PDF voluminosos (tesis, portafolios, contratos extensos) a menos de 1 MB para enviarlos por correo electrónico, plataformas universitarias y portales de empleo sin degradar la nitidez.',
    metaTitle: 'Bajarle el Peso a un PDF a 1MB Gratis Online | PDFBlack',
    metaDescription:
      'Descubre cómo bajarle el peso a un PDF a 1 MB gratis sin perder calidad. Compresión rápida local-first en tu navegador con modo cloud opcional.',
    keywords: [
      'como bajarle el peso a un pdf',
      'bajar peso a un pdf',
      'comprimir pdf a 1 mb',
      'comprimir pdf a 1mb',
      'reducir pdf a 1 mega',
      'bajar megas a un pdf',
      'comprimir tesis a 1mb',
      'comprimir pdf para enviar por correo',
    ],
    parentPath: '/optimizar/comprimir',
    parentName: 'Comprimir PDF',
    specifications: [
      {
        feature: 'Límite objetivo',
        value: '≤ 1 MB',
        note: 'Balance perfecto entre peso y calidad',
      },
      {
        feature: 'Compresión de imágenes',
        value: 'Algoritmo JPEG/Flate adaptativo',
        note: 'Fotos y gráficos claros',
      },
      {
        feature: 'Tiempo de proceso',
        value: 'Instantáneo (< 2 s)',
        note: 'Motor local en WebAssembly',
      },
      { feature: 'Uso ideal', value: 'Tesis y CVs', note: 'Bolsas de empleo, Blackboard, Moodle' },
    ],
    steps: [
      {
        step: 1,
        title: 'Carga el documento pesado',
        desc: 'Arrastra el PDF (incluso de 50 MB o 100 MB). La lectura es inmediata en local.',
      },
      {
        step: 2,
        title: 'Compresión inteligente a 1 MB',
        desc: 'El algoritmo descarta redundancias estructurales preservando gráficos y tipografías.',
      },
      {
        step: 3,
        title: 'Guarda y comparte',
        desc: 'Obtén tu PDF de menos de 1 MB listo para adjuntar en Gmail o subir a tu universidad.',
      },
    ],
    benefits: [
      {
        title: 'Envío sin rebotes por correo',
        desc: 'Evita el rechazo de servidores de correo corporativo que tienen límites rígidos de archivos adjuntos.',
      },
      {
        title: 'Protección en memoria local',
        desc: 'En modo Local RAM tu tesis o portafolio se optimiza directamente en tu dispositivo sin transferencia a terceros.',
      },
      {
        title: 'Compatibilidad universal',
        desc: 'Visualización perfecta en Adobe Reader, navegadores web y dispositivos móviles.',
      },
    ],
    faqs: [
      {
        q: '¿Se verán borrosas las fotos de mi tesis o proyecto al comprimir a 1 MB?',
        a: 'No. El optimizador ajusta el remuestreo de imágenes para mantener una resolución óptima de lectura en pantalla e impresión básica (150 DPI).',
      },
      {
        q: '¿Tiene costo comprimir archivos grandes?',
        a: 'En PDFBlack es 100% gratuito e ilimitado, ya que el procesamiento consume la potencia de tu propio ordenador.',
      },
    ],
    relatedSolutions: [
      'comprimir-pdf-a-200kb',
      'comprimir-pdf-para-correo-gmail',
      'unir-pdf-para-licitaciones-y-tramites',
    ],
  },

  'quitar-marca-agua-camscanner': {
    slug: 'quitar-marca-agua-camscanner',
    category: 'editar',
    toolKey: 'quitar-marca-agua',
    badge: 'Popular Estudiantes y Profesionales',
    h1: 'Quitar Marca de Agua de CamScanner en PDF Gratis Online',
    subtitle:
      'Elimina el sello inferior "Scanned with CamScanner" de tus documentos digitalizados de forma limpia, sin alterar el texto ni pagar suscripciones premium.',
    metaTitle: 'Quitar Marca de Agua CamScanner en PDF Gratis | PDFBlack',
    metaDescription:
      'Elimina fácilmente la marca de agua de CamScanner de tus PDFs escaneados. Limpio, gratuito y 100% privado sin subir archivos a servidores.',
    keywords: [
      'quitar marca de agua camscanner',
      'eliminar marca de agua camscanner pdf gratis',
      'quitar sello camscanner pdf online',
      'borrar scanned with camscanner pdf',
      'quitar marca de agua de escaneo',
    ],
    parentPath: '/editar/quitar-marca-agua',
    parentName: 'Quitar Marca de Agua',
    specifications: [
      {
        feature: 'Compatibilidad',
        value: 'CamScanner (iOS / Android)',
        note: 'Detecta sellos de pie de página',
      },
      {
        feature: 'Integridad de texto',
        value: '100% Preservada',
        note: 'Solo remueve la capa o franja del sello',
      },
      {
        feature: 'Privacidad',
        value: 'Memoria local (0 nubes)',
        note: 'Tus apuntes y contratos seguros',
      },
    ],
    steps: [
      {
        step: 1,
        title: 'Sube tu documento escaneado',
        desc: 'Arrastra el PDF que contiene la marca de agua de CamScanner.',
      },
      {
        step: 2,
        title: 'Selecciona o detecta el área del sello',
        desc: 'El visor te permite marcar y eliminar la marca inferior en todas las páginas.',
      },
      {
        step: 3,
        title: 'Descarga el PDF limpio',
        desc: 'Obtén tu documento impecable y listo para entregar a clientes o profesores.',
      },
    ],
    benefits: [
      {
        title: 'Presentación 100% profesional',
        desc: 'Entrega trabajos académicos y presupuestos comerciales sin sellos informales de apps.',
      },
      {
        title: 'Ahorro total',
        desc: 'No necesitas pagar la costosa suscripción mensual de CamScanner Pro.',
      },
    ],
    faqs: [
      {
        q: '¿Se borra el texto de mi documento al quitar la marca de CamScanner?',
        a: 'No. El proceso aísla la franja inferior donde se ubica el texto publicitario, dejando el contenido intacto.',
      },
      {
        q: '¿Funciona con documentos de muchas páginas?',
        a: 'Sí, procesa lotes de páginas en segundos utilizando Web Workers para no congelar tu navegador.',
      },
    ],
    relatedSolutions: [
      'recortar-margenes-blancos-pdf',
      'comprimir-pdf-a-200kb',
      'quitar-hojas-en-blanco-pdf',
    ],
  },

  'foliar-expediente-judicial': {
    slug: 'foliar-expediente-judicial',
    category: 'editar',
    toolKey: 'foliar',
    badge: 'Uso Jurídico y Notarial',
    h1: 'Foliar Expediente Judicial en PDF — Numeración Correlativa',
    subtitle:
      'Numera expedientes judiciales, demandas y alegatos conforme a las directivas del Poder Judicial y mesas de partes electrónicas. Foliación en esquina superior o inferior derecha con tipografía formal.',
    metaTitle: 'Foliar Expediente Judicial en PDF Online Gratis | PDFBlack',
    metaDescription:
      'Folia expedientes judiciales y documentos legales en PDF. Numeración correlativa o inversa, prefijos formales y cumplimiento procesal 100% privado.',
    keywords: [
      'foliar expediente judicial pdf',
      'como foliar un expediente en pdf',
      'foliacion electronica poder judicial pdf',
      'numerar hojas de expediente pdf',
      'foliar pdf online gratis',
    ],
    parentPath: '/editar/foliar',
    parentName: 'Foliar PDF',
    specifications: [
      {
        feature: 'Posición regulada',
        value: 'Superior o Inferior Derecha',
        note: 'Cumple directivas procesales estándar',
      },
      {
        feature: 'Formato de folios',
        value: 'Correlativo (1, 2, 3...) o Prefijo (Fs. 001)',
        note: 'Totalmente personalizable',
      },
      {
        feature: 'Secreto profesional',
        value: 'Garantizado por diseño',
        note: 'Cero subidas a servidores externos',
      },
    ],
    steps: [
      {
        step: 1,
        title: 'Carga el expediente legal',
        desc: 'Arrastra el PDF del expediente o escrito judicial.',
      },
      {
        step: 2,
        title: 'Configura el foliado procesal',
        desc: 'Elige la esquina requerida por el juzgado, el número inicial y si deseas prefijo ("Fs. ").',
      },
      {
        step: 3,
        title: 'Aplica y descarga',
        desc: 'Descarga el expediente debidamente foliado listo para anexar a la mesa de partes virtual.',
      },
    ],
    benefits: [
      {
        title: 'Cumplimiento estricto de la ley procesal',
        desc: 'Evita observaciones o rechazos de expedientes por defectos de foliación.',
      },
      {
        title: 'Confidencialidad absoluta de tus causas',
        desc: 'Información penal, civil o corporativa protegida al no salir de tu equipo.',
      },
    ],
    faqs: [
      {
        q: '¿Puedo empezar la foliación desde un número distinto a 1 (por ejemplo, fojas 150)?',
        a: 'Sí. Puedes definir cualquier número de inicio para continuar tomos o anexos preexistentes.',
      },
      {
        q: '¿Qué color de número es recomendable para expedientes judiciales?',
        a: 'La mayoría de normativas admite negro o rojo reglamentario. PDFBlack te permite seleccionar ambos con contraste nítido.',
      },
    ],
    relatedSolutions: [
      'foliar-pdf-de-atras-hacia-adelante',
      'unir-pdf-para-licitaciones-y-tramites',
      'comprimir-pdf-a-1mb',
    ],
  },

  'foliar-pdf-de-atras-hacia-adelante': {
    slug: 'foliar-pdf-de-atras-hacia-adelante',
    category: 'editar',
    toolKey: 'foliar',
    badge: 'Foliación Inversa Reglamentaria',
    h1: 'Foliar PDF de Atrás Hacia Adelante — Numeración Inversa',
    subtitle:
      'Aplica foliación inversa decreciente a documentos administrativos y archivos históricos donde la última página actúa como folio inicial conforme a normativas de archivo institucional.',
    metaTitle: 'Foliar PDF de Atrás Hacia Adelante Online | PDFBlack',
    metaDescription:
      'Aplica numeración inversa a tus expedientes y documentos PDF en segundos. Foliado de atrás hacia adelante gratis y seguro en tu navegador.',
    keywords: [
      'foliar pdf de atras hacia adelante',
      'numerar pdf inverso',
      'foliacion inversa expediente pdf',
      'numerar paginas pdf de atras para adelante',
    ],
    parentPath: '/editar/foliar',
    parentName: 'Foliar PDF',
    specifications: [
      {
        feature: 'Dirección',
        value: 'Inversa / Decreciente',
        note: 'De la última hoja a la primera',
      },
      { feature: 'Precisión', value: '100% Vectorial', note: 'Tipografías nítidas sin pixelación' },
    ],
    steps: [
      {
        step: 1,
        title: 'Carga el documento',
        desc: 'Sube el expediente que requiere orden inverso.',
      },
      {
        step: 2,
        title: 'Activa el modo inverso',
        desc: 'Selecciona la opción de foliado decreciente y la esquina deseada.',
      },
      {
        step: 3,
        title: 'Descarga de inmediato',
        desc: 'Guarda el documento numerado correctamente.',
      },
    ],
    benefits: [
      {
        title: 'Ahorro de horas de trabajo manual',
        desc: 'Evita numerar hoja por hoja a mano con sellos de tinta.',
      },
    ],
    faqs: [
      {
        q: '¿Por qué se pide foliado inverso?',
        a: 'Muchas entidades archivan los expedientes agregando las hojas más recientes al frente, por lo que el folio 1 debe corresponder a la última actuación o viceversa.',
      },
    ],
    relatedSolutions: [
      'foliar-expediente-judicial',
      'unir-pdf-para-licitaciones-y-tramites',
      'quitar-hojas-en-blanco-pdf',
    ],
  },
};

const INITIAL_SOLUTION_PAIRS: Record<string, string> = {
  'comprimir-pdf-a-200kb': 'compress-pdf-to-200kb',
  'comprimir-pdf-a-1mb': 'compress-pdf-to-1mb',
  'quitar-marca-agua-camscanner': 'remove-camscanner-watermark',
  'foliar-expediente-judicial': 'bates-numbering-legal-pdf',
  'foliar-pdf-de-atras-hacia-adelante': 'reverse-bates-numbering-pdf',
};

export const SOLUTION_PAIRS: Record<string, string> = {
  ...INITIAL_SOLUTION_PAIRS,
  ...ORGANIZAR_PAIRS,
  ...OPTIMIZAR_PAIRS,
  ...EDITAR_PAIRS,
  ...CONVERTIR_PAIRS,
};

export const SOLUTION_PAIRS_EN_TO_ES: Record<string, string> = Object.fromEntries(
  Object.entries(SOLUTION_PAIRS).map(([es, en]) => [en, es]),
);

function withEnrichment(dict: Record<string, LongTailSolution>): Record<string, LongTailSolution> {
  return Object.fromEntries(
    Object.entries(dict).map(([slug, item]) => [
      slug,
      LONG_TAIL_ENRICHMENT[slug] ? { ...item, ...LONG_TAIL_ENRICHMENT[slug] } : item,
    ]),
  );
}

export const LONG_TAIL_SOLUTIONS: Record<string, LongTailSolution> = withEnrichment({
  ...INITIAL_LONG_TAIL_SOLUTIONS,
  ...ORGANIZAR_SOLUTIONS_ES,
  ...OPTIMIZAR_SOLUTIONS_ES,
  ...EDITAR_SOLUTIONS_ES,
  ...CONVERTIR_SOLUTIONS_ES,
});

const INITIAL_LONG_TAIL_SOLUTIONS_EN: Record<string, LongTailSolution> = {
  'compress-pdf-to-200kb': {
    slug: 'compress-pdf-to-200kb',
    category: 'optimizar',
    toolKey: 'comprimir',
    badge: 'Official Portal File Size Limit',
    h1: 'Compress PDF to 200 KB Online Free — Local-First & Private',
    subtitle:
      'Reduce your PDF file size under 200 KB to comply with strict upload limits for visa applications, government portals (USCIS, DV Lottery), state job submissions, and academic portals without sacrificing text readability or signature clarity.',
    metaTitle: 'Compress PDF to 200 KB or Less Online Free | PDFBlack',
    metaDescription:
      'Compress PDF to under 200 KB online free for USCIS, job applications, and official government portals. 100% private in-browser WebAssembly processing.',
    keywords: [
      'compress pdf to 200 kb',
      'compress pdf to 200kb',
      'reduce pdf size below 200kb',
      'compress pdf for uscis',
      'compress pdf for visa portal',
      'reduce pdf size for job application free',
    ],
    parentPath: '/en/compress-pdf',
    parentName: 'Compress PDF',
    specifications: [
      {
        feature: 'Target File Size',
        value: '≤ 200 KB',
        note: 'Adaptive compression of image streams and vector fonts',
      },
      {
        feature: 'Data Privacy',
        value: 'Local-First (WASM RAM)',
        note: 'Browser RAM by default; encrypted optional TLS fallback for locked files',
      },
      {
        feature: 'Text & Signature Quality',
        value: 'Lossless Vector',
        note: 'Certificates and electronic signatures remain crisp',
      },
      {
        feature: 'Typical Use Case',
        value: 'Official Submissions',
        note: 'USCIS, UK Visas, job portals, court filing systems',
      },
    ],
    steps: [
      {
        step: 1,
        title: 'Upload your document',
        desc: 'Drag and drop your large PDF file or select it from your device. No initial file size limit.',
      },
      {
        step: 2,
        title: 'Select optimal compression',
        desc: 'Our in-browser WebAssembly engine optimizes raster images, removes unneeded metadata, and compacts PDF streams down toward 200 KB.',
      },
      {
        step: 3,
        title: 'Instant local download',
        desc: 'Download your reduced PDF immediately, ready for upload to any official portal without file size errors.',
      },
    ],
    benefits: [
      {
        title: 'Zero Cloud Upload',
        desc: 'Your confidential documents, financial statements, and ID papers are never transmitted to any external server.',
      },
      {
        title: 'Portal-Ready Compliance',
        desc: 'Guarantees acceptance across government, university, and enterprise file upload forms.',
      },
      {
        title: 'Sharp Vector Text',
        desc: 'Optimizes images without turning fonts into blurry or unreadable pixels.',
      },
    ],
    faqs: [
      {
        q: 'How can I shrink a PDF to under 200 KB without losing readability?',
        a: 'PDFBlack selectively compresses high-DPI raster images to screen-resolution JPEG while preserving vector font outlines and form fields, achieving dramatic file size reductions while keeping text razor-sharp.',
      },
      {
        q: 'Why do official visa and government portals require PDFs under 200 KB?',
        a: 'Legacy government document management systems enforce strict database storage quotas (commonly 200 KB or 500 KB per attachment) to ensure fast batch processing and archiving.',
      },
      {
        q: 'Is it safe to compress confidential legal or tax documents here?',
        a: 'Yes. Standard compression executes directly on your CPU via WebAssembly in browser RAM. Optional server processing uses ephemeral TLS channels only when explicitly selected or required by encrypted PDFs.',
      },
    ],
    relatedSolutions: [
      'compress-pdf-to-1mb',
      'compress-pdf-for-email-attachment',
      'remove-blank-pages-from-pdf',
    ],
    esEquivalentSlug: 'comprimir-pdf-a-200kb',
    enEquivalentSlug: 'compress-pdf-to-200kb',
  },

  'compress-pdf-to-1mb': {
    slug: 'compress-pdf-to-1mb',
    category: 'optimizar',
    toolKey: 'comprimir',
    badge: 'Standard Portal & Academic Limit',
    h1: 'Compress PDF to 1 MB Online Free — Fast & Lossless',
    subtitle:
      'Reduce large scanned PDFs, contracts, dissertations, and portfolio documents under 1 MB to pass file size restrictions on university admission systems, employment portals, and corporate email servers.',
    metaTitle: 'Compress PDF to 1 MB or Less Online Free | PDFBlack',
    metaDescription:
      'Shrink PDF file size under 1 MB online free. Ideal for university applications, job portals, and email attachments. 100% private in-browser WebAssembly.',
    keywords: [
      'compress pdf to 1mb',
      'reduce pdf size under 1mb',
      'compress pdf 1mb online free',
      'shrink pdf below 1mb',
      'compress scanned pdf to 1mb',
    ],
    parentPath: '/en/compress-pdf',
    parentName: 'Compress PDF',
    specifications: [
      {
        feature: 'Target File Size',
        value: '≤ 1 MB (1,024 KB)',
        note: 'Calculated balance between high image quality and file size',
      },
      {
        feature: 'Processing Architecture',
        value: 'WebAssembly (In-Browser)',
        note: 'Zero cloud latency; unlimited operations',
      },
      {
        feature: 'Format Standard',
        value: 'ISO 32000-1 Compliant',
        note: 'Opens seamlessly in Acrobat, Chrome, macOS Preview',
      },
      {
        feature: 'Common Targets',
        value: 'Email & Academic Portals',
        note: 'University admissions, HR portals, grant proposals',
      },
    ],
    steps: [
      {
        step: 1,
        title: 'Choose your PDF',
        desc: 'Select the heavy presentation, scanned book, or portfolio document.',
      },
      {
        step: 2,
        title: 'Automated stream compression',
        desc: 'Our engine downsamples 300+ DPI images to clean 150 DPI and deflates content streams.',
      },
      {
        step: 3,
        title: 'Download your 1 MB PDF',
        desc: 'Save the optimized document, perfectly sized for email and application portals.',
      },
    ],
    benefits: [
      {
        title: 'Ideal for Academic Submissions',
        desc: 'Matches strict 1 MB or 2 MB thresholds on university thesis and dissertation servers.',
      },
      {
        title: 'No Email Bouncebacks',
        desc: 'Guarantees smooth delivery through corporate email gateways with strict attachment quotas.',
      },
      {
        title: 'Local-First Privacy Control',
        desc: 'Intellectual property and academic research run locally in browser RAM by default without forced cloud uploads.',
      },
    ],
    faqs: [
      {
        q: 'Will compressing a PDF to 1 MB blur charts and diagrams?',
        a: 'No. Vector charts, line art, and text remain untouched. Only embedded photographic bitmaps are optimized to 150 DPI, preserving crisp visual fidelity.',
      },
      {
        q: 'Can I compress multi-page PDF documents to 1 MB?',
        a: 'Yes. For documents with 20 to 50+ pages, PDFBlack re-encodes color images using modern DCT compression to fit comfortably within the 1 MB ceiling.',
      },
    ],
    relatedSolutions: [
      'compress-pdf-to-200kb',
      'compress-pdf-for-email-attachment',
      'merge-pdf-for-court-filings-and-bids',
    ],
    esEquivalentSlug: 'comprimir-pdf-a-1mb',
    enEquivalentSlug: 'compress-pdf-to-1mb',
  },

  'remove-camscanner-watermark': {
    slug: 'remove-camscanner-watermark',
    category: 'editar',
    toolKey: 'quitar-marca-agua',
    badge: 'Scanned Document Cleanup',
    h1: 'Remove CamScanner Watermark from PDF Online Free',
    subtitle:
      'Cleanly remove the "Scanned with CamScanner" banner from the bottom of your academic papers, receipts, legal contracts, and work assignments without corrupting text or re-scanning.',
    metaTitle: 'Remove CamScanner Watermark from PDF Online Free | PDFBlack',
    metaDescription:
      'Erase "Scanned with CamScanner" watermark from PDF online free. Clean page margins and preserve document readability. 100% private in-browser WebAssembly.',
    keywords: [
      'remove camscanner watermark pdf',
      'erase scanned with camscanner',
      'remove camscanner logo from pdf free',
      'remove watermark from scanned pdf online',
      'clean camscanner footer pdf',
    ],
    parentPath: '/en/remove-watermark',
    parentName: 'Remove Watermark',
    specifications: [
      {
        feature: 'Target Watermark',
        value: 'CamScanner footer banner',
        note: 'Also cleans timestamp and trial version watermarks',
      },
      {
        feature: 'Document Integrity',
        value: 'Vector & OCR Preserved',
        note: 'Body text and underlying images remain untouched',
      },
      {
        feature: 'Privacy Protocol',
        value: '100% Client-Side Memory',
        note: 'No scanned personal documents uploaded to cloud',
      },
      {
        feature: 'Output Format',
        value: 'Clean ISO 32000 PDF',
        note: 'Ready for professional and academic presentation',
      },
    ],
    steps: [
      {
        step: 1,
        title: 'Upload CamScanner PDF',
        desc: 'Drag your mobile-scanned document into the workspace.',
      },
      {
        step: 2,
        title: 'Identify & select watermark',
        desc: 'Our tool isolates the bottom margin overlay where the CamScanner banner is placed.',
      },
      {
        step: 3,
        title: 'Download clean PDF',
        desc: 'Export your pristine document without the distracting promotional footer.',
      },
    ],
    benefits: [
      {
        title: 'Professional Presentation',
        desc: 'Submit assignments, resumes, and client invoices looking official rather than rushed on a phone.',
      },
      {
        title: 'No Re-Scanning Required',
        desc: 'Save hours of re-photographing and re-aligning multi-page paperwork.',
      },
      {
        title: 'Zero Cloud Upload',
        desc: 'Safe for contracts, bank receipts, and confidential notes.',
      },
    ],
    faqs: [
      {
        q: 'How does PDFBlack remove the CamScanner watermark without blurring the document?',
        a: 'CamScanner inserts its watermark as a separate graphic/text layer in the page dictionary. PDFBlack surgically purges the watermark stream without degrading the scanned image resolution.',
      },
      {
        q: 'Can I remove CamScanner watermarks across multiple pages at once?',
        a: 'Yes. The cleanup rule can be applied across all pages in the document simultaneously in one click.',
      },
    ],
    relatedSolutions: [
      'crop-white-margins-pdf-for-printing',
      'compress-pdf-to-200kb',
      'remove-blank-pages-from-pdf',
    ],
    esEquivalentSlug: 'quitar-marca-agua-camscanner',
    enEquivalentSlug: 'remove-camscanner-watermark',
  },

  'bates-numbering-legal-pdf': {
    slug: 'bates-numbering-legal-pdf',
    category: 'editar',
    toolKey: 'foliar',
    badge: 'Legal Discovery & Court Filing Compliance',
    h1: 'Bates Numbering for Legal PDFs Online Free — Court-Ready Stamping',
    subtitle:
      'Apply consecutive alphanumeric Bates numbering across litigation discovery documents, court exhibits, evidence bundles, and legal case files with custom prefixes, zero padding, and customizable margin placement.',
    metaTitle: 'Bates Numbering for Legal PDFs Online Free | PDFBlack',
    metaDescription:
      'Add Bates stamping and legal numbering to PDF court filings and discovery exhibits online free. Custom prefix, digit padding, and position. 100% private.',
    keywords: [
      'bates numbering pdf free',
      'add bates stamp to pdf online',
      'legal page numbering pdf',
      'bates numbering court filing',
      'consecutive legal pagination pdf',
      'bates stamping tool free',
    ],
    parentPath: '/en/bates-numbering',
    parentName: 'Bates Numbering',
    specifications: [
      {
        feature: 'Numbering Format',
        value: 'Alphanumeric Prefix + Padding',
        note: 'e.g., DOE-CONF-000001 or PLTF-EX-0001',
      },
      {
        feature: 'Placement Coordinates',
        value: '6 Standard Positions',
        note: 'Bottom Right, Bottom Center, Top Right, etc.',
      },
      {
        feature: 'Font Embedding',
        value: 'Standard Helvetica/Courier',
        note: 'Conforms to Federal & State court e-filing rules',
      },
      {
        feature: 'Confidentiality',
        value: 'Attorney-Client Privilege',
        note: 'Privileged discovery documents never leave your local RAM',
      },
    ],
    steps: [
      {
        step: 1,
        title: 'Upload case exhibit or bundle',
        desc: 'Load your multi-page legal documents, interrogatories, or discovery filings.',
      },
      {
        step: 2,
        title: 'Configure Bates parameters',
        desc: 'Specify prefix (e.g. "DEF-00"), starting number, digit padding (4 to 8 digits), font size, and corner position.',
      },
      {
        step: 3,
        title: 'Generate stamped PDF',
        desc: 'Download your court-ready document with flawless, immutable pagination stamped onto each page.',
      },
    ],
    benefits: [
      {
        title: 'Strict Court E-Filing Compliance',
        desc: 'Meets e-discovery Bates stamping requirements for federal and state court jurisdictions.',
      },
      {
        title: 'Protects Attorney-Client Privilege',
        desc: 'Unlike cloud PDF sites that could waive privilege, PDFBlack processes files 100% locally in your browser.',
      },
      {
        title: 'Batch Processing Speed',
        desc: 'Stamp hundreds of pages in seconds using multi-threaded Web Workers.',
      },
    ],
    faqs: [
      {
        q: 'What is Bates numbering in legal documents?',
        a: 'Bates numbering (or Bates stamping) is a legal document indexing system that places consecutive identification numbers and prefixes on pages of discovery bundles and trial exhibits for easy reference during litigation.',
      },
      {
        q: 'Does stamping Bates numbers compromise attorney-client privilege?',
        a: 'On third-party cloud servers, uploading sensitive documents can risk disclosure. PDFBlack executes 100% inside your browser via WebAssembly, guaranteeing strict confidentiality.',
      },
      {
        q: 'Can I add a confidential disclaimer alongside the Bates number?',
        a: 'Yes. You can customize the prefix to include confidentiality markings such as "ATTORNEYS-EYES-ONLY-0001".',
      },
    ],
    relatedSolutions: [
      'reverse-bates-numbering-pdf',
      'merge-pdf-for-court-filings-and-bids',
      'compress-pdf-to-1mb',
    ],
    esEquivalentSlug: 'foliar-expediente-judicial',
    enEquivalentSlug: 'bates-numbering-legal-pdf',
  },

  'reverse-bates-numbering-pdf': {
    slug: 'reverse-bates-numbering-pdf',
    category: 'editar',
    toolKey: 'foliar',
    badge: 'Inverted Chronological Pagination',
    h1: 'Reverse Bates Numbering & Page Numbering for PDF — Back to Front',
    subtitle:
      'Number PDF pages in descending order (from last page back to first page), specifically required for inverted court records, chronological evidence dossiers, medical history binders, and archival files.',
    metaTitle: 'Reverse Bates Numbering for PDF Files Online | PDFBlack',
    metaDescription:
      'Number PDF pages in reverse order from back to front free. Ideal for reverse chronological legal files, archival binders, and exhibits. Private.',
    keywords: [
      'reverse page numbering pdf',
      'reverse bates numbering pdf',
      'number pdf from back to front',
      'descending page numbering pdf online',
      'backwards page numbers pdf free',
    ],
    parentPath: '/en/bates-numbering',
    parentName: 'Bates Numbering',
    specifications: [
      {
        feature: 'Pagination Direction',
        value: 'Descending (Page N → Page 1)',
        note: 'Calculated dynamically based on total document page count',
      },
      {
        feature: 'Prefix / Suffix',
        value: 'Fully Customizable',
        note: 'e.g., "Sheet 50 of 50" or "ANNEX-050"',
      },
      {
        feature: 'Layout Protection',
        value: 'Zero Margin Collision',
        note: 'Configurable millimeter offsets prevent overlapping text',
      },
      {
        feature: 'Privacy Protocol',
        value: '100% Local WASM',
        note: 'Medical and legal records remain strictly on your machine',
      },
    ],
    steps: [
      {
        step: 1,
        title: 'Upload your document',
        desc: 'Select the file requiring inverted chronological order.',
      },
      {
        step: 2,
        title: 'Select Reverse Numbering mode',
        desc: 'The tool detects total pages (e.g. 50) and automatically counts down from 50 to 1.',
      },
      {
        step: 3,
        title: 'Export descending PDF',
        desc: 'Download your numbered file, perfectly formatted for inverted court registries and archives.',
      },
    ],
    benefits: [
      {
        title: 'Eliminates Manual Inversion Errors',
        desc: 'Avoid numbering 100+ pages backwards by hand or re-sorting scan orders in Adobe Acrobat.',
      },
      {
        title: 'Complies with Specialized Registry Rules',
        desc: 'Required by public registries and courts that file newest documents on top.',
      },
      {
        title: 'No Watermark or Hidden Fees',
        desc: 'Completely free with unlimited page counts and immediate browser export.',
      },
    ],
    faqs: [
      {
        q: 'Why do certain courts require reverse page numbering?',
        a: 'In traditional legal binder filing, incoming filings are added to the top of the folder. Descending page numbers allow the binder to read chronologically from newest to oldest without renumbering past documents.',
      },
      {
        q: 'Can I include total page count in the footer (e.g., Page 10 of 10)?',
        a: 'Yes. You can format stamps dynamically with variables like "[Page] of [Total]".',
      },
    ],
    relatedSolutions: [
      'bates-numbering-legal-pdf',
      'merge-pdf-for-court-filings-and-bids',
      'remove-blank-pages-from-pdf',
    ],
    esEquivalentSlug: 'foliar-pdf-de-atras-hacia-adelante',
    enEquivalentSlug: 'reverse-bates-numbering-pdf',
  },
};

export const LONG_TAIL_SOLUTIONS_EN: Record<string, LongTailSolution> = withEnrichment({
  ...INITIAL_LONG_TAIL_SOLUTIONS_EN,
  ...ORGANIZAR_SOLUTIONS_EN,
  ...OPTIMIZAR_SOLUTIONS_EN,
  ...EDITAR_SOLUTIONS_EN,
  ...CONVERTIR_SOLUTIONS_EN,
});

export const ALL_LONG_TAIL_SLUGS = Object.keys(LONG_TAIL_SOLUTIONS);
export const ALL_LONG_TAIL_SLUGS_EN = Object.keys(LONG_TAIL_SOLUTIONS_EN);

export function getSolutionBySlug(slug: string): LongTailSolution | undefined {
  return LONG_TAIL_SOLUTIONS[slug];
}

export function getSolutionBySlugEn(slug: string): LongTailSolution | undefined {
  return LONG_TAIL_SOLUTIONS_EN[slug];
}

export function getEquivalentSlug(
  slug: string,
  currentLang: 'es' | 'en',
  targetLang: 'es' | 'en' = 'en',
): string | undefined {
  const esSlug = currentLang === 'en' ? SOLUTION_PAIRS_EN_TO_ES[slug] : slug;
  if (!esSlug) return undefined;
  if (targetLang === 'es') return esSlug;
  return SOLUTION_PAIRS[esSlug];
}

export function getSolutionsByToolKey(
  toolKey: string,
  lang: 'es' | 'en' = 'es',
): LongTailSolution[] {
  const dict = lang === 'es' ? LONG_TAIL_SOLUTIONS : LONG_TAIL_SOLUTIONS_EN;
  return Object.values(dict).filter((s) => s.toolKey === toolKey);
}
