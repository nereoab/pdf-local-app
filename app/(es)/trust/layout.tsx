import type { Metadata } from 'next';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://pdf-black.com';

export const metadata: Metadata = {
  title: 'Centro de Confianza y Verificación WASM',
  description:
    'Audita en vivo la integridad criptográfica SHA-384 de los binarios WebAssembly locales y el modo de aislamiento Zero-Knowledge de PDFBlack.',
  alternates: {
    canonical: `${SITE_URL}/trust`,
    languages: {
      es: `${SITE_URL}/trust`,
      en: `${SITE_URL}/en/trust`,
      'x-default': `${SITE_URL}/trust`,
    },
  },
  openGraph: {
    title: 'Centro de Confianza y Verificación WASM | PDFBlack',
    description:
      'Verifica en tiempo real los hashes SHA-384 de nuestros binarios WebAssembly y prueba el modo sin red.',
    url: `${SITE_URL}/trust`,
    siteName: 'PDFBlack',
    locale: 'es_ES',
    type: 'website',
  },
};

export default function TrustLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
