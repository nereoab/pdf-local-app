import type { Metadata } from 'next';
import Link from 'next/link';
import '@/app/globals.css';

export const metadata: Metadata = {
  title: '404 — Página no encontrada | PDFBlack',
  description: 'La ruta solicitada no existe o fue consolidada.',
  robots: {
    index: false,
    follow: true,
  },
};

export default function GlobalNotFound() {
  return (
    <html lang="es" className="dark">
      <body className="bg-[#09090b] text-white min-h-screen flex items-center justify-center p-6 font-sans antialiased">
        <div className="max-w-lg w-full bg-[#121215] border border-white/10 rounded-2xl p-8 sm:p-12 text-center shadow-2xl space-y-6">
          <div className="inline-flex items-center justify-center px-3 py-1 rounded-full bg-zinc-900 border border-white/10 text-xs font-mono text-zinc-400">
            HTTP 404
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-white">Página no encontrada</h1>
          <p className="text-sm text-zinc-400 leading-relaxed">
            La dirección ingresada no existe o ha sido consolidada en una ruta canónica.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <Link
              href="/"
              className="w-full sm:w-auto inline-flex items-center justify-center bg-white text-black hover:bg-zinc-200 px-6 py-2.5 rounded-full font-semibold text-xs transition-colors"
            >
              Ir al inicio (ES)
            </Link>
            <Link
              href="/en"
              className="w-full sm:w-auto inline-flex items-center justify-center bg-zinc-900 hover:bg-zinc-800 text-white border border-white/10 px-6 py-2.5 rounded-full font-medium text-xs transition-colors"
            >
              Go to Home (EN)
            </Link>
          </div>
        </div>
      </body>
    </html>
  );
}
