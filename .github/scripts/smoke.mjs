// 스모크 QA — L0 (qa.yml에서 실행)
// 멀티앱 순회: apps/*/dist 각각 검사. 임계값은 루트 qa-thresholds.json(앱별 maxDrawCalls).
// 통과 조건: 콘솔·페이지 에러 0건, __GAME_METRICS__ 존재·드로우콜 상한 이내, __GAME_STEP__(10) 틱 진행
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const PORT = 4173;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.glb': 'model/gltf-binary' };

const thresholds = JSON.parse(fs.readFileSync(path.join(ROOT, 'qa-thresholds.json'), 'utf8'));
const apps = fs.readdirSync(path.join(ROOT, 'apps')).filter((a) => {
  const dist = path.join(ROOT, 'apps', a, 'dist');
  return fs.existsSync(dist) && fs.existsSync(path.join(dist, 'index.html'));
});
if (apps.length === 0) {
  console.log('SMOKE OK — 빌드된 앱 없음 (골격 단계)');
  process.exit(0);
}

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--disable-gpu-sandbox'],
});
let failed = false;
try {
  for (const app of apps) {
    const DIST = path.join(ROOT, 'apps', app, 'dist');
    const maxDrawCalls = (thresholds[app] || {}).maxDrawCalls ?? 100;
    console.log('=== SMOKE:', app, '(maxDrawCalls', maxDrawCalls + ')');
    const server = http.createServer((req, res) => {
      const file = req.url === '/' ? '/index.html' : req.url.split('?')[0];
      const full = path.join(DIST, file);
      if (!fs.existsSync(full)) {
        res.writeHead(404);
        res.end('not found: ' + file);
        return;
      }
      res.writeHead(200, { 'content-type': MIME[path.extname(full)] || 'application/octet-stream' });
      res.end(fs.readFileSync(full));
    });
    await new Promise((r) => server.listen(PORT, r));
    const errors = [];
    const page = await browser.newPage();
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push('console: ' + msg.text());
    });
    page.on('pageerror', (err) => errors.push('pageerror: ' + err.message));
    try {
      await page.goto('http://localhost:' + PORT + '/', { waitUntil: 'load' });
      await page.waitForTimeout(1500);
      const hasMetrics = await page.evaluate(() => typeof window.__GAME_METRICS__ === 'function');
      if (!hasMetrics) throw new Error(app + ': __GAME_METRICS__ 미부착 — ci 빌드 확인 필요');
      const metrics = await page.evaluate(() => window.__GAME_METRICS__());
      console.log('METRICS:', JSON.stringify(metrics));
      if (metrics.drawCalls > maxDrawCalls) throw new Error(app + ': 드로우콜 상한 초과 ' + metrics.drawCalls + ' > ' + maxDrawCalls);
      // 측정 전 자동 루프 정지(freeze) — before/after 사이에 자동 틱이 끼는 것 방지 (Δ12 실패 사례 반영)
      await page.evaluate(() => window.__GAME_STEP__(0));
      const before = await page.evaluate(() => window.__GAME_METRICS__().tick);
      await page.evaluate(() => window.__GAME_STEP__(10));
      const after = await page.evaluate(() => window.__GAME_METRICS__().tick);
      if (after - before !== 10) {
        throw new Error(app + ': __GAME_STEP__(10) 틱 미진행 — before ' + before + ' after ' + after);
      }
      console.log('STEP10 OK: tick ' + before + ' -> ' + after + ' (+10 확인)');
      await page.screenshot({ path: 'smoke-screenshot-' + app + '.png' });
      console.log('SCREENSHOT: smoke-screenshot-' + app + '.png');
    } catch (e) {
      console.error('SMOKE FAIL(' + app + '):', e.message);
      failed = true;
    } finally {
      await page.close().catch(() => {});
      await new Promise((r) => server.close(() => r()));
    }
    if (errors.length > 0) {
      console.error('ERRORS(' + app + ') ' + errors.length + '건:');
      for (const e of errors) console.error(' -', e);
      failed = true;
    } else {
      console.log('ERRORS(' + app + '): 0건');
    }
  }
} finally {
  await browser.close().catch(() => {});
}
if (failed) process.exit(1);
console.log('SMOKE OK — 전 앱 통과 (' + apps.join(', ') + ')');
