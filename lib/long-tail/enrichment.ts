import { TechnicalBreakdown, TroubleshootingGuide } from './types';

export interface SolutionEnrichment {
  executionNote: string;
  technicalBreakdown: TechnicalBreakdown;
  troubleshooting: TroubleshootingGuide;
}

/**
 * Contenido técnico diferencial y solución de problemas específica para cada
 * una de las 15 guías ES + 15 guías EN activas (sin plantillas repetidas).
 */
export const LONG_TAIL_ENRICHMENT: Record<string, SolutionEnrichment> = {
  // ─── 1. COMPRIMIR PDF <= 200 KB ─────────────────────────────────────────────
  'comprimir-pdf-a-200kb': {
    executionNote:
      'Ejecución local en tu navegador (Web Workers / WASM) por defecto. Si el archivo está cifrado o activas Gemini Argon, procesa por TLS efímero sin almacenamiento.',
    technicalBreakdown: {
      heading: 'Matemática del límite de 200 KB en portales públicos (Visas, SAT y Becas)',
      summary:
        'Bajar de 2 MB a menos de 200 KB exige reducir la entropía rasterizada sin destruir firmas manuscritas ni códigos QR administrativos.',
      points: [
        {
          label: 'Presupuesto real por página',
          detail:
            'Un documento de 4 páginas en ≤ 200 KB solo dispone de ~45 KB por página tras descontar ~15 KB de cabecera xref, diccionario y fuentes embebidas.',
        },
        {
          label: 'Resolución óptima: 96–110 DPI',
          detail:
            'A 300 DPI un A4 ocupa ~350 KB comprimido en JPEG. Bajar imágenes incrustadas a 100 DPI reduce el flujo binario en ~88% manteniendo QR legibles.',
        },
        {
          label: 'Submuestreo cromático y escala de grises',
          detail:
            'Documentos puramente documentales en color (RGB 24-bit) triplican el tamaño respecto a grises de 8 bits cuando el formulario escaneado no exige color.',
        },
        {
          label: 'Objetos XObject duplicados',
          detail:
            'Los logos corporativos repetidos en encabezados deben consolidarse en una sola referencia /XObject dentro del diccionario /Resources.',
        },
      ],
    },
    troubleshooting: {
      heading: 'Por qué falla el tope de 200 KB y cómo resolverlo',
      items: [
        {
          problem: 'El PDF pesa 240 KB tras la primera pasada y el portal aún lo rechaza',
          fix: 'Cambia de perfil Estándar a Máximo / Escala de Grises o elimina páginas anexas innecesarias antes de recomprimir para respetar las firmas vectoriales.',
        },
        {
          problem:
            'El portal oficial responde "PDF corrupto o no válido" tras comprimir con otras apps',
          fix: 'Algunos compresores eliminan la tabla de referencias cruzadas clásica requerida por validadores antiguos; PDFBlack reconstruye la estructura PDF estándar 1.7.',
        },
      ],
    },
  },
  'compress-pdf-to-200kb': {
    executionNote:
      'Runs locally inside browser RAM via Web Workers by default. Optional encrypted TLS server compression (Gemini Argon) is available only when selected or required by locked streams.',
    technicalBreakdown: {
      heading: 'Engineering the strict 200 KB threshold (USCIS, visas & scholarships)',
      summary:
        'Hitting <= 200 KB without blurring barcodes or wet-ink signatures requires balancing image DPI downsampling against fixed PDF container overhead.',
      points: [
        {
          label: 'Per-page byte budget',
          detail:
            'Across a 4-page submission capped at 200 KB, page streams get roughly 45 KB each once the 15 KB xref table, catalog, and font subset headers are subtracted.',
        },
        {
          label: '96–110 DPI target sweet spot',
          detail:
            'A full-page 300 DPI color scan averages ~350 KB in JPEG. Resampling raster XObjects to 100 DPI cuts stream payload by ~88% while preserving readable QR codes.',
        },
        {
          label: '8-bit grayscale vs 24-bit RGB',
          detail:
            'Government forms scanned in color store three color channels per pixel; converting monochrome paperwork to grayscale slashes stream entropy dramatically.',
        },
        {
          label: 'Font subset & metadata trimming',
          detail:
            'Stripping unreferenced ICC profiles, bloated Adobe XMP sidecars, and duplicate embedded glyphs saves 30–90 KB before touching pixel quality.',
        },
      ],
    },
    troubleshooting: {
      heading: 'Common 200 KB rejection errors & fixes',
      items: [
        {
          problem: 'Output lands at 235 KB because every page was scanned as a camera photo',
          fix: 'Switch to Aggressive compression or Grayscale JPEG mode, or trim excess blank photo borders first with Crop PDF.',
        },
        {
          problem: 'Portal validator rejects a compressed PDF as malformed',
          fix: 'Legacy government validators break on non-standard object streams; PDFBlack preserves compliant PDF 1.7 catalog and AcroForm dictionaries.',
        },
      ],
    },
  },

  // ─── 2. COMPRIMIR PDF <= 1 MB ───────────────────────────────────────────────
  'comprimir-pdf-a-1mb': {
    executionNote:
      'Ejecución local en Web Workers por defecto; opción de servidor cifrado TLS (Gemini Argon) disponible solo si el documento supera límites locales o viene encriptado.',
    technicalBreakdown: {
      heading: 'Calibración por debajo de 1 MB para portafolios, tesis y firmas legibles',
      summary:
        'El umbral de 1 MB es el estándar en bolsas de trabajo, Moodle y notarías: permite conservar sellos en color a 150 DPI sin pixelado.',
      points: [
        {
          label: 'Densidad visual de 150 DPI',
          detail:
            'Mantiene nitidez fotográfica para diplomas, planos reducidos y sellos húmedos azules ocupando ~80–120 KB por página escaneada.',
        },
        {
          label: 'Flujo vectorial intacto',
          detail:
            'A diferencia de convertir páginas a JPG y reempaquetarlas, el texto seleccionable permanece como curvas TrueType/CFF sin peso adicional.',
        },
        {
          label: 'Recompresión selectiva de FlateDecode',
          detail:
            'Reempaqueta flujos DEFLATE existentes aplicando predicción PNG/TIFF más compacta sobre tablas rasterizadas y capturas.',
        },
        {
          label: 'Conservación de enlaces e índice',
          detail:
            'Los marcadores /Outlines e hipervínculos internos del portafolio o tesis sobreviven sin romperse al reducir objetos de medios.',
        },
      ],
    },
    troubleshooting: {
      heading: 'Solución rápida para documentos universitarios o legales de más de 1 MB',
      items: [
        {
          problem:
            'Una tesis de 40 páginas con gráficos de Matplotlib supera 1 MB incluso en modo medio',
          fix: 'Exporta las figuras puramente fotográficas a JPEG progresivo 80% dejando textos y tablas en vector puro.',
        },
        {
          problem: 'El documento incluye firma electrónica criptográfica PAdES',
          fix: 'Cualquier reescritura de bytes invalida sellos criptográficos PAdES previos; comprime siempre antes de estampar la firma digital definitiva.',
        },
      ],
    },
  },
  'compress-pdf-to-1mb': {
    executionNote:
      'Runs client-side in Web Workers by default; optional TLS server engine applies only if manually selected or triggered by encrypted PDF streams.',
    technicalBreakdown: {
      heading: 'Staying under 1 MB for portfolios, transcripts & wet signatures',
      summary:
        'The 1 MB ceiling balances strict ATS/university upload gates with crisp 150 DPI color rendering for seals, charts, and scanned ink.',
      points: [
        {
          label: '150 DPI legibility threshold',
          detail:
            'Preserves blue/red notary stamps and dense legal serif text clearly at roughly 80–120 KB per rasterized page.',
        },
        {
          label: 'Zero text rasterization',
          detail:
            'Vector fonts and selectable links stay vector-native while embedded bitmaps inside /XObject streams are selectively downsampled.',
        },
        {
          label: 'Metadata & thumbnail pruning',
          detail:
            'Design exports from Figma, Canva, or InDesign often embed multi-megabyte Photoshop preview thumbnails inside XMP packets that can be stripped safely.',
        },
        {
          label: 'Bookmarks & hyperlinks preserved',
          detail:
            'Internal PDF Outline trees and clickable portfolio URLs remain intact after stream optimization.',
        },
      ],
    },
    troubleshooting: {
      heading: 'Fixing 1 MB portfolio & academic submission blockers',
      items: [
        {
          problem: 'Canva or Figma resume export still hits 4–8 MB with only two pages',
          fix: 'Vector exports from design tools embed massive uncompressed gradients and full font files; compressing consolidates duplicate font subsets immediately.',
        },
        {
          problem: 'Signed contract fails verification after compression',
          fix: 'Byte-range cryptographic signatures seal the exact file hash; compress your draft before applying final PKCS#12 signatures.',
        },
      ],
    },
  },

  // ─── 3. COMPRIMIR PDF PARA GMAIL / CORREO ───────────────────────────────────
  'comprimir-pdf-para-correo-gmail': {
    executionNote:
      'Compresión local en RAM por defecto; si usas Gemini Argon para lotes complejos se procesa por canal TLS efímero sin almacenamiento persistente.',
    technicalBreakdown: {
      heading: 'Por qué falla un PDF de 20 MB en Gmail si el límite dice 25 MB',
      summary:
        'Los servidores SMTP codifican los adjuntos en Base64 MIME, inflando automáticamente el tamaño binario real del archivo en aproximadamente un 33%.',
      points: [
        {
          label: 'Expansión MIME Base64 (+33%)',
          detail:
            'Un archivo de 19.5 MB ocupa ~26 MB al codificarse para envío SMTP, superando el techo físico de 25 MB de Gmail y generando enlaces forzosos a Drive.',
        },
        {
          label: 'Límite corporativo Outlook / Exchange (10–20 MB)',
          detail:
            'Muchos servidores empresariales y ministerios rebotan correos con adjuntos mayores a 10 MB; comprimir a ≤ 8 MB garantiza entrega universal.',
        },
        {
          label: 'Adjuntos múltiples acumulados',
          detail:
            'Si envías 3 anexos en un mismo correo, la suma codificada Base64 total no debe superar ~18 MB binarios antes de enviarse.',
        },
        {
          label: 'Consistencia visual móvil/desktop',
          detail:
            'Reducir catálogos de 45 MB a 6 MB acelera la apertura instantánea en iOS Mail y Android sin esperar descargas por datos móviles.',
        },
      ],
    },
    troubleshooting: {
      heading: 'Errores comunes al adjuntar PDFs por correo electrónico',
      items: [
        {
          problem: 'Gmail convierte automáticamente mi archivo en un enlace de Google Drive',
          fix: 'Mantén el peso binario resultante por debajo de 18 MB (idealmente ≤ 10 MB) para asegurar adjunto directo estándar sin enlaces externos.',
        },
        {
          problem: 'Rebote "552 Message size exceeds fixed maximum message size"',
          fix: 'El servidor receptor del destinatario tiene un umbral más bajo (10 MB o 15 MB). Usa perfil Medio/Alto o divide el documento en dos partes.',
        },
      ],
    },
  },
  'compress-pdf-for-email-attachment': {
    executionNote:
      'Client-side RAM processing by default; optional TLS server optimization only runs if selected manually or required by encrypted PDFs.',
    technicalBreakdown: {
      heading: 'Why a 19.5 MB PDF fails Gmail’s 25 MB cap (Base64 overhead)',
      summary:
        'SMTP mail transport encodes binary PDF attachments into Base64 ASCII, automatically inflating message payload by roughly 33%.',
      points: [
        {
          label: 'True binary safety limit (~18 MB)',
          detail:
            'Once MIME Base64 adds ~33% overhead, any PDF larger than ~18.5 MB swells past 25 MB and gets bounced or diverted to Drive links.',
        },
        {
          label: 'Corporate Exchange 10 MB threshold',
          detail:
            'Law firms, insurers, and hospital gateways commonly block emails above 10–15 MB; targeting ≤ 8 MB maximizes delivery success.',
        },
        {
          label: 'Combined multi-file budget',
          detail:
            'Sending three separate PDFs in one message pools all three attachments into a single SMTP payload cap.',
        },
        {
          label: 'Instant mobile preview speed',
          detail:
            'Shrinking sales brochures from 30 MB to under 5 MB prevents blank loading spinners on iOS Mail and mobile Outlook.',
        },
      ],
    },
    troubleshooting: {
      heading: 'Fixing email bounce & Drive-link fallbacks',
      items: [
        {
          problem: 'Recipient’s mail server returned "552 5.3.4 Message size exceeds limit"',
          fix: 'Even though Gmail allows 25 MB outgoing, the recipient domain caps incoming mail at 10 MB. Shrink further or split by section.',
        },
        {
          problem: 'Scanned product catalog turned blurry after extreme compression',
          fix: 'Use Medium preset (150 DPI JPEG) instead of Ultra Low so product photography and captions stay clean under 10 MB.',
        },
      ],
    },
  },

  // ─── 4. QUITAR MARCA DE AGUA CAMSCANNER ─────────────────────────────────────
  'quitar-marca-agua-camscanner': {
    executionNote:
      'Procesamiento 100% local en la memoria RAM de tu navegador (Canvas + pdf-lib). Ningún documento escaneado abandona tu dispositivo.',
    technicalBreakdown: {
      heading: 'Anatomía técnica de las marcas de agua de CamScanner en PDF',
      summary:
        'Las versiones gratuitas de apps de escaneo móvil insertan un pie con logotipo en el tercio inferior derecho mediante dos técnicas distintas.',
      points: [
        {
          label: 'Caso A: Anotación / Objeto separado',
          detail:
            'Cuando el sello "Scanned by CamScanner" vive como texto vectorial o imagen superpuesta, la limpieza estructural puede borrarlo sin tocar el texto principal.',
        },
        {
          label: 'Caso B: Pie rasterizado dentro de la imagen',
          detail:
            'Si la app fusionó la leyenda dentro de los píxeles del escaneo, conviene aplicar recorte inferior de 12–16 mm o parche blanco limpio sobre esa franja.',
        },
        {
          label: 'Protección de márgenes útiles',
          detail:
            'En recibos fiscales y DNIs escaneados en móvil, el sello suele invadir el borde inferior; la selección por área evita cortar folios reales.',
        },
        {
          label: 'Preservación de proporción A4 / Carta',
          detail:
            'Permite limpiar la firma del escáner conservando dimensiones estándar listas para impresión sin desajustes.',
        },
      ],
    },
    troubleshooting: {
      heading: 'Cómo actuar si el sello está pegado a la imagen o repetido en 30 páginas',
      items: [
        {
          problem: 'Borro el objeto de texto pero el logotipo de CamScanner sigue viéndose',
          fix: 'La app fusionó el sello en el mapa de bits de la imagen. Usa el modo de enmascarado/recorte en esa zona o recorta el margen inferior en bloque.',
        },
        {
          problem: 'Tengo un expediente de 40 hojas con el mismo pie en cada esquina derecha',
          fix: 'Define las coordenadas exactas en una sola vista y aplica la limpieza por lote en todas las páginas de forma uniforme.',
        },
      ],
    },
  },
  'remove-camscanner-watermark': {
    executionNote:
      'Runs 100% locally in your browser RAM using Canvas and pdf-lib. Your scanned IDs and mobile captures never leave your device.',
    technicalBreakdown: {
      heading: 'How mobile scanner apps embed footer watermarks inside PDFs',
      summary:
        'Free mobile scanning apps stamp corner branding ("Scanned with CamScanner") in the lower-right margin using two distinct PDF patterns.',
      points: [
        {
          label: 'Pattern A: Separate overlay XObject or string',
          detail:
            'When injected as an independent text run or translucent sticker object, targeted watermark detection removes it without disturbing nearby handwriting.',
        },
        {
          label: 'Pattern B: Flattened onto the page bitmap',
          detail:
            'When merged directly into the JPEG raster image, clean whiteout masking or precise bottom-margin cropping erases the stamp reliably.',
        },
        {
          label: 'Standard footer geometry',
          detail:
            'Mobile scanner stamps consistently occupy the bottom 12–16 mm band, allowing batch removal without touching main body paragraphs.',
        },
        {
          label: 'Zero scan quality degradation',
          detail:
            'Clean page streams keep original document legibility so bank or HR reviewers accept the PDF immediately.',
        },
      ],
    },
    troubleshooting: {
      heading: 'Resolving stubborn flattened scanner footers',
      items: [
        {
          problem: 'Auto-text removal missed a logo watermark baked inside a JPEG photo',
          fix: 'Use area masking over the lower-right stamp coordinate or apply uniform bottom crop across all scanned pages.',
        },
        {
          problem: 'Skewed mobile scan placed the watermark slightly above the footer',
          fix: 'Inspect the first and last pages visually before batch applying so crucial signature lines stay untouched.',
        },
      ],
    },
  },

  // ─── 5. FOLIAR EXPEDIENTE JUDICIAL ──────────────────────────────────────────
  'foliar-expediente-judicial': {
    executionNote:
      'Foliado 100% local en memoria RAM con pdf-lib. Mantiene secreto profesional, secreto bancario y cadena de custodia probatoria sin red externa.',
    technicalBreakdown: {
      heading: 'Criterios formales de foliatura judicial y numeración Bates (Discovery)',
      summary:
        'Los reglamentos procesales exigen numeración correlativa legible que no pise sellos actuariales, encabezados notariales ni códigos de barras previos.',
      points: [
        {
          label: 'Formato Bates alfanumérico estricto',
          detail:
            'Permite configurar prefijos institucionales y ceros a la izquierda (ej. EXP-0001, TOMO-II-0045) indispensables en discovery y peritajes.',
        },
        {
          label: 'Reserva de márgenes de encuadernación',
          detail:
            'Colocar el folio en la esquina superior derecha con desplazamiento X/Y evita superponerse al margen de cosido o perforado izquierdo (25 mm).',
        },
        {
          label: 'Continuidad entre tomos divididos',
          detail:
            'El parámetro "Iniciar desde el número N" permite foliar el Tomo II comenzando exactamente en el folio 201 sin editar documentos anteriores.',
        },
        {
          label: 'Estampado vectorial sin rasterizar',
          detail:
            'Cada número se dibuja como fuente vectorial nítida sin convertir las páginas probatorias a imagen, conservando OCR y tamaño reducido.',
        },
      ],
    },
    troubleshooting: {
      heading: 'Errores frecuentes al foliar causas y cómo evitarlos',
      items: [
        {
          problem: 'El número de folio se superpone a escaneos sin margen blanco',
          fix: 'Aumenta el fondo blanco o caja de contraste opcional detrás del sello o reduce ligeramente el tamaño de fuente a 9–10 pt en esquina superior derecha.',
        },
        {
          problem: 'Una página horizontal (plano o factura) salió foliada en el lateral',
          fix: 'El motor lee el atributo /Rotate de cada hoja y compensa la matriz de coordenadas para colocar todos los folios alineados visualmente al lector.',
        },
      ],
    },
  },
  'bates-numbering-legal-pdf': {
    executionNote:
      'Executed 100% inside client browser RAM with pdf-lib. Protects attorney-client privilege and evidentiary chain of custody.',
    technicalBreakdown: {
      heading: 'Legal Bates stamping conventions & e-discovery precision',
      summary:
        'Court discovery requires globally unique, non-overlapping sequential identifiers stamped cleanly across mixed portrait and landscape exhibits.',
      points: [
        {
          label: 'Custom prefix & zero-padding syntax',
          detail:
            'Generate structured production identifiers such as DEF-00001 or EXH-A-0120 with configurable digit length.',
        },
        {
          label: 'Multi-volume starting offset',
          detail:
            'Pick an arbitrary start counter (e.g. start at page number 351) so multi-binder productions stay strictly continuous.',
        },
        {
          label: 'Binding & margin clearance',
          detail:
            'Top-right or bottom-right safe offsets avoid colliding with physical staple margins, Clerk stamps, and exhibit stickers.',
        },
        {
          label: 'Rotation-aware vector stamping',
          detail:
            'Accounts for mixed page rotations (/Rotate 90/180/270) so Bates tags render upright on every page without rasterizing evidence.',
        },
      ],
    },
    troubleshooting: {
      heading: 'Avoiding common court exhibit numbering rejections',
      items: [
        {
          problem: 'Dark scanned borders obscure black Bates digits',
          fix: 'Position coordinates inside clearer header/footer strips or adjust corner margin offsets before exporting the trial binder.',
        },
        {
          problem: 'Need to re-number after inserting a late exhibit',
          fix: 'Merge the new exhibit at the required index first, then stamp clean Bates production numbers in one uninterrupted pass.',
        },
      ],
    },
  },

  // ─── 6. FOLIAR PDF DE ATRÁS HACIA ADELANTE ──────────────────────────────────
  'foliar-pdf-de-atras-hacia-adelante': {
    executionNote:
      'Cálculo inverso ejecutado 100% en memoria RAM del navegador mediante WebAssembly y pdf-lib sin subir expedientes.',
    technicalBreakdown: {
      heading: 'Lógica archivística del foliado descendente (N → 1)',
      summary:
        'En múltiples registros públicos, mesas de partes administrativas y archivos notariales de Iberoamérica, los escritos más recientes ingresan arriba de la carpeta física.',
      points: [
        {
          label: 'Fórmula descendente automática',
          detail:
            'Si un expediente contiene 120 hojas, la página 1 recibe el folio 120 y la hoja más antigua al final del legajo recibe el folio 1.',
        },
        {
          label: 'Soporte para rangos parciales',
          detail:
            'Permite excluir carátulas o separadores iniciales sin enumerar para que la cuenta regresiva arranque sobre el primer folio útil.',
        },
        {
          label: 'Consistencia con índice cronológico',
          detail:
            'Evita invertir físicamente las hojas al escanear; mantienes la lectura natural del PDF y cumples el orden registral invertido.',
        },
        {
          label: 'Prefijos y formato notarial',
          detail:
            'Compatible con texto personalizado como "Folio N° 085" o numeración limpia en cualquiera de las seis posiciones de encabezado/pie.',
        },
      ],
    },
    troubleshooting: {
      heading: 'Casos especiales en numeración regresiva',
      items: [
        {
          problem:
            'Las hojas impares y pares deben llevar el folio en esquinas opuestas para imprimir doble cara',
          fix: 'Activa el modo de páginas enfrentadas (espejo) junto con la dirección descendente para encuadernación profesional.',
        },
        {
          problem: 'Necesito agregar 5 hojas nuevas arriba de un expediente ya foliado hasta 100',
          fix: 'En foliado ascendente tradicional basta seguir en 101; en descendente aplica primero Unir PDF arriba y re-estampa el tramo actualizado o folio del 105 al 1.',
        },
      ],
    },
  },
  'reverse-bates-numbering-pdf': {
    executionNote:
      'Runs 100% inside local browser RAM with pdf-lib. Confidential registry and notarial files never touch external servers.',
    technicalBreakdown: {
      heading: 'How reverse descending page numbering (N → 1) works',
      summary:
        'Administrative registries and civil-law courts that stack newest filings at the top of physical binders mandate descending numbers ending at folio 1.',
      points: [
        {
          label: 'Automatic countdown math',
          detail:
            'In a 120-page dossier, page 1 stamps 120, page 2 stamps 119, down to page 120 stamped 1 without manual spreadsheet mapping.',
        },
        {
          label: 'Cover sheet exclusion support',
          detail:
            'Skip unnumbered title sheets or divider tabs while calculating the exact descending sequence over the legal body.',
        },
        {
          label: 'Zero scan re-sorting needed',
          detail:
            'Keep digital reading order intact from cover to back while satisfying top-down physical archive audit rules.',
        },
        {
          label: 'Vector stamps & facing-page mirror',
          detail:
            'Alternate left/right footer positions automatically if printing double-sided legal binders.',
        },
      ],
    },
    troubleshooting: {
      heading: 'Troubleshooting reverse numbering workflows',
      items: [
        {
          problem: 'First cover page shouldn’t receive the highest number',
          fix: 'Configure page range exclusions so the descending counter begins right on the first operative filing sheet.',
        },
        {
          problem: 'Need padded leading zeros (e.g. 0050 down to 0001)',
          fix: 'Select zero-padded Bates/Notarial format alongside reverse direction for uniform fixed-width stamps.',
        },
      ],
    },
  },

  // ─── 7. UNIR PDF PARA LICITACIONES Y TRÁMITES ───────────────────────────────
  'unir-pdf-para-licitaciones-y-tramites': {
    executionNote:
      'Compilación 100% local en memoria RAM del navegador mediante pdf-lib. Ofertas técnicas, presupuestos y pliegos nunca abandonan tu equipo.',
    technicalBreakdown: {
      heading: 'Estándares de portales de contratación (COMPRANET, SECOP, PLACE)',
      summary:
        'Las mesas de contratación rechazan automáticamente ofertas unificadas con marcadores rotos, páginas desordenadas o pesos que superen el límite por lote.',
      points: [
        {
          label: 'Índice navegable y Marcadores (/Outlines)',
          detail:
            'Cada documento fusionado puede generar automáticamente su entrada en el panel de marcadores e índice inicial para facilitar la evaluación del tribunal.',
        },
        {
          label: 'Normalización de anexos heterogéneos',
          detail:
            'Combina constancias fiscales vectoriales con escrituras escaneadas y planillas contables en un flujo continuo ISO 32000-1.',
        },
        {
          label: 'Modo Dúplex para licitación impresa',
          detail:
            'Inserta hoja en blanco automática cuando un anexo tiene número impar de páginas para que el siguiente capítulo empiece siempre en anverso.',
        },
        {
          label: 'Control de firmas previas (Flattening)',
          detail:
            'Unir PDFs ya firmados criptográficamente puede invalidar su sello; verifica los requisitos de sobre digital antes de compilar anexos.',
        },
      ],
    },
    troubleshooting: {
      heading: 'Cómo evitar rechazos de última hora en portales públicos',
      items: [
        {
          problem: 'Un PDF certificado descargado de Hacienda marca error al intentar unirlo',
          fix: 'Algunos organismos emiten PDFs protegidos contra ensamblaje. Pásalo por Desbloquear (si tienes permiso de uso) o imprime anexos no protegidos antes de fusionar.',
        },
        {
          problem: 'El expediente unido pesa 38 MB y el portal acepta máximo 20 MB',
          fix: 'Ensambla el orden definitivo aquí y luego pásalo por Comprimir PDF para bajar el paquete final manteniendo el índice intacto.',
        },
      ],
    },
  },
  'merge-pdf-for-court-filings-and-bids': {
    executionNote:
      'Compiled 100% locally in browser RAM via pdf-lib. Proprietary pricing sheets, proposals, and exhibits never leave your workstation.',
    technicalBreakdown: {
      heading: 'Building compliant procurement & court filing binders',
      summary:
        'Procurement portals and e-filing clerks validate strict binder sequence, bookmark navigation, and file integrity across heterogeneous exhibits.',
      points: [
        {
          label: 'Interactive Acrobat /Outlines tree',
          detail:
            'Generates clean table-of-contents bookmarks per merged exhibit so evaluators and judges jump immediately to each section.',
        },
        {
          label: 'Smart duplex print padding',
          detail:
            'Auto-inserts a blank back page whenever an odd-paged section ends, ensuring each major appendix begins cleanly on a front sheet.',
        },
        {
          label: 'Zero payload limits (100–500 MB+)',
          detail:
            'Executes inside your workstation RAM rather than timing out on a remote server upload cap.',
        },
        {
          label: 'Mixed page sizes preserved safely',
          detail:
            'Combines standard Letter forms alongside horizontal financial spreadsheets without cropping edges unintentionally.',
        },
      ],
    },
    troubleshooting: {
      heading: 'Preventing e-filing & procurement portal rejections',
      items: [
        {
          problem: 'A government tax certificate refuses to merge due to permissions',
          fix: 'Official certificates sometimes carry assembly restrictions or digital seals; keep sealed originals separate if portal policy forbids re-saving.',
        },
        {
          problem: 'Final compiled bid exceeds the portal’s 20 MB cap',
          fix: 'Complete your binder sequence first, then compress the merged document in one pass so all exhibit bookmarks survive.',
        },
      ],
    },
  },

  // ─── 8. UNIR CAPÍTULOS DE TESIS ─────────────────────────────────────────────
  'unir-capitulos-tesis-pdf': {
    executionNote:
      'Fusión 100% local en RAM con pdf-lib. Tu investigación inédita, portadas académicas y fuentes matemáticas LaTeX/Word se mantienen intactas sin subir a la nube.',
    technicalBreakdown: {
      heading: 'Ensamblado académico sin romper fuentes LaTeX ni numeración preliminar',
      summary:
        'En universidades es habitual redactar portada, preliminares (i, ii, iii), capítulos (1, 2, 3) y anexos en archivos separados que al fusionarse en la nube corrompen ecuaciones.',
      points: [
        {
          label: 'Preservación vectorial de subconjuntos de fuentes',
          detail:
            'Las fuentes matemáticas Computer Modern de LaTeX y estilos APA de Word se copian con sus diccionarios completos sin sustitución tipográfica.',
        },
        {
          label: 'Generación de Índice Académico (TOC)',
          detail:
            'Crea marcadores automáticos en el panel lateral para que el jurado navegue directamente a Metodología, Resultados o Bibliografía.',
        },
        {
          label: 'Coexistencia de páginas verticales y tablas apaisadas',
          detail:
            'Mantiene intactos anexos en formato horizontal sin forzar rotaciones destructivas sobre gráficos estadísticos.',
        },
        {
          label: 'Propiedad intelectual protegida',
          detail:
            'Evita subir manuscritos inéditos o patentes a servicios externos antes de su depósito oficial en repositorio institucional.',
        },
      ],
    },
    troubleshooting: {
      heading: 'Ajustes finales previos al depósito universitario',
      items: [
        {
          problem:
            'Dos capítulos tienen distinto tamaño (A4 frente a US Letter) al verse en pantalla',
          fix: 'Revisa las propiedades de exportación antes de unir o ajusta márgenes uniformemente con Recortar PDF si necesitas simetría visual.',
        },
        {
          problem: 'Faltó incluir la hoja de firmas escaneada tras la carátula',
          fix: 'Inserta el PDF de la constancia entre la portada y el resumen arrastrando su tarjeta al índice 2 y vuelve a compilar en segundos.',
        },
      ],
    },
  },
  'combine-thesis-chapters-pdf': {
    executionNote:
      'Merged 100% locally in browser RAM via pdf-lib. Unpublished research, formulas, and citations stay strictly private on your device.',
    technicalBreakdown: {
      heading: 'Combining Word & LaTeX dissertation sections cleanly',
      summary:
        'Graduate theses commonly combine Roman-numeral frontmatter, LaTeX-typeset chapters, and scanned IRB/signatures without shifting math glyphs or margins.',
      points: [
        {
          label: 'Vector glyph & equation fidelity',
          detail:
            'Copies each chapter’s embedded font subsets directly without re-rendering Type 1 / TrueType math symbols.',
        },
        {
          label: 'Committee-ready Outline bookmarks',
          detail:
            'Auto-links chapter filenames into an Acrobat sidebar outline for effortless examiner navigation.',
        },
        {
          label: 'Mixed portrait & landscape appendices',
          detail:
            'Wide statistical tables and wide appendices preserve their landscape dimensions independently.',
        },
        {
          label: 'Zero IP exposure before embargo',
          detail:
            'Unpublished manuscripts and patent-sensitive data stay exclusively inside your local workstation memory.',
        },
      ],
    },
    troubleshooting: {
      heading: 'Fixing dissertation formatting glitches before submission',
      items: [
        {
          problem: 'One appendix exported in A4 while the thesis body is US Letter',
          fix: 'Standardize export paper sizes before merging or harmonize excess borders cleanly with Crop PDF.',
        },
        {
          problem: 'Signed committee approval form arrived separately as a JPEG/PDF scan',
          fix: 'Drop the signed sheet right after your title page card before merging to lock it seamlessly at page 2.',
        },
      ],
    },
  },

  // ─── 9. QUITAR HOJAS EN BLANCO PDF ──────────────────────────────────────────
  'quitar-hojas-en-blanco-pdf': {
    executionNote:
      'Detección y purga 100% local en navegador mediante pdf.js + pdf-lib. Inspección visual de miniaturas sin enviar documentos a servidores.',
    technicalBreakdown: {
      heading: 'Por qué los escáneres dúplex (ADF) generan decenas de hojas en blanco',
      summary:
        'Al digitalizar documentos impresos por una sola cara en modo automático a doble cara, el alimentador inserta dorsos casi blancos con ruido de polvo.',
      points: [
        {
          label: 'Páginas lógicamente vacías vs dorsos con motas de polvo',
          detail:
            'Un dorso escaneado nunca tiene cero bytes: incluye grises de fondo (#F7F7F7) o sangrado de tinta del reverso que engañan a detectores simples.',
        },
        {
          label: 'Inspección en cuadrícula de alta densidad',
          detail:
            'La vista en cuadrícula renderiza miniaturas rápidas en Web Workers para marcar y eliminar las hojas pares vacías con un clic.',
        },
        {
          label: 'Reconstrucción limpia del catálogo /Pages',
          detail:
            'Las páginas eliminadas se desconectan de la jerarquía sin dejar referencias huérfanas ni inflación de peso.',
        },
        {
          label: 'Preparación previa al OCR o foliado',
          detail:
            'Quitar hojas en blanco antes de foliar o ejecutar OCR ahorra ciclos de reconocimiento y evita folios asignados a dorsos vacíos.',
        },
      ],
    },
    troubleshooting: {
      heading: 'Dudas comunes al depurar escaneos extensos',
      items: [
        {
          problem: 'El documento tiene transparencia leve del texto del otro lado de la hoja',
          fix: 'Verifica en la vista previa ampliada antes de eliminar para confirmar que esa página no contiene ninguna firma o anotación manuscrita tenue al pie.',
        },
        {
          problem: 'Todas las hojas pares son separadores vacíos de impresión dúplex',
          fix: 'Usa selección múltiple o patrón por pares para purgar la mitad del archivo en segundos.',
        },
      ],
    },
  },
  'remove-blank-pages-from-pdf': {
    executionNote:
      'Processed 100% inside client browser RAM via pdf.js thumbnails and pdf-lib reconstruction. Zero external server uploads.',
    technicalBreakdown: {
      heading: 'Cleaning duplex ADF scanner noise & blank reverse sheets',
      summary:
        'Single-sided stacks fed through high-speed duplex sheet-fed scanners produce hundreds of blank even-numbered backing pages containing faint scanner dust.',
      points: [
        {
          label: 'Logical blanks vs speckled scan backs',
          detail:
            'Physical scan backs contain grey background pixels (#F8F8F8) and faint bleed-through, tricking naive zero-object detectors.',
        },
        {
          label: 'High-speed Web Worker grid audit',
          detail:
            'Generates local thumbnails rapidly so you can inspect odd/even spreads and remove empty sheets cleanly.',
        },
        {
          label: 'Clean PDF tree pruning',
          detail:
            'Unreferenced page streams and orphan annotations are omitted from the rebuilt file, reducing final document weight immediately.',
        },
        {
          label: 'Run before Bates stamping or OCR',
          detail:
            'Purging dead backs beforehand prevents wasting Bates folio numbers and OCR CPU time on blank sides.',
        },
      ],
    },
    troubleshooting: {
      heading: 'Safeguards when trimming scanned batches',
      items: [
        {
          problem: 'Reverse sheet shows faint bleed-through or a tiny handwritten initial',
          fix: 'Click the zoom preview icon on ambiguous thumbnails before deleting so no legal check mark or back-side stamp gets discarded.',
        },
        {
          problem: 'Document needs clean renumbering after deletion',
          fix: 'Export the cleaned PDF first, then stamp continuous page numbers in the Page Numbers module.',
        },
      ],
    },
  },

  // ─── 10. ROTAR PLANOS HORIZONTALES PDF ───────────────────────────────────────
  'rotar-planos-horizontales-pdf': {
    executionNote:
      'Rotación metadato nativa (/Rotate) 100% en navegador mediante pdf-lib. Preserva vectores CAD DWG/PDF exactos a escala real.',
    technicalBreakdown: {
      heading: 'Rotación vectorial sin pérdida en memorias de cálculo y planos CAD',
      summary:
        'Al insertar planos ANSI D, A1 o A0 exportados desde AutoCAD o Revit dentro de memorias A4/Carta, algunas hojas aparecen de lado o invertidas.',
      points: [
        {
          label: 'Modificación de atributo /Rotate (0°/90°/180°/270°)',
          detail:
            'Actualiza directamente la matriz de orientación del diccionario de página sin rasterizar cotas, capas vectoriales ni plumillas de color.',
        },
        {
          label: 'Rotación selectiva por hoja',
          detail:
            'Permite girar únicamente los planos afectados manteniendo intactas las carátulas y textos verticales del expediente.',
        },
        {
          label: 'Fidelidad métrica 1:1',
          detail:
            'El MediaBox y CropBox conservan sus puntos tipográficos exactos para no alterar escalas de impresión en plotter (1:50, 1:100).',
        },
        {
          label: 'Visado de cajetín (Carátula técnica)',
          detail:
            'Al orientar el plano correctamente para lectura en pantalla, la lectura de memorias ante municipalidades y colegios técnicos es inmediata.',
        },
      ],
    },
    troubleshooting: {
      heading: 'Problemas comunes con planos orientados lateralmente',
      items: [
        {
          problem:
            'El plano rotado se ve correcto en el navegador pero mi plotter intenta cortarlo distinto',
          fix: 'Algunas impresoras CAD prefieren rotar la hoja por hardware o ajustar "Auto Portrait/Landscape" en el driver del plotter conservando /MediaBox intacto.',
        },
        {
          problem: 'Debo girar 15 planos intercalados entre 80 hojas de texto',
          fix: 'Selecciona individualmente solo las miniaturas apaisadas y aplica rotación de 90° horarios o antihorarios sin tocar el texto vertical.',
        },
      ],
    },
  },
  'rotate-landscape-blueprints-pdf': {
    executionNote:
      '100% client-side /Rotate dictionary update via pdf-lib. CAD lineweights, precision dimensions, and vector layers stay lossless.',
    technicalBreakdown: {
      heading: 'Non-destructive vector rotation for CAD, Revit & architectural sheets',
      summary:
        'Engineering submittals frequently mix vertical Letter/A4 specifications with horizontal ANSI D or A1 sheets exported at awkward viewing angles.',
      points: [
        {
          label: 'Lossless /Rotate dictionary mutation',
          detail:
            'Updates only the page rotation integer (90/180/270°) without re-encoding vector CAD paths or blurring millimeter dimensions.',
        },
        {
          label: 'Granular per-sheet selection',
          detail:
            'Spin only side-turned wide sheets upright while keeping cover letters and vertical specs undisturbed.',
        },
        {
          label: 'Scale integrity preserved',
          detail:
            'Exact MediaBox point geometry stays untouched so 1:50 or 1/4"=1\' plotter scales hold true.',
        },
        {
          label: 'Saved permanently in PDF metadata',
          detail:
            'Unlike temporary viewer "Rotate View" shortcuts, PDFBlack writes orientation persistently inside the exported file.',
        },
      ],
    },
    troubleshooting: {
      heading: 'Fixing orientation quirks in mixed technical submittals',
      items: [
        {
          problem: 'Rotating in Adobe Reader reverts back as soon as I reopen or email the PDF',
          fix: 'Viewer view-rotation controls are temporary; saving through PDFBlack commits the /Rotate entry permanently inside the page catalog.',
        },
        {
          problem: 'Title block ended up upside down (180°) from an architectural plot',
          fix: 'Click the rotate button twice (180°) directly on that thumbnail card before downloading.',
        },
      ],
    },
  },

  // ─── 11. RECORTAR MÁRGENES BLANCOS PDF ──────────────────────────────────────
  'recortar-margenes-blancos-pdf': {
    executionNote:
      'Ajuste milimétrico de /CropBox 100% local en memoria RAM mediante pdf-lib. No altera la resolución de textos ni gráficos.',
    technicalBreakdown: {
      heading: 'Cómo funciona /CropBox frente a eliminar bordes destructivamente',
      summary:
        'Los PDF académicos y libros digitalizados suelen arrastrar 30–40 mm de borde blanco inútil o marcas de registro de imprenta que encogen la letra al imprimir.',
      points: [
        {
          label: 'Edición directa de CropBox y TrimBox',
          detail:
            'Define un nuevo rectángulo visible exacto dentro de la coordenada espacial del documento, maximizando el tamaño efectivo del texto.',
        },
        {
          label: 'Corrección simétrica o asimétrica por página',
          detail:
            'Útil cuando los libros escaneados a doble página tienen mayor margen interior en el lomo en páginas pares frente a impares.',
        },
        {
          label: 'Eliminación de marcas de corte y sangrado',
          detail:
            'Permite retirar líneas de guillotina de imprenta CMYK (Trim Marks) antes de enviar versiones digitales a clientes o alumnos.',
        },
        {
          label: 'Aprovechamiento en impresión múltiple (2x1)',
          detail:
            'Recortar márgenes vacíos primero permite imprimir 2 hojas por cara manteniendo tipografía mucho más grande y legible.',
        },
      ],
    },
    troubleshooting: {
      heading: 'Detalles al recortar libros a dos páginas o márgenes desiguales',
      items: [
        {
          problem:
            'Tras recortar el área, el texto aún es visible si alguien abre la caja completa en Illustrator',
          fix: 'El recorte estándar ajusta la ventana visible (/CropBox). Si necesitas destruir datos sensibles fuera del margen, utiliza Censurar PDF antes de recortar.',
        },
        {
          problem: 'El número de página al pie quedó dentro de la zona recortada',
          fix: 'Verifica la primera, mitad y última página en la vista previa para dejar al menos 6–8 mm de holgura por encima del pie numérico.',
        },
      ],
    },
  },
  'crop-white-margins-pdf-for-printing': {
    executionNote:
      'Precise client-side /CropBox trimming inside browser RAM via pdf-lib. Typography and vector charts remain crystal clear.',
    technicalBreakdown: {
      heading: 'Precision /CropBox vs destructive raster cropping',
      summary:
        'Journal articles, print-ready proofs, and scanned books frequently carry oversized 1.5-inch white borders or printer crop marks that shrink readable text.',
      points: [
        {
          label: 'Vector-safe /CropBox coordinates',
          detail:
            'Redefines the printable viewport boundary in exact PDF user-space units without re-compressing text or images.',
        },
        {
          label: 'Stripping printer bleed & crop marks',
          detail:
            'Trims CMYK registration crosshairs and trim margins cleanly before circulating client review proofs.',
        },
        {
          label: 'Higher legibility in 2-up printing',
          detail:
            'Cutting away dead margins first lets 2-pages-per-sheet printing scale actual body paragraphs roughly 25% larger.',
        },
        {
          label: 'Unified batch application',
          detail:
            'Apply one calibrated bounding box across all pages or customize cover pages independently.',
        },
      ],
    },
    troubleshooting: {
      heading: 'Avoiding clipped headers & hidden edge data',
      items: [
        {
          problem: 'Running headers clipped on even pages while fine on odd pages',
          fix: 'Book-bound scans shift gutters between left/right pages; leave a 5 mm safety buffer or test your bounding box on an odd-even pair first.',
        },
        {
          problem: 'Need true deletion of confidential margin notes, not just visual cropping',
          fix: '/CropBox hides outside pixels visually; use Redact PDF whenever sensitive margin content must be permanently purged.',
        },
      ],
    },
  },

  // ─── 12. RECORTAR PDF PARA KINDLE Y TABLET ──────────────────────────────────
  'recortar-pdf-para-kindle-y-tablet': {
    executionNote:
      'Optimización de pantalla e-ink ejecutada 100% local en navegador con pdf-lib. Libros y manuales permanecen en tu equipo.',
    technicalBreakdown: {
      heading: 'Adaptación de formato A4/Carta a pantallas e-ink (6", 7", Scribe, Kobo)',
      summary:
        'Un manual universitario en A4 (210 × 297 mm) reducido a una pantalla de tinta electrónica de 6" o 7" resulta ilegible principalmente por sus amplios márgenes vacíos.',
      points: [
        {
          label: 'Ganancia directa de escala (+30% a +45%)',
          detail:
            'Al suprimir márgenes laterales, encabezado de capítulo y pie de página vacío, el lector e-ink escala el bloque tipográfico hasta cubrir toda la diagonal.',
        },
        {
          label: 'Relación de aspecto para tinta electrónica (4:3 / 16:12)',
          detail:
            'Kindle Paperwhite (6.8"), Kindle Scribe (10.2"), Kobo Libra y reMarkable 2 optimizan la lectura cuando el rectángulo activo elimina aire vertical innecesario.',
        },
        {
          label: 'Sin desorden de fórmulas por "Reflow"',
          detail:
            'Convertir un PDF técnico a EPUB suele romper ecuaciones e índices; recortar el PDF conserva la maquetación exacta original pero mucho más grande.',
        },
        {
          label: 'Paginación instantánea sin lag e-ink',
          detail:
            'Como no rasteriza el documento, el paso de página en dispositivos de baja potencia sigue siendo ágil y nítido.',
        },
      ],
    },
    troubleshooting: {
      heading: 'Consejos prácticos para leer PDFs técnicos en Kindle / reMarkable',
      items: [
        {
          problem: 'El texto sigue viéndose pequeño incluso tras quitar todo el borde blanco',
          fix: 'Pasa la orientación del Kindle/Kobo a modo horizontal (Landscape) tras el recorte: el ancho de columna duplica su tamaño de lectura.',
        },
        {
          problem: 'Notas al margen o números de capítulo quedaron muy pegados al borde',
          fix: 'Deja un pequeño margen uniforme de 3–5 mm alrededor de la caja de texto para que el marco físico del e-reader no proyecte sombra sobre las letras.',
        },
      ],
    },
  },
  'crop-pdf-for-kindle-and-tablet': {
    executionNote:
      'Executed 100% inside local browser RAM via pdf-lib. Textbooks, papers, and technical eBooks never leave your computer.',
    technicalBreakdown: {
      heading: 'Fitting US Letter & A4 PDFs onto 6"–10.3" e-ink screens',
      summary:
        'Converting dense academic PDFs to Kindle AZW/EPUB frequently mangles equations and tables; cropping away whitespace scales native layout cleanly instead.',
      points: [
        {
          label: '30%–45% effective font magnification',
          detail:
            'Stripping generous side/top margins forces Kindle, Kobo, and reMarkable readers to expand body type edge-to-edge.',
        },
        {
          label: 'Native 4:3 e-ink proportions',
          detail:
            'Tailored bounding boxes map clean A4 prose blocks comfortably onto 6.8" Paperwhite, 10.2" Kindle Scribe, and 10.3" reMarkable viewports.',
        },
        {
          label: 'Intact LaTeX math, diagrams & code blocks',
          detail:
            'Preserves original PDF typographic positioning instead of breaking multi-column layouts via automatic text reflow.',
        },
        {
          label: 'Zero battery-draining bitmap bloat',
          detail: 'Adjusts vector bounding coordinates cleanly so e-ink page turns remain snappy.',
        },
      ],
    },
    troubleshooting: {
      heading: 'Making small e-ink screens comfortable for dense PDFs',
      items: [
        {
          problem: 'Two-column IEEE journal font still looks small on a 6-inch screen',
          fix: 'Crop tightly around outer column edges first, then switch your Kindle into Landscape orientation for effortless half-page reading.',
        },
        {
          problem: 'Page frame shadow overlaps trimmed characters',
          fix: 'Keep ~3 mm breathing margin around body text so recessed e-reader bezels don’t visually crowd outer glyphs.',
        },
      ],
    },
  },

  // ─── 13. AJUSTAR HOJA EXCEL A UNA PÁGINA PDF ───────────────────────────────
  'ajustar-hoja-excel-a-una-pagina-pdf': {
    executionNote:
      'Motor híbrido: conversor tabular local (XLSX.js + pdfmake) en tu navegador o motores servidor TLS opcionales (Cloud/Adobe) sin almacenamiento permanente.',
    technicalBreakdown: {
      heading: 'Eliminación del corte horizontal de columnas en reportes XLSX/CSV',
      summary:
        'Al exportar libros contables de más de 8 columnas sin escalado, las columnas finales ("Total", "IVA", "% Variación") caen huérfanas en hojas separadas.',
      points: [
        {
          label: 'Auto-escalado proporcional Fit-to-Page-Width',
          detail:
            'Calcula la anchura total de las columnas activas y escala uniformemente celdas, tipografía y bordes en una sola vista horizontal.',
        },
        {
          label: 'Cambio inteligente a orientación Apaisada (Landscape)',
          detail:
            'Hojas financieras anchas de 10–24 columnas aprovechan formato Carta/A4 horizontal para conservar tamaño de cifra legible.',
        },
        {
          label: 'Ceros cortes en tablas dinámicas y balances',
          detail:
            'Evita partidas de cifras decimales en medio de la página permitiendo revisión directa en juntas directivas o envío a auditoría.',
        },
        {
          label: 'Soporte multi-hoja y fórmulas calculadas',
          detail:
            'Lee valores evaluados en libros `.xlsx` / `.xls` / `.csv` y permite elegir si imprimir la pestaña activa o todo el libro.',
        },
      ],
    },
    troubleshooting: {
      heading: 'Solución para planillas Excel muy anchas o con formato complejo',
      items: [
        {
          problem: 'Tengo un libro con 25 columnas donde la letra queda muy pequeña en Portrait',
          fix: 'Activa orientación Horizontal (Landscape) y formato de papel A3/Tabloide antes de exportar para mantener la escala legible.',
        },
        {
          problem:
            'Mi hoja incluye macros, estilos condicionales avanzados o gráficos complejos de Excel',
          fix: 'El motor local resuelve tablas y datos limpios al instante; si necesitas fidelidad visual avanzada con estilos complejos de Office, selecciona el motor servidor TLS en el selector.',
        },
      ],
    },
  },
  'fit-excel-spreadsheet-to-single-page-pdf': {
    executionNote:
      'Hybrid engine: fast in-browser conversion via SheetJS/WASM by default, with optional encrypted TLS server engines when complex Office charts or formatting require them.',
    technicalBreakdown: {
      heading: 'Eliminating orphaned rightmost columns in XLSX/CSV exports',
      summary:
        'Default spreadsheet print exports split wide financial models at column G or H, kicking YTD totals and variance columns onto unreadable orphan sheets.',
      points: [
        {
          label: 'Fit-All-Columns-to-One-Page scaling',
          detail:
            'Measures column widths across the active range and shrinks grid proportions uniformly into a single continuous sheet width.',
        },
        {
          label: 'Adaptive Landscape layout',
          detail:
            'Automatically matches 10–24 column financial schedules with wide Landscape paper orientation to maintain readable currency digits.',
        },
        {
          label: 'Clean vector gridlines & decimals',
          detail:
            'Numbers, percentages, and column headers stay crisp at any zoom level for board packs and audit binders.',
        },
        {
          label: 'Single-sheet or full-workbook modes',
          detail:
            'Export just your executive summary tab or compile every worksheet consecutively.',
        },
      ],
    },
    troubleshooting: {
      heading: 'Solving wide-spreadsheet layout & Office styling edge cases',
      items: [
        {
          problem: '25-column workbook shrinks font too much on standard Portrait Letter',
          fix: 'Switch page orientation to Landscape (or A3 width) in export controls before generating the PDF.',
        },
        {
          problem: 'Workbook contains heavy conditional formatting or embedded pivot charts',
          fix: 'Local mode converts structured numerical grids instantly in RAM; use the Cloud engine selector when rich Microsoft Excel theme styling must match identically.',
        },
      ],
    },
  },

  // ─── 14. EXTRAER TEXTO PLANO PARA IA / NLP ──────────────────────────────────
  'extraer-texto-plano-de-pdf-sin-formato': {
    executionNote:
      'Extracción UTF-8 100% local en navegador mediante pdf.js en Web Workers. Tus bases documentales nunca se envían ni entrenan modelos externos.',
    technicalBreakdown: {
      heading: 'Preparación limpia de texto (.TXT) para pipelines RAG, LLMs y NLP',
      summary:
        'Copiar manualmente desde un visor PDF arrastra saltos de línea artificiales, palabras cortadas por guion y mezcla texto entre columnas contiguas.',
      points: [
        {
          label: 'Reconstrucción de orden de lectura por coordenadas (X, Y)',
          detail:
            'Agrupa glifos en líneas lógicas respetando flujo horizontal/vertical para evitar que documentos académicos a dos columnas se entremezclen.',
        },
        {
          label: 'Codificación UTF-8 universal limpia',
          detail:
            'Preserva acentos, eñes, símbolos monetarios y caracteres científicos listos para chunking directo en LangChain, Python, ChatGPT o Claude.',
        },
        {
          label: 'Ahorro drástico de tokens en IA',
          detail:
            'Subir `.txt` limpio sin estilos ni metadatos XML innecesarios reduce el consumo de tokens frente a adjuntar archivos PDF crudos.',
        },
        {
          label: 'Detección temprana de PDF escaneado sin texto',
          detail:
            'Si el documento contiene solo imágenes (sin capa de texto embebida), identifica al instante que debes pasar antes por OCR PDF.',
        },
      ],
    },
    troubleshooting: {
      heading: 'Solución cuando el TXT extraído sale vacío o con palabras partidas',
      items: [
        {
          problem: 'El archivo .txt descargado aparece casi en blanco salvo un par de caracteres',
          fix: 'Ese PDF es un escaneo basado en imágenes ráster sin capa de texto Unicode. Ejecuta primero la herramienta OCR PDF para generar texto seleccionable.',
        },
        {
          problem:
            'Aparecen ligaduras raras como "fi" o símbolos rotos en fuentes académicas antiguas',
          fix: 'Ocurre cuando el creador del PDF usó tablas ToUnicode incompletas; revisa la extracción de páginas clave o pasa la página por OCR local.',
        },
      ],
    },
  },
  'extract-plain-text-from-pdf-without-format': {
    executionNote:
      'Extracted 100% locally in browser RAM via pdf.js Web Workers. Proprietary knowledge bases and contracts are never uploaded.',
    technicalBreakdown: {
      heading: 'Preparing clean UTF-8 .TXT payloads for LLMs, RAG & NLP',
      summary:
        'Copy-pasting out of standard viewers leaves broken mid-sentence line wraps, hyphen artifacts, and interleaved two-column sentences.',
      points: [
        {
          label: 'Coordinate-ordered text stream extraction',
          detail:
            'Reconstructs logical lines using glyph Y/X positioning so multi-column papers stay coherent for downstream embeddings.',
        },
        {
          label: 'Strict UTF-8 plain text output',
          detail:
            'Outputs clean `.txt` ready for Python ingestion, LangChain chunkers, Claude context windows, and grep pipelines.',
        },
        {
          label: 'Token & context efficiency',
          detail:
            'Plain text eliminates bloated PDF layout wrappers, fitting significantly more usable content per LLM prompt.',
        },
        {
          label: 'Instant image-only PDF diagnosis',
          detail:
            'Quickly reveals if a document lacks an embedded text layer so you know to run client-side OCR first.',
        },
      ],
    },
    troubleshooting: {
      heading: 'Fixing empty or garbled text extraction outputs',
      items: [
        {
          problem: 'Extracted .txt file is empty even though text clearly appears on screen',
          fix: 'The PDF contains flat scanned bitmaps or outlined curves without Unicode glyph mappings. Run PDFBlack OCR first to synthesize a searchable text layer.',
        },
        {
          problem: 'Spacing collapses between words in tightly kerned invoices',
          fix: 'Tight kerning without explicit space tokens relies on X-delta heuristics; inspect critical numeric tables in PDF to Excel for column alignment.',
        },
      ],
    },
  },

  // ─── 15. CONVERTIR PDF A CÓDIGO HTML RESPONSIVE ──────────────────────────────
  'convertir-pdf-a-codigo-html-responsive': {
    executionNote:
      'Generación de marcado HTML semántico 100% local en navegador con pdf.js. Documentación y manuales permanecen en tu máquina.',
    technicalBreakdown: {
      heading: 'HTML semántico fluido frente a HTML de coordenadas absolutas',
      summary:
        'Los conversores heredados generan cientos de bloques `<div style="position:absolute">`, imposibles de adaptar a móviles o indexar limpiamente en la web.',
      points: [
        {
          label: 'Jerarquía semántica (<h1>–<h3>, <p>, <article>)',
          detail:
            'Infiere títulos y subtítulos por tamaño relativo de fuente y peso tipográfico respecto al cuerpo estándar del documento.',
        },
        {
          label: 'Diseño fluido para móvil, tablet y desktop',
          detail:
            'Las columnas se adaptan de forma natural mediante CSS moderno y meta viewport sin desbordes horizontales ni zoom forzado.',
        },
        {
          label: 'Archivo autocontenido listo para CMS',
          detail:
            'Exporta HTML limpio que puedes incrustar o adaptar directamente en WordPress, documentación técnica o bases de conocimiento.',
        },
        {
          label: 'Mejor indexabilidad y accesibilidad',
          detail:
            'Sustituir manuales cerrados en PDF por HTML semántico permite lectura fluida con lectores de pantalla y tiempos de carga mínimos.',
        },
      ],
    },
    troubleshooting: {
      heading: 'Buenas prácticas al migrar PDFs impresos a HTML web',
      items: [
        {
          problem: 'El PDF tiene cabeceras repetidas con número de página en cada hoja',
          fix: 'En documentos de muchas hojas conviene revisar los `<p>` repetidos del encabezado antes de pegar el HTML en tu CMS para evitar duplicaciones en el artículo.',
        },
        {
          problem:
            'Las imágenes del catálogo original no estaban como capa separada sino dentro de una captura completa',
          fix: 'Si el PDF fue escaneado sin texto seleccionable, aplica OCR previo o extrae texto e imágenes por separado para maquetar un artículo web nativo.',
        },
      ],
    },
  },
  'convert-pdf-to-responsive-html-code': {
    executionNote:
      'Generated 100% inside local browser RAM via pdf.js DOM reconstruction. Internal documentation never leaves your browser.',
    technicalBreakdown: {
      heading: 'Semantic responsive HTML vs brittle fixed-coordinate exports',
      summary:
        'Traditional PDF-to-HTML converters dump hundreds of absolute-positioned spans that break completely on mobile screens and fail accessibility audits.',
      points: [
        {
          label: 'Font-scale semantic heading detection',
          detail:
            'Maps relative font sizes and bold weights into clean `<h1>`–`<h3>` headings and flowing `<p>` paragraphs rather than hardcoded pixel boxes.',
        },
        {
          label: 'Viewport-responsive fluid layout',
          detail:
            'Wraps cleanly across phones, tablets, and desktops with standard CSS flow instead of horizontal scrollbars.',
        },
        {
          label: 'CMS & knowledge-base ready',
          detail:
            'Produces portable markup easy to paste into documentation portals, static site generators, or WordPress blocks.',
        },
        {
          label: 'Accessibility & crawlability lift',
          detail:
            'Turns locked brochure PDFs into fast-loading screen-reader-friendly web content.',
        },
      ],
    },
    troubleshooting: {
      heading: 'Cleaning edge artifacts when publishing converted HTML',
      items: [
        {
          problem: 'Printed page numbers and running footers appear inline between paragraphs',
          fix: 'Inspect repeated header/footer strings once before publishing to your CMS so long multi-page articles read as one seamless document.',
        },
        {
          problem: 'Scanned brochure produced minimal HTML markup',
          fix: 'Image-only scans carry no text objects; run client-side OCR first to establish a selectable text stream before generating semantic HTML.',
        },
      ],
    },
  },
};
