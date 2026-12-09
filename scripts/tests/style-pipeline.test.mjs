// 스타일 스킬 소비 파이프라인 계약 테스트 (node --test)
//
// 검증 대상 (docs/style-pipeline-contract.md 와 1:1):
//   - import: 계약 파일만 복사 · 소스 커밋/해시 고정 · 검증 FAIL 거부 · 임계값 충돌 거부 · pin 불일치 거부
//   - verify: 해시 변조 · shader↔tokens 불일치 · summary 임계값 드리프트 · 계약 밖 파일 · qa-thresholds 드리프트
//   - 커밋된 skills/style-packs/zelda-botw 는 오프라인에서 통과

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { ALLOWED_PACK_FILES, METRIC_MAP, defaultThresholds } from '../style-threshold-map.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const IMPORT = path.join(REPO_ROOT, 'scripts/import-style-skill.mjs');
const VERIFY = path.join(REPO_ROOT, 'scripts/verify-style-pack.mjs');
const SLUG = 'test-pack';
const PALETTE = { sky: '#84a8b1', foliage: '#aac982', terrain: '#86ad8d', accent: '#83ad53' };

const sha256 = (buffer) => crypto.createHash('sha256').update(buffer).digest('hex');

function hexVec(hex) {
  const value = hex.replace('#', '');
  return [0, 2, 4]
    .map((offset) => Number((parseInt(value.slice(offset, offset + 2), 16) / 255).toFixed(4)))
    .join(', ');
}

function shaderFor(tokens, overrides = {}) {
  const lighting = { ...tokens.lighting, ...overrides };
  const roles = Object.entries(tokens.palette)
    .map(([role, hex]) => `const vec3 STYLE_${role.toUpperCase()} = vec3(${hexVec(hex)});`)
    .join('\n');
  return [
    '// fixture shader tokens',
    `#define STYLE_CEL_BANDS ${lighting.cel_bands}`,
    `#define STYLE_RIM_STRENGTH ${lighting.rim_strength}`,
    `#define STYLE_BLOOM_THRESHOLD ${lighting.bloom_threshold}`,
    `#define STYLE_BLOOM_STRENGTH ${lighting.bloom_strength}`,
    '#define STYLE_FOG_DENSITY 0.065',
    roles,
    '',
  ].join('\n');
}

function tokensFixture() {
  return {
    meta: { slug: SLUG, game: 'Fixture Game' },
    palette: { ...PALETTE },
    lighting: { cel_bands: 4, rim_strength: 0.537, bloom_threshold: 0.709, bloom_strength: 0.325 },
  };
}

function promptsFixture() {
  const categories = {};
  for (const name of ['character', 'items', 'ui_elements', 'environment']) {
    categories[name] = [{ id: `${name}.one`, kind: 'image', prompt: `${name} 프롬프트`, negative_prompt: '금지 요소' }];
  }
  return {
    schema: 'game-style-skill-forge/prompts@1',
    style_lock: { text: '셀 4단 램프, 안개 낮게', keywords: ['cel'], palette_hex: { ...PALETTE } },
    negative_prompt: '실사 질감, 텍스트',
    palette_hex: { ...PALETTE },
    categories,
  };
}

function verificationFixture({ passed = true, checkOverrides = {} } = {}) {
  const checks = METRIC_MAP.map((entry) => ({
    name: entry.check,
    ok: passed,
    value: 0,
    limit: entry.check in checkOverrides ? checkOverrides[entry.check] : entry.value,
  }));
  return {
    skill: SLUG,
    game: 'Fixture Game',
    verified_at: '2026-01-01T00:00:00+00:00',
    passed,
    score: passed ? 88.0 : 41.0,
    checks,
    thresholds: {},
    measure_version: '1.0.0',
    console_errors: [],
  };
}

function writeJson(file, payload) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(payload, null, 2)}\n`);
}

function git(dir, ...args) {
  return execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8' }).trim();
}

/** fixture 저장소: forge/(git) + infra/(game-studio-infra 흉내) */
function makeWorkspace({ passed = true, checkOverrides = {}, shaderOverrides = {} } = {}) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'style-pipeline-'));
  const forge = path.join(base, 'forge');
  const packDir = path.join(forge, 'gallery', SLUG);
  const infra = path.join(base, 'infra');
  const tokens = tokensFixture();

  writeJson(path.join(packDir, 'skill.json'), { slug: SLUG, game: 'Fixture Game', files: [] });
  writeJson(path.join(packDir, 'assets/tokens.json'), tokens);
  fs.mkdirSync(path.join(packDir, 'assets'), { recursive: true });
  fs.writeFileSync(path.join(packDir, 'assets/shader-tokens.glsl'), shaderFor(tokens, shaderOverrides));
  writeJson(path.join(packDir, 'prompts/prompts.json'), promptsFixture());
  writeJson(path.join(packDir, 'verification.json'), verificationFixture({ passed, checkOverrides }));

  execFileSync('git', ['init', '-q', '-b', 'main', forge]);
  execFileSync('git', ['-C', forge, 'remote', 'add', 'origin', 'https://github.com/fixture/forge.git']);
  git(forge, 'add', '-A');
  execFileSync(
    'git',
    ['-C', forge, '-c', 'user.name=fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-q', '-m', 'fixture pack'],
    { encoding: 'utf8' },
  );
  const head = git(forge, 'rev-parse', 'HEAD');

  const thresholds = {
    'fixture-app': { maxDrawCalls: 100 },
    'style-packs': {
      contract: 'docs/style-pipeline-contract.md',
      defaults: defaultThresholds(),
      packs: {
        [SLUG]: {
          source: 'fixture/forge',
          sourceCommit: head,
          contractVersion: '1.0.0',
          passed: true,
          score: 88.0,
        },
      },
    },
  };
  writeJson(path.join(infra, 'qa-thresholds.json'), thresholds);
  return { base, forge, infra, head, thresholds, out: path.join(infra, 'skills/style-packs') };
}

function run(script, args) {
  return spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
}

function importArgs(workspace, extra = []) {
  return [
    '--slug',
    SLUG,
    '--from',
    workspace.forge,
    '--root',
    workspace.infra,
    '--out',
    workspace.out,
    '--now',
    '2026-02-01T00:00:00Z',
    ...extra,
  ];
}

function packFiles(dir) {
  return fs
    .readdirSync(dir, { recursive: true })
    .map((item) => item.toString().replaceAll(path.sep, '/'))
    .filter((item) => fs.statSync(path.join(dir, item)).isFile())
    .sort();
}

// ------------------------------------------------------------------ import

test('import: 계약 파일만 복사하고 소스 커밋·해시를 고정한다', () => {
  const workspace = makeWorkspace();
  const result = run(IMPORT, importArgs(workspace));
  assert.equal(result.status, 0, result.stderr);

  const dest = path.join(workspace.out, SLUG);
  assert.deepEqual(packFiles(dest), [...ALLOWED_PACK_FILES].sort());

  const source = JSON.parse(fs.readFileSync(path.join(dest, 'source.json'), 'utf8'));
  assert.equal(source.source.ref, workspace.head);
  assert.equal(source.source.dirty, false);
  assert.equal(source.importedAt, '2026-02-01T00:00:00Z');
  assert.equal(source.files.length, 4);
  for (const entry of source.files) {
    const actual = sha256(fs.readFileSync(path.join(dest, entry.path)));
    assert.equal(actual, entry.sha256, `${entry.path} 해시`);
  }
  assert.ok(!fs.existsSync(path.join(dest, 'scripts')), '원본 scripts/ 는 복사하지 않는다');

  const verify = run(VERIFY, ['--root', workspace.infra]);
  assert.equal(verify.status, 0, verify.stdout + verify.stderr);
  assert.match(verify.stdout, new RegExp(`OK\\s+${SLUG}`));
});

test('import: 같은 입력이면 바이트 동일하게 다시 만든다', () => {
  const workspace = makeWorkspace();
  const first = path.join(workspace.base, 'out-1');
  const second = path.join(workspace.base, 'out-2');
  assert.equal(run(IMPORT, importArgs(workspace, ['--out', first])).status, 0);
  assert.equal(run(IMPORT, importArgs(workspace, ['--out', second])).status, 0);
  for (const file of packFiles(path.join(first, SLUG))) {
    const a = fs.readFileSync(path.join(first, SLUG, file));
    const b = fs.readFileSync(path.join(second, SLUG, file));
    assert.equal(sha256(a), sha256(b), `${file} 이 다르다`);
  }
});

test('import: 검증 FAIL 팩은 거부한다', () => {
  const workspace = makeWorkspace({ passed: false });
  const result = run(IMPORT, importArgs(workspace));
  assert.equal(result.status, 2);
  assert.match(result.stderr, /PASS 가 아니다/);
  assert.ok(!fs.existsSync(path.join(workspace.out, SLUG)));
});

test('import: 검증 임계값이 계약과 다르면 거부한다', () => {
  const workspace = makeWorkspace({ checkOverrides: { palette_de_mean: 12.0 } });
  const result = run(IMPORT, importArgs(workspace));
  assert.equal(result.status, 2);
  assert.match(result.stderr, /임계값이 계약과 충돌/);
  assert.ok(!fs.existsSync(path.join(workspace.out, SLUG)));
});

test('import: qa-thresholds 의 pin 이 다르면 거부한다 (조용한 업스트림 교체 금지)', () => {
  const workspace = makeWorkspace();
  const thresholds = { ...workspace.thresholds };
  thresholds['style-packs'].packs[SLUG].sourceCommit = 'a'.repeat(40);
  writeJson(path.join(workspace.infra, 'qa-thresholds.json'), thresholds);
  const result = run(IMPORT, importArgs(workspace));
  assert.equal(result.status, 2);
  assert.match(result.stderr, /pin 불일치/);
});

test('import: pin 항목이 없으면 자동 생성하지 않고 추가 방법을 알려 준다', () => {
  const workspace = makeWorkspace();
  const thresholds = { ...workspace.thresholds };
  thresholds['style-packs'] = { ...thresholds['style-packs'], packs: {} };
  writeJson(path.join(workspace.infra, 'qa-thresholds.json'), thresholds);
  const result = run(IMPORT, importArgs(workspace));
  assert.equal(result.status, 2);
  assert.match(result.stderr, /packs\.test-pack 가 없다/);
  assert.match(result.stderr, /sourceCommit/);
});

test('import: 소스 작업 트리가 더러우면 거부한다', () => {
  const workspace = makeWorkspace();
  fs.appendFileSync(path.join(workspace.forge, 'gallery', SLUG, 'skill.json'), '\n');
  const result = run(IMPORT, importArgs(workspace));
  assert.equal(result.status, 2);
  assert.match(result.stderr, /더럽다/);
});

test('import: dry-run 은 파일을 쓰지 않는다', () => {
  const workspace = makeWorkspace();
  const result = run(IMPORT, importArgs(workspace, ['--dry-run']));
  assert.equal(result.status, 0, result.stderr);
  assert.ok(!fs.existsSync(path.join(workspace.out, SLUG)));
});

// ------------------------------------------------------------------ verify

function importedWorkspace() {
  const workspace = makeWorkspace();
  const result = run(IMPORT, importArgs(workspace));
  assert.equal(result.status, 0, result.stderr);
  return workspace;
}

test('verify: 변조된 tokens.json 을 잡는다', () => {
  const workspace = importedWorkspace();
  const file = path.join(workspace.out, SLUG, 'assets/tokens.json');
  fs.appendFileSync(file, '\n');
  const result = run(VERIFY, ['--root', workspace.infra]);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /sha256 불일치: assets\/tokens\.json/);
});

test('verify: shader ↔ tokens 팔레트가 어긋나면 잡는다', () => {
  const workspace = importedWorkspace();
  const file = path.join(workspace.out, SLUG, 'assets/shader-tokens.glsl');
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(/#define STYLE_CEL_BANDS 4/, '#define STYLE_CEL_BANDS 3'));
  const result = run(VERIFY, ['--root', workspace.infra]);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /STYLE_CEL_BANDS/);
});

test('verify: verification-summary 한계가 계약과 다르면 잡는다', () => {
  const workspace = importedWorkspace();
  const file = path.join(workspace.out, SLUG, 'verification-summary.json');
  const summary = JSON.parse(fs.readFileSync(file, 'utf8'));
  summary.checks.find((check) => check.name === 'region_de_max').limit = 20;
  writeJson(file, summary);
  const result = run(VERIFY, ['--root', workspace.infra]);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /임계값 충돌: region_de_max/);
});

test('verify: 계약 밖 파일이 들어오면 잡는다', () => {
  const workspace = importedWorkspace();
  fs.writeFileSync(path.join(workspace.out, SLUG, 'extra.txt'), 'not allowed\n');
  const result = run(VERIFY, ['--root', workspace.infra]);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /계약 밖 파일: extra\.txt/);
});

test('verify: qa-thresholds 기본값이 계약과 어긋나면 잡는다', () => {
  const workspace = importedWorkspace();
  const table = JSON.parse(fs.readFileSync(path.join(workspace.infra, 'qa-thresholds.json'), 'utf8'));
  table['style-packs'].defaults.maxPaletteDeltaE = 14.0;
  writeJson(path.join(workspace.infra, 'qa-thresholds.json'), table);
  const result = run(VERIFY, ['--root', workspace.infra]);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /style-packs\.defaults\.maxPaletteDeltaE/);
});

test('verify: 커밋된 zelda-botw 팩이 오프라인에서 통과한다', () => {
  const result = run(VERIFY, ['--root', REPO_ROOT]);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /OK\s+zelda-botw/);
});
