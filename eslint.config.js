// Flat config for ESLint v9+
module.exports = [
  {
    ignores: [
      'node_modules/**',
      '.venv/**',
      'data/**',
      '**/__pycache__/**',
      '**/*.min.js',
      'package-lock.json',
      '.git/**',
    ],
  },
  {
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'script',
      globals: {
        require: 'readonly',
        module: 'readonly',
        __dirname: 'readonly',
        process: 'readonly',
        console: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
      },
    },
    rules: {
      // Tightened baseline rules (keep conservative to minimize churn)
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', caughtErrors: 'none' }],
      'no-console': 'off',
      eqeqeq: ['error', 'smart'],
      curly: ['error', 'all'],
      'no-var': 'error',
      'prefer-const': 'warn',
    },
  },
];
