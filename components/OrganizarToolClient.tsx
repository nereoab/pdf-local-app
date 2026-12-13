'use client';

import UnirPdfPage from '@/app/(es)/organizar/unir/page';
import DividirPdfPage from '@/app/(es)/organizar/dividir/page';
import EliminarPdfPage from '@/app/(es)/organizar/eliminar/page';
import ReordenarPdfPage from '@/app/(es)/organizar/reordenar/page';
import RotarPdfPage from '@/app/(es)/organizar/rotar/page';
import RecortarPdfPage from '@/app/(es)/organizar/recortar/page';

export default function OrganizarToolClient({ toolKey }: { toolKey: string }) {
  switch (toolKey) {
    case 'unir':
      return <UnirPdfPage />;
    case 'dividir':
      return <DividirPdfPage />;
    case 'eliminar':
      return <EliminarPdfPage />;
    case 'reordenar':
      return <ReordenarPdfPage />;
    case 'rotar':
      return <RotarPdfPage />;
    case 'recortar':
      return <RecortarPdfPage />;
    default:
      return <UnirPdfPage />;
  }
}
