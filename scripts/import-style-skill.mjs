#!/usr/bin/env node
// style-skill import — game-style-skill-forge(2층)의 gallery/<slug>/ 스타일 패키지를
// game-studio-infra(3층)의 skills/style-packs/<slug>/ 로 옮기고 소스를 커밋·해시로 고정한다.
//
// 규격: docs/style-pipeline-contract.md
//   - 옮기는 것: skill.json · assets/tokens.json · assets/shader-tokens.glsl · prompts/prompts.json (+ verification 요약)
//   - 옮기지 않는 것: references/ · scripts/ · harness · 렌더 이미지 · metrics (원본 저장소가 계속 소유)
//   - 임계값(qa-thresholds.json)은 승인 값이다. 이 스크립트는 읽어서 검증만 하고 절대 덮어쓰지 않는다.
//
// 사용:
//   node scripts/import-style-skill.mjs --slug zelda-botw --from ../game-style-skill-forge
//   node scripts/import-style-skill.mjs --slug zelda-botw --from ../game-style-skill-forge --dry-run --json

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import {
  ALLOWED_PACK_FILES,
  COPIED_FILES,
  CONTRACT_VERSION,
  PROMPT_CATEGORIES,
  byCheck,
  defaultThresholds,
} from './style-threshold-map.mjs';

const IMPORTER = { name: 'import-style-skill', version: '1.0.0' };
const SOURCE_SCHEMA = 'game-studio-infra/style-pack-source@1';
const SUMMARY_SCHEMA = 'game-studio-infra/style-pack-verification@1';
const DEFAULT_REPO = 'Daegu-Agent-Crew/game-style-skill-forge';

class ImportError extends Error {}

function usage() {
  return [
    'Usage: node scripts/import-style-skill.mjs --slug SLUG --from FORGE_DIR [options]',
    '',
    '  --slug SLUG           gallery/<slug> 이름 (예: zelda-botw)',
    '  --from DIR            game-style-skill-forge 체크아웃 경로',
    '  --ref REF             고정할 커밋 (기본: --from의 HEAD)',
    '  --root DIR            game-studio-infra 저장소 루트 (기본: 현재 디렉터리)',
    '  --out DIR             팩 출력 경로 (기본: <root>/skills/style-packs)',
    '  --now ISO             importedAt 고정 (결정론·테스트용)',
    '  --allow-unverified    verification.json 이 FAIL 이어도 가져온다 (권장하지 않음)',
    '  --allow-dirty         --from 작업 트리가 더러워도 가져온다 (source.dirty=true)',
    '  --dry-run             파일을 쓰지 않고 검사 결과만 출력',
    '  --json                결과를 JSON으로 출력',
  ].join('\n');
}

function parseArgs(argv) {
  const options = {
    slug: '',
    from: '',
    ref: '',
    root: process.cwd(),
    out: '',
    now: '',
    allowUnverified: false,
    allowDirty: false,
    dryRun: false,
    json: false,
  };
  const valueFlags = {
    '--slug': 'slug',
    '--from': 'from',
    '--ref': 'ref',
    '--root': 'root',
    '--out': 'out',
    '--now': 'now',
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      console.log(usage());
      process.exit(0);
    }
    if (arg in valueFlags) {
      const value = argv[i + 1];
      if (value === undefined || value.startsWith('--')) {
        throw new ImportError(`${arg} 값이 필요하다`);
      }
      options[valueFlags[arg]] = value;
      i += 1;
      continue;
    }
    if (arg === '--allow-unverified') options.allowUnverified = true;
    else if (arg === '--allow-dirty') options.allowDirty = true;
    else if (arg === '--dry-run') options.dryRun = true;
    else if (arg === '--json') options.json = true;
    else throw new ImportError(`알 수 없는 인자: ${arg}`);
  }
  if (!options.slug) throw new ImportError('--slug 가 필요하다');
  if (!/^[a-z0-9][a-z0-9-]*$/.test(options.slug)) {
    throw new ImportError(`slug 형식이 아니다: ${options.slug} (소문자·숫자·하이픈)`);
  }
  if (!options.from) throw new ImportError('--from (game-style-skill-forge 체크아웃) 이 필요하다');
  return options;
}

function readJson(file, label) {
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch {
    throw new ImportError(`${label}: 파일이 없다 (${file})`);
  }
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new ImportError(`${label}: JSON 파싱 실패 (${error.message})`);
  }
}

const sha256 = (buffer) => crypto.createHash('sha256').update(buffer).digest('hex');
const isHex = (value) => typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value);

function git(dir, ...args) {
  try {
    return execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8' }).trim();
  } catch (error) {
    throw new ImportError(`git ${args.join(' ')} 실패 (${dir}): git 저장소인지 확인한다 (${error.message.split('\n')[0]})`);
  }
}

function gitOptional(dir, ...args) {
  try {
    return execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8' }).trim();
  } catch {
    return '';
  }
}

function repoFromRemote(url) {
  const match = /github\.com[:/]+([^/]+)\/([^/]+?)(?:\.git)?$/.exec(url || '');
  return match ? `${match[1]}/${match[2]}` : '';
}

function requireString(value, label) {
  if (typeof value !== 'string' || !value.trim()) throw new ImportError(`${label} 가 비었다`);
  return value.trim();
}

function validateSkill(skill, slug) {
  if (skill.slug !== slug) {
    throw new ImportError(`skill.json slug 불일치: ${skill.slug} ≠ ${slug}`);
  }
  return requireString(skill.game, 'skill.json game');
}

function validateTokens(tokens) {
  const palette = tokens && tokens.palette;
  if (!palette || typeof palette !== 'object' || Object.keys(palette).length < 3) {
    throw new ImportError('assets/tokens.json: palette 항목이 3색 미만이다');
  }
  for (const [role, hex] of Object.entries(palette)) {
    if (!isHex(hex)) throw new ImportError(`assets/tokens.json: palette.${role} 가 hex가 아니다 (${hex})`);
  }
  if (!tokens.lighting || typeof tokens.lighting.cel_bands !== 'number') {
    throw new ImportError('assets/tokens.json: lighting.cel_bands 가 없다');
  }
  return palette;
}

function validatePrompts(prompts) {
  requireString((prompts && prompts.style_lock && prompts.style_lock.text) || '', 'prompts.json style_lock.text');
  requireString(prompts && prompts.negative_prompt, 'prompts.json negative_prompt');
  const palette = (prompts && prompts.palette_hex) || {};
  if (!Object.keys(palette).length) throw new ImportError('prompts.json palette_hex 가 비었다');
  for (const [role, hex] of Object.entries(palette)) {
    if (!isHex(hex)) throw new ImportError(`prompts.json palette_hex.${role} 가 hex가 아니다 (${hex})`);
  }
  const categories = (prompts && prompts.categories) || {};
  for (const name of PROMPT_CATEGORIES) {
    const entries = categories[name];
    if (!Array.isArray(entries) || entries.length === 0) {
      throw new ImportError(`prompts.json categories.${name} 가 비었다`);
    }
    for (const entry of entries) {
      requireString(entry.prompt, `prompts.json ${name}.${entry.id || '?'} prompt`);
      requireString(entry.negative_prompt, `prompts.json ${name}.${entry.id || '?'} negative_prompt`);
    }
  }
}

function validateVerification(verification, allowUnverified) {
  const checks = Array.isArray(verification.checks) ? verification.checks : [];
  const failing = checks.filter((check) => check.ok === false);
  if (verification.passed !== true && !allowUnverified) {
    throw new ImportError(
      `verification.json 이 PASS 가 아니다 (passed=${verification.passed}, score=${verification.score}). ` +
        '검증을 통과한 팩만 소비 계층으로 가져온다. 의도한 것이면 --allow-unverified.',
    );
  }
  if (verification.passed === true && failing.length) {
    throw new ImportError(`verification.json 모순: passed=true 인데 실패 체크 ${failing.length}건`);
  }
  return checks;
}

function thresholdConflicts(checks) {
  const conflicts = [];
  for (const check of checks) {
    const mapped = byCheck.get(check.name);
    if (!mapped) continue;
    const expected = mapped.value;
    const actual = check.limit;
    const same = Array.isArray(expected)
      ? Array.isArray(actual) && expected.every((value, index) => value === actual[index])
      : actual === expected;
    if (!same) {
      conflicts.push({
        check: check.name,
        infra: mapped.infra,
        forgeLimit: actual,
        contractLimit: expected,
      });
    }
  }
  return conflicts;
}

function readThresholdTable(root) {
  const file = path.join(root, 'qa-thresholds.json');
  const table = readJson(file, 'qa-thresholds.json');
  const stylePacks = table['style-packs'];
  if (!stylePacks) {
    throw new ImportError(
      'qa-thresholds.json 에 `style-packs` 블록이 없다. docs/style-pipeline-contract.md §4의 기본값을 먼저 추가한다.',
    );
  }
  const defaults = stylePacks.defaults || {};
  const expected = defaultThresholds();
  const drift = [];
  for (const [key, value] of Object.entries(expected)) {
    const actual = defaults[key];
    const same = Array.isArray(value)
      ? Array.isArray(actual) && value.every((item, index) => item === actual[index])
      : actual === value;
    if (!same) drift.push({ key, contract: value, qa: actual });
  }
  if (drift.length) {
    throw new ImportError(
      `qa-thresholds.json style-packs.defaults 가 계약과 다르다: ${JSON.stringify(drift)} — ` +
        'scripts/style-threshold-map.mjs 와 같은 PR에서 맞춘다(조용한 임계값 완화 금지).',
    );
  }
  return { table, stylePacks };
}

function checkPin(stylePacks, slug, repo, ref) {
  const packs = stylePacks.packs || {};
  const entry = packs[slug];
  if (!entry) {
    const snippet = {
      [slug]: {
        source: repo,
        sourceCommit: ref,
        contractVersion: CONTRACT_VERSION,
        passed: true,
        score: null,
        note: '임계값은 style-packs.defaults를 따른다',
      },
    };
    throw new ImportError(
      `qa-thresholds.json style-packs.packs.${slug} 가 없다. 임계값 승인 항목이므로 자동 생성하지 않는다. ` +
        `다음 항목을 추가한 뒤 다시 실행한다: ${JSON.stringify(snippet)}`,
    );
  }
  if (entry.source !== repo) {
    throw new ImportError(`pin 불일치: qa-thresholds packs.${slug}.source=${entry.source} ≠ ${repo}`);
  }
  if (entry.sourceCommit !== ref) {
    throw new ImportError(
      `pin 불일치: qa-thresholds packs.${slug}.sourceCommit=${entry.sourceCommit} ≠ ${ref}. ` +
        '업스트림을 새 커밋으로 올릴 때는 qa-thresholds의 pin을 함께 갱신한다(임계값 재검토 절차).',
    );
  }
}

function paletteRows(palette) {
  return Object.entries(palette)
    .map(([role, hex]) => `| \`${role}\` | \`${hex}\` |`)
    .join('\n');
}

function renderPackDoc({ slug, game, palette, verification, source }) {
  const lines = [
    `# ${slug} — 스타일 팩 (자동 import)`,
    '',
    '> **생성물입니다. 손으로 고치지 않습니다.** 원본은 `game-style-skill-forge`의 `gallery/' + slug + '/`.',
    `> 다시 만들려면: \`node scripts/import-style-skill.mjs --slug ${slug} --from <forge 체크아웃>\``,
    '',
    `- 게임: ${game}`,
    `- 소스: \`${source.repo}@${source.shortRef}\` (${source.commitDate})`,
    `- 검증: ${verification.passed ? 'PASS' : 'FAIL'} ${verification.score} / 100 (${verification.verifiedAt})`,
    `- 규격: \`docs/style-pipeline-contract.md\` (v${CONTRACT_VERSION})`,
    '',
    '## 팔레트',
    '',
    '| 역할 | hex |',
    '|---|---|',
    paletteRows(palette),
    '',
    '## 들어 있는 것',
    '',
    '| 파일 | 쓰는 법 |',
    '|---|---|',
    '| `assets/tokens.json` | 팔레트·조명·안개·카메라 수치를 엔진 토큰으로 읽는다 |',
    '| `assets/shader-tokens.glsl` | 셀 밴드·림·블룸·안개 상수를 셰이더에 붙인다 |',
    '| `prompts/prompts.json` | 에셋 생성 프롬프트(스타일 잠금·네거티브 포함) |',
    '| `skill.json` | 원본 선언(파일 목록·게임 메타) |',
    '| `verification-summary.json` | 검증 점수·체크별 값/한계 (임계값 대조용 요약) |',
    '| `source.json` | 소스 커밋·파일별 sha256 고정 |',
    '',
    '## 쓰지 않는 것',
    '',
    '`references/`(측정 원본 전문)·`scripts/`(하네스)·`verification/render.png`(렌더)는 원본 저장소에만 둔다.',
    '이 팩은 **수치와 규칙**만 소비한다.',
    '',
  ];
  return lines.join('\n');
}

function writePack({ dest, options, slug, repo, ref, commitDate, dirty, entries, palette, game, verification, checks }) {
  fs.rmSync(dest, { recursive: true, force: true });
  fs.mkdirSync(dest, { recursive: true });
  const files = [];
  for (const relative of COPIED_FILES) {
    const buffer = fs.readFileSync(path.join(options.from, 'gallery', slug, relative));
    const target = path.join(dest, relative);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, buffer);
    files.push({ path: relative, sha256: sha256(buffer), bytes: buffer.length });
  }
  const summary = {
    schema: SUMMARY_SCHEMA,
    slug,
    game,
    passed: verification.passed === true,
    score: typeof verification.score === 'number' ? verification.score : null,
    verifiedAt: verification.verified_at || null,
    measureVersion: verification.measure_version || null,
    checks,
    thresholds: verification.thresholds || {},
    consoleErrorCount: Array.isArray(verification.console_errors) ? verification.console_errors.length : 0,
    source: {
      repo,
      ref,
      path: `gallery/${slug}/verification.json`,
      sha256: sha256(fs.readFileSync(entries.verificationPath)),
    },
  };
  fs.writeFileSync(path.join(dest, 'verification-summary.json'), `${JSON.stringify(summary, null, 2)}\n`);

  const sourceDoc = {
    schema: SOURCE_SCHEMA,
    contract: 'docs/style-pipeline-contract.md',
    contractVersion: CONTRACT_VERSION,
    slug,
    game,
    source: {
      repo,
      path: `gallery/${slug}`,
      ref,
      shortRef: ref.slice(0, 7),
      commitDate,
      dirty,
    },
    importer: IMPORTER,
    importedAt: options.now || new Date().toISOString(),
    files,
    verification: {
      passed: summary.passed,
      score: summary.score,
      verifiedAt: summary.verifiedAt,
      checks: checks.length,
    },
  };
  fs.writeFileSync(path.join(dest, 'source.json'), `${JSON.stringify(sourceDoc, null, 2)}\n`);
  fs.writeFileSync(
    path.join(dest, 'PACK.md'),
    renderPackDoc({
      slug,
      game,
      palette,
      verification: summary,
      source: { ...sourceDoc.source, repo },
    }),
  );

  const extra = fs
    .readdirSync(dest, { recursive: true })
    .map((item) => item.toString().replaceAll(path.sep, '/'))
    .filter((item) => fs.statSync(path.join(dest, item)).isFile())
    .filter((item) => !ALLOWED_PACK_FILES.includes(item));
  if (extra.length) throw new ImportError(`팩 디렉터리에 계약 밖 파일이 생겼다: ${extra.join(', ')}`);
  return { files, sourceDoc, summary };
}

export function importStylePack(rawOptions) {
  const options = { ...rawOptions, from: path.resolve(rawOptions.from), root: path.resolve(rawOptions.root) };
  const outDir = path.resolve(options.out || path.join(options.root, 'skills', 'style-packs'));
  const dest = path.join(outDir, options.slug);
  if (!dest.startsWith(`${outDir}${path.sep}`)) throw new ImportError('출력 경로가 out 디렉터리 밖이다');

  const sourceDir = path.join(options.from, 'gallery', options.slug);
  if (!fs.existsSync(sourceDir)) {
    throw new ImportError(`소스 팩이 없다: ${sourceDir} (--from 경로와 slug를 확인한다)`);
  }
  for (const relative of [...COPIED_FILES, 'verification.json']) {
    if (!fs.existsSync(path.join(sourceDir, relative))) {
      throw new ImportError(`소스 팩에 필수 파일이 없다: gallery/${options.slug}/${relative}`);
    }
  }

  const skill = readJson(path.join(sourceDir, 'skill.json'), 'skill.json');
  const game = validateSkill(skill, options.slug);
  const tokens = readJson(path.join(sourceDir, 'assets/tokens.json'), 'assets/tokens.json');
  const palette = validateTokens(tokens);
  const prompts = readJson(path.join(sourceDir, 'prompts/prompts.json'), 'prompts/prompts.json');
  validatePrompts(prompts);
  const validationPath = path.join(sourceDir, 'verification.json');
  const verification = readJson(validationPath, 'verification.json');
  const checks = validateVerification(verification, options.allowUnverified);
  const conflicts = thresholdConflicts(checks);
  if (conflicts.length) {
    throw new ImportError(`검증 임계값이 계약과 충돌한다: ${JSON.stringify(conflicts)}`);
  }

  const ref = options.ref || git(options.from, 'rev-parse', 'HEAD');
  const commitDate = git(options.from, 'show', '-s', '--format=%cI', ref);
  const dirty = git(options.from, 'status', '--porcelain').length > 0;
  if (dirty && !options.allowDirty && !options.ref) {
    throw new ImportError('소스 체크아웃이 더럽다(커밋되지 않은 변경). 커밋하거나 --allow-dirty 로 진행한다.');
  }
  const remote = repoFromRemote(gitOptional(options.from, 'config', '--get', 'remote.origin.url'));
  const repo = remote || DEFAULT_REPO;

  const { stylePacks } = readThresholdTable(options.root);
  checkPin(stylePacks, options.slug, repo, ref);

  const report = {
    slug: options.slug,
    game,
    dest,
    ref,
    shortRef: ref.slice(0, 7),
    repo,
    dirty,
    dryRun: options.dryRun,
    palette,
    checks: checks.length,
  };
  if (options.dryRun) return report;

  const written = writePack({
    dest,
    options,
    slug: options.slug,
    repo,
    ref,
    commitDate,
    dirty,
    entries: { verificationPath: validationPath },
    palette,
    game,
    verification,
    checks,
  });
  return { ...report, files: written.files, importedAt: written.sourceDoc.importedAt };
}

export function main(argv) {
  try {
    const options = parseArgs(argv);
    const report = importStylePack(options);
    if (options.json) {
      console.log(JSON.stringify(report, null, 2));
      return 0;
    }
    console.log(`import-style-skill: ${report.slug} → ${path.relative(process.cwd(), report.dest)}`);
    console.log(`  source: ${report.repo}@${report.shortRef}${report.dirty ? ' (dirty)' : ''}`);
    console.log(`  score: ${report.checks} checks · ${report.dryRun ? '검사만 (파일 미기록)' : '기록 완료'}`);
    for (const file of report.files || []) {
      console.log(`  ${file.path} (${file.bytes}B, sha256 ${file.sha256.slice(0, 12)}…)`);
    }
    return 0;
  } catch (error) {
    if (error instanceof ImportError) {
      console.error(`import-style-skill: ${error.message}`);
      return 2;
    }
    throw error;
  }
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
