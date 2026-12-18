import { useState } from 'react';
import { bits, ket, labelOrder, phaseAsPi, phaseDegrees } from '../circuit/labels';
import { formatComplex, formatDecimal, formatInteger, formatPercent } from '../i18n/format';
import { useI18n } from '../i18n';
import type { SimResult } from '../sim/engine';
import type { SampleResult } from '../sim/protocol';
import { ScrollArea } from './ScrollArea';

const PAGE = 64;

/** A horizontal bar for a value from 0 to 1. Decorative: the value is always written next to it. */
function Bar({ value, kind }: { value: number; kind: 'exact' | 'sampled' }) {
  return (
    <svg className={`bar bar-${kind}`} viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <rect className="bar-track" x="0" y="0" width="100" height="10" />
      <rect className="bar-fill" x="0" y="0" width={Math.max(0, Math.min(1, value)) * 100} height="10" />
    </svg>
  );
}

/** An amplitude as an arrow in a circle: its length is the magnitude, its angle the phase. Decorative. */
function Phasor({ re, im }: { re: number; im: number }) {
  const r = Math.min(1, Math.hypot(re, im)) * 10;
  const angle = Math.atan2(im, re);
  return (
    <svg className="phasor" viewBox="-12 -12 24 24" width="24" height="24" aria-hidden="true" focusable="false">
      <circle className="phasor-ring" cx="0" cy="0" r="10" />
      <circle className="phasor-fill" cx="0" cy="0" r={r} />
      <line className="phasor-hand" x1="0" y1="0" x2={r * Math.cos(angle)} y2={-r * Math.sin(angle)} />
    </svg>
  );
}

export function ProbabilityTable({ sim, sample, measuredExplicitly }: { sim: SimResult; sample?: SampleResult; measuredExplicitly: boolean }) {
  const { t, language } = useI18n();
  const [limit, setLimit] = useState(PAGE);
  const width = sim.measured.length;
  const counts = new Map(sample?.counts ?? []);
  const rows = sim.probabilities.slice(0, limit);
  const order = labelOrder(sim.measured);
  return (
    <>
      <p className="hint">
        {!measuredExplicitly
          ? t('prob.measuredAll', { order })
          : t('prob.measured', { list: sim.measured.map((q) => `q${q}`).join(', '), order })}
      </p>
      <ScrollArea label={t('prob.caption')}>
        <table className="data probabilities">
          <caption className="visually-hidden">{t('prob.caption')}</caption>
          <thead>
            <tr>
              <th scope="col">{t('prob.outcome')}</th>
              <th scope="col">{t('prob.probability')}</th>
              <th scope="col" className="num">
                {t('prob.count')}
              </th>
              <th scope="col">{t('prob.frequency')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([outcome, p]) => {
              const count = counts.get(outcome) ?? 0;
              const freq = sample ? count / sample.shots : 0;
              return (
                <tr key={outcome}>
                  <th scope="row" className="ket">
                    {ket(bits(outcome, width))}
                  </th>
                  <td>
                    <span className="bar-cell">
                      <Bar value={p} kind="exact" />
                      <span className="num">{formatPercent(p, language)}</span>
                    </span>
                  </td>
                  <td className="num">{sample ? formatInteger(count, language) : <span className="muted">{t('prob.notSampled')}</span>}</td>
                  <td>
                    {sample && (
                      <span className="bar-cell">
                        <Bar value={freq} kind="sampled" />
                        <span className="num">{formatPercent(freq, language)}</span>
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </ScrollArea>
      {sim.nonZeroOutcomes > sim.probabilities.length ? (
        <p className="hint">{t('prob.shownOf', { shown: formatInteger(sim.probabilities.length, language), total: formatInteger(sim.nonZeroOutcomes, language) })}</p>
      ) : (
        sim.nonZeroOutcomes < sim.outcomes && <p className="hint">{t('prob.zeroHidden')}</p>
      )}
      {rows.length < sim.probabilities.length && (
        <button type="button" className="secondary" onClick={() => setLimit(limit + PAGE)}>
          {t('state.more')}
        </button>
      )}
    </>
  );
}

export function StateTable({ sim }: { sim: SimResult }) {
  const { t, language } = useI18n();
  const [limit, setLimit] = useState(PAGE);
  const rows = sim.amplitudes.slice(0, limit);
  const order = labelOrder(Array.from({ length: sim.qubits }, (_, q) => q));
  return (
    <>
      <p className="hint">{t('state.order', { order })}</p>
      <ScrollArea label={t('state.caption')}>
        <table className="data statevector">
          <caption className="visually-hidden">{t('state.caption')}</caption>
          <thead>
            <tr>
              <th scope="col">{t('state.basis')}</th>
              <th scope="col" className="num">
                {t('state.index')}
              </th>
              <th scope="col">{t('state.amplitude')}</th>
              <th scope="col" className="num">
                {t('state.magnitude')}
              </th>
              <th scope="col" className="num">
                {t('state.phase')}
              </th>
              <th scope="col">{t('state.probability')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([index, re, im]) => {
              const degrees = phaseDegrees(re, im);
              const pi = degrees === undefined ? undefined : phaseAsPi(degrees);
              const p = re * re + im * im;
              return (
                <tr key={index}>
                  <th scope="row" className="ket">
                    {ket(bits(index, sim.qubits))}
                  </th>
                  <td className="num">{index}</td>
                  <td>
                    <span className="amplitude">
                      <Phasor re={re} im={im} />
                      <span className="num">{formatComplex(re, im, language)}</span>
                    </span>
                  </td>
                  <td className="num">{formatDecimal(Math.hypot(re, im), 4, language)}</td>
                  <td className="num">
                    {degrees === undefined ? '—' : `${formatDecimal(degrees, 1, language)}°${pi && pi !== '0' ? ` (${pi})` : ''}`}
                  </td>
                  <td>
                    <span className="bar-cell">
                      <Bar value={p} kind="exact" />
                      <span className="num">{formatPercent(p, language)}</span>
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </ScrollArea>
      <p className="hint">
        {t('state.shown', {
          shown: formatInteger(rows.length, language),
          nonzero: formatInteger(sim.nonZeroAmplitudes, language),
          total: formatInteger(sim.basisStates, language),
        })}{' '}
        {sim.amplitudes.length < sim.nonZeroAmplitudes && t('state.limited', { kept: formatInteger(sim.amplitudes.length, language) })}{' '}
        {t('state.total', { value: formatDecimal(sim.total, 12, language) })}
      </p>
      {rows.length < sim.amplitudes.length && (
        <button type="button" className="secondary" onClick={() => setLimit(limit + PAGE)}>
          {t('state.more')}
        </button>
      )}
    </>
  );
}
