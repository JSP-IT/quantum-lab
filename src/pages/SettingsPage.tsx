import { useId } from 'react';
import { HARD_MAX_QUBITS, memoryBytes } from '../circuit/types';
import { formatBytes, formatInteger, type Language } from '../i18n/format';
import { useI18n } from '../i18n';
import { ScrollArea } from '../components/ScrollArea';

const MEMORY_ROWS = [4, 8, 12, 16, 20];

interface Props {
  maxQubits: number;
  savedCount: number;
  onLanguage(language: Language): void;
  onMaxQubits(n: number): void;
  onDeleteAll(): void;
}

export function SettingsPage({ maxQubits, savedCount, onLanguage, onMaxQubits, onDeleteAll }: Props) {
  const { t, language } = useI18n();
  const ids = { language: useId(), max: useId(), hint: useId() };
  return (
    <>
      <h1>{t('settings.title')}</h1>

      <section className="panel" aria-labelledby="settings-language">
        <h2 id="settings-language">{t('settings.language')}</h2>
        <div className="field">
          <label htmlFor={ids.language}>{t('settings.language')}</label>
          <select id={ids.language} value={language} onChange={(e) => onLanguage(e.target.value as Language)}>
            <option value="fi" lang="fi">
              Suomi
            </option>
            <option value="en" lang="en">
              English
            </option>
          </select>
        </div>
      </section>

      <section className="panel" aria-labelledby="settings-limits">
        <h2 id="settings-limits">{t('settings.limits')}</h2>
        <div className="field">
          <label htmlFor={ids.max}>{t('settings.maxQubits')}</label>
          <select id={ids.max} value={maxQubits} aria-describedby={ids.hint} onChange={(e) => onMaxQubits(Number(e.target.value))}>
            {Array.from({ length: HARD_MAX_QUBITS }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
          <span id={ids.hint} className="hint">
            {t('settings.maxQubitsHint', { max: HARD_MAX_QUBITS })}
          </span>
        </div>
        <ScrollArea label={t('settings.memoryCaption')}>
          <table className="data memory">
            <caption>{t('settings.memoryCaption')}</caption>
            <thead>
              <tr>
                <th scope="col" className="num">
                  {t('settings.memoryQubits')}
                </th>
                <th scope="col" className="num">
                  {t('settings.memoryStates')}
                </th>
                <th scope="col" className="num">
                  {t('settings.memoryAmplitudes')}
                </th>
                <th scope="col" className="num">
                  {t('settings.memoryTotal')}
                </th>
              </tr>
            </thead>
            <tbody>
              {MEMORY_ROWS.map((n) => {
                const m = memoryBytes(n);
                return (
                  <tr key={n} className={n === maxQubits ? 'current' : undefined}>
                    <th scope="row" className="num">
                      {n}
                    </th>
                    <td className="num">{formatInteger(2 ** n, language)}</td>
                    <td className="num">{formatBytes(m.amplitudes, language)}</td>
                    <td className="num">{formatBytes(m.total, language)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </ScrollArea>
      </section>

      <section className="panel" aria-labelledby="settings-data">
        <h2 id="settings-data">{t('settings.data')}</h2>
        <p>{t('settings.dataText')}</p>
        <button type="button" className="danger" disabled={savedCount === 0} onClick={onDeleteAll}>
          {t('settings.deleteAll')}
        </button>
      </section>

      <section className="panel" aria-labelledby="settings-about">
        <h2 id="settings-about">{t('settings.about')}</h2>
        <p>{t('settings.aboutText', { version: __APP_VERSION__ })}</p>
        <p>
          {t('settings.aboutLicense')}{' '}
          <a href="https://github.com/JSP-IT/quantum-lab" rel="noopener noreferrer">
            {t('app.source')}
          </a>
        </p>
      </section>
    </>
  );
}
