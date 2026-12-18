import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

export default tseslint.config(
  { ignores: ['**/dist/**', '**/node_modules/**', 'target/**', 'coverage/**', 'release/**', 'playwright-report/**', 'test-results/**', 'scripts/reference/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['scripts/**/*.mjs', 'vite.config.ts', 'playwright.config.ts', 'e2e/**/*.ts'],
    // The screenshot script and the browser tests also run functions inside the browser page.
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
  {
    files: ['src/**/*.{ts,tsx}', 'test/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      // All user text is rendered through React, which escapes it. Raw HTML is never inserted, and imported files are
      // data: nothing is ever evaluated.
      'no-restricted-syntax': [
        'error',
        { selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']", message: 'Raw HTML is not allowed.' },
        { selector: "MemberExpression[property.name='innerHTML']", message: 'Raw HTML is not allowed.' },
        { selector: "MemberExpression[property.name='outerHTML']", message: 'Raw HTML is not allowed.' },
        { selector: "CallExpression[callee.name='eval']", message: 'eval is not allowed.' },
        { selector: "NewExpression[callee.name='Function']", message: 'new Function is not allowed.' },
      ],
    },
  },
  {
    files: ['src/circuit/**/*.ts', 'src/sim/engine.ts'],
    // The circuit model, the file format and the engine wrapper are pure: no user interface or storage.
    rules: {
      'no-restricted-imports': ['error', { patterns: ['react', 'react-dom', '**/storage/**', '**/components/**', '**/pages/**'] }],
    },
  },
  {
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
);
