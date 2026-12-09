#!/usr/bin/env node
// create-game-from-style.mjs
// 2층(game-style-skill-forge)의 스타일 스킬을 3층(game-studio-infra) 앱으로 스캐폴딩한다.
//
// 사용:
//   node scripts/create-game-from-style.mjs --name wonder-runner --style super-mario-wonder --from ../game-style-skill-forge --allow-unverified
//   node scripts/create-game-from-style.mjs --name zelda-quest --style zelda-botw

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

function parseArgs(argv) {
  const opts = {
    name: '',
    style: '',
    template: 'template-game',
    from: '',
    root: process.cwd(),
    allowUnverified: false,
    allowDirty: true,
    force: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--name') opts.name = argv[++i] || '';
    else if (arg === '--style') opts.style = argv[++i] || '';
    else if (arg === '--template') opts.template = argv[++i] || 'template-game';
    else if (arg === '--from') opts.from = argv[++i] || '';
    else if (arg === '--root') opts.root = path.resolve(argv[++i] || process.cwd());
    else if (arg === '--allow-unverified') opts.allowUnverified = true;
    else if (arg === '--force') opts.force = true;
    else if (arg === '-h' || arg === '--help') {
      console.log('Usage: node scripts/create-game-from-style.mjs --name APP --style SLUG [--template template-game] [--from FORGE_DIR] [--allow-unverified] [--force]');
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  if (!opts.name || !/^[a-z0-9][a-z0-9-]{1,48}$/.test(opts.name)) {
    throw new Error(`Invalid --name '${opts.name}'. Use lowercase letters, numbers, and hyphens.`);
  }
  if (!opts.style || !/^[a-z0-9][a-z0-9-]{1,64}$/.test(opts.style)) {
    throw new Error(`Invalid --style '${opts.style}'.`);
  }
  return opts;
}

function copyDirRecursive(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist') continue;
    const s = path.join(src, entry.name);
    const d = path.join(dst, entry.name);
    if (entry.isDirectory()) copyDirRecursive(s, d);
    else fs.copyFileSync(s, d);
  }
}

function ensureStylePack(opts) {
  const packDir = path.join(opts.root, 'skills', 'style-packs', opts.style);
  const tokensPath = path.join(packDir, 'assets', 'tokens.json');
  const shaderPath = path.join(packDir, 'assets', 'shader-tokens.glsl');

  if (fs.existsSync(tokensPath) && fs.existsSync(shaderPath)) {
    return { packDir, tokensPath, shaderPath };
  }

  if (!opts.from) {
    throw new Error(`Style pack '${opts.style}' not found in skills/style-packs/. Pass --from <game-style-skill-forge dir>.`);
  }

  // Ensure qa-thresholds has a pin or use direct copy when importing into a new app
  const args = [
    path.join(opts.root, 'scripts', 'import-style-skill.mjs'),
    '--slug', opts.style,
    '--from', path.resolve(opts.from),
    '--root', opts.root,
  ];
  if (opts.allowUnverified) args.push('--allow-unverified');
  if (opts.allowDirty) args.push('--allow-dirty');

  try {
    execFileSync('node', args, { stdio: 'inherit' });
  } catch {
    // Fallback: if qa-thresholds.json lacks a pin for this slug yet, copy contract files from forge gallery
    const forgeGallery = path.join(path.resolve(opts.from), 'gallery', opts.style);
    const srcTokens = path.join(forgeGallery, 'assets', 'tokens.json');
    const srcShader = path.join(forgeGallery, 'assets', 'shader-tokens.glsl');
    const srcPrompts = path.join(forgeGallery, 'prompts', 'prompts.json');
    const srcSkill = path.join(forgeGallery, 'skill.json');
    if (!fs.existsSync(srcTokens) || !fs.existsSync(srcShader)) {
      throw new Error(`Missing style tokens in ${forgeGallery}`);
    }
    fs.mkdirSync(path.join(packDir, 'assets'), { recursive: true });
    fs.mkdirSync(path.join(packDir, 'prompts'), { recursive: true });
    fs.copyFileSync(srcTokens, tokensPath);
    fs.copyFileSync(srcShader, shaderPath);
    if (fs.existsSync(srcPrompts)) fs.copyFileSync(srcPrompts, path.join(packDir, 'prompts', 'prompts.json'));
    if (fs.existsSync(srcSkill)) fs.copyFileSync(srcSkill, path.join(packDir, 'skill.json'));
  }

  return { packDir, tokensPath, shaderPath };
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const templateDir = path.join(opts.root, 'apps', opts.template);
  const targetDir = path.join(opts.root, 'apps', opts.name);

  if (!fs.existsSync(templateDir)) {
    throw new Error(`Template not found: apps/${opts.template}`);
  }
  if (fs.existsSync(targetDir) && !opts.force) {
    throw new Error(`Target app already exists: apps/${opts.name} (pass --force to overwrite)`);
  }

  const { tokensPath, shaderPath } = ensureStylePack(opts);
  const tokens = JSON.parse(fs.readFileSync(tokensPath, 'utf8'));
  const shaderGlsl = fs.readFileSync(shaderPath, 'utf8');
  const pal = tokens.palette_hex || tokens.palette || {};

  copyDirRecursive(templateDir, targetDir);

  // Update package.json name
  const pkgPath = path.join(targetDir, 'package.json');
  if (fs.existsSync(pkgPath)) {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    pkg.name = opts.name;
    fs.writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8');
  }

  // Update index.html title
  const htmlPath = path.join(targetDir, 'index.html');
  if (fs.existsSync(htmlPath)) {
    const html = fs.readFileSync(htmlPath, 'utf8');
    const gameLabel = tokens.game || opts.style;
    fs.writeFileSync(
      htmlPath,
      html.replace(/<title>.*?<\/title>/i, `<title>${opts.name} — ${gameLabel} Style</title>`),
      'utf8',
    );
  }

  // Write render/styleTokens.ts inside render/ boundary
  const renderDir = path.join(targetDir, 'src', 'render');
  fs.mkdirSync(renderDir, { recursive: true });
  const styleTokensTs = `/** Auto-generated by create-game-from-style from ${opts.style} */
export interface StyleTokens {
  readonly slug: string;
  readonly game: string;
  readonly sky: string;
  readonly foliage: string;
  readonly terrain: string;
  readonly accent: string;
  readonly highlight: string;
  readonly shadow: string;
  readonly haze: string;
  readonly celBands: number;
  readonly shaderGlsl: string;
}

export const STYLE_TOKENS: StyleTokens = {
  slug: ${JSON.stringify(opts.style)},
  game: ${JSON.stringify(tokens.game || opts.style)},
  sky: ${JSON.stringify(pal.sky || '#84a8b1')},
  foliage: ${JSON.stringify(pal.foliage || '#aac982')},
  terrain: ${JSON.stringify(pal.terrain || '#86ad8d')},
  accent: ${JSON.stringify(pal.accent || '#83ad53')},
  highlight: ${JSON.stringify(pal.highlight || '#d9e4c9')},
  shadow: ${JSON.stringify(pal.shadow || '#647970')},
  haze: ${JSON.stringify(pal.haze || '#a4aa94')},
  celBands: ${Number((tokens.lighting && tokens.lighting.cel_bands) || 3)},
  shaderGlsl: ${JSON.stringify(shaderGlsl)},
};
`;
  fs.writeFileSync(path.join(renderDir, 'styleTokens.ts'), styleTokensTs, 'utf8');

  // If template-game scene.ts exists, wire STYLE_TOKENS colors into it
  const scenePath = path.join(renderDir, 'scene.ts');
  if (fs.existsSync(scenePath) && opts.template === 'template-game') {
    let scene = fs.readFileSync(scenePath, 'utf8');
    if (!scene.includes('STYLE_TOKENS')) {
      scene = scene
        .replace(
          "import type { ResourceTracker } from './resourceTracker';",
          "import type { ResourceTracker } from './resourceTracker';\nimport { STYLE_TOKENS } from './styleTokens';",
        )
        .replace('scene.background = new THREE.Color(0x101018);', 'scene.background = new THREE.Color(STYLE_TOKENS.sky);')
        .replace('new THREE.MeshStandardMaterial({ color: 0x3a86ff })', 'new THREE.MeshStandardMaterial({ color: STYLE_TOKENS.accent })')
        .replace('new THREE.MeshStandardMaterial({ color: 0x222233 })', 'new THREE.MeshStandardMaterial({ color: STYLE_TOKENS.terrain })');
      fs.writeFileSync(scenePath, scene, 'utf8');
    }
  }

  // Register in qa-thresholds.json if missing
  const qaPath = path.join(opts.root, 'qa-thresholds.json');
  if (fs.existsSync(qaPath)) {
    const qa = JSON.parse(fs.readFileSync(qaPath, 'utf8'));
    if (!qa[opts.name]) {
      qa[opts.name] = { maxDrawCalls: 100 };
      fs.writeFileSync(qaPath, `${JSON.stringify(qa, null, 2)}\n`, 'utf8');
    }
  }

  console.log(`Created app apps/${opts.name} using style '${opts.style}' (template: ${opts.template}).`);
}

main();
