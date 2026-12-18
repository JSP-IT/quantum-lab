import { useRef, useState } from 'react';
import { MAX_FILE_BYTES, parseImport, type ImportIssue } from '../circuit/format';
import type { Circuit } from '../circuit/types';
import { formatDateTime } from '../i18n/format';
import { useI18n, type MessageKey, type Translate } from '../i18n';
import { ScrollArea } from '../components/ScrollArea';

interface Props {
  circuits: Circuit[] | undefined;
  maxQubits: number;
  onOpen(circuit: Circuit): void;
  onExport(circuits: Circuit[]): void;
  onDuplicate(circuit: Circuit): void;
  onDelete(circuit: Circuit): void;
  onImport(circuits: Circuit[]): Promise<void>;
}

/** One import problem as a sentence: where it is, and what is wrong. */
export function issueText(issue: ImportIssue, t: Translate): string {
  const message = t(`import.${issue.code}` as MessageKey, issue.params);
  if (issue.circuit === undefined) return message;
  let where = issue.name ? t('import.where.circuitNamed', { circuit: issue.circuit, name: issue.name }) : t('import.where.circuit', { circuit: issue.circuit });
  if (issue.operation !== undefined) where += `, ${t('import.where.operation', { operation: issue.operation })}`;
  return `${where}: ${message}`;
}

export function LibraryPage({ circuits, maxQubits, onOpen, onExport, onDuplicate, onDelete, onImport }: Props) {
  const { t, language } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  const [issues, setIssues] = useState<ImportIssue[]>([]);

  const readFile = async (file: File) => {
    setIssues([]);
    if (file.size > MAX_FILE_BYTES) {
      setIssues([{ code: 'fileTooLarge', params: { max: '1 MiB' } }]);
      return;
    }
    const result = parseImport(await file.text(), { maxQubits });
    if (!result.ok) {
      setIssues(result.issues);
      return;
    }
    await onImport(result.circuits);
  };

  return (
    <>
      <h1>{t('library.title')}</h1>
      <p className="lead">{t('library.intro')}</p>
      <div className="actions">
        <button type="button" onClick={() => input.current?.click()}>
          {t('library.import')}
        </button>
        <input
          ref={input}
          type="file"
          accept=".json,application/json"
          className="visually-hidden"
          tabIndex={-1}
          aria-label={t('library.import')}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void readFile(file);
          }}
        />
        <button type="button" className="secondary" disabled={!circuits?.length} onClick={() => circuits && onExport(circuits)}>
          {t('library.exportAll')}
        </button>
      </div>

      {issues.length > 0 && (
        <div className="panel error-panel" role="alert">
          <h2 className="small-heading">{t('library.importFailed')}</h2>
          <ul>
            {issues.map((issue, i) => (
              <li key={i}>{issueText(issue, t)}</li>
            ))}
          </ul>
        </div>
      )}

      {circuits === undefined ? (
        <p>{t('app.loading')}</p>
      ) : circuits.length === 0 ? (
        <p className="empty">{t('library.empty')}</p>
      ) : (
        <ScrollArea label={t('library.caption')}>
          <table className="data library">
            <caption className="visually-hidden">{t('library.caption')}</caption>
            <thead>
              <tr>
                <th scope="col">{t('library.name')}</th>
                <th scope="col" className="num">
                  {t('library.qubits')}
                </th>
                <th scope="col" className="num">
                  {t('library.operations')}
                </th>
                <th scope="col" className="num">
                  {t('library.version')}
                </th>
                <th scope="col">{t('library.updated')}</th>
                <th scope="col">{t('library.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {circuits.map((c) => (
                <tr key={c.id}>
                  <th scope="row">{c.name}</th>
                  <td className="num">{c.qubits}</td>
                  <td className="num">{c.operations.length}</td>
                  <td className="num">{c.version}</td>
                  <td>{formatDateTime(c.updatedAt, language)}</td>
                  <td>
                    <div className="row-actions">
                      <button type="button" className="secondary small" aria-label={t('library.openNamed', { name: c.name })} onClick={() => onOpen(c)}>
                        {t('library.open')}
                      </button>
                      <button type="button" className="secondary small" aria-label={t('library.exportNamed', { name: c.name })} onClick={() => onExport([c])}>
                        {t('library.export')}
                      </button>
                      <button type="button" className="secondary small" aria-label={t('library.duplicateNamed', { name: c.name })} onClick={() => onDuplicate(c)}>
                        {t('library.duplicate')}
                      </button>
                      <button type="button" className="danger small" aria-label={t('library.deleteNamed', { name: c.name })} onClick={() => onDelete(c)}>
                        {t('library.delete')}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollArea>
      )}
    </>
  );
}
