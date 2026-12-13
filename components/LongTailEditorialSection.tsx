'use client';

import LongTailEditorialBase from '@/components/LongTailEditorialBase';
import { LongTailSolution } from '@/lib/long-tail-registry';

export default function LongTailEditorialSection({ solution }: { solution: LongTailSolution }) {
  return <LongTailEditorialBase locale="es" solution={solution} />;
}
