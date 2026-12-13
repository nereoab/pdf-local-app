'use client';

import ComprimirPdfPage from '@/app/(es)/optimizar/comprimir/page';
import RepararPdfPage from '@/app/(es)/optimizar/reparar/page';
import ProtegerPdfPage from '@/app/(es)/optimizar/proteger/page';
import DesbloquearPdfPage from '@/app/(es)/optimizar/desbloquear/page';
import CensurarPdfPage from '@/app/(es)/optimizar/censurar/page';
import CompararPdfPage from '@/app/(es)/optimizar/comparar/page';

export default function OptimizarToolClient({ toolKey }: { toolKey: string }) {
  switch (toolKey) {
    case 'comprimir':
      return <ComprimirPdfPage />;
    case 'reparar':
      return <RepararPdfPage />;
    case 'proteger':
      return <ProtegerPdfPage />;
    case 'desbloquear':
      return <DesbloquearPdfPage />;
    case 'censurar':
      return <CensurarPdfPage />;
    case 'comparar':
      return <CompararPdfPage />;
    default:
      return <ComprimirPdfPage />;
  }
}
