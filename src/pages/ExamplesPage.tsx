import { EXAMPLES } from '../circuit/examples';
import { ket } from '../circuit/labels';
import type { ExampleId } from '../circuit/types';
import { ExplanationSteps } from '../components/Explanation';
import { EXAMPLE_TEXTS } from '../i18n/examples';
import { formatPercent } from '../i18n/format';
import { useI18n } from '../i18n';

export function ExamplesPage({ onOpen }: { onOpen(id: ExampleId): void }) {
  const { t, language } = useI18n();
  return (
    <>
      <h1>{t('examples.title')}</h1>
      <p className="lead">{t('examples.intro')}</p>
      <div className="examples">
        {EXAMPLES.map((e) => {
          const text = EXAMPLE_TEXTS[language][e.id];
          return (
            <article className="panel example" key={e.id} aria-labelledby={`example-${e.id}`}>
              <h2 id={`example-${e.id}`}>{text.title}</h2>
              <p>{text.summary}</p>
              <p className="hint">
                {t('examples.qubits', { count: e.qubits })} · {t('examples.expected')}:{' '}
                {e.expected
                  .map(([label, p]) => `${ket(label)} ${formatPercent(p, language, 0)}`)
                  .join(', ')}
              </p>
              <details>
                <summary>{t('explanation.title')}</summary>
                <ExplanationSteps example={e.id} />
              </details>
              <button type="button" onClick={() => onOpen(e.id)} aria-describedby={`example-${e.id}`}>
                {t('examples.open')}
              </button>
            </article>
          );
        })}
      </div>
    </>
  );
}
