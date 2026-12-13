import type { Metadata } from 'next';
import DashboardClient from '@/components/DashboardClient';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://pdf-black.com';

export const metadata: Metadata = {
  title: 'Herramientas PDF Gratuitas, Privadas y Locales | PDFBlack',
  description:
    'Edita, une, divide, comprime, firma, aplica OCR y convierte archivos PDF gratis y sin registro directamente en tu navegador con arquitectura local-first.',
  alternates: {
    canonical: SITE_URL,
    languages: {
      es: SITE_URL,
      en: `${SITE_URL}/en`,
      'x-default': `${SITE_URL}/en`,
    },
  },
  openGraph: {
    title: 'PDFBlack ♠️ | Herramientas PDF Gratuitas, Privadas y Locales',
    description:
      'Suite PDF gratuita y sin registro: edita, une, divide, folia, censura, aplica OCR y convierte PDFs directamente en tu navegador.',
    url: SITE_URL,
    siteName: 'PDFBlack',
    locale: 'es_ES',
    type: 'website',
    images: [
      {
        url: `${SITE_URL}/og-image.png`,
        width: 1200,
        height: 630,
        alt: 'PDFBlack — Herramientas PDF Gratuitas, Privadas y Locales',
      },
    ],
  },
};

export default function SpanishHomePage() {
  return <DashboardClient />;
}
