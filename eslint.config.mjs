import js from '@eslint/js';
import boundaries from 'eslint-plugin-boundaries';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  // docs/(참고자료 원본 스냅샷·문서)는 린트 대상 아님 — 원본 무수정 보관이 원칙
  { ignores: ['**/dist/**', 'node_modules/**', 'playwright-report/**', 'skills/vendored/**', 'docs/**', 'references/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.ts'],
    rules: {
      // no-undef는 tsc가 담당 (TS 파일 DOM 전역 오탐 방지)
      'no-undef': 'off',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
  {
    files: ['apps/*/src/**/*.ts'],
    plugins: { boundaries },
    settings: {
      'boundaries/include': ['apps/*/src/**'],
      'boundaries/elements': [
        { type: 'core', pattern: 'apps/*/src/core/**' },
        { type: 'render', pattern: 'apps/*/src/render/**' },
        { type: 'ui', pattern: 'apps/*/src/ui/**' },
        { type: 'app', pattern: 'apps/*/src', capture: false, mode: 'file' },
      ],
    },
    rules: {
      'boundaries/element-types': [
        'error',
        {
          default: 'disallow',
          rules: [
            { from: 'core', allow: ['core'] },
            { from: 'render', allow: ['core', 'render'] },
            { from: 'ui', allow: ['core', 'ui'] },
            { from: 'app', allow: ['core', 'render', 'ui', 'app'] },
          ],
        },
      ],
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: 'Math.random() 금지 — 주입된 rng만 사용 (헌법 2조)' },
      ],
    },
  },
  {
    files: ['apps/*/src/core/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { paths: [{ name: 'three', message: 'core에서 three 임포트 금지 (헌법 1조)' }] },
      ],
      'no-restricted-globals': [
        'error',
        { name: 'window', message: 'core에서 브라우저 API 금지 (헌법 1조)' },
        { name: 'document', message: 'core에서 브라우저 API 금지 (헌법 1조)' },
      ],
    },
  },
  {
    // 저장소 도구 스크립트 — Node CLI (console/process 사용)
    files: ['scripts/**/*.mjs'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: {
        console: 'readonly',
        process: 'readonly',
        URL: 'readonly',
        Buffer: 'readonly',
        setTimeout: 'readonly',
      },
    },
  },
  {
    files: ['.github/scripts/**/*.mjs', 'eslint.config.mjs'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: {
        console: 'readonly',
        process: 'readonly',
        // smoke.mjs의 page.evaluate 콜백 내 브라우저 전역 (문자열로 전달되어 런타임 충돌 없음)
        window: 'readonly',
        document: 'readonly',
        setTimeout: 'readonly',
      },
    },
  },
);
