import type { Metadata } from 'next';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://pdf-black.com';

export const metadata: Metadata = {
  title: 'Trust Center & Live WASM SHA-384 Verification',
  description:
    'Audit live SHA-384 cryptographic integrity of PDFBlack local WebAssembly binaries and test network-isolated in-browser PDF processing.',
  alternates: {
    canonical: `${SITE_URL}/en/trust`,
    languages: {
      es: `${SITE_URL}/trust`,
      en: `${SITE_URL}/en/trust`,
      'x-default': `${SITE_URL}/trust`,
    },
  },
  openGraph: {
    title: 'Trust Center & Live WASM Verification | PDFBlack',
    description:
      'Verify real SHA-384 digests of PDFBlack WebAssembly modules live in your browser.',
    url: `${SITE_URL}/en/trust`,
    siteName: 'PDFBlack',
    locale: 'en_US',
    type: 'website',
  },
};

export default function EnglishTrustLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
