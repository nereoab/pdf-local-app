'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  ShieldCheck,
  HelpCircle,
  ArrowRight,
  ChevronDown,
  Wrench,
  BookOpen,
  AlertTriangle,
} from 'lucide-react';
import {
  LongTailSolution,
  LONG_TAIL_SOLUTIONS,
  LONG_TAIL_SOLUTIONS_EN,
} from '@/lib/long-tail-registry';

interface BaseProps {
  locale: 'es' | 'en';
  solution: LongTailSolution;
}

const UI_COPY = {
  es: {
    ariaSection: 'Guía técnica y especificaciones del flujo',
    specColFeature: 'Requisito Técnico',
    specColValue: 'Valor / Capacidad',
    specColNote: 'Detalle Operativo',
    advantagesHeading: 'Ventajas clave en este flujo',
    stepsHeading: (name: string) => `Cómo ${name.toLowerCase()} paso a paso`,
    stepPrefix: 'Paso',
    defaultExecutionNote:
      'Ejecución local en memoria RAM de tu navegador mediante WebAssembly y Web Workers (ISO 32000-1).',
    aboutLabel: 'Metodología',
    trustLabel: 'Centro de Confianza →',
    faqHeading: (topic: string) => `Preguntas Frecuentes sobre ${topic}`,
    fullToolTitle: (name: string) => `¿Necesitas más funciones de ${name}?`,
    fullToolDesc: (name: string) =>
      `Accede a la vista completa con controles avanzados de ${name}.`,
    fullToolCta: (name: string) => `Ir a ${name}`,
    relatedHeading: 'Guías técnicas relacionadas:',
  },
  en: {
    ariaSection: 'Technical workflow guide and specifications',
    specColFeature: 'Technical Specification',
    specColValue: 'Limit / Capability',
    specColNote: 'Operational Detail',
    advantagesHeading: 'Key workflow advantages',
    stepsHeading: (name: string) => `How to use ${name} step by step`,
    stepPrefix: 'Step',
    defaultExecutionNote:
      'Executed locally inside browser RAM via WebAssembly and Web Workers (ISO 32000-1).',
    aboutLabel: 'Methodology',
    trustLabel: 'Trust Center →',
    faqHeading: (topic: string) => `Frequently Asked Questions: ${topic}`,
    fullToolTitle: (name: string) => `Need full ${name} controls?`,
    fullToolDesc: (name: string) =>
      `Open the standalone ${name} workspace with all advanced settings.`,
    fullToolCta: (name: string) => `Go to ${name}`,
    relatedHeading: 'Related technical guides:',
  },
} as const;

export default function LongTailEditorialBase({ locale, solution }: BaseProps) {
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const copy = UI_COPY[locale];
  const catalog = locale === 'es' ? LONG_TAIL_SOLUTIONS : LONG_TAIL_SOLUTIONS_EN;
  const basePath = locale === 'es' ? '/soluciones' : '/en/solutions';
  const aboutHref = locale === 'es' ? '/sobre-nosotros' : '/en/about';
  const trustHref = locale === 'es' ? '/trust' : '/en/trust';

  const toggleFaq = (index: number) => {
    setOpenFaqIndex((prev) => (prev === index ? null : index));
  };

  return (
    <section
      className="mt-16 border-t border-neutral-200 dark:border-neutral-800 pt-12 pb-8 max-w-5xl mx-auto px-4 sm:px-6"
      aria-label={copy.ariaSection}
    >
      {/* ─── ESPECIFICACIONES TÉCNICAS DEL ESCENARIO ─── */}
      {solution.specifications && solution.specifications.length > 0 && (
        <div className="mb-12 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900/50 overflow-hidden shadow-sm">
          <div className="bg-neutral-50 dark:bg-neutral-800/60 px-6 py-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
              {solution.badge}
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-neutral-100 dark:border-neutral-800/80 text-neutral-500 dark:text-neutral-400 text-xs uppercase tracking-wider">
                  <th className="py-3 px-6 font-medium">{copy.specColFeature}</th>
                  <th className="py-3 px-6 font-medium">{copy.specColValue}</th>
                  <th className="py-3 px-6 font-medium">{copy.specColNote}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/60">
                {solution.specifications.map((spec, idx) => (
                  <tr
                    key={idx}
                    className="hover:bg-neutral-50/70 dark:hover:bg-neutral-800/30 transition-colors"
                  >
                    <td className="py-3.5 px-6 font-medium text-neutral-900 dark:text-neutral-200">
                      {spec.feature}
                    </td>
                    <td className="py-3.5 px-6 text-emerald-600 dark:text-emerald-400 font-semibold whitespace-nowrap">
                      {spec.value}
                    </td>
                    <td className="py-3.5 px-6 text-neutral-600 dark:text-neutral-400">
                      {spec.note}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ─── ANÁLISIS TÉCNICO ESPECÍFICO DEL ESCENARIO ─── */}
      {solution.technicalBreakdown && (
        <div className="mb-12 p-6 sm:p-8 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/50 space-y-4">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <h2 className="text-lg sm:text-xl font-bold text-neutral-900 dark:text-neutral-100">
              {solution.technicalBreakdown.heading}
            </h2>
          </div>
          <p className="text-sm text-neutral-700 dark:text-neutral-300 leading-relaxed">
            {solution.technicalBreakdown.summary}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            {solution.technicalBreakdown.points.map((point, idx) => (
              <div
                key={idx}
                className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950/50"
              >
                <div className="text-xs font-mono font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 mb-1.5">
                  {point.label}
                </div>
                <p className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-300 leading-relaxed">
                  {point.detail}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ─── GUÍA PASO A PASO ─── */}
      {solution.steps && solution.steps.length > 0 && (
        <div className="mb-12">
          <h2 className="text-xl font-bold text-neutral-900 dark:text-neutral-100 mb-6">
            {copy.stepsHeading(solution.parentName)}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {solution.steps.map((s) => (
              <div
                key={s.step}
                className="relative p-6 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/40 dark:bg-neutral-900/40"
              >
                <div className="w-9 h-9 rounded-xl bg-emerald-600/10 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-bold text-sm flex items-center justify-center mb-4">
                  {copy.stepPrefix} {s.step}
                </div>
                <h3 className="font-semibold text-neutral-900 dark:text-neutral-100 mb-2">
                  {s.title}
                </h3>
                <p className="text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed">
                  {s.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ─── VENTAJAS OPERATIVAS DEL ESCENARIO ─── */}
      {solution.benefits && solution.benefits.length > 0 && (
        <div className="mb-12">
          <h2 className="text-lg font-bold text-neutral-900 dark:text-neutral-100 mb-4">
            {copy.advantagesHeading}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {solution.benefits.map((b, idx) => (
              <div
                key={idx}
                className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900/40 flex items-start gap-2.5 text-xs sm:text-sm text-neutral-600 dark:text-neutral-300"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-neutral-900 dark:text-neutral-100 block mb-0.5">
                    {b.title}
                  </span>
                  <span>{b.desc}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ─── SOLUCIÓN DE PROBLEMAS COMUNES ─── */}
      {solution.troubleshooting && solution.troubleshooting.items.length > 0 && (
        <div className="mb-12">
          <div className="flex items-center gap-2 mb-5">
            <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0" />
            <h2 className="text-lg sm:text-xl font-bold text-neutral-900 dark:text-neutral-100">
              {solution.troubleshooting.heading}
            </h2>
          </div>
          <div className="space-y-3">
            {solution.troubleshooting.items.map((item, idx) => (
              <div
                key={idx}
                className="p-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900/50"
              >
                <h3 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100 mb-1.5">
                  {item.problem}
                </h3>
                <p className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-300 leading-relaxed">
                  {item.fix}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ─── BARRA COMPACTA DE ARQUITECTURA Y AUDITORÍA ─── */}
      <div className="mb-12 px-5 py-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <p className="text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
          <strong className="text-neutral-900 dark:text-white font-semibold">
            {solution.parentName}:
          </strong>{' '}
          {solution.executionNote || copy.defaultExecutionNote}
        </p>
        <div className="flex items-center gap-2 shrink-0 text-xs font-mono">
          <Link
            href={aboutHref}
            className="px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 hover:border-emerald-500 transition-colors font-semibold"
          >
            {copy.aboutLabel}
          </Link>
          <Link
            href={trustHref}
            className="px-3 py-1.5 rounded-lg bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 hover:opacity-90 transition-opacity font-semibold"
          >
            {copy.trustLabel}
          </Link>
        </div>
      </div>

      {/* ─── PREGUNTAS FRECUENTES ─── */}
      {solution.faqs && solution.faqs.length > 0 && (
        <div className="mb-12">
          <div className="flex items-center gap-2 mb-6">
            <HelpCircle className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            <h2 className="text-xl font-bold text-neutral-900 dark:text-neutral-100">
              {copy.faqHeading(solution.h1.split('—')[0].trim())}
            </h2>
          </div>
          <div className="space-y-3">
            {solution.faqs.map((faq, index) => {
              const isOpen = openFaqIndex === index;
              return (
                <div
                  key={index}
                  className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900/60 overflow-hidden transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => toggleFaq(index)}
                    className="w-full text-left px-5 py-4 font-semibold text-sm sm:text-base text-neutral-900 dark:text-neutral-100 flex items-center justify-between gap-4 focus:outline-none"
                    aria-expanded={isOpen}
                  >
                    <span>{faq.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-neutral-500 transition-transform duration-200 shrink-0 ${
                        isOpen ? 'rotate-180 text-emerald-600 dark:text-emerald-400' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-4 text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed border-t border-neutral-100 dark:border-neutral-800/60 pt-3">
                      {faq.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ─── ENLACE A HERRAMIENTA PADRE Y GUÍAS RELACIONADAS ─── */}
      <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900/60 p-6 flex flex-col gap-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-neutral-100 dark:border-neutral-800">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300">
              <Wrench className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-neutral-900 dark:text-neutral-100">
                {copy.fullToolTitle(solution.parentName)}
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                {copy.fullToolDesc(solution.parentName)}
              </p>
            </div>
          </div>
          <Link
            href={solution.parentPath}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 text-sm font-semibold hover:opacity-90 transition-opacity"
          >
            <span>{copy.fullToolCta(solution.parentName)}</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {solution.relatedSolutions && solution.relatedSolutions.length > 0 && (
          <div>
            <p className="text-xs uppercase font-bold tracking-wider text-neutral-500 dark:text-neutral-400 mb-3">
              {copy.relatedHeading}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {solution.relatedSolutions.map((relSlug) => {
                const rel = catalog[relSlug];
                if (!rel) return null;
                return (
                  <Link
                    key={relSlug}
                    href={`${basePath}/${relSlug}`}
                    className="p-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-800/30 hover:border-emerald-500/50 transition-colors block text-left"
                  >
                    <div className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold mb-1 truncate">
                      {rel.badge}
                    </div>
                    <div className="text-sm font-medium text-neutral-900 dark:text-neutral-200 line-clamp-2">
                      {rel.h1.split('—')[0].trim()}
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
