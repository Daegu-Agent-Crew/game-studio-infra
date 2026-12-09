import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

test('create-game-from-style: zelda-botw 스타일로 template-game 기반 앱을 생성한다', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'create-game-'));
  try {
    // Copy minimal repo structure needed by create-game-from-style
    fs.cpSync(path.join(ROOT, 'apps', 'template-game'), path.join(tmp, 'apps', 'template-game'), { recursive: true });
    fs.cpSync(path.join(ROOT, 'skills', 'style-packs', 'zelda-botw'), path.join(tmp, 'skills', 'style-packs', 'zelda-botw'), { recursive: true });
    fs.copyFileSync(path.join(ROOT, 'qa-thresholds.json'), path.join(tmp, 'qa-thresholds.json'));

    execFileSync(
      'node',
      [
        path.join(ROOT, 'scripts', 'create-game-from-style.mjs'),
        '--name', 'hyrule-demo',
        '--style', 'zelda-botw',
        '--template', 'template-game',
        '--root', tmp,
      ],
      { stdio: 'pipe' },
    );

    const appDir = path.join(tmp, 'apps', 'hyrule-demo');
    assert.ok(fs.existsSync(path.join(appDir, 'src', 'render', 'styleTokens.ts')));
    const tokensTs = fs.readFileSync(path.join(appDir, 'src', 'render', 'styleTokens.ts'), 'utf8');
    assert.match(tokensTs, /export const STYLE_TOKENS/);
    assert.match(tokensTs, /slug: "zelda-botw"/);

    const sceneTs = fs.readFileSync(path.join(appDir, 'src', 'render', 'scene.ts'), 'utf8');
    assert.match(sceneTs, /STYLE_TOKENS\.sky/);

    const qa = JSON.parse(fs.readFileSync(path.join(tmp, 'qa-thresholds.json'), 'utf8'));
    assert.deepEqual(qa['hyrule-demo'], { maxDrawCalls: 100 });
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
