'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';

/**
 * Detecta si el componente se está renderizando embebido dentro de una ruta Long-Tail (/soluciones/ o /lang/solutions/).
 * Permite mantener un único <h1> y evitar esquemas JSON-LD duplicados en páginas de soluciones.
 */
export function useIsSolutionRoute(): boolean {
  const pathname = usePathname();
  if (!pathname) return false;
  return pathname.startsWith('/soluciones/') || pathname.startsWith('/en/solutions/');
}

/**
 * Encabezado principal para componentes de herramienta: renderiza <h1> en páginas de herramienta
 * y degrada a <h2> cuando la herramienta está embebida dentro de una página Long-Tail.
 */
export function ToolPageHeading({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  const isSolution = useIsSolutionRoute();
  if (isSolution) {
    return <h2 className={className}>{children}</h2>;
  }
  return <h1 className={className}>{children}</h1>;
}

interface ToolLoadingFallbackProps {
  codeEs: string;
  codeEn: string;
  titleEs: string;
  titleEn: string;
  loadingEs: string;
  loadingEn: string;
}

/**
 * Fallback SSR/Loading localizado según el idioma de la ruta (/en vs ES) y consciente de rutas Long-Tail.
 */
export function ToolLoadingFallback({
  codeEs,
  codeEn,
  titleEs,
  titleEn,
  loadingEs,
  loadingEn,
}: ToolLoadingFallbackProps) {
  const { lang } = useLanguage();
  const isSolution = useIsSolutionRoute();
  const isEs = lang === 'es';

  const code = isEs ? codeEs : codeEn;
  const title = isEs ? titleEs : titleEn;
  const loadingText = isEs ? loadingEs : loadingEn;

  return (
    <div className="w-full flex flex-col items-center">
      <div className="w-full max-w-7xl py-6 flex flex-col gap-2">
        <span className="text-[10px] text-zinc-400 font-mono uppercase tracking-wider block">
          {code}
        </span>
        {isSolution ? (
          <h2 className="text-lg sm:text-xl md:text-2xl font-extrabold text-white tracking-tight flex items-center gap-2.5 font-sans uppercase">
            <span>{title}</span>
          </h2>
        ) : (
          <h1 className="text-lg sm:text-xl md:text-2xl font-extrabold text-white tracking-tight flex items-center gap-2.5 font-sans uppercase">
            <span>{title}</span>
          </h1>
        )}
      </div>
      <div className="flex flex-col items-center justify-center min-h-[460px] w-full border border-zinc-800 rounded-2xl bg-zinc-950/40 gap-4 font-mono">
        <Loader2 className="w-10 h-10 animate-spin text-white" />
        <p className="text-zinc-400 font-mono text-xs">{loadingText}</p>
      </div>
    </div>
  );
}
