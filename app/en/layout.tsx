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
    default: 'Free Online PDF Tools and Converter',
    template: `%s | ${SITE_NAME}`,
  },
  description:
    'Free, private, local-first in-browser PDF tools. Edit text, compress, merge, split, sign, run OCR, and convert PDF documents without sign-up.',
  keywords: [
    'free pdf tools',
    'online pdf editor',
    'merge pdf free',
    'compress pdf online',
    'convert pdf to word',
    'split pdf',
    'sign pdf free',
    'ocr pdf',
    'private pdf tools',
    'browser webassembly pdf',
  ],
  authors: [{ name: 'Nereo A.B.', url: `${SITE_URL}/en/about` }],
  generator: 'Next.js',
  applicationName: SITE_NAME,
  creator: SITE_NAME,
  publisher: SITE_NAME,
  openGraph: {
    title: 'PDFBlack — Free Online PDF Tools | Edit, Convert, Compress & Merge',
    description:
      'Private local-first browser PDF suite. Compress, merge, split, edit, OCR, and convert PDF files with no registration or paywalls.',
    url: `${SITE_URL}/en`,
    siteName: SITE_NAME,
    locale: 'en_US',
    type: 'website',
    images: [
      {
        url: `${SITE_URL}/og-image.png`,
        width: 1200,
        height: 630,
        alt: 'PDFBlack Free Online PDF Tools',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'PDFBlack — Free Online PDF Tools',
    description:
      'Edit, convert, compress, and organize PDF documents privately in your browser with zero paywalls.',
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
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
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

export default function EnglishRootLayout({ children }: { children: React.ReactNode }) {
  return <RootDocumentShell locale="en">{children}</RootDocumentShell>;
}
