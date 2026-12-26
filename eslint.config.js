// ESLint: catches bugs, not style. Runs in CI ("Lint") and with `npm run lint`.
// Real estate pages are copied from wealthbuilders-tools by the sync script, so they're linted there.
import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['node_modules/', 'test-results/', '.lighthouseci/', 'apps/realestate/', 'apps/components/public/', 'apps/components/wp-block/**/build/'] },
  js.configs.recommended,
  {
    files: ['**/*.{js,mjs}'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: { ...globals.browser } },
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', caughtErrors: 'none', ignoreRestSiblings: true }],
      'no-empty': ['error', { allowEmptyCatch: true }],
      eqeqeq: ['error', 'smart'],
      'no-implicit-globals': 'error',
      'prefer-const': 'error',
      'no-var': 'error',
    },
  },
  // Node scripts, tests and config files.
  {
    files: ['scripts/**', 'test/**', 'apps/*/test/**', 'apps/*/build/**', 'apps/components/wp-block/*.mjs', '*.config.js', '*.cjs', 'apps/components/vite.config.js'],
    languageOptions: { globals: { ...globals.node } },
  },
  { files: ['**/*.cjs'], languageOptions: { sourceType: 'commonjs' } },
  // Web Workers.
  { files: ['**/*worker*.js'], languageOptions: { globals: { ...globals.worker } } },
];
