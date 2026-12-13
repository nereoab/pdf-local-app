'use client';

import EditarTextoPage from '@/app/(es)/editar/texto/page';
import QuitarMarcaAguaPage from '@/app/(es)/editar/quitar-marca-agua/page';
import OcrPage from '@/app/(es)/editar/ocr/page';
import MarcaAguaPage from '@/app/(es)/editar/marca-agua/page';
import FoliarPage from '@/app/(es)/editar/foliar/page';
import FirmarPdfPage from '@/app/(es)/editar/firmar/page';

export default function EditarToolClient({ toolKey }: { toolKey: string }) {
  switch (toolKey) {
    case 'texto':
      return <EditarTextoPage />;
    case 'quitar-marca-agua':
      return <QuitarMarcaAguaPage />;
    case 'ocr':
      return <OcrPage />;
    case 'marca-agua':
      return <MarcaAguaPage />;
    case 'foliar':
      return <FoliarPage />;
    case 'firmar':
      return <FirmarPdfPage />;
    default:
      return <EditarTextoPage />;
  }
}
