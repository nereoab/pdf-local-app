import type { Metadata } from 'next';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://pdf-black.com';

export const metadata: Metadata = {
  title: 'About PDFBlack — Engineering, Methodology & Transparency',
  description:
    'Meet the engineering team behind PDFBlack, inspect how our client-side WebAssembly architecture compares to optional ephemeral engines, and review our QA methodology.',
  alternates: {
    canonical: `${SITE_URL}/en/about`,
    languages: {
      es: `${SITE_URL}/sobre-nosotros`,
      en: `${SITE_URL}/en/about`,
      'x-default': `${SITE_URL}/sobre-nosotros`,
    },
  },
  openGraph: {
    title: 'About PDFBlack — Engineering, Methodology & Transparency | PDFBlack',
    description:
      'Authorship, verifiable WebAssembly architecture, processing transparency, and PDF quality engineering methodology.',
    url: `${SITE_URL}/en/about`,
    siteName: 'PDFBlack',
    locale: 'en_US',
    type: 'website',
  },
};

export default function EnglishAboutLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
