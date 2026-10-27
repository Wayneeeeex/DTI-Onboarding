module.exports = {
  root: true,
  env: { es2022: true, node: true },
  parserOptions: { ecmaVersion: 'latest', sourceType: 'module' },
  extends: ['eslint:recommended'],
  ignorePatterns: ['dist/', 'node_modules/', 'server/heroai/', 'src/generated/'],
  rules: {
    // Existing UI files contain unused design imports; keep lint focused on
    // correctness until those imports are cleaned up separately.
    'no-unused-vars': 'off',
    'no-empty': ['error', { allowEmptyCatch: true }]
  },
  overrides: [{
    files: ['src/**/*.{js,jsx}', 'tests/ui/**/*.jsx'],
    env: { browser: true, node: false },
    parserOptions: { ecmaFeatures: { jsx: true } },
    plugins: ['react', 'react-hooks'],
    rules: {
      'react/jsx-uses-react': 'error',
      'react/jsx-uses-vars': 'error',
      'react/jsx-no-undef': 'error',
      'react-hooks/rules-of-hooks': 'error'
    }
  }, {
    files: ['tests/ui/**/*.spec.js'],
    env: { browser: true }
  }]
};
