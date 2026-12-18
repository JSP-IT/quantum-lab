import type { Formula as FormulaText } from '../i18n/examples';

/**
 * A formula in ket notation. Screen readers get the spoken form (role="img" with a label), because symbols such as
 * ⟩ and √ are read inconsistently; the visual text is hidden from them.
 */
export function Formula({ formula }: { formula: FormulaText }) {
  return (
    <span className="formula" role="img" aria-label={formula.spoken}>
      <span aria-hidden="true">{formula.visual}</span>
    </span>
  );
}
