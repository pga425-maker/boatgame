// 헬기 전용 공격 확인용: 레이저 조준 미사일, 폭격(붉은 원), 내 미사일 회피, 40초 피해량(출처별)
// 사용: node tools/helitest.mjs [html 경로] [--old]   (--old: 새 기능 검사를 건너뛰고 피해량만 잰다)
import fs from 'fs';
import { ROOT, loadModule, CHROME } from './env.mjs';
const { chromium } = loadModule('playwright');
const three = fs.readFileSync(ROOT + '/vendor/three.min.js');
const args = process.argv.slice(2), OLD = args.includes('--old'), MOVE = args.includes('--move');   // --move: 앞으로 가며 3초마다 좌우로 꺾는다
const file = args.find(a => !a.startsWith('--')) || ROOT + '/tools/test.html';
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 960, height: 540 } })).newPage();
const logs = [];
page.on('pageerror', e => logs.push('[pageerror] ' + e.message));
page.on('console', m => { if (m.type() === 'error') logs.push('[console] ' + m.text()); });
await page.addInitScript(() => { try { localStorage.clear(); } catch {} });
await page.route('**/three.min.js', r => r.fulfill({ body: three, contentType: 'application/javascript' }));
await page.goto('file://' + file); await page.waitForTimeout(1800);

const R = await page.evaluate(([OLD, MOVE]) => {
  const d = __dbg, out = {}, fail = [], P = d.player;
  d.CONFIG.quality.adaptive = false; d.beginGame(); d.advance(30, 1 / 60);
  window.__hold = true;
  let seed = 12345; Math.random = function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  function reset() { d.clearEnemies(); for (const a of d.airs) { a.alive = false; a.on = false; a.root.visible = false; } d.advance(1, 1 / 60); }
  function heli(dist) { const a0 = Math.random() * 6.283; return d.airSpawn('heli', P.x + Math.cos(a0) * dist, P.z + Math.sin(a0) * dist, 9); }
  let fr = 0;
  function step(each, still) {
    P.hp = P.maxHp; d.Game.shieldT = 0; fr++;
    if (MOVE && !still) { d.Input.fwd = true; const L = Math.floor(fr / 180) % 2 === 0; d.Input.left = L; d.Input.right = !L; } else { P.vx = 0; P.vz = 0; }
    d.advance(1, 1 / 60); if (each) each();
  }
  // 1) 헬기 1대, 제자리, 40초 동안 받은 피해 (출처별) — 6번 평균
  {
    const tot = {}; let lockF = 0, bombs = 0, hfMis = 0, maxShell = 0;
    for (let r = 0; r < 6; r++) {
      reset(); const a = heli(300); d.Upg.hurt = {};
      let ph = 0; const seen = new Set();
      for (let i = 0; i < 40 * 60; i++) step(() => {
        if (!OLD) {
          if (a.lockT > 0 && a.laser.visible) lockF++;
          if (a.bombPh === 1 && ph === 0) bombs++; ph = a.bombPh;
        }
        for (const m of d.missiles) if (m.on && m.owner === 1 && !seen.has(m)) { seen.add(m); hfMis++; }
        for (const m of d.missiles) if (!m.on) seen.delete(m);
        const n = d.shells.filter(s => s.on && s.owner === 1).length; if (n > maxShell) maxShell = n;
      });
      for (const k in d.Upg.hurt) tot[k] = (tot[k] || 0) + d.Upg.hurt[k];
    }
    let sum = 0; for (const k in tot) { tot[k] = Math.round(tot[k] / 6); sum += tot[k]; }
    out.dmg40 = tot; out.dmg40.total = sum;
    out.lockFrames = lockF; out.bombs = bombs; out.heliMissiles = hfMis; out.maxBombsInAir = maxShell;
    if (!OLD) {
      if (lockF < 60) fail.push('laser never shown ' + lockF);
      if (bombs < 3) fail.push('bombing too rare ' + bombs);
      if (hfMis < 3) fail.push('heli missile too rare ' + hfMis);
      if (maxShell < d.CONFIG.air.heli.bombN) fail.push('bombs in air ' + maxShell);
    }
  }
  d.Input.fwd = d.Input.left = d.Input.right = false;
  if (!OLD && !MOVE) {
    // 2) 연막이 레이저를 끊는다: 조준이 시작되면 조준 시간을 길게 늘리고 연막 → 연막이 가리면 레이저가 꺼지고 그 헬기는 미사일을 안 쏜다
    {
      reset(); const a = heli(300); let started = false, cut = false, fired = 0, cutAt = -1;
      const before = new Set(d.missiles.filter(m => m.on));
      for (let i = 0; i < 40 * 60 && !cut; i++) step(() => {
        if (!started && a.lockT > 0) { started = true; a.lockT = 30; d.Game.smokes = 10; d.Game.smokeCD = 0; d.smokeDeploy(); }
        if (started && a.lockT <= 0) { cut = true; cutAt = i; }
      });
      for (let i = 0; i < 90; i++) step(() => { for (const m of d.missiles) if (m.on && m.owner === 1 && !before.has(m)) { before.add(m); fired++; } });
      out.smokeCut = { started, cut, firedAfter: fired, laserOff: !a.laser.visible };
      if (!started || !cut || fired > 0 || a.laser.visible) fail.push('smoke did not cut laser ' + JSON.stringify(out.smokeCut));
    }
    // 3) 폭격 원 반지름 (헬기·전함)
    const H = d.CONFIG.air.heli, B = d.CONFIG.enemy.battleship;
    out.ringR = { heli: +(H.bombSpread + H.bombRadius * 0.6).toFixed(1), battleship: +(B.salvoSpread + B.salvoRadius * 0.6).toFixed(1) };
    // 4) 회피: 내 미사일 40발을 헬기에 쏘고 몇 발이 피해지는지
    {
      let shots = 0, dodged = 0, killed = 0;
      for (let r = 0; r < 40; r++) {
        reset(); const a = heli(260); a.hp = a.maxHp = 1e6; d.advance(30, 1 / 60);
        if (!d.launchMissile()) continue;
        shots++;
        const m = d.missiles.find(q => q.on && q.owner === 0);
        const hp0 = a.hp;
        for (let i = 0; i < 8 * 60 && m.on; i++) step();
        if (m.dodged && m.lost) dodged++;
        if (a.hp < hp0) killed++;
        m.on = false; m.mesh.visible = false;
      }
      out.dodge = { shots, dodged, hit: killed, rate: +(dodged / Math.max(1, shots)).toFixed(2) };
      if (dodged < 5 || dodged > 25) fail.push('dodge rate odd ' + JSON.stringify(out.dodge));
    }
  }
  out.fail = fail;
  return out;
}, [OLD, MOVE]);
console.log(JSON.stringify(R, null, 1));
if (logs.length) console.log(logs.join('\n'));
console.log(R.fail.length || logs.length ? 'FAIL ' + R.fail.join(' | ') : 'ALL PASS');
await browser.close();
