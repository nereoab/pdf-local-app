import type { Metadata } from 'next';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://pdf-black.com';

export const metadata: Metadata = {
  title: 'Sobre PDFBlack — Ingeniería, Metodología y Transparencia',
  description:
    'Conoce quién desarrolla PDFBlack, cómo funciona el procesamiento local WebAssembly en navegador frente a motores opcionales y nuestra metodología de pruebas técnicas.',
  alternates: {
    canonical: `${SITE_URL}/sobre-nosotros`,
    languages: {
      es: `${SITE_URL}/sobre-nosotros`,
      en: `${SITE_URL}/en/about`,
      'x-default': `${SITE_URL}/sobre-nosotros`,
    },
  },
  openGraph: {
    title: 'Sobre PDFBlack — Ingeniería, Metodología y Transparencia | PDFBlack',
    description:
      'Autoría, arquitectura verificable WebAssembly, transparencia de procesamiento y metodología de calidad documental de PDFBlack.',
    url: `${SITE_URL}/sobre-nosotros`,
    siteName: 'PDFBlack',
    locale: 'es_ES',
    type: 'website',
  },
};

export default function SobreNosotrosLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
