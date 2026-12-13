// 헬기 전용 공격 스크린샷: 레이저 조준, 폭격 경고·낙하, 미사일 회피, 전함 일제 사격 원
// 사용: node tools/helishot.mjs [html 경로] [접두어]   → shots/<접두어>heli_*.png
import { open } from './lib.mjs';
import { ROOT } from './env.mjs';
const file = process.argv[2] || ROOT + '/tools/test.html', pre = process.argv[3] || '';
const out = n => ROOT + '/shots/' + pre + n + '.png';
const { browser, page, logs } = await open({ file, W: 1280, H: 720 });

await page.evaluate(() => {
  const d = __dbg; d.beginGame(); d.advance(30, 1 / 60); d.clearEnemies();
  const P = d.player;
  d.spawnEnemy('fast', P.x + 3000, P.z + 3000, 0, 1, false, null);   // 웨이브가 끝나지 않게 멀리 한 척
  window.__hold = true;
  window.__solo = function (kind, dist, side) {
    for (const a of d.airs) { a.alive = false; a.on = false; a.root.visible = false; if (a.laser) { a.laser.visible = false; a.dot.visible = false; } }
    const fx = Math.sin(P.heading), fz = Math.cos(P.heading);
    if (kind === 'heli') { const a = d.airSpawn('heli', P.x + fx * dist + fz * side, P.z + fz * dist - fx * side, 9); a.spT = 99; return a; }
    return null;
  };
  window.__run = function (n, cond) { for (let i = 0; i < n; i++) { P.hp = P.maxHp; P.vx = 0; P.vz = 0; d.advance(1, 1 / 60); if (cond && cond()) return i; } return n; };
  window.__cam = function (back, up, ahead, lookY) {
    const cam = d.camera, fx = Math.sin(P.heading), fz = Math.cos(P.heading);
    cam.position.set(P.x - fx * back, P.y + up, P.z - fz * back); cam.up.set(0, 1, 0);
    cam.lookAt(P.x + fx * ahead, P.y + lookY, P.z + fz * ahead); cam.fov = d.CONFIG.camera.fov; cam.updateProjectionMatrix();
  };
});
const snap = async (name) => { await page.waitForTimeout(400); await page.screenshot({ path: out(name) }); };

// 1) 레이저 조준
const hasNew = await page.evaluate(() => !!__dbg.CONFIG.air.heli.specEvery);
if (hasNew) {
  await page.evaluate(() => { const a = __solo('heli', 150, 40); a.y = 34; a.spT = 0; a.spNext = 0; window.__a = a; __run(600, () => a.lockT > 0); __run(50); __cam(26, 10, 90, 12); });
  await snap('heli_laser');
  // 1-b) EMP: 레이저가 끝나면 붉은 원 → 터지면 엔진 정지 표시
  await page.evaluate(() => { const a = window.__a; __run(600, () => a.empPh === 1); __run(40); __cam(70, 55, 10, 0); });
  await snap('heli_emp_warn');
  await page.evaluate(() => { const a = window.__a; __run(600, () => a.empPh === 0); __run(8); __cam(26, 12, 60, 2); });
  await snap('heli_emp_hit');
  // 2) 폭격: 경고 원 → 떨어지는 폭탄 → 터짐
  await page.evaluate(() => { const a = __solo('heli', 170, -50); a.spT = 0; a.spNext = 1; window.__a = a; __run(600, () => a.bombPh === 1); __run(70); __cam(70, 55, 10, 0); });
  await snap('heli_bomb_warn');
  await page.evaluate(() => { const a = window.__a; __run(600, () => a.bombPh === 2); __run(100); __cam(70, 55, 10, 0); });
  await snap('heli_bomb_fall');
  await page.evaluate(() => { __run(24); __cam(70, 55, 10, 0); });
  await snap('heli_bomb_hit');
  // 3) 회피: 내 미사일이 다가오면 옆으로 빠지며 섬광탄을 뿌린다
  await page.evaluate(() => {
    __run(400); const d = __dbg, a = __solo('heli', 170, 0); a.y = 34; a.hp = a.maxHp = 1e6; d.CONFIG.air.heli.dodgeP = 1; d.Game.missiles = 3;
    __run(20); d.launchMissile(); const m = d.missiles.find(q => q.on && q.owner === 0);
    __run(600, () => m.dodged); __run(10);
  });
  await snap('heli_dodge');
}
// 4) 전함 일제 사격 경고 원 (반지름 비교용)
await page.evaluate(() => {
  const d = __dbg, P = d.player; __solo('none');
  for (const e of d.enemies) if (e.kind !== 'fast') e.alive = false;
  const fx = Math.sin(P.heading), fz = Math.cos(P.heading);
  const b = d.spawnEnemy('battleship', P.x + fx * 420, P.z + fz * 420, P.heading + Math.PI / 2, 9, true, null); b.noRage = true;
  __run(1800, () => b.ai.salPh === 1); __run(60); __cam(70, 55, 10, 0);
});
await snap('bs_ring');
console.log(logs.filter(l => /error/i.test(l)).join('\n') || 'NO ERRORS');
await browser.close();
