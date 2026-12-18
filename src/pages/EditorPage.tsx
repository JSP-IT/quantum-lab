import { useId, useState } from 'react';
import { operationsOn, place, removeAt, setCnot, setQubits, symbol, type PlaceError } from '../circuit/model';
import { isSingleGate, MAX_NAME_LENGTH, MAX_SEED, MAX_SHOTS, type Circuit, type Operation } from '../circuit/types';
import { CircuitGrid, type CellRef, type Tool } from '../components/CircuitGrid';
import { ExplanationPanel } from '../components/Explanation';
import { GatePalette } from '../components/GatePalette';
import { Inspector } from '../components/Inspector';
import { ProbabilityTable, StateTable } from '../components/Results';
import { formatInteger } from '../i18n/format';
import { useI18n, type MessageKey } from '../i18n';
import type { EngineErrorInfo, SimResult } from '../sim/engine';
import type { SampleResult } from '../sim/protocol';

export interface SimState {
  result?: SimResult;
  ms?: number;
  running: boolean;
  /** Running for longer than a moment: the cancel button is shown. */
  slow: boolean;
  error?: EngineErrorInfo;
}

export interface SampleState {
  running: boolean;
  done: number;
  total: number;
  result?: SampleResult;
  ms?: number;
  /** The circuit the result belongs to. */
  key?: string;
  cancelled?: boolean;
  error?: EngineErrorInfo;
}

interface Props {
  circuit: Circuit;
  circuitKey: string;
  dirty: boolean;
  /** Whether the circuit is in the library (saved at least once). */
  inLibrary: boolean;
  maxQubits: number;
  sim: SimState;
  sampling: SampleState;
  onChange(circuit: Circuit): void;
  onNew(): void;
  onSave(): void;
  onExport(): void;
  onRunShots(): void;
  onCancelSimulation(): void;
  onCancelSampling(): void;
  announce(message: string, kind?: 'info' | 'error'): void;
}

export function EditorPage(props: Props) {
  const { circuit, circuitKey, dirty, inLibrary, maxQubits, sim, sampling, onChange, announce } = props;
  const { t, language } = useI18n();
  const [tool, setTool] = useState<Tool>('h');
  const [selected, setSelected] = useState<CellRef>({ qubit: 0, step: 0 });
  const [shotsText, setShotsText] = useState(String(circuit.shots));
  const [seedText, setSeedText] = useState(String(circuit.seed));
  const [syncedFrom, setSyncedFrom] = useState(circuit.id);
  const ids = { name: useId(), shots: useId(), seed: useId() };

  // Another circuit was opened: show its sampling settings.
  if (syncedFrom !== circuit.id) {
    setSyncedFrom(circuit.id);
    setShotsText(String(circuit.shots));
    setSeedText(String(circuit.seed));
  }
  const sel = { qubit: Math.min(selected.qubit, circuit.qubits - 1), step: selected.step };

  const gateName = (op: Operation) => (isSingleGate(op.gate) ? symbol(op.gate) : op.gate === 'cx' ? 'CNOT' : t('gate.measure'));

  const placeError = (error: PlaceError) => {
    const key = `place.${error.code}` as MessageKey;
    announce(t(key, 'qubit' in error ? { qubit: error.qubit, step: error.step + 1 } : {}), 'error');
  };

  const apply = (which: Exclude<Tool, 'select'>, cell: CellRef) => {
    if (which === 'erase') {
      const result = removeAt(circuit, cell.qubit, cell.step);
      if (result.removed) {
        onChange(result.circuit);
        announce(t('place.removed', { gate: gateName(result.removed), qubit: cell.qubit, step: cell.step + 1 }));
      }
      return;
    }
    const result = place(circuit, which, cell.qubit, cell.step);
    if (!result.ok) return placeError(result.error);
    onChange(result.circuit);
    const op = result.circuit.operations.find((o) => o.step === cell.step && (o.gate === 'cx' ? o.control === cell.qubit : o.target === cell.qubit));
    let message =
      op?.gate === 'cx'
        ? t('place.placedCnot', { control: op.control, target: op.target, step: cell.step + 1 })
        : t('place.placed', { gate: op ? gateName(op) : symbol(which), qubit: cell.qubit, step: cell.step + 1 });
    if (result.removed) message += ` ${t('place.removedOverlap', { count: result.removed })}`;
    announce(message);
  };

  const changeCnot = (op: Operation, control: number, target: number) => {
    const result = setCnot(circuit, op, control, target);
    if (!result.ok) return placeError(result.error);
    onChange(result.circuit);
    let message = t('place.placedCnot', { control, target, step: op.step + 1 });
    if (result.removed) message += ` ${t('place.removedOverlap', { count: result.removed })}`;
    announce(message);
  };

  const changeQubits = (n: number) => {
    if (n < 1 || n > maxQubits) return;
    if (n < circuit.qubits) {
      const count = operationsOn(circuit, n);
      if (count > 0 && !window.confirm(t('editor.confirmRemoveQubit', { qubit: n, count }))) return;
    }
    onChange(setQubits(circuit, n).circuit);
  };

  const clear = () => {
    if (!circuit.operations.length) return;
    if (!window.confirm(t('editor.confirmClear', { count: circuit.operations.length }))) return;
    onChange({ ...circuit, operations: [] });
    announce(t('editor.cleared'));
  };

  const shots = Number(shotsText);
  const seed = Number(seedText);
  const shotsValid = /^\d+$/.test(shotsText.trim()) && shots >= 1 && shots <= MAX_SHOTS;
  const seedValid = /^\d+$/.test(seedText.trim()) && seed >= 0 && seed <= MAX_SEED;
  const stale = sampling.result !== undefined && sampling.key !== circuitKey;
  const sample = sampling.result && !stale ? sampling.result : undefined;
  const measuredExplicitly = circuit.operations.some((o) => o.gate === 'measure');

  const updateShots = (text: string) => {
    setShotsText(text);
    const n = Number(text);
    if (/^\d+$/.test(text.trim()) && n >= 1 && n <= MAX_SHOTS && n !== circuit.shots) onChange({ ...circuit, shots: n });
  };
  const updateSeed = (text: string) => {
    setSeedText(text);
    const n = Number(text);
    if (/^\d+$/.test(text.trim()) && n >= 0 && n <= MAX_SEED && n !== circuit.seed) onChange({ ...circuit, seed: n });
  };
  const newSeed = () => {
    const n = crypto.getRandomValues(new Uint32Array(1))[0]!;
    setSeedText(String(n));
    onChange({ ...circuit, seed: n });
  };

  const engineMessage = (e: EngineErrorInfo) => t(`engine.${e.code}` as MessageKey, { detail: e.detail ?? '' });

  return (
    <>
      <h1>{t('editor.title')}</h1>

      <div className="editor-top" role="group" aria-label={t('editor.toolbar')}>
        <div className="field name-field">
          <label htmlFor={ids.name}>{t('editor.name')}</label>
          <input
            id={ids.name}
            type="text"
            value={circuit.name}
            maxLength={MAX_NAME_LENGTH}
            onChange={(e) => onChange({ ...circuit, name: e.target.value })}
            onBlur={() => {
              if (!circuit.name.trim()) onChange({ ...circuit, name: t('editor.untitled') });
            }}
          />
        </div>
        <div className="field">
          <span className="field-label" id="qubits-label">
            {t('editor.qubits')}
          </span>
          <div className="stepper" role="group" aria-labelledby="qubits-label">
            <button type="button" className="secondary icon" aria-label={t('editor.removeQubit')} disabled={circuit.qubits <= 1} onClick={() => changeQubits(circuit.qubits - 1)}>
              −
            </button>
            <output className="stepper-value" aria-live="polite">
              {circuit.qubits}
            </output>
            <button type="button" className="secondary icon" aria-label={t('editor.addQubit')} disabled={circuit.qubits >= maxQubits} onClick={() => changeQubits(circuit.qubits + 1)}>
              +
            </button>
          </div>
          {circuit.qubits >= maxQubits && <span className="hint">{t('editor.qubitLimit', { max: maxQubits })}</span>}
        </div>
        <div className="actions">
          <button type="button" onClick={props.onSave}>
            {t('editor.save')}
          </button>
          <button type="button" className="secondary" onClick={props.onExport}>
            {t('editor.export')}
          </button>
          <button type="button" className="secondary" onClick={props.onNew}>
            {t('editor.new')}
          </button>
          <button type="button" className="secondary" onClick={clear} disabled={!circuit.operations.length}>
            {t('editor.clear')}
          </button>
          {dirty ? <span className="badge badge-warn">{t('editor.unsaved')}</span> : inLibrary && <span className="badge badge-ok">{t('editor.saved')}</span>}
        </div>
      </div>

      <GatePalette tool={tool} onTool={setTool} />

      <div className="editor-main">
        <div className="editor-grid">
          <CircuitGrid circuit={circuit} tool={tool} selected={sel} onSelect={setSelected} onApply={apply} />
          <p id="grid-help" className="hint">
            {t('grid.help')}
          </p>
        </div>
        <Inspector circuit={circuit} selected={sel} onRemove={(cell) => apply('erase', cell)} onCnot={changeCnot} />
      </div>

      {circuit.example && <ExplanationPanel example={circuit.example} />}

      <section className="results" aria-labelledby="results-title">
        <h2 id="results-title" className="visually-hidden">
          {t('results.title')}
        </h2>
        <div className="sim-status" role="status">
          {sim.running && sim.slow ? (
            <>
              {t('results.simulating')}{' '}
              <button type="button" className="secondary" onClick={props.onCancelSimulation}>
                {t('results.cancel')}
              </button>
            </>
          ) : sim.error ? (
            <span className="error-text">{t('results.failed', { message: engineMessage(sim.error) })}</span>
          ) : sim.result && sim.ms !== undefined ? (
            t('results.done', {
              qubits: sim.result.qubits,
              operations: circuit.operations.length,
              ms: sim.ms < 1 ? '< 1' : formatInteger(sim.ms, language),
            })
          ) : null}
        </div>

        <div className="results-grid">
          <section className="panel" aria-labelledby="prob-title">
            <h2 id="prob-title">{t('prob.title')}</h2>
            <div className="sampling" role="group" aria-labelledby="sample-title">
              <h3 id="sample-title" className="small-heading">
                {t('sample.title')}
              </h3>
              <div className="sampling-fields">
                <div className="field">
                  <label htmlFor={ids.shots}>{t('sample.shots')}</label>
                  <input
                    id={ids.shots}
                    type="text"
                    inputMode="numeric"
                    value={shotsText}
                    aria-invalid={!shotsValid}
                    aria-describedby={shotsValid ? undefined : `${ids.shots}-error`}
                    onChange={(e) => updateShots(e.target.value)}
                  />
                  {!shotsValid && (
                    <span id={`${ids.shots}-error`} className="error-text">
                      {t('sample.shotsError', { max: formatInteger(MAX_SHOTS, language) })}
                    </span>
                  )}
                </div>
                <div className="field">
                  <label htmlFor={ids.seed}>{t('sample.seed')}</label>
                  <input
                    id={ids.seed}
                    type="text"
                    inputMode="numeric"
                    value={seedText}
                    aria-invalid={!seedValid}
                    aria-describedby={seedValid ? undefined : `${ids.seed}-error`}
                    onChange={(e) => updateSeed(e.target.value)}
                  />
                  {!seedValid && (
                    <span id={`${ids.seed}-error`} className="error-text">
                      {t('sample.seedError', { max: formatInteger(MAX_SEED, language) })}
                    </span>
                  )}
                </div>
                <div className="sampling-buttons">
                  <button type="button" className="secondary" onClick={newSeed}>
                    {t('sample.newSeed')}
                  </button>
                  {sampling.running ? (
                    <button type="button" onClick={props.onCancelSampling}>
                      {t('sample.cancel')}
                    </button>
                  ) : (
                    <button type="button" onClick={props.onRunShots} disabled={!shotsValid || !seedValid || !sim.result}>
                      {t('sample.run')}
                    </button>
                  )}
                </div>
              </div>
              <div className="sampling-status" role="status">
                {sampling.running ? (
                  <>
                    <progress max={sampling.total} value={sampling.done} aria-label={t('sample.title')} />{' '}
                    {t('sample.progress', { done: formatInteger(sampling.done, language), total: formatInteger(sampling.total, language) })}
                  </>
                ) : sampling.error ? (
                  <span className="error-text">{engineMessage(sampling.error)}</span>
                ) : sampling.cancelled ? (
                  t('sample.cancelled')
                ) : stale ? (
                  t('sample.stale')
                ) : sampling.result && sampling.ms !== undefined ? (
                  t('sample.done', {
                    shots: formatInteger(sampling.result.shots, language),
                    seed: sampling.result.seed,
                    ms: sampling.ms < 1 ? '< 1' : formatInteger(sampling.ms, language),
                  })
                ) : null}
              </div>
              <p className="hint">{t('sample.hint')}</p>
            </div>
            {sim.result && <ProbabilityTable sim={sim.result} sample={sample} measuredExplicitly={measuredExplicitly} />}
          </section>

          <section className="panel" aria-labelledby="state-title">
            <h2 id="state-title">{t('state.title')}</h2>
            {sim.result && <StateTable key={circuitKey} sim={sim.result} />}
          </section>
        </div>
      </section>
    </>
  );
}

