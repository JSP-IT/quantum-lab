import type { ExampleId } from '../circuit/types';
import { EXAMPLE_TEXTS } from '../i18n/examples';
import { useI18n } from '../i18n';
import { Formula } from './Formula';

/** The step-by-step explanation of an example circuit. */
export function ExplanationSteps({ example }: { example: ExampleId }) {
  const { language } = useI18n();
  const text = EXAMPLE_TEXTS[language][example];
  return (
    <>
      <ol className="steps">
        {text.steps.map((step, i) => (
          <li key={i}>
            <p>{step.text}</p>
            {step.formula && (
              <p className="formula-line">
                <Formula formula={step.formula} />
              </p>
            )}
          </li>
        ))}
      </ol>
      <p className="takeaway">{text.takeaway}</p>
    </>
  );
}

export function ExplanationPanel({ example }: { example: ExampleId }) {
  const { language, t } = useI18n();
  const text = EXAMPLE_TEXTS[language][example];
  return (
    <section className="panel explanation" aria-labelledby="explanation-title">
      <h2 id="explanation-title">
        {t('explanation.title')}: {text.title}
      </h2>
      <p>{text.summary}</p>
      <ExplanationSteps example={example} />
    </section>
  );
}
