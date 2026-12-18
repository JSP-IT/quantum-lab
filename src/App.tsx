import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { circuitFromExample } from './circuit/examples';
import { exportDocument, fileName } from './circuit/format';
import { emptyCircuit, newId, toSimOps } from './circuit/model';
import { MAX_OPERATIONS, type Circuit, type ExampleId } from './circuit/types';
import { downloadJson } from './download';
import { EXAMPLE_TEXTS } from './i18n/examples';
import type { Language } from './i18n/format';
import { browserLanguage, I18nProvider, translator } from './i18n';
import { EditorPage, type SampleState, type SimState } from './pages/EditorPage';
import { ExamplesPage } from './pages/ExamplesPage';
import { LibraryPage } from './pages/LibraryPage';
import { SettingsPage } from './pages/SettingsPage';
import { hrefOf, routeFromHash, ROUTES, type Route } from './router';
import type { SimClient } from './sim/client';
import { EngineError } from './sim/engine';
import type { CircuitInput } from './sim/protocol';
import * as db from './storage/db';
import { loadDraft, loadPrefs, saveDraft, savePrefs, type Draft, type Prefs } from './storage/prefs';

interface Status {
  message: string;
  kind: 'info' | 'error';
  id: number;
}

const NAV: Record<Route, 'nav.editor' | 'nav.examples' | 'nav.library' | 'nav.settings'> = {
  editor: 'nav.editor',
  examples: 'nav.examples',
  library: 'nav.library',
  settings: 'nav.settings',
};

function firstDraft(language: Language): Draft {
  return loadDraft() ?? { circuit: circuitFromExample('bell', EXAMPLE_TEXTS[language].bell.title), dirty: false };
}

export function App({ client }: { client: SimClient }) {
  const [prefs, setPrefs] = useState<Prefs>(() => loadPrefs(browserLanguage()));
  const t = useMemo(() => translator(prefs.language), [prefs.language]);
  const [route, setRoute] = useState<Route>(() => routeFromHash(location.hash));
  const [draft, setDraft] = useState<Draft>(() => firstDraft(prefs.language));
  const [library, setLibrary] = useState<Circuit[]>();
  const [status, setStatus] = useState<Status>();
  const [sim, setSim] = useState<SimState>({ running: false, slow: false });
  const [sampling, setSampling] = useState<SampleState>({ running: false, done: 0, total: 0 });
  const [simNonce, setSimNonce] = useState(0);
  const simRequest = useRef(0);
  const main = useRef<HTMLElement>(null);
  const firstRoute = useRef(true);
  const circuit = draft.circuit;

  const announce = useCallback((message: string, kind: Status['kind'] = 'info') => {
    setStatus((s) => ({ message, kind, id: (s?.id ?? 0) + 1 }));
  }, []);

  // Preferences, language and the draft are kept in the browser.
  useEffect(() => savePrefs(prefs), [prefs]);
  useEffect(() => saveDraft(draft), [draft]);
  useEffect(() => {
    document.documentElement.lang = prefs.language;
    document.title = t('app.name');
  }, [prefs.language, t]);

  useEffect(() => {
    const onHash = () => setRoute(routeFromHash(location.hash));
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  useEffect(() => {
    if (firstRoute.current) {
      firstRoute.current = false;
      return;
    }
    main.current?.focus();
  }, [route]);

  const reload = useCallback(async () => {
    try {
      setLibrary(await db.listCircuits());
    } catch (e) {
      setLibrary([]);
      announce(t('app.storageError', { message: e instanceof Error ? e.message : String(e) }), 'error');
    }
  }, [announce, t]);
  useEffect(() => {
    void reload();
    // Only once: later changes call reload themselves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The simulator input, and a key that changes exactly when the simulation would.
  const input: CircuitInput = useMemo(
    () => ({ qubits: circuit.qubits, ops: Array.from(toSimOps(circuit)), limits: { maxQubits: prefs.maxQubits, maxOperations: MAX_OPERATIONS } }),
    [circuit, prefs.maxQubits],
  );
  const circuitKey = useMemo(() => JSON.stringify(input), [input]);

  // Simulate every change, shortly after it; a newer change supersedes a simulation that has not finished.
  useEffect(() => {
    const request = ++simRequest.current;
    const parsed = JSON.parse(circuitKey) as CircuitInput;
    let slowTimer: ReturnType<typeof setTimeout> | undefined;
    const timer = setTimeout(() => {
      setSim((s) => ({ ...s, running: true, slow: false }));
      slowTimer = setTimeout(() => request === simRequest.current && setSim((s) => ({ ...s, slow: true })), 400);
      client
        .simulate(parsed)
        .then(({ result, ms }) => {
          if (request === simRequest.current) setSim({ result, ms, running: false, slow: false });
        })
        .catch((e: unknown) => {
          if (request !== simRequest.current) return;
          const error = e instanceof EngineError ? e.info : { code: 'crashed' as const, detail: String(e) };
          setSim({ running: false, slow: false, error });
        })
        .finally(() => clearTimeout(slowTimer));
    }, 40);
    return () => {
      clearTimeout(timer);
      clearTimeout(slowTimer);
    };
  }, [circuitKey, client, simNonce]);

  useEffect(() => () => client.dispose(), [client]);

  const change = useCallback((c: Circuit) => setDraft({ circuit: c, dirty: true }), []);

  const confirmDiscard = () => !draft.dirty || window.confirm(t('editor.confirmDiscard', { name: circuit.name }));

  const go = (r: Route) => {
    location.hash = hrefOf(r);
    setRoute(r);
  };

  const open = (c: Circuit, message: string) => {
    setDraft({ circuit: c, dirty: false });
    setSampling({ running: false, done: 0, total: 0 });
    go('editor');
    announce(message);
  };

  const save = async () => {
    try {
      const saved = await db.saveCircuit({ ...circuit, name: circuit.name.trim() || t('editor.untitled') });
      setDraft({ circuit: saved, dirty: false });
      await reload();
      announce(t('editor.savedMessage', { name: saved.name }));
    } catch (e) {
      announce(t('app.storageError', { message: e instanceof Error ? e.message : String(e) }), 'error');
    }
  };

  const exportCircuits = (list: Circuit[], name: string) => {
    downloadJson(fileName(name), exportDocument(list, __APP_VERSION__));
  };

  const runShots = () => {
    if (sampling.running) return;
    const key = circuitKey;
    setSampling({ running: true, done: 0, total: circuit.shots });
    client
      .sample(input, circuit.shots, circuit.seed, (done, total) => setSampling((s) => (s.running ? { ...s, done, total } : s)))
      .then(({ result, ms }) => setSampling({ running: false, done: result.shots, total: result.shots, result, ms, key }))
      .catch((e: unknown) => {
        const error = e instanceof EngineError ? e.info : { code: 'crashed' as const, detail: String(e) };
        setSampling(error.code === 'cancelled' ? { running: false, done: 0, total: 0, cancelled: true } : { running: false, done: 0, total: 0, error });
      });
  };

  const cancel = () => {
    client.cancel();
    // Ending the worker also ends a simulation in progress: run it again on the new worker.
    setSimNonce((n) => n + 1);
  };

  const inLibrary = library?.some((c) => c.id === circuit.id) ?? false;

  let page;
  if (route === 'examples') {
    page = (
      <ExamplesPage
        onOpen={(id: ExampleId) => {
          if (!confirmDiscard()) return;
          const title = EXAMPLE_TEXTS[prefs.language][id].title;
          open(circuitFromExample(id, title), t('examples.opened', { name: title }));
        }}
      />
    );
  } else if (route === 'library') {
    page = (
      <LibraryPage
        circuits={library}
        maxQubits={prefs.maxQubits}
        onOpen={(c) => {
          if (c.id !== circuit.id && !confirmDiscard()) return;
          open(c, t('library.opened', { name: c.name }));
        }}
        onExport={(list) => exportCircuits(list, list.length === 1 ? list[0]!.name : 'library')}
        onDuplicate={async (c) => {
          const now = new Date().toISOString();
          await db.saveCircuit({ ...c, id: newId(), version: 1, name: t('library.copyName', { name: c.name }).slice(0, 100), createdAt: now, updatedAt: now });
          await reload();
        }}
        onDelete={async (c) => {
          if (!window.confirm(t('library.confirmDelete', { name: c.name }))) return;
          await db.deleteCircuit(c.id);
          if (c.id === circuit.id) setDraft((d) => ({ ...d, dirty: true }));
          await reload();
          announce(t('library.deleted', { name: c.name }));
        }}
        onImport={async (list) => {
          try {
            const { added, renamed } = await db.importCircuits(list);
            await reload();
            announce(`${t('library.imported', { count: added.length })}${renamed ? ` ${t('library.renamed', { count: renamed })}` : ''}`);
          } catch (e) {
            announce(t('app.storageError', { message: e instanceof Error ? e.message : String(e) }), 'error');
          }
        }}
      />
    );
  } else if (route === 'settings') {
    page = (
      <SettingsPage
        maxQubits={prefs.maxQubits}
        savedCount={library?.length ?? 0}
        onLanguage={(language) => setPrefs((p) => ({ ...p, language }))}
        onMaxQubits={(n) => {
          setPrefs((p) => ({ ...p, maxQubits: n }));
          announce(translator(prefs.language)('settings.maxQubitsSaved', { max: n }));
        }}
        onDeleteAll={async () => {
          if (!window.confirm(t('settings.confirmDeleteAll', { count: library?.length ?? 0 }))) return;
          await db.deleteAll();
          setDraft((d) => ({ ...d, dirty: true }));
          await reload();
          announce(t('settings.deletedAll'));
        }}
      />
    );
  } else {
    page = (
      <EditorPage
        circuit={circuit}
        circuitKey={circuitKey}
        dirty={draft.dirty}
        inLibrary={inLibrary}
        maxQubits={prefs.maxQubits}
        sim={sim}
        sampling={sampling}
        onChange={change}
        onNew={() => {
          if (!confirmDiscard()) return;
          setDraft({ circuit: emptyCircuit(t('editor.untitled'), 2), dirty: false });
          setSampling({ running: false, done: 0, total: 0 });
        }}
        onSave={() => void save()}
        onExport={() => {
          exportCircuits([circuit], circuit.name);
          announce(t('editor.exported', { name: circuit.name }));
        }}
        onRunShots={runShots}
        onCancelSimulation={cancel}
        onCancelSampling={cancel}
        announce={announce}
      />
    );
  }

  return (
    <I18nProvider language={prefs.language}>
      <a className="skip-link" href="#main" onClick={(e) => (e.preventDefault(), main.current?.focus())}>
        {t('app.skip')}
      </a>
      <header className="app-header">
        <a className="brand" href="#/">
          <svg className="brand-icon" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
            <rect width="64" height="64" rx="14" className="brand-bg" />
            <path d="M8 22h48M8 42h48" className="brand-wire" />
            <rect x="14" y="12" width="20" height="20" rx="4" className="brand-gate" />
            <path d="M19 17v10M29 17v10M19 22h10" className="brand-h" />
            <path d="M46 22v20" className="brand-line" />
            <circle cx="46" cy="22" r="4" className="brand-dot" />
            <circle cx="46" cy="42" r="7" className="brand-target" />
            <path d="M39 42h14" className="brand-line" />
          </svg>
          <span className="brand-name">{t('app.name')}</span>
          <span className="brand-tagline">{t('app.tagline')}</span>
        </a>
        <nav aria-label={t('nav.main')}>
          <ul>
            {ROUTES.map((r) => (
              <li key={r}>
                <a href={hrefOf(r)} aria-current={route === r ? 'page' : undefined}>
                  {t(NAV[r])}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <label className="language">
          <span>{t('language.label')}</span>
          <select value={prefs.language} onChange={(e) => setPrefs((p) => ({ ...p, language: e.target.value as Language }))}>
            <option value="fi" lang="fi">
              Suomi
            </option>
            <option value="en" lang="en">
              English
            </option>
          </select>
        </label>
      </header>
      <p className="notice" role="note">
        {t('app.notice')}
      </p>
      <div className={`status-bar ${status?.kind === 'error' ? 'status-error' : ''}`} role="status" aria-live="polite">
        {status && <span key={status.id}>{status.message}</span>}
      </div>
      <main id="main" ref={main} tabIndex={-1}>
        {page}
      </main>
      <footer className="app-footer">
        <span>{t('app.footer', { version: __APP_VERSION__ })}</span>
        <a href="https://github.com/JSP-IT/quantum-lab" rel="noopener noreferrer">
          {t('app.source')}
        </a>
      </footer>
    </I18nProvider>
  );
}
