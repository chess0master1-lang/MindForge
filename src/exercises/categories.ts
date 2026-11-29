import type { CategoryId } from '../core/types';

export interface CategoryInfo {
  id: CategoryId;
  name: string;
  short: string;
  blurb: string;
  /** hue for the category palette (OKLCH hue angle) */
  hue: number;
  /** objectively scored? (creativity is not) */
  scored: boolean;
}

/**
 * Category palette: hues are spaced around the colour wheel and rendered with
 * matched OKLCH lightness/chroma so no category visually dominates (see styles.css).
 */
export const CATEGORIES: CategoryInfo[] = [
  { id: 'fluid', name: 'Fluid Reasoning', short: 'Fluid', blurb: 'Abstract patterns, matrices, analogies and novel rules.', hue: 275, scored: true },
  { id: 'deductive', name: 'Deductive Reasoning', short: 'Deduction', blurb: 'Formal logic, syllogisms, puzzles with certain answers.', hue: 250, scored: true },
  { id: 'inductive', name: 'Inductive Reasoning', short: 'Induction', blurb: 'Inferring rules, hypotheses and explanations from evidence.', hue: 300, scored: true },
  { id: 'wm', name: 'Working Memory', short: 'Memory', blurb: 'Holding and manipulating information over seconds.', hue: 195, scored: true },
  { id: 'math', name: 'Quantitative Reasoning', short: 'Math', blurb: 'Mental calculation, number sense and mathematical problem solving.', hue: 155, scored: true },
  { id: 'spatial', name: 'Spatial Reasoning', short: 'Spatial', blurb: 'Rotating, folding and visualising objects in 2D and 3D.', hue: 225, scored: true },
  { id: 'speed', name: 'Processing Speed', short: 'Speed', blurb: 'Fast, accurate perception and comparison.', hue: 60, scored: true },
  { id: 'exec', name: 'Attention & Executive Control', short: 'Control', blurb: 'Inhibition, switching, sustained attention and planning.', hue: 25, scored: true },
  { id: 'verbal', name: 'Verbal & Knowledge', short: 'Verbal', blurb: 'Vocabulary, comprehension, analogies and knowledge building.', hue: 340, scored: true },
  { id: 'critical', name: 'Critical Thinking', short: 'Critical', blurb: 'Arguments, evidence, statistics, probability and bias.', hue: 10, scored: true },
  { id: 'ltm', name: 'Learning & Long-term Memory', short: 'Learning', blurb: 'Retrieval practice, spacing, mnemonics and associations.', hue: 175, scored: true },
  { id: 'strategy', name: 'Strategy & Problem Solving', short: 'Strategy', blurb: 'Planning, optimisation, games and classic logic puzzles.', hue: 95, scored: true },
  { id: 'creativity', name: 'Creativity & Flexibility', short: 'Creativity', blurb: 'Divergent and convergent thinking (self-assessed, unscored).', hue: 320, scored: false },
];
export const CAT: Record<CategoryId, CategoryInfo> = Object.fromEntries(CATEGORIES.map((c) => [c.id, c])) as any;
