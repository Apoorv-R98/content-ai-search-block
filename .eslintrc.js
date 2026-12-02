module.exports = {
  root: true,
  extends: 'airbnb-base',
  env: {
    browser: true,
  },
  parser: '@babel/eslint-parser',
  parserOptions: {
    allowImportExportEverywhere: true,
    sourceType: 'module',
    requireConfigFile: false,
  },
  rules: {
    'import/extensions': ['error', { js: 'always' }], // require js file extensions in imports
    'linebreak-style': ['error', 'unix'], // enforce unix linebreaks
    'no-param-reassign': [2, { props: false }], // allow modifying properties of param
  },
  overrides: [{
    files: ['blocks/content-ai-search/core/*.js', 'blocks/content-ai-search/integrations/*.js', 'blocks/content-ai-search/ui/*.js', 'blocks/content-ai-search/layouts/**/*.js', 'blocks/content-ai-search/themes/*.js'],
    rules: { 'import/prefer-default-export': 'off' },
  }, {
    files: ['playwright.config.mjs', 'test/**/*.mjs'],
    env: { node: true },
    rules: {
      'import/extensions': ['error', 'always', { ignorePackages: true }],
      'import/no-extraneous-dependencies': ['error', { devDependencies: true }],
    },
  }],
};
