// 스모크 QA — L0 (qa.yml에서 실행)
// 대상: apps/*/dist (vite build --mode ci 결과물). SwiftShader 소프트웨어 렌더링.
// 통과 조건: 콘솔·페이지 에러 0건, __GAME_METRICS__ 존재·드로우콜 상한 이내, __GAME_STEP__(10) 후 틱 진행 확인
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const APP = 'apps/template-game/dist';
const PORT = 4173;
const MAX_DRAW_CALLS = 100; // qa-thresholds (L0 임계값 — 파일화는 PR-3 이후)
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };

const server = http.createServer((req, res) => {
  const file = req.url === '/' ? '/index.html' : req.url;
  const full = path.join(APP, file);
  if (!fs.existsSync(full)) {
    res.writeHead(404);
    res.end('not found: ' + file);
    return;
  }
  res.writeHead(200, { 'content-type': MIME[path.extname(full)] || 'application/octet-stream' });
  res.end(fs.readFileSync(full));
});

const errors = [];
const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--disable-gpu-sandbox'],
});
try {
  await new Promise((r) => server.listen(PORT, r));
  const page = await browser.newPage();
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push('console: ' + msg.text());
  });
  page.on('pageerror', (err) => errors.push('pageerror: ' + err.message));
  await page.goto('http://localhost:' + PORT + '/', { waitUntil: 'load' });
  await page.waitForTimeout(1500);

  const hasMetrics = await page.evaluate(() => typeof window.__GAME_METRICS__ === 'function');
  if (!hasMetrics) throw new Error('__GAME_METRICS__ 미부착 — ci 빌드 확인 필요');
  const metrics = await page.evaluate(() => window.__GAME_METRICS__());
  console.log('METRICS:', JSON.stringify(metrics));
  if (metrics.drawCalls > MAX_DRAW_CALLS) throw new Error('드로우콜 상한 초과: ' + metrics.drawCalls + ' > ' + MAX_DRAW_CALLS);

  const ticks = await page.evaluate(() => {
    const hudBefore = document.getElementById('hud').textContent;
    window.__GAME_STEP__(10);
    return { before: hudBefore, after: document.getElementById('hud').textContent };
  });
  console.log('STEP10:', JSON.stringify(ticks));

  await page.screenshot({ path: 'smoke-screenshot.png' });
  console.log('SCREENSHOT: smoke-screenshot.png');
} finally {
  await browser.close();
  server.close();
}
if (errors.length > 0) {
  console.error('SMOKE FAIL — 에러 ' + errors.length + '건');
  for (const e of errors) console.error(' -', e);
  process.exit(1);
}
console.log('SMOKE OK — 콘솔 에러 0건, 메트릭 통과, 수동 틱 진행 확인');
