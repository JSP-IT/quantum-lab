import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { expect, test, type Page } from '@playwright/test';

const require = createRequire(import.meta.url);
const AXE = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const PAGES = ['', 'examples', 'library', 'settings'];

/** Console errors and Content-Security-Policy violations fail the test. */
function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  return errors;
}

/** The rows of the probability table: outcome, probability, count. */
async function probabilityRows(page: Page): Promise<string[][]> {
  const table = page.locator('table.probabilities');
  await expect(table).toBeVisible();
  return table.locator('tbody tr').evaluateAll((rows) =>
    rows.map((r) => [...r.querySelectorAll('th, td')].slice(0, 3).map((c) => (c.textContent ?? '').replace(/\s+/g, ' ').trim())),
  );
}

async function newCircuit(page: Page) {
  await page.goto('./');
  await page.getByRole('button', { name: 'New circuit' }).click();
  await expect(page.getByRole('grid')).toHaveAccessibleName('Circuit, 2 qubits and 8 steps');
}

test('builds a Bell circuit with the mouse and shows its histogram', async ({ page }) => {
  const errors = watchErrors(page);
  await newCircuit(page);
  await page.getByRole('button', { name: 'Hadamard' }).click();
  await page.getByRole('gridcell', { name: 'q0, step 1, empty' }).click();
  await page.getByRole('button', { name: 'CNOT', exact: true }).click();
  await page.getByRole('gridcell', { name: 'q0, step 2, empty' }).click();
  await expect(page.getByRole('gridcell', { name: 'q1, step 2, CNOT target, control q0' })).toBeVisible();

  await expect.poll(() => probabilityRows(page)).toEqual([
    ['|00⟩', '50.00%', 'not run'],
    ['|11⟩', '50.00%', 'not run'],
  ]);
  // The state vector: (|00⟩ + |11⟩)/√2.
  const state = page.locator('table.statevector tbody tr');
  await expect(state).toHaveCount(2);
  await expect(state.first()).toContainText('0.7071 + 0.0000i');

  // Seeded sampling: 1,000 shots, only 00 and 11, and the same counts again with the same seed.
  await page.getByLabel('Shots').fill('1000');
  await page.getByLabel('Seed').fill('42');
  await page.getByRole('button', { name: 'Run shots' }).click();
  await expect(page.getByText('1,000 shots with seed 42')).toBeVisible();
  const first = await probabilityRows(page);
  const counts = first.map((r) => Number(r[2]!.replace(/,/g, '')));
  expect(counts.reduce((a, b) => a + b, 0)).toBe(1000);
  expect(counts.every((c) => c > 400 && c < 600)).toBe(true);
  await page.getByRole('button', { name: 'Run shots' }).click();
  await expect(page.getByText('1,000 shots with seed 42')).toBeVisible();
  expect(await probabilityRows(page)).toEqual(first);

  // A change makes the counts stale.
  await page.getByRole('button', { name: 'Pauli-X (NOT)' }).click();
  await page.getByRole('gridcell', { name: 'q1, step 3, empty' }).click();
  await expect(page.getByText('The circuit has changed since the last run.')).toBeVisible();
  await expect.poll(() => probabilityRows(page)).toEqual([
    ['|01⟩', '50.00%', 'not run'],
    ['|10⟩', '50.00%', 'not run'],
  ]);
  expect(errors).toEqual([]);
});

test('builds a circuit with the keyboard alone', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('./');
  // The skip link is the first stop and moves to the content.
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('main')).toBeFocused();
  await newCircuit(page);

  const start = page.getByRole('gridcell', { name: 'q0, step 1, empty' });
  await start.focus();
  await page.keyboard.press('h');
  await expect(page.getByRole('gridcell', { name: 'q0, step 1, Hadamard' })).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('c');
  await expect(page.getByRole('gridcell', { name: 'q0, step 2, CNOT control, target q1' })).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('m');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('m');
  await expect(page.getByRole('gridcell', { name: 'q1, step 3, measurement' })).toBeFocused();
  await expect.poll(() => probabilityRows(page)).toEqual([
    ['|00⟩', '50.00%', 'not run'],
    ['|11⟩', '50.00%', 'not run'],
  ]);

  // A gate after a measurement is refused with an explanation.
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('x');
  await expect(page.getByRole('status').filter({ hasText: 'q1 is measured at step 3' })).toBeVisible();
  // Delete removes; the CNOT's target can be changed in the inspector.
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Delete');
  await expect(page.getByRole('gridcell', { name: 'q1, step 3, empty' })).toBeFocused();
  expect(errors).toEqual([]);
});

test('opens the examples and gives the probabilities their explanations derive', async ({ page }) => {
  const errors = watchErrors(page);
  const expected: Record<string, string[][]> = {
    'Bell state': [
      ['|00⟩', '50.00%'],
      ['|11⟩', '50.00%'],
    ],
    'GHZ state': [
      ['|000⟩', '50.00%'],
      ['|111⟩', '50.00%'],
    ],
    'Interference: H·H = I': [['|0⟩', '100.00%']],
    'Interference: H·Z·H = X': [['|1⟩', '100.00%']],
    'Qubit order': [['|001⟩', '100.00%']],
  };
  for (const [title, rows] of Object.entries(expected)) {
    await page.goto('./#/examples');
    const card = page.getByRole('article', { name: title });
    await card.getByRole('button', { name: 'Open in the editor' }).click();
    await expect(page.getByRole('heading', { level: 2, name: `About this example: ${title}` })).toBeVisible();
    await expect.poll(async () => (await probabilityRows(page)).map((r) => r.slice(0, 2))).toEqual(rows);
  }
  // The formulas have a spoken form for screen readers.
  await expect(page.getByRole('img', { name: 'X on qubit zero applied to ket zero zero zero equals ket zero zero one' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('saves circuits in the library, exports them and imports them again', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('./');
  await page.getByLabel('Circuit name').fill('My Bell pair');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('“My Bell pair” was saved in the library.')).toBeVisible();
  await expect(page.getByText('Saved in the library', { exact: true })).toBeVisible();

  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Library' }).click();
  await expect(page.getByRole('rowheader', { name: 'My Bell pair' })).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export My Bell pair' }).click()]);
  const path = await download.path();
  const doc = JSON.parse(readFileSync(path, 'utf8'));
  expect(doc).toMatchObject({ format: 'quantum-lab-circuits', formatVersion: 1, app: 'quantum-lab', counts: { circuits: 1 } });
  expect(doc.data.circuits[0]).toMatchObject({ name: 'My Bell pair', qubits: 2, version: 1 });

  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Delete My Bell pair' }).click();
  await expect(page.getByText('No saved circuits yet.')).toBeVisible();

  await page.locator('input[type=file]').setInputFiles(path);
  await expect(page.getByText('Circuits imported: 1.')).toBeVisible();
  await expect(page.getByRole('rowheader', { name: 'My Bell pair' })).toBeVisible();

  // The library survives a reload, and a circuit opens in the editor.
  await page.reload();
  await page.getByRole('button', { name: 'Open My Bell pair' }).click();
  await expect(page.getByLabel('Circuit name')).toHaveValue('My Bell pair');
  expect(errors).toEqual([]);
});

test('refuses an imported file with an unsupported gate, with a clear message', async ({ page }) => {
  await page.goto('./#/library');
  const file = {
    format: 'quantum-lab-circuits',
    formatVersion: 1,
    data: { circuits: [{ name: 'Toffoli', qubits: 3, operations: [{ step: 0, gate: 'ccx', target: 2 }] }] },
  };
  await page.locator('input[type=file]').setInputFiles({ name: 'toffoli.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) });
  const alert = page.getByRole('alert');
  await expect(alert).toContainText('The file was not imported. Nothing was changed.');
  await expect(alert).toContainText('Circuit 1 (“Toffoli”), operation 1: the gate “ccx” is not supported. Supported: x, y, z, h, s, t, cx, measure.');
  await expect(page.getByText('No saved circuits yet.')).toBeVisible();
});

test('switches to Finnish and keeps the choice', async ({ page }) => {
  await page.goto('./');
  await page.getByLabel('Language').first().selectOption('fi');
  await expect(page.getByRole('heading', { level: 1, name: 'Piirieditori' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'fi');
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Piirieditori' })).toBeVisible();
  // Decimal commas in Finnish.
  await expect.poll(async () => (await probabilityRows(page))[0]?.[1]).toBe('50,00 %');
});

test('keeps working offline after the first visit', async ({ page, context }) => {
  await page.goto('./');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Circuit editor' })).toBeVisible();
  await expect.poll(() => probabilityRows(page)).toHaveLength(2);
  await context.setOffline(false);
});

test('serves the strict Content-Security-Policy', async ({ request }) => {
  const response = await request.get('./');
  const csp = response.headers()['content-security-policy'] ?? '';
  expect(csp).toContain("script-src 'self' 'wasm-unsafe-eval'");
  expect(csp).not.toContain('unsafe-inline');
  expect(csp).not.toContain("'unsafe-eval'");
});

for (const scheme of ['light', 'dark'] as const) {
  for (const language of ['en-GB', 'fi-FI']) {
    test(`has no accessibility violations (${scheme}, ${language})`, async ({ browser }) => {
      // axe is injected as a script, which the page's Content-Security-Policy would refuse.
      const context = await browser.newContext({ colorScheme: scheme, locale: language, bypassCSP: true });
      const page = await context.newPage();
      await page.goto('./');
      await expect(page.locator('table.probabilities')).toBeVisible();
      for (const path of PAGES) {
        await page.goto(`./#/${path}`);
        await expect(page.locator('main h1')).toHaveCount(1);
        if (path === '') {
          await expect(page.locator('table.probabilities')).toBeVisible();
          await page.getByRole('button', { name: language === 'fi-FI' ? 'Aja toistot' : 'Run shots' }).click();
          await expect(page.locator('table.probabilities tbody tr').first().locator('svg.bar-sampled')).toBeVisible();
        }
        if (path === 'examples') await page.locator('details summary').first().click();
        await page.addScriptTag({ content: AXE });
        const result = await page.evaluate(async () => {
          const axe = (window as unknown as { axe: { run: (c: unknown, o: unknown) => Promise<{ violations: { id: string; nodes: { target: string[]; failureSummary: string }[] }[] }> } }).axe;
          return axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } });
        });
        const violations = result.violations.map((v) => `${path || 'editor'}: ${v.id} ${v.nodes.map((n) => `${n.target.join(' ')} (${n.failureSummary})`).join('; ')}`);
        expect(violations).toEqual([]);
      }
      await context.close();
    });
  }
}
