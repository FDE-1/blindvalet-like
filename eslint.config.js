const airbnbBase = require('eslint-config-airbnb-base');
const importPlugin = require('eslint-plugin-import');

module.exports = [
  {
    files: ['**/*.js'],

    languageOptions: {
      ecmaVersion: 2020,
      sourceType: 'commonjs',
      globals: {
        module: 'readonly',
        exports: 'readonly',
        require: 'readonly',
        __dirname: 'readonly',
        __filename: 'readonly',
      },
    },
    plugins: {
      import: importPlugin,
    },
    
    rules: {
      'no-console': 'off',
      
      'import/no-extraneous-dependencies': ['error', { devDependencies: true }],

      'import/extensions': 'off',
      
      'import/no-unresolved': 'off',

      'max-len': ['error', { 
        code: 120, 
        ignoreUrls: true, 
        ignoreStrings: true, 
        ignoreTemplateLiterals: true, 
        ignoreComments: true 
      }],
      'indent': ['error', 2],
      'no-underscore-dangle': 'off',
    },
  },
];