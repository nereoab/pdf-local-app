export interface SpecificationItem {
  feature: string;
  value: string;
  note: string;
}

export interface HowToStep {
  step: number;
  title: string;
  desc: string;
}

export interface BenefitItem {
  title: string;
  desc: string;
}

export interface FaqItem {
  q: string;
  a: string;
}

export interface TechnicalConstraintItem {
  label: string;
  detail: string;
}

export interface PitfallItem {
  problem: string;
  fix: string;
}

export interface TechnicalBreakdown {
  heading: string;
  summary: string;
  points: TechnicalConstraintItem[];
}

export interface TroubleshootingGuide {
  heading: string;
  items: PitfallItem[];
}

export interface LongTailSolution {
  slug: string;
  category: 'optimizar' | 'editar' | 'convertir' | 'organizar';
  toolKey: string;
  badge: string;
  h1: string;
  subtitle: string;
  metaTitle: string;
  metaDescription: string;
  keywords: string[];
  parentPath: string;
  parentName: string;
  specifications: SpecificationItem[];
  steps: HowToStep[];
  benefits: BenefitItem[];
  faqs: FaqItem[];
  relatedSolutions: string[];
  /** Truthful architecture & execution summary for this exact tool/workflow */
  executionNote?: string;
  /** Niche engineering specs, format limits, or regulatory constraints unique to this scenario */
  technicalBreakdown?: TechnicalBreakdown;
  /** Scenario-specific edge cases and fixes */
  troubleshooting?: TroubleshootingGuide;
  esEquivalentSlug?: string;
  enEquivalentSlug?: string;
}
