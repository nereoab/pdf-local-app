import type { Metadata } from 'next';
import DashboardClient from '@/components/DashboardClient';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://pdf-black.com';

export const metadata: Metadata = {
  title: 'Free Online PDF Tools & Local-First PDF Converter | PDFBlack',
  description:
    'Edit, merge, split, compress, sign, redact, OCR, and convert PDF documents free online without registration. Local-first browser RAM architecture.',
  alternates: {
    canonical: `${SITE_URL}/en`,
    languages: {
      es: SITE_URL,
      en: `${SITE_URL}/en`,
      'x-default': `${SITE_URL}/en`,
    },
  },
  openGraph: {
    title: 'PDFBlack — Free Online PDF Tools | Edit, Convert, Compress & Merge',
    description:
      'All-in-one private browser PDF suite. Merge, split, edit, OCR, compress, and convert PDF files with no registration or paywalls.',
    url: `${SITE_URL}/en`,
    siteName: 'PDFBlack',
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
};

export default function EnglishHomePage() {
  return <DashboardClient />;
}
