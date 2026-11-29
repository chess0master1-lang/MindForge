import type { CategoryId, EvidenceInfo, ExerciseDef, Item } from '../core/types';
import type { RNG } from '../core/rng';
import { genMatrix } from './gens/matrix';
import * as F from './gens/fluid';
import * as D from './gens/deductive';
import * as I from './gens/inductive';
import * as W from './gens/wm';
import * as M from './gens/math';
import * as S from './gens/spatial';
import * as P from './gens/speed';
import * as V from './gens/verbal';
import * as C from './gens/critical';
import * as L from './gens/ltm';
import * as Z from './gens/puzzles';
import * as T from './gens/strategy';
import * as K from './gens/creativity';

/* Evidence presets — see the Research tab for full references. "target" = improvement on the practised skill; "transfer" = benefits beyond it. */
const EV: Record<string, EvidenceInfo> = {
  matrix: { target: 'moderate', transfer: 'mixed', note: 'Practice improves performance on matrix-type problems, partly through familiarity with their rules. There is no good evidence that it raises general intelligence.', refs: ['stephenson2013', 'sala2019', 'simons2016'] },
  induct: { target: 'strong', transfer: 'moderate', note: 'Explicit training in inductive-reasoning strategies shows moderate transfer to intelligence tests and school learning in children and adolescents; adult evidence is thinner.', refs: ['klauer2008', 'mackey2011'] },
  relframe: { target: 'moderate', transfer: 'mixed', note: 'Relational-frame training has produced IQ-score gains in small studies; promising but preliminary and not yet independently replicated at scale.', refs: ['cassidy2016'] },
  analog: { target: 'moderate', transfer: 'mixed', note: 'Analogical and abstract-rule practice improves performance on similar items; broader effects are uncertain.', refs: ['klauer2008', 'sala2019b'] },
  logic: { target: 'strong', transfer: 'mixed', note: 'Instruction and feedback in formal logic improve logical reasoning; transfer to everyday arguments is more modest and benefits from attention to structure.', refs: ['halpern1998', 'abrami2015'] },
  puzzle: { target: 'moderate', transfer: 'specific', note: 'Puzzle skill grows with practice; transfer to general cognition has not been demonstrated.', refs: ['sala2019b', 'simons2016'] },
  wm: { target: 'strong', transfer: 'specific', note: 'Training reliably improves this task and closely related memory tasks. Meta-analyses find little or no transfer to intelligence or academic skills.', refs: ['melby2016', 'melby2013', 'schwaighofer2015'] },
  nback: { target: 'strong', transfer: 'mixed', note: 'N-back training robustly improves n-back performance. Claims of fluid-intelligence gains are contested; better-controlled studies and meta-analyses find small to negligible far transfer.', refs: ['soveri2017', 'au2015', 'redick2013', 'melby2016', 'jaeggi2008'] },
  math: { target: 'strong', transfer: 'moderate', note: 'Spaced, interleaved retrieval practice builds mathematical fluency and understanding — cumulative, education-like learning.', refs: ['rohrer2007', 'dunlosky2013', 'ritchie2018'] },
  mathfast: { target: 'strong', transfer: 'specific', note: 'Fluency drills speed up calculation, which frees attention for harder problems; they do not improve reasoning by themselves.', refs: ['dunlosky2013', 'simons2016'] },
  spatial: { target: 'strong', transfer: 'moderate', note: 'Spatial skills are malleable: training gains are durable and transfer to untrained spatial tasks. Spatial ability predicts STEM achievement.', refs: ['uttal2013', 'wai2009', 'shepard1971'] },
  speed: { target: 'strong', transfer: 'mixed', note: 'Speed training improves trained speed tasks; transfer to everyday function is limited and debated.', refs: ['ball2002', 'lampit2014', 'simons2016'] },
  ef: { target: 'moderate', transfer: 'specific', note: 'Executive-function tasks improve with practice; meta-analyses find near transfer but no reliable far transfer.', refs: ['kassai2019', 'karbach2014', 'diamond2011', 'miyake2000'] },
  plan: { target: 'moderate', transfer: 'specific', note: 'Planning puzzles improve with practice; transfer beyond similar puzzles is unproven.', refs: ['diamond2011', 'sala2019b'] },
  vocab: { target: 'strong', transfer: 'moderate', note: 'Retrieval and spacing reliably grow vocabulary — itself a core part of crystallised intelligence, so these gains are real and cumulative.', refs: ['dunlosky2013', 'cepeda2006', 'nisbett2012'] },
  reading: { target: 'moderate', transfer: 'moderate', note: 'Reading with questions and feedback builds comprehension strategies and knowledge; education-like activities are the best-established route to broad gains.', refs: ['ritchie2018', 'dunlosky2013'] },
  knowledge: { target: 'strong', transfer: 'moderate', note: 'Retrieval practice is among the best-supported learning techniques, and benefits extend to new questions about the same material.', refs: ['roediger2006', 'adesope2017', 'pan2018'] },
  critical: { target: 'moderate', transfer: 'mixed', note: 'Explicit critical-thinking instruction produces reliable moderate gains; transfer is best when structures are made explicit.', refs: ['abrami2015', 'halpern1998'] },
  bayes: { target: 'strong', transfer: 'moderate', note: 'Training with natural frequencies produces large, lasting gains in Bayesian reasoning.', refs: ['sedlmeier2001'] },
  bias: { target: 'moderate', transfer: 'mixed', note: 'Debiasing training with feedback has reduced biases for months in controlled studies.', refs: ['morewedge2015', 'frederick2005'] },
  retrieval: { target: 'strong', transfer: 'moderate', note: 'Spaced retrieval practice strongly improves long-term retention.', refs: ['roediger2006', 'rowland2014', 'latimier2021', 'cepeda2006'] },
  loci: { target: 'strong', transfer: 'specific', note: 'Mnemonic techniques produce large gains for the kinds of material they are designed for; they are tools, not general capacity boosters.', refs: ['twomey2021'] },
  selfexp: { target: 'moderate', transfer: 'moderate', note: 'Self-explanation reliably improves understanding of studied material.', refs: ['bisra2018', 'chi1994'] },
  creat: { target: 'moderate', transfer: 'mixed', note: 'Creativity training improves divergent-thinking measures; real-world creative impact is harder to establish. Self-assessed and excluded from scores.', refs: ['scott2004'] },
  strategy: { target: 'moderate', transfer: 'mixed', note: 'Decision and optimisation methods are directly useful skills; generalisation depends on recognising the same structure in new problems.', refs: ['halpern1998', 'barnett2002'] },
};

type Gen = (rng: RNG, level: number) => Item;
interface Opts { desc: string; primary: string; secondary?: string[]; ev: string; scoring?: ExerciseDef['scoring']; preview?: string; long?: boolean; tags?: string[] }
const defs: ExerciseDef[] = [];
const E = (id: string, name: string, category: CategoryId, generate: Gen, o: Opts) =>
  defs.push({ id, name, category, generate, description: o.desc, primary: o.primary, secondary: o.secondary || [], evidence: EV[o.ev], scoring: o.scoring || 'accuracy', preview: o.preview || category, long: o.long, tags: o.tags });

/* A. Fluid reasoning */
E('matrix', 'Matrix Reasoning', 'fluid', genMatrix, { desc: 'Complete a 3×3 matrix governed by several simultaneous rules.', primary: 'Abstract rule induction', secondary: ['Working memory', 'Visual analysis'], ev: 'matrix', preview: 'matrix' });
E('numseries', 'Number Series', 'fluid', F.genNumberSeries, { desc: 'Find the next number; every series has exactly one defensible rule.', primary: 'Inductive pattern detection', secondary: ['Number sense'], ev: 'induct', preview: 'series' });
E('letterseries', 'Letter Series', 'fluid', F.genLetterSeries, { desc: 'Continue alphabet-based patterns, from simple steps to interleaved series.', primary: 'Pattern induction', secondary: ['Working memory'], ev: 'induct', preview: 'letters' });
E('figseries', 'Figure Sequences', 'fluid', F.genFigureSeries, { desc: 'Predict the next figure as several attributes change at once.', primary: 'Multi-attribute extrapolation', secondary: ['Visual analysis'], ev: 'matrix', preview: 'figrow' });
E('figanalogy', 'Figural Analogies', 'fluid', F.genFigAnalogy, { desc: 'A is to B as C is to ? — with single and compound transformations.', primary: 'Analogical reasoning', secondary: ['Relational mapping'], ev: 'analog', preview: 'analogy' });
E('symanalogy', 'Symbol Analogies', 'fluid', F.genSymbolAnalogy, { desc: 'Infer how a symbol string is rearranged and apply the same rule.', primary: 'Rule abstraction', secondary: ['Working memory'], ev: 'analog', preview: 'glyphs' });
E('oddone', 'Odd One Out', 'fluid', F.genOddOneOut, { desc: 'Find the figure that breaks the shared property — surface or relational.', primary: 'Abstract classification', secondary: ['Hypothesis testing'], ev: 'induct', preview: 'oddone' });
E('symmetry', 'Pattern Completion', 'fluid', F.genSymmetry, { desc: 'Restore the hidden block of a pattern using its symmetry.', primary: 'Global structure detection', secondary: ['Spatial reasoning'], ev: 'matrix', preview: 'grid' });
E('transform', 'Rule Transformations', 'fluid', F.genTransformInference, { desc: 'Infer a hidden grid transformation from examples and apply it.', primary: 'Rule induction', secondary: ['Mental transformation'], ev: 'induct', preview: 'transform' });
E('relational', 'Relational Reasoning', 'fluid', F.genRelational, { desc: 'Derive relations between nonsense terms: same/opposite and more/less, including indeterminate cases.', primary: 'Relational inference', secondary: ['Working memory', 'Transitive inference'], ev: 'relframe', preview: 'premises' });
E('symeq', 'Symbol Equations', 'fluid', F.genSymbolEquations, { desc: 'Unfamiliar notation hiding a system of equations — work out what each symbol stands for.', primary: 'Novel problem solving', secondary: ['Algebraic reasoning'], ev: 'analog', preview: 'equations' });

/* B. Deductive reasoning */
E('syllogism', 'Syllogisms', 'deductive', D.genSyllogism, { desc: 'Judge categorical arguments by form alone, including tempting invalid ones.', primary: 'Deductive validity', secondary: ['Set reasoning'], ev: 'logic', preview: 'venn' });
E('conditional', 'Conditional Logic', 'deductive', D.genConditional, { desc: 'If–then reasoning: modus ponens, tollens, “only if”, “unless” and classic fallacies.', primary: 'Conditional inference', secondary: ['Critical thinking'], ev: 'logic', preview: 'premises' });
E('propositional', 'Propositional Equivalence', 'deductive', D.genPropositional, { desc: 'Find formulas logically equivalent to a given formula or its negation.', primary: 'Formal logic', secondary: ['Symbol manipulation'], ev: 'logic', preview: 'formula' });
E('truthtable', 'Truth Tables', 'deductive', D.genTruthTable, { desc: 'Fill in the truth values of compound formulas row by row.', primary: 'Logical evaluation', secondary: ['Accuracy'], ev: 'logic', preview: 'table' });
E('knights', 'Knights & Knaves', 'deductive', D.genKnights, { desc: 'Truth-tellers and liars make statements; deduce who is which.', primary: 'Hypothetical reasoning', secondary: ['Proof by contradiction'], ev: 'logic', preview: 'quotes' });
E('logicgrid', 'Logic Grid Puzzles', 'deductive', D.genLogicGrid, { desc: 'Classic deduction grids with uniqueness-verified clues.', primary: 'Constraint propagation', secondary: ['Working memory', 'Systematic elimination'], ev: 'puzzle', preview: 'lgrid', long: true });
E('ordering', 'Ordering & Scheduling', 'deductive', D.genOrdering, { desc: 'Arrange people, tasks or finishers from positional clues.', primary: 'Spatial-linear deduction', secondary: ['Planning'], ev: 'logic', preview: 'order' });
E('csp', 'Constraint Satisfaction', 'deductive', D.genConstraint, { desc: 'Assign distinct numbers to letters satisfying equations and inequalities.', primary: 'Constraint reasoning', secondary: ['Arithmetic'], ev: 'puzzle', preview: 'equations' });
E('contradiction', 'Contradiction Detection', 'deductive', D.genContradiction, { desc: 'Find the one statement that makes a set inconsistent.', primary: 'Consistency checking', secondary: ['Critical reading'], ev: 'logic', preview: 'premises' });
E('necsuff', 'Necessary & Sufficient', 'deductive', D.genNecSuff, { desc: 'Translate necessary and sufficient conditions correctly.', primary: 'Conditional semantics', secondary: ['Precision of language'], ev: 'logic', preview: 'premises' });
E('predicate', 'Quantifier Logic', 'deductive', D.genPredicate, { desc: 'Evaluate statements with all/some/none and nested quantifiers on a visual world.', primary: 'Predicate logic', secondary: ['Visual search'], ev: 'logic', preview: 'world' });
E('validity', 'Argument Validity', 'deductive', D.genValidity, { desc: 'Multi-premise arguments in words or symbols: valid or not?', primary: 'Formal validity', secondary: ['Counterexample search'], ev: 'logic', preview: 'argument' });
E('multipremise', 'Multi-Premise Deduction', 'deductive', D.genMultiPremise, { desc: 'Which conclusion is forced by several premises?', primary: 'Logical inference', secondary: ['Working memory'], ev: 'logic', preview: 'premises' });
E('proof', 'Proof Rules', 'deductive', D.genProof, { desc: 'Identify the inference rule that justifies each step of a formal proof.', primary: 'Proof construction', secondary: ['Formal logic'], ev: 'logic', preview: 'proof' });
E('elimination', 'Liar Elimination', 'deductive', D.genElimination, { desc: 'Suspects make claims and exactly some are lying — find the culprit.', primary: 'Case analysis', secondary: ['Hypothesis elimination'], ev: 'logic', preview: 'quotes' });

/* C. Inductive & abductive */
E('ruletest', 'Rule Discovery', 'inductive', I.genRuleDiscovery, { desc: 'Test your own examples to discover a hidden rule (2-4-6 task).', primary: 'Hypothesis testing', secondary: ['Avoiding confirmation bias'], ev: 'induct', preview: 'triples' });
E('concept', 'Concept Learning', 'inductive', I.genConceptLearning, { desc: 'Infer a hidden rule from positive and negative examples.', primary: 'Generalising from examples', secondary: ['Abstract classification'], ev: 'induct', preview: 'bongard' });
E('fmachine', 'Function Machines', 'inductive', I.genFunctionMachine, { desc: 'Identify the relationship between inputs and outputs.', primary: 'Identifying relationships', secondary: ['Algebraic thinking'], ev: 'induct', preview: 'table' });
E('automaton', 'Predict the Pattern', 'inductive', I.genAutomaton, { desc: 'Infer a local update rule from rows of a cellular automaton and predict the next row.', primary: 'Predicting outcomes', secondary: ['Rule induction'], ev: 'induct', preview: 'ca' });
E('cov', 'Fair Tests', 'inductive', I.genControlVariables, { desc: 'Design experiments that isolate one variable.', primary: 'Scientific reasoning', secondary: ['Causal inference'], ev: 'critical', preview: 'flask' });
E('covariation', 'Evidence from Data', 'inductive', I.genCovariation, { desc: 'Judge associations in 2×2 tables using rates, not raw counts.', primary: 'Evidence-based inference', secondary: ['Statistical reasoning'], ev: 'critical', preview: 'table' });
E('abduction', 'Best Explanation', 'inductive', I.genDiagnosis, { desc: 'Choose the single cause that explains all observations.', primary: 'Abductive reasoning', secondary: ['Diagnosis'], ev: 'critical', preview: 'flask' });
E('discriminate', 'Competing Hypotheses', 'inductive', I.genDiscriminatingTest, { desc: 'Pick the test that can tell rival hypotheses apart.', primary: 'Evaluating hypotheses', secondary: ['Diagnostic evidence'], ev: 'critical', preview: 'table' });
E('corrcause', 'Correlation vs Causation', 'inductive', I.genCorrelationCausation, { desc: 'Identify confounding, reverse causation, selection and chance.', primary: 'Causal reasoning', secondary: ['Scientific literacy'], ev: 'critical', preview: 'flask', tags: ['bank'] });

/* D. Working memory */
E('nback1', 'Single N-Back', 'wm', W.genNBack1, { desc: 'Respond when a position matches the one n steps back.', primary: 'Working-memory updating', secondary: ['Sustained attention'], ev: 'nback', scoring: 'speed', preview: 'nback' });
E('nback2', 'Dual N-Back', 'wm', W.genNBack2, { desc: 'Track positions and spoken letters simultaneously.', primary: 'Working-memory updating', secondary: ['Divided attention'], ev: 'nback', scoring: 'speed', preview: 'nback' });
E('nback3', 'Triple N-Back', 'wm', W.genNBack3, { desc: 'Positions, letters and colours — three streams at once.', primary: 'Working-memory updating', secondary: ['Divided attention'], ev: 'nback', scoring: 'speed', preview: 'nback' });
E('digitf', 'Forward Digit Span', 'wm', W.genDigitForward, { desc: 'Recall a growing sequence of digits in order.', primary: 'Short-term memory span', secondary: ['Chunking'], ev: 'wm', preview: 'span' });
E('digitb', 'Backward Digit Span', 'wm', W.genDigitBackward, { desc: 'Recall the digits in reverse order.', primary: 'Working-memory manipulation', secondary: ['Attention'], ev: 'wm', preview: 'span' });
E('letterspan', 'Letter Span', 'wm', W.genLetterSpan, { desc: 'Recall sequences of consonants.', primary: 'Verbal short-term memory', ev: 'wm', preview: 'span' });
E('audiospan', 'Auditory Span', 'wm', W.genAuditorySpan, { desc: 'Digits are spoken aloud — listen, then recall.', primary: 'Auditory working memory', ev: 'wm', preview: 'audio' });
E('corsi', 'Corsi Blocks', 'wm', W.genCorsi, { desc: 'Repeat sequences of tapped blocks (forward and backward).', primary: 'Visuospatial memory span', ev: 'wm', preview: 'corsi' });
E('ospan', 'Operation Span', 'wm', W.genOperationSpan, { desc: 'Verify equations while remembering letters.', primary: 'Complex working-memory span', secondary: ['Dual tasking'], ev: 'wm', preview: 'span' });
E('running', 'Running Span', 'wm', W.genRunningSpan, { desc: 'A stream stops unexpectedly — recall the last few items.', primary: 'Continuous updating', ev: 'wm', preview: 'span' });
E('updating', 'Memory Updating', 'wm', W.genMemoryUpdating, { desc: 'Keep track of several changing values.', primary: 'Updating', secondary: ['Mental arithmetic'], ev: 'wm', preview: 'boxes' });
E('lns', 'Letter–Number Sequencing', 'wm', W.genLetterNumber, { desc: 'Hear a mix of letters and numbers; recall them sorted.', primary: 'Mental manipulation', ev: 'wm', preview: 'span' });
E('spatialwm', 'Spatial Working Memory', 'wm', W.genSpatialWM, { desc: 'Remember which squares lit up.', primary: 'Visuospatial working memory', ev: 'wm', preview: 'grid' });
E('manip', 'Mental Reordering', 'wm', W.genManipulation, { desc: 'Hold words in mind and recall them re-sorted.', primary: 'Information manipulation', ev: 'wm', preview: 'span' });
E('complexseq', 'Complex Sequences', 'wm', W.genComplexSequence, { desc: 'Recall the order of coloured symbols (feature binding).', primary: 'Sequence recall', ev: 'wm', preview: 'span' });

/* E. Quantitative */
E('addsub', 'Mental Addition & Subtraction', 'math', M.genAddSub, { desc: 'Multi-digit addition and subtraction, growing in size and terms.', primary: 'Calculation fluency', secondary: ['Working memory'], ev: 'mathfast', preview: 'calc' });
E('muldiv', 'Mental Multiplication & Division', 'math', M.genMulDiv, { desc: 'Products and quotients from times tables to three digits.', primary: 'Calculation fluency', ev: 'mathfast', preview: 'calc' });
E('fracpct', 'Fractions & Percentages', 'math', M.genFracPct, { desc: 'Percent of, reverse and successive percentages, fraction arithmetic.', primary: 'Proportional reasoning', ev: 'math', preview: 'frac' });
E('estimate', 'Rapid Estimation', 'math', M.genEstimation, { desc: 'Choose the closest value without exact calculation.', primary: 'Number sense', secondary: ['Order of magnitude'], ev: 'math', preview: 'calc' });
E('numrel', 'Number Relationships', 'math', M.genNumberRelations, { desc: 'GCD, LCM, primes, divisors and remainders.', primary: 'Number structure', ev: 'math', preview: 'calc' });
E('numtheory', 'Number Theory', 'math', M.genNumberTheory, { desc: 'Last digits, modular powers, trailing zeros, counting multiples.', primary: 'Modular reasoning', ev: 'math', preview: 'calc' });
E('algebra', 'Algebraic Reasoning', 'math', M.genAlgebra, { desc: 'Linear equations, systems, quadratics and function composition.', primary: 'Algebra', ev: 'math', preview: 'formula' });
E('probability', 'Probability', 'math', M.genProbability, { desc: 'Dice, draws, coins and complements — exact answers.', primary: 'Probabilistic reasoning', ev: 'math', preview: 'dice' });
E('statistics', 'Statistical Reasoning', 'math', M.genStatistics, { desc: 'Means, medians, variance and reasoning with totals.', primary: 'Statistical thinking', ev: 'math', preview: 'chart' });
E('combinatorics', 'Combinatorics', 'math', M.genCombinatorics, { desc: 'Counting arrangements, selections, paths and derangements.', primary: 'Systematic counting', ev: 'math', preview: 'dice' });
E('wordprob', 'Word Problems', 'math', M.genWordProblem, { desc: 'Rates, mixtures, ages, work and average speed.', primary: 'Mathematical modelling', ev: 'math', preview: 'calc' });
E('quantcomp', 'Quantitative Comparison', 'math', M.genQuantComparison, { desc: 'Compare two quantities — or recognise when you cannot.', primary: 'Mathematical judgement', secondary: ['Edge-case testing'], ev: 'math', preview: 'compare' });
E('chain', 'Multi-Step Calculation', 'math', M.genChainCalc, { desc: 'Keep a running total through a chain of operations.', primary: 'Mental calculation', secondary: ['Working memory'], ev: 'mathfast', preview: 'calc' });
E('mathseq', 'Mathematical Sequences', 'math', M.genMathSequence, { desc: 'nth terms and sums of arithmetic and geometric sequences.', primary: 'Closed-form reasoning', ev: 'math', preview: 'series' });
E('mathproof', 'Mathematical Proofs', 'math', M.genMathProof, { desc: 'Order proof steps or find the flawed step.', primary: 'Proof reasoning', ev: 'math', preview: 'proof' });
E('olympiad', 'Olympiad Problems', 'math', M.genOlympiad, { desc: 'Competition-style problems requiring insight; answers verified by computation.', primary: 'Mathematical insight', secondary: ['Persistence'], ev: 'math', preview: 'star', long: true });

/* F. Spatial */
E('rot2d', '2D Mental Rotation', 'spatial', S.genRotation2D, { desc: 'Distinguish rotations from mirror images.', primary: 'Mental rotation', ev: 'spatial', preview: 'rot2d' });
E('rot3d', '3D Mental Rotation', 'spatial', S.genRotation3D, { desc: 'Shepard–Metzler style cube objects: same or mirror?', primary: '3D mental rotation', ev: 'spatial', preview: 'cubes' });
E('paperfold', 'Paper Folding', 'spatial', S.genPaperFold, { desc: 'Fold, punch, unfold — where are the holes?', primary: 'Spatial visualisation', secondary: ['Sequential transformation'], ev: 'spatial', preview: 'fold' });
E('cubefold', 'Cube Folding', 'spatial', S.genCubeFold, { desc: 'Which cube can this net make?', primary: 'Spatial visualisation', ev: 'spatial', preview: 'cube' });
E('netid', 'Cube Nets', 'spatial', S.genNetIdentify, { desc: 'Recognise shapes that do (or do not) fold into a cube.', primary: 'Spatial visualisation', ev: 'spatial', preview: 'net' });
E('perspective', 'Orthographic Views', 'spatial', S.genPerspective, { desc: 'Predict the front or side view of a block building.', primary: 'Perspective transformation', ev: 'spatial', preview: 'cubes' });
E('cubecount', 'Count the Cubes', 'spatial', S.genCubeCount, { desc: 'Visualise hidden cubes in a 3D structure.', primary: '3D visualisation', ev: 'spatial', preview: 'cubes' });
E('orientation', 'Perspective Taking', 'spatial', S.genOrientation, { desc: 'Imagine standing somewhere else on a map and point to a landmark.', primary: 'Spatial orientation', ev: 'spatial', preview: 'compass' });
E('shapefit', 'Shape Reconstruction', 'spatial', S.genShapeFit, { desc: 'Which piece exactly fills the gap?', primary: 'Shape reconstruction', ev: 'spatial', preview: 'tangram' });
E('overlay', 'Shape Composition', 'spatial', S.genOverlay, { desc: 'Combine transparent cards — sometimes rotated — in your mind.', primary: 'Shape composition', ev: 'spatial', preview: 'grid' });
E('hidden', 'Hidden Figures', 'spatial', S.genHiddenFigure, { desc: 'Find a simple shape embedded in a complex drawing.', primary: 'Disembedding', secondary: ['Selective attention'], ev: 'spatial', preview: 'hidden' });
E('mtransform', 'Mental Transformations', 'spatial', S.genMentalTransform, { desc: 'Apply a sequence of rotations and flips to a pattern.', primary: 'Mental transformation', ev: 'spatial', preview: 'transform' });
E('visanalogy', 'Visual Analogies', 'spatial', S.genVisualAnalogy, { desc: 'Analogies built from rotations and reflections of shapes.', primary: 'Spatial relations', ev: 'spatial', preview: 'analogy' });

/* G. Processing speed */
E('symsearch', 'Symbol Search', 'speed', P.genSymbolSearch, { desc: 'Does the target symbol appear in the group?', primary: 'Perceptual speed', ev: 'speed', scoring: 'speed', preview: 'speed' });
E('symdigit', 'Symbol–Digit Coding', 'speed', P.genSymbolDigit, { desc: 'Translate symbols to digits using a key.', primary: 'Processing speed', secondary: ['Associative learning'], ev: 'speed', scoring: 'speed', preview: 'speed' });
E('rapidcompare', 'Rapid Comparison', 'speed', P.genRapidCompare, { desc: 'Are two strings identical?', primary: 'Perceptual comparison', ev: 'speed', scoring: 'speed', preview: 'speed' });
E('visualscan', 'Visual Scanning', 'speed', P.genVisualScan, { desc: 'Scan a grid for a target letter.', primary: 'Visual scanning', ev: 'speed', scoring: 'speed', preview: 'speed' });
E('targetid', 'Target Identification', 'speed', P.genTargetID, { desc: 'Locate the target among distractors.', primary: 'Target detection', ev: 'speed', scoring: 'speed', preview: 'speed' });
E('categorize', 'Rapid Categorisation', 'speed', P.genCategorize, { desc: 'Classify words by meaning as fast as possible.', primary: 'Semantic speed', ev: 'speed', scoring: 'speed', preview: 'speed' });
E('patterndisc', 'Pattern Discrimination', 'speed', P.genPatternDisc, { desc: 'Spot single-cell differences between patterns.', primary: 'Visual discrimination', ev: 'speed', scoring: 'speed', preview: 'speed' });
E('choicert', 'Choice Reaction Time', 'speed', P.genChoiceRT, { desc: 'Respond to arrows as fast as possible.', primary: 'Reaction speed', ev: 'speed', scoring: 'speed', preview: 'speed' });
E('vsearch', 'Visual Search', 'speed', P.genVisualSearch, { desc: 'Find a T among rotated Ls.', primary: 'Attentional search', ev: 'speed', scoring: 'speed', preview: 'speed' });
E('numcompare', 'Numerical Comparison', 'speed', P.genNumCompare, { desc: 'Which number is larger? Distances shrink as you improve.', primary: 'Magnitude processing', ev: 'speed', scoring: 'speed', preview: 'speed' });

/* H. Attention & executive control */
E('stroop', 'Stroop', 'exec', P.genStroop, { desc: 'Name the ink colour, not the word.', primary: 'Interference control', ev: 'ef', scoring: 'speed', preview: 'stroop' });
E('flanker', 'Flanker', 'exec', P.genFlanker, { desc: 'Respond to the central arrow amid conflicting flankers.', primary: 'Distractor suppression', ev: 'ef', scoring: 'speed', preview: 'flanker' });
E('gonogo', 'Go / No-Go', 'exec', P.genGoNoGo, { desc: 'Tap for green; withhold for red.', primary: 'Response inhibition', ev: 'ef', scoring: 'speed', preview: 'gonogo' });
E('sart', 'Sustained Attention', 'exec', P.genSART, { desc: 'Respond to every digit except one rare target.', primary: 'Sustained attention', ev: 'ef', scoring: 'speed', preview: 'gonogo' });
E('selective', 'Selective Attention', 'exec', P.genSelective, { desc: 'Attend to one colour and ignore the other.', primary: 'Selective attention', ev: 'ef', scoring: 'speed', preview: 'stroop' });
E('taskswitch', 'Task Switching', 'exec', P.genTaskSwitch, { desc: 'Switch between two judgements depending on position.', primary: 'Cognitive flexibility', ev: 'ef', scoring: 'speed', preview: 'switch' });
E('antiarrow', 'Inhibitory Control', 'exec', P.genAntiArrow, { desc: 'Sometimes respond in the direction opposite to the arrow.', primary: 'Inhibitory control', ev: 'ef', scoring: 'speed', preview: 'flanker' });
E('distractor', 'Distractor Resistance', 'exec', P.genDistractor, { desc: 'Identify the central target amid clutter.', primary: 'Distractor resistance', ev: 'ef', scoring: 'speed', preview: 'speed' });
E('ruleswitch', 'Rule Switching', 'exec', P.genRuleSwitch, { desc: 'Sort by colour, shape or size as the cue changes.', primary: 'Set shifting', ev: 'ef', scoring: 'speed', preview: 'switch' });
E('dualtask', 'Attention Allocation', 'exec', P.genDualTask, { desc: 'Judge digits while silently counting rare targets.', primary: 'Divided attention', ev: 'ef', scoring: 'speed', preview: 'speed' });
E('hanoi', 'Tower of Hanoi', 'exec', P.genHanoi, { desc: 'Move the tower in the fewest possible moves.', primary: 'Planning', secondary: ['Recursive thinking'], ev: 'plan', preview: 'hanoi', long: true });
E('tol', 'Tower of London', 'exec', P.genTowerLondon, { desc: 'Reach the goal arrangement in exactly the minimum number of moves.', primary: 'Planning & sequencing', ev: 'plan', preview: 'tol' });

/* I. Verbal & knowledge */
E('vocab', 'Vocabulary', 'verbal', V.genVocabulary, { desc: 'Words and definitions from everyday to advanced academic.', primary: 'Vocabulary knowledge', ev: 'vocab', preview: 'book', tags: ['bank'] });
E('academic', 'Academic Vocabulary', 'verbal', V.genAcademicVocab, { desc: 'Advanced words common in scholarly writing.', primary: 'Advanced vocabulary', ev: 'vocab', preview: 'book', tags: ['bank'] });
E('wordrel', 'Synonyms & Antonyms', 'verbal', V.genWordRelations, { desc: 'Choose words of similar or opposite meaning.', primary: 'Word relationships', ev: 'vocab', preview: 'book', tags: ['bank'] });
E('verbanalogy', 'Verbal Analogies', 'verbal', V.genVerbalAnalogy, { desc: 'Word pairs linked by twelve kinds of relation.', primary: 'Verbal reasoning', secondary: ['Relational precision'], ev: 'analog', preview: 'analogy' });
E('semodd', 'Semantic Classification', 'verbal', V.genSemanticOdd, { desc: 'Which word belongs to a different category?', primary: 'Semantic knowledge', ev: 'vocab', preview: 'book' });
E('reading', 'Reading Comprehension', 'verbal', V.genReading, { desc: 'Original passages on science, history and ideas.', primary: 'Comprehension', secondary: ['Inference', 'Knowledge'], ev: 'reading', preview: 'text', tags: ['bank'] });
E('complextext', 'Complex Text Interpretation', 'verbal', V.genComplexText, { desc: 'Purpose, structure, assumptions and stance in dense passages.', primary: 'Interpretation', ev: 'reading', preview: 'text', tags: ['bank'] });
E('summary', 'Summarisation', 'verbal', V.genSummarize, { desc: 'Pick the summary that is complete, accurate and concise.', primary: 'Gist extraction', ev: 'reading', preview: 'text', tags: ['bank'] });
E('implied', 'Implied Meanings', 'verbal', V.genImplied, { desc: 'What do speakers mean beyond what they say?', primary: 'Pragmatic inference', ev: 'reading', preview: 'quotes', tags: ['bank'] });
E('context', 'Contextual Inference', 'verbal', V.genContext, { desc: 'Infer the meaning of invented words from context.', primary: 'Word learning from context', ev: 'reading', preview: 'text', tags: ['bank'] });
E('verbded', 'Verbal Deduction', 'verbal', V.genVerbalDeduction, { desc: 'True, false or cannot say — based strictly on a passage.', primary: 'Textual inference', secondary: ['Deduction'], ev: 'logic', preview: 'text' });
E('scilit', 'Scientific Literacy', 'verbal', V.genScienceLit, { desc: 'Core concepts of science and how evidence works.', primary: 'Scientific knowledge', ev: 'knowledge', preview: 'flask', tags: ['bank'] });
E('knowledge', 'Knowledge Recall', 'verbal', V.genKnowledge, { desc: 'Active recall of foundational facts across disciplines.', primary: 'Knowledge acquisition', ev: 'knowledge', preview: 'book', tags: ['bank'] });
E('explain', 'Concept Explanation', 'verbal', V.genConceptExplain, { desc: 'Explain an important concept simply, then self-assess with a rubric.', primary: 'Deep understanding', ev: 'selfexp', scoring: 'open', preview: 'pen' });
E('learnnew', 'Learning New Information', 'verbal', V.genLearnText, { desc: 'Study an unfamiliar invented world, then answer questions.', primary: 'Encoding & comprehension', ev: 'retrieval', preview: 'text' });

/* J. Critical thinking */
E('fallacy', 'Logical Fallacies', 'critical', C.genFallacy, { desc: 'Name twenty common fallacies in realistic arguments.', primary: 'Argument evaluation', ev: 'critical', preview: 'quotes', tags: ['bank'] });
E('bias', 'Cognitive Biases', 'critical', C.genBias, { desc: 'Recognise sixteen biases in everyday scenarios.', primary: 'Bias recognition', ev: 'bias', preview: 'quotes', tags: ['bank'] });
E('assumption', 'Hidden Assumptions', 'critical', C.genAssumption, { desc: 'Find the unstated premise an argument depends on.', primary: 'Argument analysis', ev: 'critical', preview: 'quotes', tags: ['bank'] });
E('evidence', 'Evaluating Evidence', 'critical', C.genEvidence, { desc: 'Which finding strengthens or weakens a causal claim?', primary: 'Evidence evaluation', ev: 'critical', preview: 'quotes', tags: ['bank'] });
E('counter', 'Counterarguments', 'critical', C.genCounter, { desc: 'Choose the strongest objection.', primary: 'Argument construction', ev: 'critical', preview: 'quotes', tags: ['bank'] });
E('steelman', 'Steelmanning', 'critical', C.genSteelman, { desc: 'Identify the strongest version of an opposing view.', primary: 'Charitable reasoning', ev: 'critical', preview: 'quotes', tags: ['bank'] });
E('argstructure', 'Argument Structure', 'critical', C.genConclusion, { desc: 'Separate conclusions from premises.', primary: 'Argument mapping', ev: 'critical', preview: 'argument', tags: ['bank'] });
E('factopinion', 'Fact or Opinion', 'critical', C.genFactOpinion, { desc: 'Distinguish checkable claims from value judgements.', primary: 'Claim classification', ev: 'critical', preview: 'quotes' });
E('credibility', 'Source Credibility', 'critical', C.genSourceCred, { desc: 'Weigh expertise, independence and evidence quality.', primary: 'Source evaluation', ev: 'critical', preview: 'shield' });
E('stats', 'Misleading Statistics', 'critical', C.genMisleadingStats, { desc: 'Relative risk, truncated axes, skewed means and percentage points.', primary: 'Statistical literacy', ev: 'critical', preview: 'chart' });
E('bayes', 'Bayesian Reasoning', 'critical', C.genBayes, { desc: 'Base rates and test accuracy — reasoned with natural frequencies.', primary: 'Probabilistic updating', ev: 'bayes', preview: 'dice' });
E('calibration', 'Calibration', 'critical', C.genCalibration, { desc: 'Give 80% confidence intervals and learn whether you are over- or under-confident.', primary: 'Evaluating uncertainty', ev: 'bias', preview: 'target' });
E('ev', 'Expected Value', 'critical', C.genEV, { desc: 'Compare gambles and projects by expected value.', primary: 'Decision under risk', ev: 'strategy', preview: 'dice' });
E('uncertainty', 'Decisions Under Uncertainty', 'critical', C.genUncertainty, { desc: 'Maximin, maximax, regret and dominance.', primary: 'Decision rules', ev: 'strategy', preview: 'table' });
E('wason', 'Hypothesis Testing', 'critical', C.genWason, { desc: 'Which cards must be turned to test a rule?', primary: 'Falsification', ev: 'critical', preview: 'cards' });
E('hyptest', 'Scientific Hypothesis Testing', 'critical', C.genHypTest, { desc: 'Which observation would refute the hypothesis?', primary: 'Scientific reasoning', ev: 'critical', preview: 'flask', tags: ['bank'] });

/* K. Learning & long-term memory */
E('pairs', 'Paired Associates', 'ltm', L.genPairedAssoc, { desc: 'Learn word pairs with elaborative imagery, then recall.', primary: 'Associative memory', ev: 'retrieval', preview: 'pairs' });
E('wordlist', 'Word List Recall', 'ltm', L.genWordList, { desc: 'Memorise a list and recognise it among lures.', primary: 'Episodic memory', ev: 'retrieval', preview: 'list' });
E('delayed', 'Delayed Recall', 'ltm', L.genDelayedRecall, { desc: 'Study, do a filled delay, then recall.', primary: 'Consolidation', ev: 'retrieval', preview: 'list' });
E('palace', 'Memory Palace', 'ltm', L.genMemoryPalace, { desc: 'Place items along a route and walk it to recall.', primary: 'Method of loci', ev: 'loci', preview: 'palace' });
E('peg', 'Peg Mnemonic', 'ltm', L.genPegMethod, { desc: 'Hook items onto rhyming number pegs.', primary: 'Mnemonic technique', ev: 'loci', preview: 'palace' });
E('chunking', 'Chunking', 'ltm', L.genChunking, { desc: 'Long digit strings made manageable by meaningful chunks.', primary: 'Chunking strategy', ev: 'loci', preview: 'span' });
E('faces', 'Name–Face Association', 'ltm', L.genNameFace, { desc: 'Learn names (and jobs) for new faces.', primary: 'Associative memory', ev: 'loci', preview: 'face' });
E('visrecall', 'Visual Recall', 'ltm', L.genVisualRecall, { desc: 'Reproduce a pattern after a delay.', primary: 'Visual memory', ev: 'wm', preview: 'grid' });
E('connections', 'Conceptual Connections', 'ltm', L.genConnections, { desc: 'Find the deep principle linking examples from different fields.', primary: 'Deep structure recognition', secondary: ['Transfer'], ev: 'reading', preview: 'link', tags: ['bank'] });
E('selfexplain', 'Self-Explanation', 'ltm', L.genSelfExplain, { desc: 'Explain why something is true, step by step.', primary: 'Understanding', ev: 'selfexp', scoring: 'open', preview: 'pen' });

/* L. Strategy & problem solving */
E('sudoku', 'Sudoku', 'strategy', Z.genSudoku, { desc: '6×6 and 9×9 grids with verified unique solutions.', primary: 'Constraint propagation', ev: 'puzzle', preview: 'sudoku', long: true });
E('nonogram', 'Nonograms', 'strategy', Z.genNonogram, { desc: 'Picture logic puzzles, always solvable without guessing.', primary: 'Logical deduction', ev: 'puzzle', preview: 'nonogram', long: true });
E('kakuro', 'Kakuro', 'strategy', Z.genKakuro, { desc: 'Cross-sum puzzles with unique solutions.', primary: 'Arithmetic logic', ev: 'puzzle', preview: 'kakuro', long: true });
E('cages', 'Cage Arithmetic', 'strategy', Z.genCages, { desc: 'Latin squares with arithmetic cages.', primary: 'Mathematical logic', ev: 'puzzle', preview: 'cages', long: true });
E('lights', 'Toggle Puzzle', 'strategy', Z.genLights, { desc: 'Turn every light off in as few presses as possible.', primary: 'Systematic search', ev: 'puzzle', preview: 'lights' });
E('jugs', 'Water Jugs', 'strategy', T.genJugs, { desc: 'Measure an exact amount with unmarked jugs.', primary: 'Multi-step planning', ev: 'plan', preview: 'jugs' });
E('knapsack', 'Optimisation', 'strategy', T.genKnapsack, { desc: 'Pack the most value within a weight limit.', primary: 'Optimisation', ev: 'strategy', preview: 'bag' });
E('allocation', 'Resource Allocation', 'strategy', T.genAllocation, { desc: 'Divide a budget across projects with diminishing returns.', primary: 'Marginal reasoning', ev: 'strategy', preview: 'table' });
E('gametheory', 'Game Theory', 'strategy', T.genGameTheory, { desc: 'Find equilibria and dominant strategies.', primary: 'Strategic reasoning', ev: 'strategy', preview: 'table' });
E('dectree', 'Decision Trees', 'strategy', T.genDecisionTree, { desc: 'Fold back chance and decision nodes.', primary: 'Decision analysis', ev: 'strategy', preview: 'tree' });
E('algorithm', 'Algorithmic Thinking', 'strategy', T.genAlgorithm, { desc: 'Trace short programs and predict their output.', primary: 'Algorithmic reasoning', ev: 'strategy', preview: 'code' });
E('nim', 'Nim', 'strategy', T.genNim, { desc: 'Beat a perfect opponent by thinking ahead.', primary: 'Strategic foresight', ev: 'strategy', preview: 'nim' });
E('risk', 'Risk Analysis', 'strategy', T.genRisk, { desc: 'Manage the probability of large losses.', primary: 'Risk assessment', ev: 'strategy', preview: 'chart' });
E('stockflow', 'Systems Thinking', 'strategy', T.genStockFlow, { desc: 'Stocks, flows, feedback and equilibrium.', primary: 'Systems thinking', ev: 'strategy', preview: 'cycle' });
E('critpath', 'Project Scheduling', 'strategy', T.genCriticalPath, { desc: 'Find the critical path through dependent tasks.', primary: 'Complex scenario analysis', ev: 'strategy', preview: 'tree' });
E('shortpath', 'Shortest Routes', 'strategy', T.genShortestPath, { desc: 'Find the shortest weighted route through a network.', primary: 'Optimisation', ev: 'strategy', preview: 'graph' });

/* M. Creativity (self-assessed; excluded from performance scores) */
E('altuses', 'Alternative Uses', 'creativity', K.genAltUses, { desc: 'Generate unusual uses for everyday objects.', primary: 'Divergent thinking', ev: 'creat', scoring: 'open', preview: 'spark' });
E('consequences', 'Consequences', 'creativity', K.genConsequences, { desc: 'Explore the ripple effects of a hypothetical change.', primary: 'Divergent thinking', ev: 'creat', scoring: 'open', preview: 'spark' });
E('combo', 'Concept Combination', 'creativity', K.genConceptCombo, { desc: 'Fuse two unrelated concepts into new ideas.', primary: 'Conceptual combination', ev: 'creat', scoring: 'open', preview: 'spark' });
E('altexplain', 'Alternative Explanations', 'creativity', K.genAltExplain, { desc: 'Generate many hypotheses for one observation.', primary: 'Hypothesis generation', ev: 'creat', scoring: 'open', preview: 'spark' });
E('reframe', 'Reframing Problems', 'creativity', K.genReframe, { desc: 'Restate a problem in many different ways.', primary: 'Problem reframing', ev: 'creat', scoring: 'open', preview: 'spark' });
E('lateral', 'Lateral Thinking', 'creativity', K.genLateral, { desc: 'Puzzles that require questioning assumptions.', primary: 'Insight', ev: 'creat', scoring: 'open', preview: 'spark' });
E('chainassoc', 'Unusual Associations', 'creativity', K.genAssocChain, { desc: 'Link distant concepts through chains of associations.', primary: 'Associative fluency', ev: 'creat', scoring: 'open', preview: 'link' });
E('rat', 'Remote Associates', 'creativity', K.genRAT, { desc: 'Find the one word linking three cues.', primary: 'Convergent thinking', ev: 'creat', preview: 'link', tags: ['bank'] });
E('maketarget', 'Multiple Solutions', 'creativity', K.genMakeTarget, { desc: 'Reach a target number in as many different ways as possible.', primary: 'Flexible problem solving', ev: 'creat', preview: 'calc' });

export const EXERCISES = defs;
export const EX: Record<string, ExerciseDef> = Object.fromEntries(defs.map((d) => [d.id, d]));
export const byCategory = (c: CategoryId) => defs.filter((d) => d.category === c);
