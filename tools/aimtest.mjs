// 함포가 조준한 대로 나가는지: (A) 락온·사격 컴퓨터로 쏘면 빗나가지 않음 (C) 바다 조준점 앞 파도에 걸려 짧게 떨어지지 않음
// 사용: node tools/aimtest.mjs
import { open } from './lib.mjs';
const { page } = await open({ W: 640, H: 360 });
const out = await page.evaluate(() => {
  const d = __dbg, P = d.player, C = d.CONFIG.cannon, res = {}, fail = [];
  d.beginGame(); d.advance(30, 1 / 60); d.clearEnemies(); window.__hold = true; d.Game.state = 'play'; d.ISLES.length = 0; d.REEFS.length = 0;
  const step = (n, f) => { for (let i = 0; i < n; i++) { d.Game.state = 'play'; if (f) f(); d.advance(1, 1 / 60); } };
  // C) 바다에 쏜 포탄이 조준점에서 얼마나 떨어져 떨어지는가
  const shoot = (skip) => {
    C.waveSkip = skip; const errs = [];
    for (let k = 0; k < 60; k++) {
      const a = P.heading + (k % 7 - 3) * 0.25, r = 30 + (k * 37) % 560;
      const tx = P.x + Math.sin(a) * r, tz = P.z + Math.cos(a) * r;
      d.fireCannon(P, tx, tz, C.shellSpeed, C.gravity, 0, 0, 1, 0, 0, 1, null);
      const s = d.shells.find(q => q.on && q.tx === tx && q.tz === tz);
      let lx = s.x, lz = s.z;
      for (let i = 0; i < 600 && s.on; i++) { lx = s.x; lz = s.z; P.vx = P.vz = 0; P.hp = P.maxHp; if (d.enemies.some(b => b.alive)) d.clearEnemies(); d.advance(1, 1 / 60); }
      errs.push(Math.hypot(lx - tx, lz - tz));
      step(10);
    }
    errs.sort((u, v) => u - v);
    return { median: +errs[30].toFixed(1), p90: +errs[54].toFixed(1), max: +errs[59].toFixed(1), over15: errs.filter(e => e > 15).length };
  };
  res.waveOld = shoot(1e9); res.waveNew = shoot(3);
  if (res.waveNew.over15 > 0 || res.waveNew.max > 12) fail.push('wave ' + JSON.stringify(res.waveNew));
  // A) 락온·사격 컴퓨터: 50발 모두 표적을 따라가는 포탄 (빗나가는 포탄 없음)
  const e = d.spawnEnemy('gunboat', P.x + Math.sin(P.heading) * 300, P.z + Math.cos(P.heading) * 300, 0, 1, false, null); e.hp = e.maxHp = 1e9;
  const cnt = (mode) => {
    let homing = 0;
    for (let k = 0; k < 50; k++) {
      d.Lock.target = mode === 'lock' ? e : null; d.Fcs.target = mode === 'fcs' ? e : null;
      d.Aim.seaX = e.x; d.Aim.seaZ = e.z;
      d.cannonShot(P, 0, 0, 0);
      const s = d.shells.filter(q => q.on && q.owner === 0).pop();
      if (s.homing === e) homing++;
      s.on = false; s.mesh.visible = false;
    }
    d.Lock.target = null; d.Fcs.target = null;
    return homing;
  };
  C.sure = true; res.lock = cnt('lock'); res.fcs = cnt('fcs');
  C.sure = false; res.lockOld = cnt('lock'); res.fcsOld = cnt('fcs'); C.sure = true;
  if (res.lock !== 50 || res.fcs !== 50) fail.push('sure ' + res.lock + '/' + res.fcs);
  if (res.lockOld === 50 && res.fcsOld === 50) fail.push('old chance not applied');
  res.fail = fail;
  return res;
});
console.log(JSON.stringify(out, null, 1));
console.log(out.fail.length ? 'FAIL' : 'ALL PASS');
await page.context().browser().close();
