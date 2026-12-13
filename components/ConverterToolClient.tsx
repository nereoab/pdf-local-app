'use client';

import dynamic from 'next/dynamic';
import ConverterSeoSection from '@/components/ConverterSeoSection';
import { ToolLoadingFallback, useIsSolutionRoute } from '@/components/ToolSeoHelpers';
import { CONVERTER_SEO_DATA } from '@/lib/converter-seo-data';

const WordPdfConverter = dynamic(() => import('@/components/WordPdfConverter'), {
  ssr: false,
  loading: () => (
    <ToolLoadingFallback
      codeEs="001 / CONVERSIÓN DE DOCUMENTOS MICROSOFT WORD Y PDF"
      codeEn="001 / MICROSOFT WORD & PDF DOCUMENT CONVERSION"
      titleEs="CONVERTIR PDF A WORD / WORD A PDF"
      titleEn="CONVERT PDF TO WORD / WORD TO PDF"
      loadingEs="Cargando conversor Word ↔ PDF..."
      loadingEn="Loading Word ↔ PDF Converter..."
    />
  ),
});

const ExcelPdfConverter = dynamic(() => import('@/components/ExcelPdfConverter'), {
  ssr: false,
  loading: () => (
    <ToolLoadingFallback
      codeEs="002 / CONVERSIÓN DE HOJAS DE CÁLCULO EXCEL Y PDF"
      codeEn="002 / MICROSOFT EXCEL & PDF SPREADSHEET CONVERSION"
      titleEs="CONVERTIR PDF A EXCEL / EXCEL A PDF"
      titleEn="CONVERT PDF TO EXCEL / EXCEL TO PDF"
      loadingEs="Cargando conversor Excel ↔ PDF..."
      loadingEn="Loading Excel ↔ PDF Converter..."
    />
  ),
});

const PowerPointPdfConverter = dynamic(() => import('@/components/PowerPointPdfConverter'), {
  ssr: false,
  loading: () => (
    <ToolLoadingFallback
      codeEs="003 / CONVERSIÓN DE PRESENTACIONES POWERPOINT Y PDF"
      codeEn="003 / POWERPOINT & PDF PRESENTATION CONVERSION"
      titleEs="CONVERTIR PDF A POWERPOINT / POWERPOINT A PDF"
      titleEn="CONVERT PDF TO POWERPOINT / POWERPOINT TO PDF"
      loadingEs="Cargando conversor PowerPoint ↔ PDF..."
      loadingEn="Loading PowerPoint ↔ PDF Converter..."
    />
  ),
});

const JpgPdfConverter = dynamic(() => import('@/components/JpgPdfConverter'), {
  ssr: false,
  loading: () => (
    <ToolLoadingFallback
      codeEs="007 / CONVERSIÓN DE IMÁGENES JPG Y PDF"
      codeEn="007 / JPG & PDF IMAGE CONVERSION"
      titleEs="CONVERTIR PDF A JPG / JPG A PDF"
      titleEn="CONVERT PDF TO JPG / JPG TO PDF"
      loadingEs="Cargando conversor JPG ↔ PDF..."
      loadingEn="Loading JPG ↔ PDF Converter..."
    />
  ),
});

const HtmlPdfConverter = dynamic(() => import('@/components/HtmlPdfConverter'), {
  ssr: false,
  loading: () => (
    <ToolLoadingFallback
      codeEs="005 / CONVERSIÓN WEB HTML Y PDF"
      codeEn="005 / HTML & PDF WEB CONVERSION"
      titleEs="CONVERTIR HTML A PDF / PDF A HTML"
      titleEn="CONVERT HTML TO PDF / PDF TO HTML"
      loadingEs="Cargando conversor HTML ↔ PDF..."
      loadingEn="Loading HTML ↔ PDF Converter..."
    />
  ),
});

const TextPdfConverter = dynamic(() => import('@/components/TextPdfConverter'), {
  ssr: false,
  loading: () => (
    <ToolLoadingFallback
      codeEs="004 / EXTRACCIÓN Y CONVERSIÓN DE TEXTO PLANO"
      codeEn="004 / PLAIN TEXT EXTRACTION & CONVERSION"
      titleEs="CONVERTIR PDF A TEXTO / TEXTO A PDF"
      titleEn="CONVERT PDF TO TEXT / TEXT TO PDF"
      loadingEs="Cargando conversor Texto ↔ PDF..."
      loadingEn="Loading Text ↔ PDF Converter..."
    />
  ),
});

const PdfBlackWhiteConverter = dynamic(() => import('@/components/PdfBlackWhiteConverter'), {
  ssr: false,
  loading: () => (
    <ToolLoadingFallback
      codeEs="006 / CONVERSIÓN A BLANCO Y NEGRO Y ESCALA DE GRISES"
      codeEn="006 / BLACK & WHITE DOCUMENT CONVERSION"
      titleEs="CONVERTIR PDF A BLANCO Y NEGRO / ESCALA DE GRISES"
      titleEn="CONVERT PDF TO BLACK & WHITE / GRAYSCALE"
      loadingEs="Cargando conversor a Blanco y Negro..."
      loadingEn="Loading Black & White PDF Converter..."
    />
  ),
});

export default function ConverterToolClient({ toolKey }: { toolKey: string }) {
  const isSolution = useIsSolutionRoute();
  const seoData = CONVERTER_SEO_DATA[toolKey];

  const renderConverter = () => {
    switch (toolKey) {
      case 'pdf-word':
        return <WordPdfConverter defaultMode="pdf-to-word" />;
      case 'word-pdf':
        return <WordPdfConverter defaultMode="word-to-pdf" />;
      case 'pdf-excel':
        return <ExcelPdfConverter defaultMode="pdf-to-excel" />;
      case 'excel-pdf':
        return <ExcelPdfConverter defaultMode="excel-to-pdf" />;
      case 'pdf-powerpoint':
        return <PowerPointPdfConverter defaultMode="pdf-to-powerpoint" />;
      case 'powerpoint-pdf':
        return <PowerPointPdfConverter defaultMode="powerpoint-to-pdf" />;
      case 'pdf-jpg':
        return <JpgPdfConverter defaultMode="pdf-to-jpg" />;
      case 'jpg-pdf':
        return <JpgPdfConverter defaultMode="jpg-to-pdf" />;
      case 'pdf-html':
        return <HtmlPdfConverter defaultMode="pdf-to-html" />;
      case 'html-pdf':
        return <HtmlPdfConverter defaultMode="html-to-pdf" />;
      case 'pdf-texto':
        return <TextPdfConverter defaultMode="pdf-to-text" />;
      case 'texto-pdf':
        return <TextPdfConverter defaultMode="text-to-pdf" />;
      case 'pdf-blanco-negro':
        return <PdfBlackWhiteConverter />;
      default:
        return <WordPdfConverter defaultMode="pdf-to-word" />;
    }
  };

  return (
    <main className="w-full px-4 sm:px-6 lg:px-8 py-8 flex flex-col items-center justify-start min-h-[calc(100vh-100px)] bg-[#09090b]">
      <div className="w-full max-w-7xl flex flex-col items-center">
        {renderConverter()}
        {!isSolution && seoData && <ConverterSeoSection {...seoData} />}
      </div>
    </main>
  );
}
