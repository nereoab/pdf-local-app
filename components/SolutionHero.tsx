import Link from 'next/link';
import { ShieldCheck, Sparkles, CheckCircle2, FileCheck2 } from 'lucide-react';
import type { LongTailSolution } from '@/lib/long-tail-registry';

interface SolutionHeroProps {
  solution: LongTailSolution;
  lang: 'es' | 'en';
}

/**
 * Encabezado principal Server-Side (SSR) para páginas de soluciones Long-Tail (/soluciones/* y /en/solutions/*).
 * Coloca el único <h1> de la página, breadcrumbs y señales visibles de E-E-A-T arriba del primer pantallazo,
 * justo antes de la herramienta interactiva.
 */
export default function SolutionHero({ solution, lang }: SolutionHeroProps) {
  const isEs = lang === 'es';
  const shortTitle = solution.h1.split('—')[0].trim();
  const homeHref = isEs ? '/' : '/en';
  const aboutHref = isEs ? '/sobre-nosotros' : '/en/about';
  const trustHref = isEs ? '/trust' : '/en/trust';

  return (
    <header className="w-full max-w-5xl mx-auto px-4 pt-6 pb-2 text-zinc-200 font-sans">
      {/* Breadcrumbs arriba del contenido principal */}
      <nav
        aria-label="Breadcrumb"
        className="mb-4 text-xs sm:text-sm text-zinc-400 flex flex-wrap items-center gap-2 font-mono"
      >
        <Link href={homeHref} className="hover:text-white transition-colors">
          {isEs ? 'Inicio' : 'Home'}
        </Link>
        <span aria-hidden="true">/</span>
        <Link href={solution.parentPath} className="hover:text-white transition-colors">
          {solution.parentName}
        </Link>
        <span aria-hidden="true">/</span>
        <span className="text-zinc-100 font-medium truncate max-w-xs sm:max-w-md">
          {shortTitle}
        </span>
      </nav>

      {/* Badge y único H1 visible above-the-fold */}
      <div className="space-y-3 text-center sm:text-left">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-950/70 text-emerald-300 border border-emerald-800/60">
          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{solution.badge}</span>
        </div>

        <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white leading-tight">
          {solution.h1}
        </h1>

        <p className="text-sm sm:text-base text-zinc-300 leading-relaxed max-w-3xl">
          {solution.subtitle}
        </p>

        {/* Barra visible de Autoría, Verificación Técnica y Confianza (E-E-A-T) */}
        <div className="pt-1 flex flex-wrap items-center justify-center sm:justify-start gap-x-4 gap-y-2 text-xs font-mono text-zinc-400">
          <Link
            href={aboutHref}
            className="inline-flex items-center gap-1.5 hover:text-white transition-colors"
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
            <span>
              {isEs ? 'Revisado por Ingeniería PDFBlack' : 'Reviewed by PDFBlack Engineering'}
            </span>
          </Link>
          <span className="hidden sm:inline text-zinc-700" aria-hidden="true">
            •
          </span>
          <Link
            href={trustHref}
            className="inline-flex items-center gap-1.5 hover:text-white transition-colors"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
            <span>
              {isEs ? 'Procesamiento local WASM verificable' : 'Verifiable local WASM processing'}
            </span>
          </Link>
          <span className="hidden sm:inline text-zinc-700" aria-hidden="true">
            •
          </span>
          <span className="inline-flex items-center gap-1.5 text-zinc-400">
            <FileCheck2 className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
            {isEs
              ? 'Estándar ISO 32000-1 • Actualizado Dic 2026'
              : 'ISO 32000-1 • Updated Dec 2026'}
          </span>
        </div>
      </div>
    </header>
  );
}
