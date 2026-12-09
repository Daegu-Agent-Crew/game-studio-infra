#!/usr/bin/env node
// style-pack verify — skills/style-packs/<slug>/ 가 계약(docs/style-pipeline-contract.md)을 지키는지
// 오프라인·결정론으로 검사한다. 네트워크·upstream 체크아웃 없이 커밋된 팩만 본다.
//
// 검사 항목
//   1. 파일 구성: 계약 밖 파일 없음, 필수 7종 존재
//   2. source.json: 스키마·소스 커밋·파일별 sha256 이 실제 파일과 일치
//   3. tokens.json ↔ shader-tokens.glsl: 셀 밴드·림·블룸 상수와 팔레트 vec3가 서로 맞음
//   4. prompts.json: 스타일 잠금·네거티브·팔레트·4개 카테고리
//   5. verification-summary.json: PASS, 체크 전부 ok, 체크별 한계 = 계약 매핑값
//   6. qa-thresholds.json: style-packs.defaults = 계약 매핑, packs.<slug> pin = source.json.ref
//
// 사용:
//   node scripts/verify-style-pack.mjs            # skills/style-packs/* 전부
//   node scripts/verify-style-pack.mjs --slug zelda-botw
//   node scripts/verify-style-pack.mjs --json

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  ALLOWED_PACK_FILES,
  COPIED_FILES,
  METRIC_MAP,
  PROMPT_CATEGORIES,
  byCheck,
  defaultThresholds,
} from './style-threshold-map.mjs';

export const PACK_ROOT = 'skills/style-packs';

const sha256 = (buffer) => crypto.createHash('sha256').update(buffer).digest('hex');

function readJson(file, errors, label) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    errors.push(`${label}: 읽기/파싱 실패 (${error.message})`);
    return null;
  }
}

function checkFileSet(packDir, errors) {
  const files = fs
    .readdirSync(packDir, { recursive: true })
    .map((item) => item.toString().replaceAll(path.sep, '/'))
    .filter((item) => fs.statSync(path.join(packDir, item)).isFile())
    .sort();
  const extra = files.filter((item) => !ALLOWED_PACK_FILES.includes(item));
  if (extra.length) errors.push(`계약 밖 파일: ${extra.join(', ')}`);
  for (const required of [...COPIED_FILES, 'verification-summary.json', 'source.json', 'PACK.md']) {
    if (!files.includes(required)) errors.push(`필수 파일 없음: ${required}`);
  }
  return files;
}

function checkSource(packDir, source, errors) {
  if (!source) return null;
  if (source.schema !== 'game-studio-infra/style-pack-source@1') {
    errors.push(`source.json schema 불일치: ${source.schema}`);
  }
  const ref = source.source && source.source.ref;
  if (!ref || !/^[0-9a-f]{40}$/.test(ref)) errors.push(`source.json source.ref 가 40자 커밋 해시가 아니다: ${ref}`);
  if (!source.source || !source.source.repo) errors.push('source.json source.repo 가 없다');
  if (!Array.isArray(source.files) || source.files.length !== COPIED_FILES.length) {
    errors.push(`source.json files 는 복사본 ${COPIED_FILES.length}개를 나열해야 한다`);
    return source;
  }
  for (const entry of source.files) {
    if (!COPIED_FILES.includes(entry.path)) {
      errors.push(`source.json files 에 계약 밖 경로: ${entry.path}`);
      continue;
    }
    const file = path.join(packDir, entry.path);
    if (!fs.existsSync(file)) {
      errors.push(`source.json 이 가리키는 파일 없음: ${entry.path}`);
      continue;
    }
    const actual = sha256(fs.readFileSync(file));
    if (actual !== entry.sha256) {
      errors.push(`sha256 불일치: ${entry.path} (source ${entry.sha256.slice(0, 12)}… ≠ 실제 ${actual.slice(0, 12)}…)`);
    }
  }
  return source;
}

function checkTokensAndShader(packDir, errors) {
  const tokens = readJson(path.join(packDir, 'assets/tokens.json'), errors, 'assets/tokens.json');
  const shader = fs.existsSync(path.join(packDir, 'assets/shader-tokens.glsl'))
    ? fs.readFileSync(path.join(packDir, 'assets/shader-tokens.glsl'), 'utf8')
    : '';
  if (!tokens) return null;
  if (!shader) {
    errors.push('assets/shader-tokens.glsl 없음');
    return tokens;
  }
  const palette = tokens.palette || {};
  const lighting = tokens.lighting || {};

  const define = (name) => {
    const match = new RegExp(`#define ${name} ([0-9.]+)`).exec(shader);
    return match ? Number(match[1]) : null;
  };
  const near = (label, shaderValue, tokenValue, tolerance) => {
    if (shaderValue === null) {
      errors.push(`shader-tokens.glsl: ${label} 상수 없음`);
      return;
    }
    if (typeof tokenValue !== 'number' || Math.abs(shaderValue - tokenValue) > tolerance) {
      errors.push(`shader ↔ tokens 불일치: ${label} shader=${shaderValue} tokens=${tokenValue}`);
    }
  };
  const bands = define('STYLE_CEL_BANDS');
  if (bands === null || bands !== lighting.cel_bands) {
    errors.push(`shader ↔ tokens 불일치: STYLE_CEL_BANDS shader=${bands} tokens=${lighting.cel_bands}`);
  }
  near('STYLE_RIM_STRENGTH', define('STYLE_RIM_STRENGTH'), lighting.rim_strength, 0.0051);
  near('STYLE_BLOOM_THRESHOLD', define('STYLE_BLOOM_THRESHOLD'), lighting.bloom_threshold, 0.0051);
  near('STYLE_BLOOM_STRENGTH', define('STYLE_BLOOM_STRENGTH'), lighting.bloom_strength, 0.0051);

  const shaderVec = (name) => {
    const match = new RegExp(`const vec3 ${name}\\s*= vec3\\(([^)]+)\\)`).exec(shader);
    if (!match) return null;
    return match[1].split(',').map((part) => Number(part.trim()));
  };
  const hexOf = (vec) =>
    `#${vec
      .map((channel) => Math.round(channel * 255).toString(16).padStart(2, '0'))
      .join('')}`.toLowerCase();
  for (const [role, hex] of Object.entries(palette)) {
    const vec = shaderVec(`STYLE_${role.toUpperCase()}`);
    if (!vec) {
      errors.push(`shader-tokens.glsl: STYLE_${role.toUpperCase()} vec3 없음 (tokens.palette.${role})`);
      continue;
    }
    if (hexOf(vec) !== String(hex).toLowerCase()) {
      errors.push(`팔레트 불일치: tokens.palette.${role}=${hex} ≠ shader ${hexOf(vec)}`);
    }
  }
  return tokens;
}

function checkPrompts(packDir, errors) {
  const prompts = readJson(path.join(packDir, 'prompts/prompts.json'), errors, 'prompts/prompts.json');
  if (!prompts) return;
  if (!prompts.style_lock || !String(prompts.style_lock.text || '').trim()) {
    errors.push('prompts.json style_lock.text 가 비었다');
  }
  if (!String(prompts.negative_prompt || '').trim()) errors.push('prompts.json negative_prompt 가 비었다');
  if (!prompts.palette_hex || !Object.keys(prompts.palette_hex).length) {
    errors.push('prompts.json palette_hex 가 비었다');
  }
  const categories = prompts.categories || {};
  for (const name of PROMPT_CATEGORIES) {
    const entries = categories[name];
    if (!Array.isArray(entries) || entries.length === 0) {
      errors.push(`prompts.json categories.${name} 가 비었다`);
      continue;
    }
    for (const entry of entries) {
      if (!String(entry.prompt || '').trim()) errors.push(`prompts.json ${name}.${entry.id || '?'} prompt 비었다`);
      if (!String(entry.negative_prompt || '').trim()) {
        errors.push(`prompts.json ${name}.${entry.id || '?'} negative_prompt 비었다`);
      }
    }
  }
}

function checkSummary(packDir, errors) {
  const summary = readJson(path.join(packDir, 'verification-summary.json'), errors, 'verification-summary.json');
  if (!summary) return null;
  if (summary.passed !== true) errors.push(`검증 PASS 가 아닌 팩이다 (passed=${summary.passed}, score=${summary.score})`);
  const checks = Array.isArray(summary.checks) ? summary.checks : [];
  if (!checks.length) errors.push('verification-summary.json checks 가 비었다');
  for (const check of checks) {
    if (check.ok !== true) errors.push(`실패 체크가 남아 있다: ${check.name}=${check.value} (limit ${check.limit})`);
    const mapped = byCheck.get(check.name);
    if (!mapped) continue;
    const expected = mapped.value;
    const actual = check.limit;
    const same = Array.isArray(expected)
      ? Array.isArray(actual) && expected.every((value, index) => value === actual[index])
      : actual === expected;
    if (!same) {
      errors.push(
        `임계값 충돌: ${check.name} 한계 ${JSON.stringify(actual)} ≠ 계약 ${mapped.infra} ${JSON.stringify(expected)}`,
      );
    }
  }
  return summary;
}

function checkThresholdTable(root, slug, source, errors) {
  const tablePath = path.join(root, 'qa-thresholds.json');
  const table = readJson(tablePath, errors, 'qa-thresholds.json');
  if (!table) return;
  const stylePacks = table['style-packs'];
  if (!stylePacks) {
    errors.push('qa-thresholds.json 에 style-packs 블록이 없다');
    return;
  }
  const expected = defaultThresholds();
  for (const [key, value] of Object.entries(expected)) {
    const actual = (stylePacks.defaults || {})[key];
    const same = Array.isArray(value)
      ? Array.isArray(actual) && value.every((item, index) => item === actual[index])
      : actual === value;
    if (!same) errors.push(`style-packs.defaults.${key}=${JSON.stringify(actual)} ≠ 계약 ${JSON.stringify(value)}`);
  }
  const entry = (stylePacks.packs || {})[slug];
  if (!entry) {
    errors.push(`style-packs.packs.${slug} 가 qa-thresholds.json 에 없다`);
    return;
  }
  const ref = source && source.source && source.source.ref;
  if (entry.sourceCommit !== ref) {
    errors.push(`pin 불일치: qa-thresholds packs.${slug}.sourceCommit=${entry.sourceCommit} ≠ source.json.ref=${ref}`);
  }
  if (entry.source !== (source && source.source && source.source.repo)) {
    errors.push(`pin 불일치: qa-thresholds packs.${slug}.source=${entry.source} ≠ source.json.source.repo`);
  }
  if (entry.contractVersion && entry.contractVersion !== source.contractVersion) {
    errors.push(`contractVersion 불일치: qa ${entry.contractVersion} ≠ source.json ${source.contractVersion}`);
  }
}

export function verifyPack(root, slug) {
  const packDir = path.join(root, PACK_ROOT, slug);
  const errors = [];
  if (!fs.existsSync(packDir)) return { slug, ok: false, errors: [`팩 디렉터리 없음: ${PACK_ROOT}/${slug}`] };
  checkFileSet(packDir, errors);
  const source = checkSource(packDir, readJson(path.join(packDir, 'source.json'), errors, 'source.json'), errors);
  checkTokensAndShader(packDir, errors);
  checkPrompts(packDir, errors);
  checkSummary(packDir, errors);
  checkThresholdTable(root, slug, source, errors);
  return { slug, ok: errors.length === 0, errors };
}

export function verifyAll(root) {
  const dir = path.join(root, PACK_ROOT);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
    .map((slug) => verifyPack(root, slug));
}

function parseArgs(argv) {
  const options = { root: process.cwd(), slug: '', json: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--slug') {
      options.slug = argv[i + 1] || '';
      i += 1;
    } else if (arg === '--root') {
      options.root = argv[i + 1] || options.root;
      i += 1;
    } else if (arg === '--json') {
      options.json = true;
    } else if (arg === '--help' || arg === '-h') {
      console.log('Usage: node scripts/verify-style-pack.mjs [--slug SLUG] [--root DIR] [--json]');
      process.exit(0);
    } else {
      console.error(`verify-style-pack: 알 수 없는 인자 ${arg}`);
      process.exit(2);
    }
  }
  return options;
}

export function main(argv) {
  const options = parseArgs(argv);
  const root = path.resolve(options.root);
  const results = options.slug ? [verifyPack(root, options.slug)] : verifyAll(root);
  if (options.json) {
    console.log(JSON.stringify({ contract: METRIC_MAP.length, packs: results }, null, 2));
  } else if (!results.length) {
    console.log(`verify-style-pack: ${PACK_ROOT}/ 에 팩이 없다 (아직 import 전)`);
  } else {
    for (const result of results) {
      console.log(`${result.ok ? 'OK  ' : 'FAIL'} ${result.slug}`);
      for (const error of result.errors) console.log(`     - ${error}`);
    }
    const failed = results.filter((result) => !result.ok).length;
    console.log(`verify-style-pack: ${results.length}팩 · ${failed}팩 실패`);
  }
  return results.some((result) => !result.ok) ? 1 : 0;
}

function isEntryPoint() {
  if (!process.argv[1]) return false;
  try {
    return fs.realpathSync(process.argv[1]) === fs.realpathSync(new URL(import.meta.url));
  } catch {
    return false;
  }
}

if (isEntryPoint()) {
  process.exit(main(process.argv.slice(2)));
}
