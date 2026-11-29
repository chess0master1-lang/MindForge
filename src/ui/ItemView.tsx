import type { Item } from '../core/types';
import { ChoiceView, MultiView, NumericView, TextView, OrderView, OpenView, type Answer } from './views/standard';
import { TruthTableView, AssignView, LogicGridView, RuleTestView, WasonView, CalibrationView } from './views/logic';
import { NBackView, SpanView, CorsiView, OSpanView, UpdatingView, GridRecallView, ChainView, StudyQuizView, PairsView, WordListView, PalaceView, FacesView } from './views/memory';
import { SpeedView } from './views/speed';
import { SudokuView, CagesView, NonogramView, KakuroView, LightsView, HanoiView, TolView, JugsView, NimView, MakeTargetView } from './views/puzzles';

const CUSTOM: Record<string, any> = {
  truthtable: TruthTableView, assign: AssignView, logicgrid: LogicGridView, ruletest: RuleTestView, wason: WasonView, calibration: CalibrationView,
  nback: NBackView, span: SpanView, corsi: CorsiView, ospan: OSpanView, updating: UpdatingView, gridrecall: GridRecallView, chain: ChainView, studyquiz: StudyQuizView, pairs: PairsView, wordlist: WordListView, palace: PalaceView, faces: FacesView,
  speed: SpeedView, sudoku: SudokuView, cages: CagesView, nonogram: NonogramView, kakuro: KakuroView, lights: LightsView, hanoi: HanoiView, tol: TolView, jugs: JugsView, nim: NimView, maketarget: MakeTargetView,
};
/** Views whose prompt is shown by the view itself (instructions screen) rather than above it. */
export const SELF_PROMPT = new Set(['nback', 'span', 'corsi', 'ospan', 'updating', 'gridrecall', 'chain', 'pairs', 'wordlist', 'palace', 'faces', 'speed']);

export function ItemView({ item, onAnswer, answered, timed }: { item: Item; onAnswer: (a: Answer) => void; answered: boolean; timed: boolean }) {
  const p = { item: item as any, onAnswer, answered, timed };
  switch (item.kind) {
    case 'choice': return <ChoiceView {...p} />;
    case 'multi': return <MultiView {...p} />;
    case 'numeric': return <NumericView {...p} />;
    case 'text': return <TextView {...p} />;
    case 'order': return <OrderView {...p} />;
    case 'open': return <OpenView {...p} />;
    case 'custom': { const V = CUSTOM[item.view]; return V ? <V {...p} /> : <p>Unknown view {item.view}</p>; }
  }
}
