// 헬기 피해 테스트: 헬기를 배 앞 일정 위치에 고정하고 무기별(미사일·기관총·함포), 난이도별(보통·어려움)로 쏴서
// 맞은 횟수·피해량·남은 체력을 기록한다. 모든 경우에 헬기가 격추되고 체력이 숫자(NaN 아님)여야 PASS
// 사용: node tools/airdmg.mjs [html 경로]
import { open } from './lib.mjs';
import { ROOT } from './env.mjs';
const file = process.argv[2] || ROOT + '/tools/test.html', out = {};
for (const diff of ['normal', 'hard']) {
  out[diff] = {};
  for (const weapon of ['missile', 'mg', 'cannon']) {
    const { browser, page, logs } = await open({ file });
    const r = await page.evaluate(([diff, weapon]) => {
      const d = __dbg; d.selectDiff(diff); d.beginGame(); d.advance(30, 1 / 60); d.clearEnemies();
      if (d.CONFIG.air.heli.dodgeP) d.CONFIG.air.heli.dodgeP = 0;   // 피해량만 잰다 (헬기 회피는 helitest.mjs에서 따로 본다)
      const P = d.player, sh = Math.sin(P.heading), ch = Math.cos(P.heading);
      const hx = P.x + sh * 180, hz = P.z + ch * 180, hy = 36;
      const a = d.airSpawn('heli', hx, hz, 5);                 // 5번째 웨이브 헬기
      const pin = () => { a.x = hx; a.y = hy; a.z = hz; a.vx = a.vy = a.vz = 0; };
      const rec = { maxHp: +a.maxHp.toFixed(1), shots: 0, hits: 0, dmg: 0, events: [] };
      let last = a.hp;
      const step = () => { pin(); d.advance(1, 1 / 60); if (a.hp !== last) { const dv = last - a.hp; rec.hits++; rec.dmg += dv; if (rec.events.length < 12) rec.events.push(Number.isNaN(dv) ? 'NaN' : +dv.toFixed(1)); last = a.hp; } };
      if (weapon === 'missile') {
        d.Game.missiles = 3;
        for (let k = 0; k < 3; k++) { if (a.alive) { d.launchMissile(); rec.shots++; } for (let f = 0; f < 240; f++) step(); }
      } else if (weapon === 'mg') {
        for (let k = 0; k < 60 && a.alive; k++) {
          const ox = P.x, oy = P.y + 3.5, oz = P.z, dx = hx - ox, dy = hy - oy, dz = hz - oz, L = Math.hypot(dx, dy, dz), v = 400;
          d.bulletSpawn(ox, oy, oz, dx / L * v, dy / L * v, dz / L * v, 2, d.CONFIG.mg.damage, 0); rec.shots++;
          for (let f = 0; f < 5; f++) step();
        }
        for (let f = 0; f < 60; f++) step();
      } else {
        const C = d.CONFIG.cannon;
        for (let k = 0; k < 6 && a.alive; k++) {
          const ox = P.x, oy = P.y + 3, oz = P.z, dx = hx - ox, dy = hy - oy, dz = hz - oz, L = Math.hypot(dx, dy, dz), v = 265;
          d.shellSpawn(ox, oy, oz, dx / L * v, dy / L * v, dz / L * v, 0, 0, C.damage, C.damage * C.splashK, C.radius, 1); rec.shots++;
          for (let f = 0; f < 90; f++) step();
        }
      }
      rec.dmg = Number.isNaN(rec.dmg) ? 'NaN' : +rec.dmg.toFixed(1);
      rec.hpLeft = Number.isNaN(a.hp) ? 'NaN' : +a.hp.toFixed(1); rec.alive = a.alive;
      return rec;
    }, [diff, weapon]);
    r.errors = logs.filter(l => /pageerror|error/i.test(l)).length;
    out[diff][weapon] = r;
    await browser.close();
  }
}
let ok = true;
for (const df in out) for (const w in out[df]) {
  const r = out[df][w], pass = !r.alive && r.hpLeft !== 'NaN' && r.dmg !== 'NaN' && r.errors === 0;
  if (!pass) ok = false;
  console.log(df, w, 'maxHp', r.maxHp, 'shots', r.shots, 'hits', r.hits, 'dmg', r.dmg, 'hpLeft', r.hpLeft, pass ? 'PASS' : 'FAIL');
}
console.log(ok ? 'ALL PASS' : 'FAIL');
process.exitCode = ok ? 0 : 1;
