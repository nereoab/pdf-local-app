import type { Metadata, Viewport } from 'next';
import RootDocumentShell from '@/components/RootDocumentShell';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://pdf-black.com';
const SITE_NAME = 'PDFBlack';

export const viewport: Viewport = {
  themeColor: '#09090b',
  colorScheme: 'dark light',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${SITE_NAME} ♠️ | Herramientas PDF Gratuitas, Privadas y Locales`,
    template: `%s | ${SITE_NAME}`,
  },
  description:
    'Edita, organiza, convierte y optimiza archivos PDF gratis y sin registro. Procesamiento local en tu navegador por defecto con WebAssembly y máxima privacidad.',
  keywords: [
    'PDF',
    'editar PDF',
    'comprimir PDF',
    'unir PDF',
    'convertir PDF',
    'firma digital',
    'OCR',
    'PDF gratis',
    'privacidad PDF',
    'procesamiento local',
    'WebAssembly PDF',
  ],
  authors: [{ name: 'Nereo A.B.', url: `${SITE_URL}/sobre-nosotros` }],
  generator: 'Next.js',
  applicationName: SITE_NAME,
  creator: SITE_NAME,
  publisher: SITE_NAME,
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
      'max-snippet': -1,
      'max-video-preview': -1,
    },
  },
  openGraph: {
    title: `${SITE_NAME} ♠️ | Herramientas PDF Gratuitas, Privadas y Locales`,
    description:
      'Edita, organiza, convierte y optimiza PDFs gratis directamente en tu navegador con arquitectura local-first en memoria RAM.',
    url: SITE_URL,
    siteName: SITE_NAME,
    locale: 'es_ES',
    type: 'website',
    images: [
      {
        url: `${SITE_URL}/og-image.png`,
        width: 1200,
        height: 630,
        alt: `${SITE_NAME} — Herramientas PDF Gratuitas, Privadas y Locales`,
        type: 'image/png',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: `${SITE_NAME} ♠️ | Herramientas PDF Gratuitas y Privadas`,
    description:
      'Edita, organiza, convierte y optimiza PDFs gratis en tu navegador con privacidad local-first y sin registro.',
    creator: '@pdfblack',
    images: [`${SITE_URL}/og-image.png`],
  },
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/icon.png', type: 'image/png', sizes: '48x48' },
      { url: '/icon-192.png', type: 'image/png', sizes: '192x192' },
      { url: '/icon-512.png', type: 'image/png', sizes: '512x512' },
    ],
    shortcut: '/favicon.ico',
    apple: '/apple-touch-icon.png',
  },
  verification: {
    google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || undefined,
    other: {
      ...(process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION
        ? { 'msvalidate.01': process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION }
        : {}),
    },
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: SITE_NAME,
  },
  formatDetection: {
    telephone: false,
    email: false,
    address: false,
  },
};

export default function SpanishRootLayout({ children }: { children: React.ReactNode }) {
  return <RootDocumentShell locale="es">{children}</RootDocumentShell>;
}
