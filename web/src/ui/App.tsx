import { useStore } from '../lib/store';
import { undoLast } from '../lib/actions';
import { Dock } from './Dock';
import { Sheet } from './Sheet';
import { Icon } from './icons';
export function App() {
  const mode = useStore(s => s.mode), sheet = useStore(s => s.sheet), notice = useStore(s => s.notice), undo = useStore(s => s.undo.length);
  return <div id="ui" data-mode={mode} data-sheet={sheet}>
    <div id="notice" role="status" aria-live="polite">{notice}</div>
    {undo > 0 && <button id="undo" className="float" onClick={undoLast}><Icon n="undo" />Undo</button>}
    <Sheet /><Dock />
  </div>;
}
