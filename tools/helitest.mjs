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
      if (bombs < 2) fail.push('bombing too rare ' + bombs);
      if (hfMis < 2) fail.push('heli missile too rare ' + hfMis);
      if (maxShell < d.CONFIG.air.heli.bombN - 1) fail.push('bombs in air ' + maxShell);
    }
  }
  d.Input.fwd = d.Input.left = d.Input.right = false;
  if (!OLD && !MOVE) {
    // 2) 연막이 레이저를 끊는다: 조준이 시작되면 조준 시간을 길게 늘리고 연막 → 연막이 가리면 레이저가 꺼지고 그 헬기는 미사일을 안 쏜다
    {
      reset(); const a = heli(300); a.spNext = 0; a.spT = 0.5; let started = false, cut = false, fired = 0, cutAt = -1;   // 첫 특수 공격이 EMP(레이저 조준)가 되게
      const before = new Set(d.missiles.filter(m => m.on));
      for (let i = 0; i < 40 * 60 && !cut; i++) step(() => {
        if (!started && a.lockT > 0) { started = true; a.lockT = 30; d.Game.smokes = 10; d.Game.smokeCD = 0; d.smokeDeploy(true); }   // true: 내 둘레에 두른다
        if (started && a.lockT <= 0) { cut = true; cutAt = i; }
      });
      for (let i = 0; i < 90; i++) step(() => { for (const m of d.missiles) if (m.on && m.owner === 1 && !before.has(m)) { before.add(m); fired++; } });
      out.smokeCut = { started, cut, firedAfter: fired, laserOff: !a.laser.visible };
      if (!started || !cut || fired > 0 || a.laser.visible) fail.push('smoke did not cut laser ' + JSON.stringify(out.smokeCut));
    }
    // 3) 폭격 원 반지름 (헬기·전함)
    const H = d.CONFIG.air.heli, B = d.CONFIG.enemy.battleship;
    out.ringR = { heli: H.bombR, battleship: B.salvoR, emp: H.empR };
    if (H.bombR < 70 || H.empR < 38 || B.salvoR < 48) fail.push('ring not wide ' + JSON.stringify(out.ringR));
    // 3-b) 붉은 원 구역 피해: 원 안이면 무조건 피해, 밖이면 0 (원 가장자리 안쪽 3m / 바깥 3m)
    function zone(label, setup, src, offs) {
      const res = {};
      for (const off of offs || [0, 0.5 * 1, 0.95, 1.06]) {
        reset(); const a = heli(300); a.spT = 99; d.Upg.hurt = {}; setup(a, off, res);
        for (let i = 0; i < 6 * 60; i++) step(null, true);
        res['x' + off] = Math.round(d.Upg.hurt[src] || 0);
      }
      return res;
    }
    // 헬기 폭격: 원 중심에서 R*off 만큼 떨어진 곳에 내가 서 있다
    out.zoneBomb = zone('bomb', (a, off) => { const R = H.bombR; a.bombPh = 1; a.bombW = 0.05; a.bombX = P.x + R * off; a.bombZ = P.z; a.ringT = 9; }, 'bomb', [0, 0.5, 0.95, 1.2, 1.45, 1.6]);
    for (const k of ['x0', 'x0.5', 'x0.95']) if (!(out.zoneBomb[k] > 0)) fail.push('bomb zone no damage inside ' + k + ' ' + JSON.stringify(out.zoneBomb));
    // 원 밖 가장자리(halo): 약하지만 피해가 있고, 멀수록 약해지고, halo 반지름 밖에서는 0
    { const Z = out.zoneBomb; if (!(Z['x1.2'] > 0 && Z['x1.2'] < Z['x0.95'] && Z['x1.45'] <= Z['x1.2'])) fail.push('bomb halo shape ' + JSON.stringify(Z)); if (Z['x1.6'] !== 0) fail.push('bomb damage beyond halo ' + JSON.stringify(Z)); }
    // 전함 주포 일제 사격
    {
      const res = {};
      for (const off of [0, 0.5, 0.95, 1.06]) {
        d.clearEnemies(); for (const q of d.airs) { q.alive = false; q.on = false; q.root.visible = false; }
        const fx = Math.sin(P.heading), fz = Math.cos(P.heading);
        const b = d.spawnEnemy('battleship', P.x + fx * 400, P.z + fz * 400, P.heading + Math.PI / 2, 9, true, null); b.noRage = true;
        d.Upg.hurt = {}; b.ai.salPh = 1; b.ai.salW = 0.05; b.ai.salX = P.x + B.salvoR * off; b.ai.salZ = P.z; b.ai.ringT = 9; b.ai.salT = 99;
        for (let i = 0; i < 8 * 60; i++) step(null, true);
        res['x' + off] = Math.round(d.Upg.hurt.salvo || 0);
      }
      out.zoneSalvo = res;
      for (const k of ['x0', 'x0.5', 'x0.95']) if (!(res[k] > 0)) fail.push('salvo zone no damage inside ' + k + ' ' + JSON.stringify(res));
      if (res['x1.06'] !== 0) fail.push('salvo zone damage outside ' + JSON.stringify(res));
      d.clearEnemies();
    }
    // 4-0) EMP: 맞으면 엔진 정지 3초 (앞으로 가려 해도 안 간다), B-2를 부르는 아이템은 못 쓰고 아이템은 남는다, 끝나면 다시 쓸 수 있다
    {
      reset(); d.spawnEnemy('fast', P.x + 3000, P.z + 3000, 0, 1, false, null); d.Game.state = 'play';   // 먼 곳에 한 척: 웨이브가 끝나 카드 화면으로 넘어가지 않게
      const a = heli(300); a.spT = 99;
      a.empPh = 1; a.empW = 0.05; a.empX = P.x + H.empR * 0.9; a.empZ = P.z; a.ringT = 9;
      for (let i = 0; i < 12; i++) step(null, true);
      const hit = d.Game.empT;
      d.Input.fwd = true; d.Game.items.length = 0; d.Game.items.push('barrage', 'nuke', 'repair');
      let maxThr = 0; for (let i = 0; i < 60; i++) { d.Input.fwd = true; d.advance(1, 1 / 60); P.hp = P.maxHp; maxThr = Math.max(maxThr, Math.abs(P.inThrottle)); }
      d.useItem(0); d.useItem(1);
      const keptDuring = d.Game.items.length, bomberDuring = d.bombers.filter(q => q.on).length;
      for (let i = 0; i < 4 * 60; i++) { d.Input.fwd = true; d.advance(1, 1 / 60); P.hp = P.maxHp; }
      d.Input.fwd = true; d.advance(3, 1 / 60);
      const thrAfter = P.inThrottle, left = d.Game.empT;
      d.useItem(0); const keptAfter = d.Game.items.length, bomberAfter = d.bombers.filter(q => q.on).length;
      d.Input.fwd = false;
      out.emp = { stun: +hit.toFixed(2), maxThrottleDuring: maxThr, itemsKeptDuring: keptDuring, bombersDuring: bomberDuring, throttleAfter: thrAfter, empLeft: left, itemsAfter: keptAfter, bombersAfter: bomberAfter };
      if (!(hit > 2.6 && hit <= H.empStun)) fail.push('emp stun ' + hit);
      if (maxThr !== 0) fail.push('emp: throttle works ' + maxThr);
      if (keptDuring !== 3 || bomberDuring !== 0) fail.push('emp: B-2 item usable ' + JSON.stringify(out.emp));
      if (!(thrAfter > 0) || left > 0) fail.push('emp: engine not back ' + JSON.stringify(out.emp));
      if (!(keptAfter === 2 && bomberAfter > 0)) fail.push('emp: item not usable after ' + JSON.stringify(out.emp));
      // 원 밖이면 안 걸린다
      reset(); const a2 = heli(300); a2.spT = 99; a2.empPh = 1; a2.empW = 0.05; a2.empX = P.x + H.empR * 1.1; a2.empZ = P.z; a2.ringT = 9;
      d.Game.empT = 0; for (let i = 0; i < 12; i++) step(null, true);
      out.emp.outside = d.Game.empT; if (d.Game.empT > 0) fail.push('emp hit outside circle');
      // 연막이 레이저 조준을 끊으면 EMP 원도 안 뜬다는 것은 아래 smokeCut에서 확인
    }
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
