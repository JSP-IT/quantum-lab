import { symbol } from '../circuit/model';
import { OPERATION_GATES } from '../circuit/types';
import { useI18n, type MessageKey } from '../i18n';
import type { Tool } from './CircuitGrid';

const TOOLS: Tool[] = ['select', ...OPERATION_GATES, 'erase'];

/** The tools as toggle buttons; the chosen one is pressed. Each has a visible symbol and a full name. */
export function GatePalette({ tool, onTool }: { tool: Tool; onTool(tool: Tool): void }) {
  const { t } = useI18n();
  const name = (x: Tool) => (x === 'select' ? t('palette.select') : x === 'erase' ? t('palette.erase') : t(`gate.${x}` as MessageKey));
  const description = (x: Tool) =>
    x === 'select' ? t('palette.selectDescription') : x === 'erase' ? t('palette.eraseDescription') : t(`gate.${x}.description` as MessageKey);
  const active = TOOLS.includes(tool) ? tool : 'select';
  return (
    <section className="palette" aria-labelledby="palette-title">
      <h2 id="palette-title" className="small-heading">
        {t('palette.title')}
      </h2>
      <p className="hint">{t('palette.help')}</p>
      <div className="palette-tools" role="toolbar" aria-labelledby="palette-title">
        {TOOLS.map((x) => (
          <button
            key={x}
            type="button"
            className={`tool tool-${x}`}
            aria-pressed={active === x}
            title={description(x)}
            onClick={() => onTool(x)}
          >
            <span className={`tool-symbol gate-${x}`} aria-hidden="true">
              {x === 'select' ? '↖' : x === 'erase' ? '⌫' : symbol(x)}
            </span>
            <span className="tool-name">{name(x)}</span>
          </button>
        ))}
      </div>
      <p className="tool-description" aria-live="polite">
        {description(active)}
      </p>
    </section>
  );
}
