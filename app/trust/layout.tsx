import type { Metadata } from 'next';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://pdf-black.com';

export const metadata: Metadata = {
  title: 'Centro de Confianza y Verificación WASM',
  description:
    'Audita en vivo la integridad criptográfica SHA-384 de los binarios WebAssembly locales y el modo Zero-Knowledge de PDFBlack.',
  alternates: {
    canonical: `${SITE_URL}/trust`,
  },
};

export default function TrustLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
