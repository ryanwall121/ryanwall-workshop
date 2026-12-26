// Stylelint: catches CSS mistakes (unknown properties, invalid colors, duplicate or empty rules), not style.
// Real estate CSS is copied from wealthbuilders-tools by the sync script, so it's linted there.
export default {
  extends: ['stylelint-config-recommended'],
  ignoreFiles: ['node_modules/**', 'apps/realestate/**', 'apps/components/public/**', 'test-results/**'],
  rules: {
    // Components reach into their own shadow-free markup with low-specificity :where() on purpose.
    'no-descending-specificity': null,
    // home.css is one file on purpose (fewer render-blocking requests) and keeps each feature's rules
    // together, so a selector can show up in more than one section.
    'no-duplicate-selectors': null,
  },
};
