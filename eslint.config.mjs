import js from "@eslint/js";
import boundaries from "eslint-plugin-boundaries";

export default [
  js.configs.recommended,
  {
    files: ["apps/*/src/**/*.ts"],
    languageOptions: { ecmaVersion: 2022, sourceType: "module" },
    plugins: { boundaries },
    settings: {
      "boundaries/include": ["apps/*/src/**"],
      "boundaries/elements": [
        { type: "core", pattern: "apps/*/src/core/**" },
        { type: "render", pattern: "apps/*/src/render/**" },
        { type: "ui", pattern: "apps/*/src/ui/**" },
        { type: "app", pattern: "apps/*/src", capture: false, mode: "file" },
      ],
    },
    rules: {
      "boundaries/element-types": [
        "error",
        {
          default: "disallow",
          rules: [
            { from: "core", allow: ["core"] },
            { from: "render", allow: ["core", "render"] },
            { from: "ui", allow: ["core", "ui"] },
            { from: "app", allow: ["core", "render", "ui", "app"] },
          ],
        },
      ],
      "no-restricted-properties": [
        "error",
        { object: "Math", property: "random", message: "Math.random() 금지 — 주입된 rng만 사용 (헌법 2조)" },
      ],
    },
  },
  {
    files: ["apps/*/src/core/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        { paths: [{ name: "three", message: "core에서 three 임포트 금지 (헌법 1조)" }] },
      ],
      "no-restricted-globals": [
        "error",
        { name: "window", message: "core에서 브라우저 API 금지 (헌법 1조)" },
        { name: "document", message: "core에서 브라우저 API 금지 (헌법 1조)" },
      ],
    },
  },
  {
    // 스크립트(.mjs) — node 전역 허용
    files: [".github/scripts/**/*.mjs", "eslint.config.mjs"],
    languageOptions: { ecmaVersion: 2022, sourceType: "module", globals: { console: "readonly", process: "readonly" } },
  },
  { ignores: ["**/dist/**", "node_modules/**", "playwright-report/**", "skills/vendored/**"] },
];
