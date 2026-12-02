// 적 함대 확인용: 같은 배치(고정 위치)의 함대 장면에서 프레임 시간을 재고, 게임 카메라·폰·저사양 화면과
// 적 종류별 근접 사진을 찍는다. 단계 전후를 같은 조건으로 비교하려고 만든 도구
// 사용: node tools/fleetshot.mjs <접두어> [html 경로] [--perf-only]   → shots/<접두어>_*.png, shots/<접두어>_perf.json
import fs from 'fs';
import { ROOT, loadModule, CHROME } from './env.mjs';
const require = loadModule;
const { chromium } = require('playwright');
const three = fs.readFileSync(ROOT + '/vendor/three.min.js');
const pre = process.argv[2] || 'fleet';
const file = process.argv[3] && !process.argv[3].startsWith('--') ? process.argv[3] : ROOT + '/tools/test.html';
const perfOnly = process.argv.includes('--perf-only');
const withFx = process.argv.includes('--fx');                     // 폭발·물기둥을 같은 자리에 터뜨린 장면도 잰다
const out = n => ROOT + `/shots/${pre}_${n}.png`;
fs.mkdirSync(ROOT + '/shots', { recursive: true });
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const logs = [];

// 배치: [종류, 앞 거리, 옆 거리, 방향(0 = 내 쪽을 봄, 1 = 옆을 보임)]
const FLEET = [['boss', 150, 0, 1], ['gunboat', 105, -48, 1], ['gunboat', 105, 48, 1], ['minelayer', 175, -80, 1], ['fast', 62, -22, 0],
  ['fast', 62, 22, 0], ['fast', 85, -62, 1], ['misboat', 78, 52, 1], ['misboat', 125, 92, 1], ['sub', 160, 70, 1]];

async function openPage(W, H, touch, lite) {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, hasTouch: touch, isMobile: touch });
  const page = await ctx.newPage();
  page.on('pageerror', e => logs.push('[pageerror] ' + e.message));
  page.on('console', m => { if (m.type() === 'error') logs.push('[console] ' + m.text()); });
  await page.addInitScript(lo => { try { localStorage.clear(); if (lo) localStorage.setItem('gr_boat_set_v1', JSON.stringify({ lo: 1 })); } catch {} }, lite);
  await page.route('**/three.min.js', r => r.fulfill({ body: three, contentType: 'application/javascript' }));
  await page.goto('file://' + file); await page.waitForTimeout(1800);
  await page.evaluate(FLEET => {
    const d = __dbg; d.CONFIG.quality.adaptive = false; d.beginGame(); d.advance(30, 1 / 60); d.clearEnemies();
    d.islesBuild(777);                                   // 섬 배치를 고정해 측정마다 같은 장면이 되게
    const P = d.player, fx = Math.sin(P.heading), fz = Math.cos(P.heading), rx = fz, rz = -fx;
    window.__fleet = [];
    for (const [k, f, s, side] of FLEET) {
      const x = P.x + fx * f + rx * s, z = P.z + fz * f + rz * s, toMe = Math.atan2(P.x - x, P.z - z);
      const b = d.spawnEnemy(k, x, z, toMe + (side ? Math.PI / 2 : 0.25), 6, false);
      if (k === 'sub') { b.submerged = false; b.subDepth = 0; }
      window.__fleet.push(b);
    }
    const h = d.airSpawn('heli', P.x + fx * 95, P.z + fz * 95, 6); h.y = 34;
    for (let i = 0; i < 6; i++) { const a = d.airSpawn('drone', P.x + fx * (70 + i * 4) + rx * (i * 6 - 15), P.z + fz * (70 + i * 4) + rz * (i * 6 - 15), 6); a.y = 18 + i; }
    d.advance(1, 1 / 60);
    window.__hold = true;
  }, FLEET);
  await page.waitForTimeout(300);
  return { ctx, page };
}
// 게임 카메라 자리(내 배 뒤 위)에 카메라를 둔다
async function gameCam(page) {
  await page.evaluate(() => {
    const d = __dbg, P = d.player, cam = d.camera, fx = Math.sin(P.heading), fz = Math.cos(P.heading);
    cam.position.set(P.x - fx * 26, P.y + 10, P.z - fz * 26); cam.up.set(0, 1, 0);
    cam.lookAt(P.x + fx * 90, P.y + 3, P.z + fz * 90); cam.fov = d.CONFIG.camera.fov; cam.updateProjectionMatrix();
  });
  await page.waitForTimeout(300);
}
// 프레임 시간: 같은 장면을 여러 번 그려 중앙값을 쓴다 (화면 삼각형 수도 함께)
async function perf(page) {
  return page.evaluate(() => {
    // 그리기 명령은 줄만 서고 나중에 실행되므로, 픽셀 하나를 읽어 실제로 다 그려질 때까지 기다린 뒤 시간을 잰다
    const d = __dbg, r = d.renderer, sc = d.scene, cam = d.camera, T = [], gl = r.getContext(), px = new Uint8Array(4);
    const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    for (let i = 0; i < 3; i++) r.render(sc, cam);
    sync();
    for (let k = 0; k < 5; k++) {
      const t0 = performance.now();
      for (let i = 0; i < 4; i++) { r.render(sc, cam); sync(); }
      T.push((performance.now() - t0) / 4);
    }
    T.sort((a, b) => a - b);
    r.render(sc, cam);
    const ms = T[2];
    return { ms: +ms.toFixed(2), fps: +(1000 / ms).toFixed(1), tris: r.info.render.triangles, calls: r.info.render.calls };
  });
}
// 종류별 삼각형 수 (한 척)
async function triCounts(page) {
  return page.evaluate(() => {
    const tri = g => (g.index ? g.index.count : g.attributes.position.count) / 3, o = {};
    for (const b of window.__fleet) { if (o[b.kind]) continue; let n = 0; for (const m of b.meshes) n += tri(m.geometry); o[b.kind] = n; }
    for (const a of __dbg.airs) { if (o[a.kind]) continue; let n = 0; a.root.traverse(x => { if (x.isMesh) n += tri(x.geometry); }); o[a.kind] = n; }
    return o;
  });
}
// 근접 사진: 대상(root 기준 좌표)에 카메라를 둔다
async function close(page, sel, cp, lp, fov) {
  await page.evaluate(([sel, cp, lp, fov]) => {
    const d = __dbg, cam = d.camera;
    let o;
    if (sel[0] === 'isle' || sel[0] === 'reef') {                    // 섬·암초: 크기에 맞춰 카메라 거리를 늘린다
      const I = sel[0] === 'isle' ? d.ISLES.slice().sort((p, q) => q.r - p.r)[0] : d.REEFS[0], k = sel[0] === 'isle' ? I.r / 100 : I.R / 40, root = new THREE.Object3D();
      root.position.set(I.x, 0, I.z); o = { root: root, kind: sel[0] }; cp = cp.map(v => v * k); lp = lp.map(v => v * k);
    } else o = sel[0] === 'air' ? d.airs.find(a => a.kind === sel[1]) : window.__fleet.find(b => b.kind === sel[1]);
    if (o.kind === 'sub') { o.submerged = false; o.subDepth = 0; o.root.position.y = 0; }   // 잠수함은 수면 위로 올려 찍는다
    const r = o.root; r.updateMatrixWorld(true);
    const p = new THREE.Vector3(cp[0], cp[1], cp[2]).applyMatrix4(r.matrixWorld), t = new THREE.Vector3(lp[0], lp[1], lp[2]).applyMatrix4(r.matrixWorld);
    cam.position.copy(p); cam.up.set(0, 1, 0); cam.lookAt(t); cam.fov = fov; cam.updateProjectionMatrix();
    document.querySelectorAll('body > *:not(canvas)').forEach(e => { if (e.tagName !== 'SCRIPT') e.style.visibility = 'hidden'; });
  }, [sel, cp, lp, fov]);
  await page.waitForTimeout(350);
}
const CLOSE = {
  fast: [['boat', 'fast'], [7, 3.5, 10], [0, 1, 0], 40], misboat: [['boat', 'misboat'], [7.5, 3.8, -9], [0, 1.2, -1], 40],
  gunboat: [['boat', 'gunboat'], [13, 6, 16], [0, 2, 0], 40], minelayer: [['boat', 'minelayer'], [12, 6, -15], [0, 2, -1], 40],
  boss: [['boat', 'boss'], [24, 11, 30], [0, 4, 0], 40], sub: [['boat', 'sub'], [14, 5, 16], [0, 1.5, 0], 40],
  isle: [['isle', 0], [150, 45, 160], [0, 8, 0], 45], reef: [['reef', 0], [45, 16, 50], [0, 1, 0], 45],
  heli: [['air', 'heli'], [9, 3, 12], [0, 0.5, 0], 40], drone: [['air', 'drone'], [3.2, 1.4, 4.5], [0, 0, 0], 40]
};

// 폭발 효과 장면: 고정 위치에 폭발 3개·물기둥 2개를 터뜨리고 12프레임 진행한 뒤 멈춘다
async function fxScene(page) {
  await page.evaluate(() => {
    const d = __dbg, P = d.player, fx = Math.sin(P.heading), fz = Math.cos(P.heading), rx = fz, rz = -fx;
    const at = (f, s) => [P.x + fx * f + rx * s, P.z + fz * f + rz * s];
    let q = at(55, -14); d.fxExplosion(q[0], 1, q[1], 1.0);
    q = at(72, 16); d.fxExplosion(q[0], 1, q[1], 1.4);
    q = at(48, 30); d.fxExplosion(q[0], 1, q[1], 0.7);
    q = at(40, -30); d.fxWaterColumn(q[0], q[1], 1.0);
    q = at(64, 0); d.fxWaterColumn(q[0], q[1], 0.8);
    d.advance(12, 1 / 60);
  });
  await gameCam(page);
}

const result = {};
{
  const { ctx, page } = await openPage(1280, 720, false, false);
  await gameCam(page);
  result.pc = await perf(page);
  result.kinds = await triCounts(page);
  await page.screenshot({ path: out('fleet_game') });
  if (withFx) { await fxScene(page); result.fx = await perf(page); await page.screenshot({ path: out('fx_game') }); }
  if (!perfOnly) for (const k in CLOSE) { const c = CLOSE[k]; await close(page, c[0], c[1], c[2], c[3]); await page.screenshot({ path: out('close_' + k) }); }
  await ctx.close();
}
if (!perfOnly) {
  const { ctx, page } = await openPage(844, 390, true, false);
  await gameCam(page); await page.screenshot({ path: out('fleet_phone') });
  await ctx.close();
}
{
  const { ctx, page } = await openPage(1280, 720, false, true);
  result.liteOn = await page.evaluate(() => document.body.classList.contains('lite'));
  await gameCam(page);
  result.lite = await perf(page);
  if (!perfOnly) await page.screenshot({ path: out('fleet_lite') });
  if (withFx) { await fxScene(page); result.fxLite = await perf(page); if (!perfOnly) await page.screenshot({ path: out('fx_lite') }); }
  await ctx.close();
}
await browser.close();
fs.writeFileSync(ROOT + `/shots/${pre}_perf.json`, JSON.stringify(result, null, 1));
console.log(JSON.stringify(result));
console.log(logs.join('\n') || 'NO ERRORS');
