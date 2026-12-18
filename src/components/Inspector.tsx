import { cellAt, symbol } from '../circuit/model';
import { isSingleGate, type Circuit, type Operation } from '../circuit/types';
import { useI18n } from '../i18n';
import type { CellRef } from './CircuitGrid';

interface Props {
  circuit: Circuit;
  selected: CellRef;
  onRemove(cell: CellRef): void;
  onCnot(op: Operation, control: number, target: number): void;
}

/** What the selected cell holds, with the controls to change it. */
export function Inspector({ circuit, selected, onRemove, onCnot }: Props) {
  const { t } = useI18n();
  const cell = cellAt(circuit, selected.qubit, selected.step);
  const qubits = Array.from({ length: circuit.qubits }, (_, q) => q);
  const op = cell?.op;
  return (
    <section className="panel inspector" aria-labelledby="inspector-title">
      <h2 id="inspector-title" className="small-heading">
        {t('inspector.title')}
      </h2>
      <p className="inspector-cell">{t('inspector.cell', { qubit: selected.qubit, step: selected.step + 1 })}</p>
      {!cell && <p className="hint">{t('inspector.empty')}</p>}
      {cell && op && cell.role === 'through' && op.gate === 'cx' && <p>{t('inspector.through', { control: op.control, target: op.target })}</p>}
      {cell && op && cell.role !== 'through' && (
        <>
          <p className="inspector-gate">
            <span className={`gate gate-${op.gate}`} aria-hidden="true">
              {symbol(op.gate)}
            </span>{' '}
            {isSingleGate(op.gate) ? t(`gate.${op.gate}`) : op.gate === 'cx' ? t('gate.cx') : t('gate.measure')}
          </p>
          {op.gate === 'cx' && (
            <div className="cnot-fields">
              <label>
                {t('inspector.control')}
                <select value={op.control} onChange={(e) => onCnot(op, Number(e.target.value), op.target)}>
                  {qubits
                    .filter((q) => q !== op.target)
                    .map((q) => (
                      <option key={q} value={q}>
                        q{q}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                {t('inspector.target')}
                <select value={op.target} onChange={(e) => onCnot(op, op.control, Number(e.target.value))}>
                  {qubits
                    .filter((q) => q !== op.control)
                    .map((q) => (
                      <option key={q} value={q}>
                        q{q}
                      </option>
                    ))}
                </select>
              </label>
            </div>
          )}
          <button type="button" className="secondary" onClick={() => onRemove(selected)}>
            {t('inspector.remove')}
          </button>
        </>
      )}
    </section>
  );
}
