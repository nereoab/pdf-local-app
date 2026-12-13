import Link from 'next/link';
import {
  ShieldCheck,
  Cpu,
  FileCheck2,
  Code2,
  ArrowLeft,
  CheckCircle2,
  Server,
  BookOpen,
  Mail,
} from 'lucide-react';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://pdf-black.com';

interface AboutEngineeringViewProps {
  lang: 'es' | 'en';
}

export default function AboutEngineeringView({ lang }: AboutEngineeringViewProps) {
  const isEs = lang === 'es';
  const canonicalUrl = isEs ? `${SITE_URL}/sobre-nosotros` : `${SITE_URL}/en/about`;
  const homeUrl = isEs ? SITE_URL : `${SITE_URL}/en`;

  const aboutJsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'AboutPage',
        '@id': `${canonicalUrl}#webpage`,
        url: canonicalUrl,
        name: isEs
          ? 'Sobre PDFBlack — Ingeniería, Metodología y Transparencia'
          : 'About PDFBlack — Engineering, Methodology & Transparency',
        description: isEs
          ? 'Conoce al equipo de ingeniería detrás de PDFBlack, cómo funciona nuestra arquitectura WebAssembly local en navegador y nuestra metodología de pruebas técnicas y editoriales.'
          : 'Learn about the engineering team behind PDFBlack, how our local in-browser WebAssembly architecture works, and our technical testing and editorial methodology.',
        inLanguage: isEs ? 'es' : 'en',
        dateModified: '2026-12-12',
        isPartOf: { '@id': `${SITE_URL}/#website` },
        mainEntity: { '@id': `${SITE_URL}/#organization` },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: isEs ? 'Inicio' : 'Home',
            item: homeUrl,
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: isEs ? 'Sobre Nosotros y Metodología' : 'About & Methodology',
            item: canonicalUrl,
          },
        ],
      },
    ],
  };

  return (
    <main className="min-h-screen bg-[#09090b] text-zinc-200 px-4 sm:px-6 lg:px-8 py-12 font-sans">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(aboutJsonLd).replace(/</g, '\\u003c'),
        }}
      />

      <div className="mx-auto max-w-4xl space-y-10">
        {/* Navegación superior */}
        <div className="flex flex-wrap items-center justify-between gap-3 font-mono text-xs">
          <Link
            href={isEs ? '/' : '/en'}
            className="inline-flex items-center gap-2 text-zinc-300 hover:text-white bg-zinc-900 hover:bg-zinc-800 px-4 py-1.5 rounded-full border border-white/10 transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            {isEs ? 'Volver a PDFBlack' : 'Back to PDFBlack'}
          </Link>
          <span className="text-zinc-400 bg-zinc-900 border border-white/10 px-3 py-1 rounded-full">
            {isEs ? 'INGENIERÍA Y METODOLOGÍA • DIC 2026' : 'ENGINEERING & METHODOLOGY • DEC 2026'}
          </span>
        </div>

        {/* Cabecera principal */}
        <header className="border-b border-zinc-800 pb-8 space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full bg-emerald-950/60 border border-emerald-800/70 px-3 py-1 font-mono text-xs text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {isEs
                ? 'PROYECTO INDEPENDIENTE DE CÓDIGO ABIERTO Y PRIVACIDAD DOCUMENTAL'
                : 'INDEPENDENT OPEN-SOURCE DOCUMENT PRIVACY ENGINEERING'}
            </span>
          </div>

          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
            {isEs
              ? 'Sobre PDFBlack: Ingeniería Documental, Transparencia y Metodología'
              : 'About PDFBlack: Document Engineering, Transparency & Methodology'}
          </h1>

          <p className="text-sm sm:text-base text-zinc-300 leading-relaxed max-w-3xl">
            {isEs
              ? 'PDFBlack nace con un objetivo técnico concreto: ofrecer herramientas PDF rápidas y gratuitas sin obligar a abogados, médicos, contadores ni estudiantes a subir documentos confidenciales a servidores de terceros.'
              : 'PDFBlack was created with one concrete engineering goal: deliver fast, free PDF tools without forcing lawyers, clinicians, accountants, or students to upload confidential files to third-party servers.'}
          </p>
        </header>

        {/* 1. Quién desarrolla y mantiene PDFBlack */}
        <section className="space-y-4">
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Code2 className="h-5 w-5 text-emerald-400" aria-hidden="true" />
            {isEs
              ? '1. Autoría, Código Fuente y Mantenimiento'
              : '1. Authorship, Source Code & Maintenance'}
          </h2>
          <div className="rounded-2xl border border-zinc-800 bg-zinc-950/80 p-6 space-y-4 text-sm text-zinc-300 leading-relaxed">
            <p>
              {isEs
                ? 'La suite es desarrollada y mantenida de forma independiente por Nereo A.B. (PDFBlack Engineering), construida sobre Next.js, Web Workers y binarios WebAssembly bajo el estándar PDF ISO 32000-1.'
                : 'The suite is independently engineered and maintained by Nereo A.B. (PDFBlack Engineering), built with Next.js, Web Workers, and WebAssembly binaries adhering to the ISO 32000-1 PDF specification.'}
            </p>
            <div className="flex flex-wrap gap-3 pt-1 font-mono text-xs">
              <a
                href="https://github.com/nereoab/pdf-local-app"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white text-black font-bold hover:bg-zinc-200 transition-colors"
              >
                {isEs ? 'Repositorio oficial en GitHub' : 'Official GitHub Repository'}
              </a>
              <Link
                href={isEs ? '/trust' : '/en/trust'}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-zinc-700 text-zinc-200 hover:border-white hover:text-white transition-colors"
              >
                {isEs ? 'Centro de Confianza WASM (SHA-384)' : 'WASM Trust Center (SHA-384)'}
              </Link>
              <Link
                href={isEs ? '/contacto' : '/en/contact'}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-zinc-700 text-zinc-200 hover:border-white hover:text-white transition-colors"
              >
                <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                contacto@pdf-black.com
              </Link>
            </div>
          </div>
        </section>

        {/* 2. Transparencia real de arquitectura */}
        <section className="space-y-4 border-t border-zinc-800 pt-8">
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Cpu className="h-5 w-5 text-emerald-400" aria-hidden="true" />
            {isEs
              ? '2. Transparencia de Arquitectura: Qué corre en tu Navegador vs. Opciones en Servidor'
              : '2. Architecture Transparency: In-Browser RAM vs. Optional Server Engines'}
          </h2>
          <p className="text-sm text-zinc-400 leading-relaxed">
            {isEs
              ? 'En seguridad documental, la honestidad técnica es más importante que el marketing. Así se ejecuta cada grupo de herramientas:'
              : 'In document security, technical honesty matters more than marketing. Here is exactly how each tool group executes:'}
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-emerald-900/50 bg-emerald-950/15 p-5 space-y-3">
              <h3 className="text-sm font-bold text-emerald-300 font-mono uppercase">
                {isEs
                  ? '100% Local en Memoria RAM (Client-Side)'
                  : '100% Local in Browser RAM (Client-Side)'}
              </h3>
              <ul className="space-y-2 text-xs text-zinc-300 leading-relaxed">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>
                    {isEs
                      ? 'Unir, dividir, eliminar, reordenar, rotar y recortar páginas PDF (sin límite de subida).'
                      : 'Merge, split, delete, reorder, rotate, and crop PDF pages (no upload size cap).'}
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>
                    {isEs
                      ? 'Foliar expedientes (Bates/notarial), firmar visualmente, marcas de agua, edición de texto, compresión local, reparación y cifrado AES-256.'
                      : 'Legal Bates numbering, visual signing, watermarks, text editing, local compression, repair, and AES-256 encryption.'}
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>
                    {isEs
                      ? 'Censura binaria forense (purga física de operadores Tj/TJ y metadatos XMP conforme a directivas NSA/CISA) y OCR local en WebAssembly.'
                      : 'Forensic binary redaction (purging Tj/TJ operators and XMP metadata per NSA/CISA guidance) and local WebAssembly OCR.'}
                  </span>
                </li>
              </ul>
            </div>

            <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5 space-y-3">
              <h3 className="text-sm font-bold text-zinc-100 font-mono uppercase flex items-center gap-2">
                <Server className="w-4 h-4 text-zinc-400" aria-hidden="true" />
                {isEs
                  ? 'Motores Avanzados Opcionales (Efímeros)'
                  : 'Optional Advanced Engines (Ephemeral)'}
              </h3>
              <p className="text-xs text-zinc-300 leading-relaxed">
                {isEs
                  ? 'Para conversiones complejas que reconstruyen maquetaciones de oficina (como PDF a Word DOCX con tablas y columnas múltiples o firmas PKCS#12 con sellado criptográfico), el usuario puede utilizar motores locales o activar un microservicio efímero dedicado (Cloud Run) bajo TLS.'
                  : 'For complex Office layout conversions (such as multi-column PDF to Word DOCX tables or PKCS#12 cryptographic signing), users can run client-side engines or opt into a dedicated ephemeral TLS microservice (Cloud Run).'}
              </p>
              <p className="text-xs text-zinc-400 leading-relaxed">
                {isEs
                  ? 'En dichos casos efímeros no existe base de datos documental ni retención en disco tras devolver el archivo. Los detalles legales están publicados en nuestro DPA y Política de Privacidad.'
                  : 'In those ephemeral cases there is no document database or disk retention after returning the output. Full legal scope is published in our DPA and Privacy Policy.'}
              </p>
              <div className="flex gap-3 pt-1 font-mono text-[11px]">
                <Link href={isEs ? '/dpa' : '/en/dpa'} className="text-emerald-400 hover:underline">
                  DPA (GDPR)
                </Link>
                <Link
                  href={isEs ? '/privacidad' : '/en/privacy'}
                  className="text-emerald-400 hover:underline"
                >
                  {isEs ? 'Política de Privacidad' : 'Privacy Policy'}
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Metodología de Pruebas Técnicas y Guías Prácticas */}
        <section className="space-y-4 border-t border-zinc-800 pt-8 pb-8">
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-emerald-400" aria-hidden="true" />
            {isEs
              ? '3. Metodología de Pruebas y Criterio Editorial'
              : '3. Testing Methodology & Editorial Standards'}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-zinc-300 leading-relaxed">
            <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4 space-y-2">
              <div className="flex items-center gap-2 font-mono font-bold text-white uppercase">
                <FileCheck2 className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                {isEs ? 'Especificación ISO 32000-1' : 'ISO 32000-1 Validation'}
              </div>
              <p className="text-zinc-400">
                {isEs
                  ? 'Cada flujo de salida se valida verificando tablas xref, rotación geométrica de páginas (0°/90°/180°/270°) y legibilidad de fuentes incrustadas.'
                  : 'Every output pipeline is tested against xref integrity, page rotation matrices (0°/90°/180°/270°), and embedded font preservation.'}
              </p>
            </div>
            <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4 space-y-2">
              <div className="flex items-center gap-2 font-mono font-bold text-white uppercase">
                <ShieldCheck className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                {isEs ? 'Verificación Criptográfica' : 'Cryptographic Verification'}
              </div>
              <p className="text-zinc-400">
                {isEs
                  ? 'Publicamos los hashes SHA-384 reales de nuestros módulos WebAssembly para que cualquier usuario o auditor de TI pueda validarlos desde su navegador.'
                  : 'We publish the real SHA-384 digests of our WebAssembly modules so security teams and users can verify them live in the browser.'}
              </p>
            </div>
            <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4 space-y-2">
              <div className="flex items-center gap-2 font-mono font-bold text-white uppercase">
                <Cpu className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                {isEs ? 'Guías Basadas en Trámites Reales' : 'Real-Workflow Guides'}
              </div>
              <p className="text-zinc-400">
                {isEs
                  ? 'Nuestras guías de foliado judicial, licitaciones y límites de peso (200 KB / 1 MB) documentan requisitos prácticos reales y se revisan periódicamente.'
                  : 'Our guides for Bates numbering, court filings, and size constraints (200 KB / 1 MB) document concrete operational requirements and are reviewed periodically.'}
              </p>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
