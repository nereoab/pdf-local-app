'use client';

import LongTailEditorialBase from '@/components/LongTailEditorialBase';
import { LongTailSolution } from '@/lib/long-tail-registry';

export default function LongTailEditorialSectionEn({ solution }: { solution: LongTailSolution }) {
  return <LongTailEditorialBase locale="en" solution={solution} />;
}
