import type { ReactNode } from 'react';
import Script from 'next/script';
import '@/app/globals.css';
import { LanguageProvider } from '@/context/LanguageContext';
import { ThemeProvider } from '@/context/ThemeContext';
import { FirebaseAuthProvider } from '@/context/FirebaseAuthContext';
import SharedLayout from '@/components/SharedLayout';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://pdf-black.com';
const GA_MEASUREMENT_ID = process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID || 'G-L18LM8EQYJ';
const CLARITY_PROJECT_ID = process.env.NEXT_PUBLIC_CLARITY_PROJECT_ID;

const globalJsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      '@id': `${SITE_URL}/#organization`,
      name: 'PDFBlack',
      url: SITE_URL,
      logo: {
        '@type': 'ImageObject',
        url: `${SITE_URL}/icon-192.png`,
      },
      description:
        'Local-first PDF engineering suite processing documents in browser RAM using WebAssembly and Web Workers, with optional encrypted server engines for complex document conversions.',
      email: 'contacto@pdf-black.com',
      founder: {
        '@type': 'Person',
        name: 'Nereo A.B.',
        url: 'https://github.com/nereoab',
      },
      publishingPrinciples: `${SITE_URL}/sobre-nosotros`,
      contactPoint: {
        '@type': 'ContactPoint',
        contactType: 'technical support',
        email: 'contacto@pdf-black.com',
        availableLanguage: ['Spanish', 'English'],
      },
      sameAs: [
        'https://github.com/nereoab/pdf-local-app',
        'https://dev.to/nereoab27/how-i-built-a-100-client-side-pdf-suite-with-webassembly-and-web-workers-zero-cloud-storage-5ek7',
        'https://www.producthunt.com/@nereo2710',
        'https://hashnode.com/@pdfblack',
        'https://devpost.com/software/pdfblack-free-client-side-pdf-tools-suite',
      ],
    },
    {
      '@type': 'WebSite',
      '@id': `${SITE_URL}/#website`,
      url: SITE_URL,
      name: 'PDFBlack',
      publisher: { '@id': `${SITE_URL}/#organization` },
      inLanguage: ['es', 'en'],
    },
  ],
};

const CSP_CONTENT =
  "default-src 'self'; " +
  "script-src 'self' 'unsafe-eval' 'unsafe-inline' blob: data: https://cdnjs.cloudflare.com https://cdn.syncfusion.com https://cdn.jsdelivr.net https://unpkg.com https://www.googletagmanager.com https://www.google-analytics.com https://www.clarity.ms https://scripts.clarity.ms https://accounts.google.com https://apis.google.com https://*.gstatic.com; " +
  "script-src-elem 'self' 'unsafe-eval' 'unsafe-inline' blob: data: https://cdnjs.cloudflare.com https://cdn.syncfusion.com https://cdn.jsdelivr.net https://unpkg.com https://www.googletagmanager.com https://www.google-analytics.com https://www.clarity.ms https://scripts.clarity.ms https://accounts.google.com https://apis.google.com https://*.gstatic.com; " +
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.syncfusion.com https://accounts.google.com; " +
  "font-src 'self' data: https://fonts.gstatic.com; " +
  "img-src 'self' data: blob: https: https://www.google-analytics.com https://*.google-analytics.com https://*.googletagmanager.com https://*.clarity.ms; " +
  "connect-src 'self' blob: data: https://cdnjs.cloudflare.com https://cdn.syncfusion.com https://cdn.jsdelivr.net https://raw.githubusercontent.com https://unpkg.com https://huggingface.co https://*.huggingface.co https://*.hf.co https://www.google-analytics.com https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com https://stats.g.doubleclick.net https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firestore.googleapis.com https://firebasestorage.googleapis.com https://*.clarity.ms https://*.bing.com https://www.googleapis.com https://accounts.google.com https://oauth2.googleapis.com; " +
  "frame-src 'self' blob: https://firebasestorage.googleapis.com https://accounts.google.com https://apis.google.com; " +
  "worker-src 'self' blob: data: https://cdnjs.cloudflare.com https://cdn.jsdelivr.net https://unpkg.com; " +
  "media-src 'self'; " +
  "object-src 'none'; " +
  "base-uri 'self'; " +
  "form-action 'self' https://accounts.google.com";

/**
 * Shared HTML document shell used by locale-specific root layouts so static HTML always
 * emits the accurate `lang` attribute without opting routes into dynamic SSR headers.
 */
export default function RootDocumentShell({
  locale,
  children,
}: {
  locale: 'es' | 'en';
  children: ReactNode;
}) {
  const skipLabel = locale === 'es' ? 'Saltar al contenido principal' : 'Skip to main content';

  return (
    <html
      lang={locale}
      className="dark"
      style={{ colorScheme: 'dark light' }}
      suppressHydrationWarning
    >
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" crossOrigin="anonymous" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="preconnect" href="https://cdnjs.cloudflare.com" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://cdnjs.cloudflare.com" />
        <link rel="dns-prefetch" href="https://cdn.syncfusion.com" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(globalJsonLd).replace(/</g, '\\u003c'),
          }}
        />
        <meta httpEquiv="Content-Security-Policy" content={CSP_CONTENT} />
        {process.env.NODE_ENV === 'production' && GA_MEASUREMENT_ID && (
          <>
            <Script
              strategy="afterInteractive"
              src={`https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`}
            />
            <Script
              id="google-analytics-init"
              strategy="afterInteractive"
              dangerouslySetInnerHTML={{
                __html: `
                  window.dataLayer = window.dataLayer || [];
                  function gtag(){dataLayer.push(arguments);}
                  gtag('js', new Date());
                  gtag('config', '${GA_MEASUREMENT_ID}', {
                    page_path: window.location.pathname,
                  });
                `,
              }}
            />
          </>
        )}
        {process.env.NODE_ENV === 'production' && CLARITY_PROJECT_ID && (
          <Script
            id="microsoft-clarity-init"
            strategy="afterInteractive"
            dangerouslySetInnerHTML={{
              __html: `
                (function(c,l,a,r,i,t,y){
                    c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
                    t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
                    y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
                })(window, document, "clarity", "script", "${CLARITY_PROJECT_ID}");
              `,
            }}
          />
        )}
      </head>
      <body
        className="bg-[var(--background)] text-[var(--foreground)] antialiased min-h-screen"
        suppressHydrationWarning
      >
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[200] focus:px-4 focus:py-2 focus:bg-white focus:text-black focus:rounded-lg focus:font-bold focus:text-sm focus:shadow-2xl focus:outline-none"
        >
          {skipLabel}
        </a>

        <ThemeProvider>
          <LanguageProvider>
            <FirebaseAuthProvider>
              <SharedLayout>{children}</SharedLayout>
            </FirebaseAuthProvider>
          </LanguageProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
