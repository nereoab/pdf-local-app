'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ShieldCheck,
  ArrowLeft,
  Lock,
  Cpu,
  FileCheck,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { BunkerModeController } from '@/components/security/BunkerModeController';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://pdf-black.com';

interface BinaryAuditStatus {
  name: string;
  path: string;
  expectedSha384: string;
  computedSha384: string | null;
  status: 'IDLE' | 'VERIFYING' | 'VERIFIED' | 'MISMATCH' | 'ERROR';
}

const OFFICIAL_WASM_MANIFEST: BinaryAuditStatus[] = [
  {
    name: 'PDFNetCWasm (Core Emscripten/C++ WASM Engine)',
    path: '/webviewer/core/pdf/full/optimized/PDFNetCWasm.br.wasm',
    expectedSha384: '5JuXHMjHWd5dIm8XEa25cGqA07z7qROV/tHG2L/dqIlDTJZFq6HDCzqTYGwXqDMf',
    computedSha384: null,
    status: 'IDLE',
  },
  {
    name: 'PDFNetThreadedWasm (Multithreaded POSIX WASM Worker)',
    path: '/webviewer/core/pdf/full/optimized/PDFNetThreadedWasm.br.wasm',
    expectedSha384: 'stK94OOzSM3TEuyI+j0Xp1ZvHbN+7I1HJiVAKIg0YgyK1subERIUu63S5RfBF5C5',
    computedSha384: null,
    status: 'IDLE',
  },
  {
    name: 'MemGrow (Dynamic Linear Memory Controller)',
    path: '/webviewer/core/pdf/simple_wasm/MemGrow.wasm',
    expectedSha384: 'TWNMrdRKce78qkY+gnevRq0Htah0boIoDaj9VhQcxaF7yICfFSFHitpNnTgvJEX5',
    computedSha384: null,
    status: 'IDLE',
  },
];

export default function TrustCenterView({ lang }: { lang: 'es' | 'en' }) {
  const isEs = lang === 'es';
  const [binaries, setBinaries] = useState<BinaryAuditStatus[]>(OFFICIAL_WASM_MANIFEST);
  const [isAuditing, setIsAuditing] = useState(false);

  const canonicalUrl = isEs ? `${SITE_URL}/trust` : `${SITE_URL}/en/trust`;
  const homeUrl = isEs ? SITE_URL : `${SITE_URL}/en`;

  const trustJsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        '@id': `${canonicalUrl}#webpage`,
        url: canonicalUrl,
        name: isEs
          ? 'Centro de Confianza y Verificación WASM SHA-384 | PDFBlack'
          : 'Trust Center & Live WASM SHA-384 Verification | PDFBlack',
        inLanguage: isEs ? 'es' : 'en',
        dateModified: '2026-12-12',
        isPartOf: { '@id': `${SITE_URL}/#website` },
        author: { '@id': `${SITE_URL}/#organization` },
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
            name: isEs ? 'Centro de Confianza' : 'Trust Center',
            item: canonicalUrl,
          },
        ],
      },
    ],
  };

  const runLiveCryptographicAudit = async () => {
    setIsAuditing(true);
    const updated: BinaryAuditStatus[] = binaries.map((b) => ({
      ...b,
      computedSha384: null,
      status: 'IDLE',
    }));

    for (let i = 0; i < updated.length; i++) {
      updated[i] = { ...updated[i], status: 'VERIFYING' };
      setBinaries([...updated]);

      try {
        const res = await fetch(updated[i].path, { cache: 'no-store' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);

        const buffer = await res.arrayBuffer();
        const digest = await crypto.subtle.digest('SHA-384', buffer);
        const bytes = new Uint8Array(digest);
        let binaryStr = '';
        for (let j = 0; j < bytes.length; j++) {
          binaryStr += String.fromCharCode(bytes[j]);
        }
        const hashBase64 = btoa(binaryStr);

        updated[i] = {
          ...updated[i],
          computedSha384: hashBase64,
          status: hashBase64 === updated[i].expectedSha384 ? 'VERIFIED' : 'MISMATCH',
        };
      } catch {
        updated[i] = { ...updated[i], status: 'ERROR' };
      }
      setBinaries([...updated]);
    }
    setIsAuditing(false);
  };

  return (
    <main className="min-h-screen bg-[#09090b] text-zinc-200 px-6 py-12 font-sans">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(trustJsonLd).replace(/</g, '\\u003c'),
        }}
      />

      <div className="mx-auto max-w-4xl space-y-10">
        {/* Navegación y Volver */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href={isEs ? '/' : '/en'}
            className="inline-flex items-center gap-2 text-xs font-mono text-zinc-400 hover:text-white transition"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            {isEs ? 'Volver a PDFBlack' : 'Back to PDFBlack'}
          </Link>
          <div className="flex items-center gap-3 font-mono text-xs">
            <Link
              href={isEs ? '/sobre-nosotros' : '/en/about'}
              className="text-emerald-400 hover:underline"
            >
              {isEs ? 'Sobre Nosotros y Metodología' : 'About & Methodology'}
            </Link>
            <span className="text-zinc-500">SECURITY SPEC // ARCH-PDFBLACK-2026</span>
          </div>
        </div>

        {/* Cabecera */}
        <header className="border-b border-zinc-800 pb-8 space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full bg-emerald-950/60 border border-emerald-800 px-3 py-1 font-mono text-xs text-emerald-400">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {isEs
                ? 'AUDITABLE EN VIVO // SHA-384 & DIRECTIVAS NSA/CISA'
                : 'LIVE AUDITABLE // SHA-384 & NSA/CISA GUIDANCE'}
            </span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
            {isEs
              ? 'Centro de Transparencia Criptográfica y Verificación WASM'
              : 'Cryptographic Transparency & Live WASM Verification Center'}
          </h1>
          <p className="text-zinc-400 leading-relaxed text-sm">
            {isEs
              ? 'Las herramientas centrales de PDFBlack (unión, compresión, foliado judicial, cifrado AES-256 y censura forense) se ejecutan en memoria RAM dentro de WebAssembly y Web Workers en tu dispositivo. Puedes comprobar en vivo la integridad SHA-384 exacta de cada binario servido.'
              : 'PDFBlack core tools (merge, compression, legal Bates numbering, AES-256 encryption, and forensic redaction) run inside client-side RAM via WebAssembly and Web Workers on your device. Verify the exact SHA-384 cryptographic digest of every served binary live in your browser.'}
          </p>
        </header>

        {/* Sección 0: Controlador en Vivo del Modo Búnker */}
        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-white flex items-center gap-2">
            <Lock className="h-5 w-5 text-emerald-400" aria-hidden="true" />
            {isEs
              ? '1. Verificador Físico de Aislamiento (Modo Búnker / Air-Gap)'
              : '1. Live Network Isolation Verifier (Bunker / Air-Gap Mode)'}
          </h2>
          <p className="text-xs text-zinc-400">
            {isEs
              ? 'Activa el Kill-Switch de red para interceptar cualquier intento de conexión saliente o desconecta tu Wi-Fi/Ethernet para verificar que las herramientas locales operan sin tráfico saliente.'
              : 'Enable the network kill-switch or disconnect Wi-Fi/Ethernet to verify that local PDF tools execute without outbound document traffic.'}
          </p>
          <BunkerModeController />
        </section>

        {/* Sección 1: Verificador SRI en Vivo */}
        <section className="space-y-4 border-t border-zinc-800 pt-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-white flex items-center gap-2">
                <Cpu className="h-5 w-5 text-emerald-400" aria-hidden="true" />
                {isEs
                  ? '2. Manifiesto de Integridad de Binarios WASM (SHA-384)'
                  : '2. WASM Binary Integrity Manifest (SHA-384)'}
              </h2>
              <p className="text-xs text-zinc-400 mt-1">
                {isEs
                  ? 'Calcula el digest SHA-384 real mediante WebCrypto API y compáralo byte a byte contra los hashes publicados en el manifiesto oficial.'
                  : 'Computes the real SHA-384 digest via browser WebCrypto API and strictly compares it byte-for-byte against the published manifest.'}
              </p>
            </div>
            <button
              onClick={runLiveCryptographicAudit}
              disabled={isAuditing}
              className="shrink-0 rounded-lg bg-white px-4 py-2 font-mono text-xs font-bold text-black hover:bg-zinc-200 transition cursor-pointer disabled:opacity-50"
            >
              {isAuditing
                ? isEs
                  ? 'CALCULANDO HASHES...'
                  : 'COMPUTING HASHES...'
                : isEs
                  ? 'EJECUTAR AUDITORÍA SHA-384'
                  : 'RUN LIVE SHA-384 AUDIT'}
            </button>
          </div>

          <div className="space-y-3 font-mono text-xs">
            {binaries.map((bin, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-zinc-800 bg-zinc-950 p-4 space-y-2"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <span className="font-bold text-zinc-100">{bin.name}</span>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                      bin.status === 'VERIFIED'
                        ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                        : bin.status === 'VERIFYING'
                          ? 'bg-amber-950 text-amber-400 border border-amber-800'
                          : bin.status === 'MISMATCH' || bin.status === 'ERROR'
                            ? 'bg-red-950 text-red-400 border border-red-800'
                            : 'bg-zinc-900 text-zinc-400'
                    }`}
                  >
                    {bin.status === 'VERIFIED' && (
                      <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                    )}
                    {(bin.status === 'MISMATCH' || bin.status === 'ERROR') && (
                      <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                    )}
                    {bin.status}
                  </span>
                </div>
                <div className="text-zinc-500 break-all text-[11px]">
                  <span className="text-zinc-400 font-semibold">{isEs ? 'Ruta:' : 'Path:'}</span>{' '}
                  {bin.path}
                </div>
                <div className="text-zinc-400 break-all text-[11px]">
                  <span className="text-zinc-300 font-semibold">
                    {isEs ? 'SHA-384 Esperado:' : 'Expected SHA-384:'}
                  </span>{' '}
                  sha384-{bin.expectedSha384}
                </div>
                {bin.computedSha384 && (
                  <div
                    className={`break-all text-[11px] p-2 rounded border ${
                      bin.status === 'VERIFIED'
                        ? 'text-emerald-400 bg-emerald-950/20 border-emerald-900/40'
                        : 'text-red-400 bg-red-950/20 border-red-900/40'
                    }`}
                  >
                    <span className="font-bold">
                      {isEs ? 'SHA-384 Calculado en Navegador:' : 'Browser-Computed SHA-384:'}
                    </span>{' '}
                    sha384-{bin.computedSha384}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Sección 2: Cumplimiento NSA/CISA para Redacción Legal */}
        <section className="space-y-4 border-t border-zinc-800 pt-8 pb-12">
          <h2 className="text-lg font-semibold text-white flex items-center gap-2">
            <FileCheck className="h-5 w-5 text-emerald-400" aria-hidden="true" />
            {isEs
              ? '3. Cumplimiento con Directivas NSA/CISA para Redacción Forense'
              : '3. NSA/CISA Guidance Compliance for Forensic Redaction'}
          </h2>
          <p className="text-xs text-zinc-400 leading-relaxed">
            {isEs ? (
              <>
                De acuerdo con la publicación técnica de la Agencia de Seguridad Nacional de EE. UU.
                (NSA) y CISA (
                <em>
                  &quot;Properly Redacting Sensitive Information in Electronic Documents&quot;
                </em>
                ), superponer rectángulos negros sobre el texto no es una censura válida. PDFBlack
                implementa la destrucción física del árbol de objetos:
              </>
            ) : (
              <>
                Per the joint NSA and CISA technical advisory (
                <em>
                  &quot;Properly Redacting Sensitive Information in Electronic Documents&quot;
                </em>
                ), drawing black rectangles on top of text is not true redaction. PDFBlack
                implements physical object-stream purging:
              </>
            )}
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4 space-y-2">
              <h3 className="font-mono text-xs font-bold text-emerald-400 uppercase">
                {isEs
                  ? 'A. Purga de Operadores PostScript (Tj, TJ)'
                  : 'A. Content Stream Operator Purge (Tj, TJ)'}
              </h3>
              <p className="text-xs text-zinc-400 leading-relaxed">
                {isEs
                  ? 'Los glifos y caracteres en las áreas seleccionadas son eliminados permanentemente del flujo de contenido (Content Stream). El texto deja de existir físicamente en el archivo; no puede recuperarse mediante búsqueda ni selección.'
                  : 'Glyphs and characters inside selected regions are permanently stripped from the PDF content stream. Redacted text no longer exists in the file and cannot be recovered by selection or text extraction.'}
              </p>
            </div>
            <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4 space-y-2">
              <h3 className="font-mono text-xs font-bold text-emerald-400 uppercase">
                {isEs
                  ? 'B. Erradicación de Metadatos y Revisiones Ocultas'
                  : 'B. Metadata & Hidden Revision Stripping'}
              </h3>
              <p className="text-xs text-zinc-400 leading-relaxed">
                {isEs ? (
                  <>
                    Se purgan los árboles de metadatos XML XMP, diccionarios de autor/título{' '}
                    <code>/Info</code>, miniaturas incrustadas y revisiones previas (
                    <em>Incremental Updates</em>), reconstruyendo la tabla de referencias cruzadas (
                    <code>xref</code>) desde cero.
                  </>
                ) : (
                  <>
                    XMP XML trees, <code>/Info</code> author/title dictionaries, embedded
                    thumbnails, and prior <em>Incremental Updates</em> are purged while rebuilding
                    the <code>xref</code> cross-reference table from scratch.
                  </>
                )}
              </p>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
