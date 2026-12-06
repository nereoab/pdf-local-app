import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const SUPPORTED_LOCALES = ['es', 'en'] as const;
type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

/**
 * Detecta el idioma preferido a partir de la cabecera Accept-Language del navegador.
 * Interpreta ponderaciones de calidad (q=0.9) ordenando por prioridad real del usuario.
 */
function parseAcceptLanguage(acceptLanguageHeader: string | null): SupportedLocale {
  if (!acceptLanguageHeader) return 'en';

  try {
    const languages = acceptLanguageHeader
      .split(',')
      .map((item) => {
        const [lang, qVal] = item.trim().split(';q=');
        return {
          lang: lang.trim().toLowerCase(),
          q: qVal ? parseFloat(qVal) : 1.0,
        };
      })
      .sort((a, b) => b.q - a.q);

    for (const { lang } of languages) {
      if (lang.startsWith('es')) return 'es';
      if (lang.startsWith('en')) return 'en';
    }
  } catch {
    // Si la cabecera está malformada, fallback seguro a inglés
  }

  return 'en';
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Interceptar exclusivamente la raíz '/' (www.pdf-black.com o pdf-black.com)
  if (pathname === '/') {
    const cookieLang = request.cookies.get('pdfblack-lang')?.value;
    const hasValidCookie =
      cookieLang !== undefined && (SUPPORTED_LOCALES as readonly string[]).includes(cookieLang);

    const targetLang: SupportedLocale = hasValidCookie
      ? (cookieLang as SupportedLocale)
      : parseAcceptLanguage(request.headers.get('accept-language'));

    // Usar 307 (redirección temporal dependiente de idioma/cookie) sin trato distinto a bots
    const response = NextResponse.redirect(new URL(`/${targetLang}`, request.url), 307);
    response.headers.set('Vary', 'Accept-Language, Cookie');
    response.headers.set('Cache-Control', 'private, no-store');
    return response;
  }

  return NextResponse.next();
}

export const config = {
  // Aplicar únicamente a la raíz '/' para 0ms de sobrecarga en herramientas
  matcher: ['/'],
};
