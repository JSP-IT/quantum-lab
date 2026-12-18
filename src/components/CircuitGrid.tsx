import { useEffect, useRef, type KeyboardEvent } from 'react';
import { cellAt, measurementOf, stepCount, symbol, type Cell } from '../circuit/model';
import { isSingleGate, type Circuit, type OperationGate } from '../circuit/types';
import { useI18n } from '../i18n';

export type Tool = 'select' | 'erase' | OperationGate;

export interface CellRef {
  qubit: number;
  step: number;
}

interface Props {
  circuit: Circuit;
  tool: Tool;
  selected: CellRef;
  onSelect(cell: CellRef): void;
  /** Uses a tool on a cell (a gate places it, erase removes). */
  onApply(tool: Exclude<Tool, 'select'>, cell: CellRef): void;
}

const KEY_GATES: Record<string, OperationGate> = { x: 'x', y: 'y', z: 'z', h: 'h', s: 's', t: 't', c: 'cx', m: 'measure' };

/**
 * The circuit as an ARIA grid: one row per qubit, one cell per step. Every cell is reachable with the arrow keys
 * (one tab stop for the whole grid), labelled with what it holds, and operable with the keyboard alone.
 */
export function CircuitGrid({ circuit, tool, selected, onSelect, onApply }: Props) {
  const { t } = useI18n();
  const steps = stepCount(circuit);
  const cells = useRef(new Map<string, HTMLTableCellElement>());
  const moved = useRef(false);

  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    cells.current.get(`${selected.qubit}:${selected.step}`)?.focus();
  }, [selected]);

  const move = (qubit: number, step: number) => {
    const q = Math.max(0, Math.min(circuit.qubits - 1, qubit));
    const s = Math.max(0, Math.min(steps - 1, step));
    moved.current = true;
    onSelect({ qubit: q, step: s });
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const { qubit, step } = selected;
    const key = event.key;
    let handled = true;
    if (key === 'ArrowUp') move(qubit - 1, step);
    else if (key === 'ArrowDown') move(qubit + 1, step);
    else if (key === 'ArrowLeft') move(qubit, step - 1);
    else if (key === 'ArrowRight') move(qubit, step + 1);
    else if (key === 'Home') move(qubit, 0);
    else if (key === 'End') move(qubit, steps - 1);
    else if (key === 'Delete' || key === 'Backspace') onApply('erase', selected);
    else if (key === 'Enter' || key === ' ') {
      if (tool !== 'select') onApply(tool, selected);
    } else if (KEY_GATES[key.toLowerCase()]) onApply(KEY_GATES[key.toLowerCase()]!, selected);
    else handled = false;
    if (handled) event.preventDefault();
  };

  const label = (qubit: number, step: number, cell: Cell | undefined): string => {
    const base = { qubit, step: step + 1 };
    if (!cell) return t('grid.cell.empty', base);
    const op = cell.op;
    switch (cell.role) {
      case 'gate':
        return t('grid.cell.gate', { ...base, gate: isSingleGate(op.gate) ? t(`gate.${op.gate}`) : symbol(op.gate) });
      case 'measure':
        return t('grid.cell.measure', base);
      case 'control':
        return t('grid.cell.control', { ...base, target: op.target });
      case 'target':
        return t('grid.cell.target', { ...base, control: op.gate === 'cx' ? op.control : 0 });
      case 'through':
        return t('grid.cell.through', { ...base, control: op.gate === 'cx' ? op.control : 0, target: op.target });
    }
  };

  const measuredAt = Array.from({ length: circuit.qubits }, (_, q) => measurementOf(circuit, q)?.step);

  return (
    <div className="grid-scroll">
      <table
        className="circuit"
        role="grid"
        aria-label={t('grid.label', { qubits: circuit.qubits, steps })}
        aria-describedby="grid-help"
        onKeyDown={onKeyDown}
      >
        <thead>
          <tr>
            <th scope="col" className="qubit-head">
              {t('grid.qubit')}
            </th>
            {Array.from({ length: steps }, (_, s) => (
              <th scope="col" key={s} className="step-head">
                <span className="visually-hidden">{t('grid.step', { step: s + 1 })}</span>
                <span aria-hidden="true">{s + 1}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: circuit.qubits }, (_, q) => (
            <tr key={q}>
              <th scope="row" className="qubit-label">
                q{q} <span className="ket-start">{t('grid.wireStart')}</span>
              </th>
              {Array.from({ length: steps }, (_, s) => {
                const cell = cellAt(circuit, q, s);
                const isSelected = selected.qubit === q && selected.step === s;
                const m = measuredAt[q];
                const classes = ['cell'];
                if (m !== undefined && s > m) classes.push('after-measure');
                if (isSelected) classes.push('selected');
                let content = null;
                if (cell) {
                  const op = cell.op;
                  if (cell.role === 'gate' || cell.role === 'measure') {
                    content = <span className={`gate gate-${op.gate}`}>{symbol(op.gate)}</span>;
                  } else if (op.gate === 'cx') {
                    const down = op.target > op.control;
                    if (cell.role === 'control') classes.push(down ? 'v-down' : 'v-up');
                    if (cell.role === 'target') classes.push(down ? 'v-up' : 'v-down');
                    if (cell.role === 'through') classes.push('v-full');
                    content = cell.role === 'control' ? <span className="control-dot" /> : cell.role === 'target' ? <span className="target-circle">+</span> : null;
                  }
                }
                return (
                  <td
                    key={s}
                    role="gridcell"
                    className={classes.join(' ')}
                    tabIndex={isSelected ? 0 : -1}
                    aria-selected={isSelected}
                    aria-label={label(q, s, cell)}
                    ref={(el) => {
                      if (el) cells.current.set(`${q}:${s}`, el);
                      else cells.current.delete(`${q}:${s}`);
                    }}
                    onClick={() => {
                      onSelect({ qubit: q, step: s });
                      if (tool !== 'select') onApply(tool, { qubit: q, step: s });
                    }}
                    onFocus={() => {
                      if (!isSelected) onSelect({ qubit: q, step: s });
                    }}
                  >
                    <span className="cell-visual" aria-hidden="true">
                      {content}
                    </span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
