// Captures the README screenshots, in English (docs/screenshots/) and in Finnish (docs/screenshots/fi/, the same
// file names, views, themes and example circuits), from a running copy of the application:
//   npm run wasm && npm run build && npx vite preview        (port 3313)
//   node scripts/screenshots.mjs http://127.0.0.1:3313/
// Uses playwright-core (installed with @playwright/test) and the locally installed Microsoft Edge (set
// BROWSER_CHANNEL=chrome for Google Chrome). Every run starts from an empty browser profile and uses only the built-in
// example circuits, so both languages show the same circuits, seeds and counts.
import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const base = process.argv[2] ?? 'http://127.0.0.1:3313/';
const root = fileURLToPath(new URL('../docs/screenshots/', import.meta.url));
await mkdir(`${root}fi`, { recursive: true });

const problems = [];
const desktop = { viewport: { width: 1440, height: 1000 } };
const browsers = {};
const browserFor = async (locale) => (browsers[locale] ??= await chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? 'msedge', args: [`--lang=${locale}`] }));

const TEXT = {
  en: {
    locale: 'en-GB',
    open: 'Open in the editor',
    save: 'Save',
    run: 'Run shots',
    shots: 'Shots',
    seed: 'Seed',
    examples: { bell: 'Bell state', ghz: 'GHZ state', hzh: 'Interference: H·Z·H = X' },
    explanation: 'About this example',
  },
  fi: {
    locale: 'fi-FI',
    open: 'Avaa editorissa',
    save: 'Tallenna',
    run: 'Aja toistot',
    shots: 'Toistot',
    seed: 'Siemenluku',
    examples: { bell: 'Bellin tila', ghz: 'GHZ-tila', hzh: 'Interferenssi: H·Z·H = X' },
    explanation: 'Tietoa esimerkistä',
  },
};

async function session(lang, colorScheme = 'light') {
  const { locale } = TEXT[lang];
  const context = await (await browserFor(locale)).newContext({ ...desktop, locale, colorScheme });
  const page = await context.newPage();
  page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && problems.push(`[${lang}] console ${m.type()}: ${m.text()}`));
  page.on('pageerror', (e) => problems.push(`[${lang}] page error: ${e.message}`));
  page.on('response', (r) => r.status() >= 400 && problems.push(`[${lang}] HTTP ${r.status()} ${r.url()}`));
  await page.goto(base);
  await page.waitForSelector('table.probabilities');
  return { context, page };
}

async function save(page, lang, name, options = {}) {
  await page.waitForTimeout(400);
  const path = `${root}${lang === 'fi' ? 'fi/' : ''}${name}`;
  await page.screenshot({ path, fullPage: options.fullPage ?? false });
  console.log('saved', path.slice(root.length));
}

async function openExample(page, lang, id) {
  const text = TEXT[lang];
  await page.goto(`${base}#/examples`);
  await page.getByRole('article', { name: text.examples[id] }).getByRole('button', { name: text.open }).click();
  await page.getByRole('heading', { level: 2, name: `${text.explanation}: ${text.examples[id]}` }).waitFor();
  await page.waitForSelector('table.probabilities');
}

async function runShots(page, lang, shots, seed) {
  const text = TEXT[lang];
  await page.getByLabel(text.shots).fill(String(shots));
  await page.getByLabel(text.seed).fill(String(seed));
  await page.getByRole('button', { name: text.run }).click();
  await page.locator('table.probabilities tbody tr').first().locator('svg.bar-sampled').waitFor();
}

/** Selects a cell of the grid, so that the inspector shows it. */
async function select(page, qubit, step) {
  await page.locator('table.circuit tbody tr').nth(qubit).locator('td.cell').nth(step).focus();
}

for (const lang of ['en', 'fi']) {
  const text = TEXT[lang];

  // The editor with the Bell state and 1,000 seeded shots, light and dark.
  for (const scheme of ['light', 'dark']) {
    const { context, page } = await session(lang, scheme);
    await openExample(page, lang, 'bell');
    await select(page, 0, 1);
    await runShots(page, lang, 1000, 42);
    await save(page, lang, scheme === 'dark' ? 'editor-dark.png' : 'editor.png', { fullPage: true });
    if (scheme === 'dark') {
      // H·Z·H = X with its explanation and state vector, dark.
      await openExample(page, lang, 'hzh');
      await select(page, 0, 1);
      await runShots(page, lang, 1000, 42);
      await save(page, lang, 'interference-dark.png', { fullPage: true });
    }
    await context.close();
  }

  const { context, page } = await session(lang);
  // The examples, with the GHZ explanation open.
  await page.goto(`${base}#/examples`);
  await page.getByRole('article', { name: text.examples.ghz }).locator('summary').click();
  await save(page, lang, 'examples.png');

  // The library with three saved examples.
  for (const id of ['bell', 'ghz', 'hzh']) {
    await openExample(page, lang, id);
    await page.getByRole('button', { name: text.save, exact: true }).click();
    await page.waitForTimeout(200);
  }
  await page.goto(`${base}#/library`);
  await page.waitForSelector('table.library');
  await save(page, lang, 'library.png');

  // The GHZ state with 10,000 seeded shots.
  await openExample(page, lang, 'ghz');
  await select(page, 2, 2);
  await runShots(page, lang, 10000, 7);
  await save(page, lang, 'ghz.png', { fullPage: true });

  await page.goto(`${base}#/settings`);
  await page.waitForSelector('table.memory');
  await save(page, lang, 'settings.png');
  await context.close();
}

for (const b of Object.values(browsers)) await b.close();
if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
