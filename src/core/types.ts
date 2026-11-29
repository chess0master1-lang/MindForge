import type { RNG } from './rng';

export type CategoryId =
  | 'fluid' | 'deductive' | 'inductive' | 'wm' | 'math' | 'spatial' | 'speed'
  | 'exec' | 'verbal' | 'critical' | 'ltm' | 'strategy' | 'creativity';

/** Evidence classification used throughout the app. */
export type Evidence = 'strong' | 'moderate' | 'mixed' | 'specific';

export interface EvidenceInfo {
  /** evidence that practice improves the targeted skill itself */
  target: Evidence;
  /** evidence of broader transfer to untrained abilities */
  transfer: Evidence;
  note: string;
  refs?: string[]; // ids in the research registry
}

/** Rich content is trusted HTML produced by our own generators (never user input). */
export type Rich = string;

export interface Explanation {
  steps: string[];
  principle: string;
  /** optional explanation per wrong choice index */
  whyWrong?: Record<number, string>;
}

export interface BaseItem {
  /** stable signature used for duplicate detection */
  key: string;
  /** structural family / template id, used for mistake tracking */
  family: string;
  /** effective difficulty level of this instance */
  level: number;
  prompt: Rich;
  stimulus?: Rich;
  explain: Explanation;
  /** suggested time limit in seconds for timed modes */
  timeLimit?: number;
  /** estimated seconds to solve (for routine planning) */
  estSeconds?: number;
  /** optional data for post-answer exploration (e.g. 3D objects to rotate) */
  extra?: { cubes3d?: { label: string; cubes: [number, number, number][] }[] };
}

export interface ChoiceItem extends BaseItem {
  kind: 'choice';
  choices: Rich[];
  answer: number;
  /** render choices as a grid of figures */
  layout?: 'list' | 'grid' | 'row';
}
export interface MultiItem extends BaseItem {
  kind: 'multi';
  choices: Rich[];
  answers: number[];
  layout?: 'list' | 'grid';
}
export interface NumericItem extends BaseItem {
  kind: 'numeric';
  answer: number;
  /** absolute tolerance */
  tolerance?: number;
  /** accept fractions like 3/4 */
  allowFraction?: boolean;
  unit?: string;
}
export interface TextItem extends BaseItem {
  kind: 'text';
  accept: string[]; // normalized acceptable answers
  placeholder?: string;
}
export interface OrderItem extends BaseItem {
  kind: 'order';
  entries: Rich[];   // presented order (shuffled)
  answer: number[];  // correct order as indices into entries
}
/** Items with purpose-built interactive views. */
export interface CustomItem extends BaseItem {
  kind: 'custom';
  view: string;
  data: any;
}
/** Open-ended, self-assessed with a rubric (never mixed into objective scores). */
export interface OpenItem extends BaseItem {
  kind: 'open';
  rubric: string[];
  sample?: string[];
  minResponses?: number;
  seconds?: number;
}

export type Item = ChoiceItem | MultiItem | NumericItem | TextItem | OrderItem | CustomItem | OpenItem;

export interface ExerciseDef {
  id: string;
  name: string;
  category: CategoryId;
  description: string;
  primary: string;
  secondary: string[];
  evidence: EvidenceInfo;
  /** accuracy: scored on correctness (speed only secondary); speed: rate-based; open: self-rated */
  scoring: 'accuracy' | 'speed' | 'open';
  /** generate an item at a level (level >= 1, unbounded) */
  generate(rng: RNG, level: number): Item;
  /** small icon/preview glyph key */
  preview?: string;
  /** true when items are long (puzzles) */
  long?: boolean;
  tags?: string[];
}

/** Result reported by any exercise view. */
export interface ItemResult {
  /** 0..1 performance score */
  score: number;
  correct: boolean;
  rtMs: number;
  hint?: boolean;
  /** for custom views: extra measures */
  detail?: Record<string, number | string>;
  response?: unknown;
}
