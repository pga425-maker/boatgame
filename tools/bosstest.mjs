// 새 보스 확인용: 보스 웨이브 순서, 종류별 공격(전함 일제 사격·항공모함 출격·대형 잠수함 어뢰), 약점 배율, 격파 보상·업적
// 사용: node tools/bosstest.mjs [html 경로]   → 결과 JSON과 ALL PASS / FAIL 목록
import fs from 'fs';
import { ROOT, loadModule, CHROME } from './env.mjs';
const { chromium } = loadModule('playwright');
const three = fs.readFileSync(ROOT + '/vendor/three.min.js');
const file = process.argv[2] || ROOT + '/tools/test.html';
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const page = await ctx.newPage();
const logs = [];
page.on('pageerror', e => logs.push('[pageerror] ' + e.message));
page.on('console', m => { if (m.type() === 'error') logs.push('[console] ' + m.text()); });
await page.addInitScript(() => { try { localStorage.clear(); } catch {} });
await page.route('**/three.min.js', r => r.fulfill({ body: three, contentType: 'application/javascript' }));
await page.goto('file://' + file); await page.waitForTimeout(1800);

const R = await page.evaluate(() => {
  const d = __dbg, out = {}, fail = [];
  d.CONFIG.quality.adaptive = false; d.beginGame(); d.advance(30, 1 / 60);
  window.__hold = true;
  const P = d.player;
  // 1) 보스 웨이브 순서: 3, 6, 9, 12, 15, 18번째 웨이브의 보스 종류
  out.order = [];
  for (const n of [3, 6, 9, 12, 15, 18]) {
    d.clearEnemies(); d.startRound(n);
    const b = d.enemies.find(e => e.isBoss);
    out.order.push(n + ':' + (b ? b.kind + (b.kind === 'boss' ? (b.noRage ? '(calm)' : '(rage)') : '') : 'none'));
  }
  const want = ['3:boss(rage)', '6:battleship', '9:carrier', '12:boss(calm)', '15:bigsub', '18:boss(rage)'];
  if (out.order.join() !== want.join()) fail.push('order ' + out.order.join());
  // 보스 하나만 내 앞에 두고 시간을 흘린다 (내 배는 무적, 제자리)
  function solo(kind, dist) {
    d.clearEnemies();
    const fx = Math.sin(P.heading), fz = Math.cos(P.heading);
    const b = d.spawnEnemy(kind, P.x + fx * dist, P.z + fz * dist, P.heading + Math.PI / 2, 9, true, null);
    b.noRage = true;
    return b;
  }
  function run(sec, b, each) {
    for (let i = 0; i < sec * 60; i++) {
      P.hp = P.maxHp; P.x = P.x; P.vx = 0; P.vz = 0; d.Game.shieldT = 0;
      d.advance(1, 1 / 60);
      if (each) each(i);
      if (!b.alive) break;
    }
  }
  // 2) 전함: 붉은 원 경고 → 포탄 6발. 가까우면(salvoRange[0] 안) 쏘지 않는다. 뒤에서 맞으면 rearMul배
  {
    const b = solo('battleship', 420); let maxSh = 0, warned = 0;
    run(25, b, () => { const n = d.shells.filter(s => s.on && s.owner === 1).length; if (n > maxSh) maxSh = n; if (b.ai.salPh === 1) warned++; });
    out.bs = { hpMax: Math.round(b.maxHp), shellsInAir: maxSh, warnFrames: warned, tris: b.meshes.reduce((n, m) => n + m.geometry.attributes.position.count / 3, 0) };
    if (maxSh < 6) fail.push('battleship salvo shells ' + maxSh);
    if (warned < 60) fail.push('battleship warn frames ' + warned);
    // 가까이: 일제 사격을 시작하는 순간의 거리가 늘 salvoRange[0]보다 멀어야 한다 (배가 멀어지면 다시 쏜다)
    const c = solo('battleship', 110); let minD = 1e9, ph = 0, nSal = 0;
    run(40, c, () => { if (c.ai.salPh === 1 && ph === 0) { nSal++; minD = Math.min(minD, Math.hypot(P.x - c.x, P.z - c.z)); } ph = c.ai.salPh; });
    out.bs.closeMinSalvoDist = nSal ? Math.round(minD) : null;
    if (nSal && minD < d.CONFIG.enemy.battleship.salvoRange[0]) fail.push('battleship fired at close range ' + minD);
    // 약점: 앞에서 쏜 것과 뒤에서 쏜 것
    const w = solo('battleship', 300), hp0 = w.hp, hx = Math.sin(w.heading), hz = Math.cos(w.heading);
    d.damageBoat(w, 100, w.x + hx * 200, w.z + hz * 200, true); const front = hp0 - w.hp;
    const hp1 = w.hp; d.damageBoat(w, 100, w.x - hx * 200, w.z - hz * 200, true); const rear = hp1 - w.hp;
    out.bs.front = Math.round(front); out.bs.rear = Math.round(rear);
    if (!(rear > front * 1.4)) fail.push('battleship rear weak ' + front + ' ' + rear);
  }
  // 3) 항공모함: 몇 초 안에 함재기를 띄우고, 띄우는 동안 2배 피해, 격침하면 함재기 추락
  {
    const b = solo('carrier', 380); let maxAir = 0, openHit = null;
    let before = 0, after = -1, shut = null;
    run(40, b, () => {
      const n = d.airs.filter(a => a.alive && a.home === b).length; if (n > maxAir) maxAir = n;
      if (openHit === null && b.ai.openT > 0.5) { const h0 = b.hp; d.damageBoat(b, 50, P.x, P.z, true); openHit = Math.round(h0 - b.hp); }
      if (shut === null && openHit !== null && !(b.ai.openT > 0)) { const h1 = b.hp; d.damageBoat(b, 50, P.x, P.z, true); shut = Math.round(h1 - b.hp); }
      if (n >= 2 && shut !== null) { before = n; d.damageBoat(b, 1e9, P.x, P.z, true); after = d.airs.filter(a => a.alive && a.home === b).length; }   // 함재기가 떠 있을 때 격침
    });
    out.cv = { hpMax: Math.round(b.maxHp), maxAir: maxAir, openHit: openHit, shutHit: shut, airBeforeSink: before, airAfterSink: after, tris: b.meshes.reduce((n, m) => n + m.geometry.attributes.position.count / 3, 0) };
    if (maxAir < 2) fail.push('carrier launched ' + maxAir);
    if (!(openHit > shut * 1.5)) fail.push('carrier open weak ' + openHit + ' ' + shut);
    if (before < 2 || after !== 0) fail.push('carrier aircraft before ' + before + ' after ' + after);
  }
  // 4) 대형 잠수함: 잠수 중 무적, 떠오르기 전 경고, 떠올라 어뢰 부채꼴(5발씩 두 번)
  {
    const b = solo('bigsub', 300); let warn = 0, maxT = 0, up = 0, subHit = null;
    run(30, b, () => {
      if (b.ai.warned) warn++;
      const n = d.torps.filter(t => t.on).length; if (n > maxT) maxT = n;
      if (!b.submerged) up++;
      if (subHit === null && b.submerged) { const h0 = b.hp; d.damageBoat(b, 50, P.x, P.z, true); subHit = h0 - b.hp; }
    });
    out.sub = { hpMax: Math.round(b.maxHp), warnFrames: warn, maxTorps: maxT, upFrames: up, hitWhileSubmerged: subHit, tris: b.meshes.reduce((n, m) => n + m.geometry.attributes.position.count / 3, 0) };
    if (warn < 30) fail.push('bigsub warn ' + warn);
    if (maxT < 8) fail.push('bigsub torps ' + maxT);
    if (subHit !== 0) fail.push('bigsub hit while submerged');
  }
  // 5) 격파 보상과 업적 (보스 셋 + 기함)
  {
    d.clearEnemies();
    const ms0 = d.Game.missiles;
    for (const k of ['battleship', 'carrier', 'bigsub', 'boss']) { const b = solo(k, 300); b.submerged = false; d.damageBoat(b, 1e9, P.x, P.z, true); d.advance(1, 1 / 60); }
    out.reward = { missiles: d.Game.missiles - ms0, ach: ['bship', 'carrier', 'bigsub', 'boss1', 'boss4'].map(k => k + ':' + (d.Rec.ach && d.Rec.ach[k] ? 1 : 0)).join(' ') };
    if (out.reward.ach.indexOf(':0') >= 0) fail.push('ach ' + out.reward.ach);
  }
  // 6) 보스 체력바 이름
  {
    const b = solo('carrier', 300); d.Hud.update ? 0 : 0; window.__hold = false; d.advance(2, 1 / 60);
    out.bar = document.querySelector('#bossbar .lbl').textContent;
    window.__hold = true;
  }
  out.fail = fail;
  return out;
});
await page.waitForTimeout(300);
await page.screenshot({ path: ROOT + '/shots/bosstest.png' });
console.log(JSON.stringify(R));
console.log(R.fail.length ? 'FAIL ' + R.fail.join(' | ') : 'ALL PASS');
console.log(logs.join('\n') || 'NO ERRORS');
await browser.close();
