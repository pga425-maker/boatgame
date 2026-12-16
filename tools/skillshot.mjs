// 스킬 트리 확장 화면 확인: 일시정지 트리(PC·작은 화면), 불바다 포탄, 헬기 큰 폭탄 1발
// 사용: node tools/skillshot.mjs [접두어]
import { open } from './lib.mjs';
import { ROOT } from './env.mjs';
const pre = process.argv[2] || 'sk_';
async function tree(W, H, name) {
  const { page, logs } = await open({ W, H });
  await page.evaluate(() => {
    const d = __dbg; d.beginGame(); d.advance(20, 1 / 60); window.__hold = true;
    d.Skill.pts = 260;
    d.Skill.r = { h0: 3, h1: 3, h2: 1, h3: 1, h10: 2, h5: 3, h6: 1, h8: 1, g0: 3, g1: 1, g10: 1, c0: 3, c1: 3, c2: 3, c3: 1, c4: 1, c6: 3, c11: 1, c8: 1, c5: 3, m0: 1, e0: 3, e1: 3, e2: 3, e10: 2 };
    d.Skill.sel = 'c12'; d.pauseGame();
  });
  await page.waitForTimeout(700);
  await page.screenshot({ path: ROOT + '/shots/' + pre + name + '.png' });
  if (logs.some(l => /error/i.test(l))) console.log(name, logs.join('\n'));
  await page.context().browser().close();
}
await tree(1280, 720, 'tree_pc');
await tree(844, 390, 'tree_small');
// 불바다 포탄과 헬기 폭탄
{
  const { page } = await open({ W: 1280, H: 720 });
  await page.evaluate(() => {
    const d = __dbg, P = d.player; d.beginGame(); d.advance(20, 1 / 60); d.clearEnemies(); window.__hold = true; d.Game.state = 'play';
    d.Skill.r = { c11: 2 };
    const sh = Math.sin(P.heading), ch = Math.cos(P.heading);
    const e = d.spawnEnemy('gunboat', P.x + sh * 120, P.z + ch * 120, P.heading + 1.4, 1, false, null); e.hp = e.maxHp = 1e6;
    window.__e = e;
    d.fireCannon(P, e.x + 4, e.z, 265, 26, 0, 0, 22, 0, 0, 1, null);
    for (let i = 0; i < 80; i++) { P.vx = P.vz = 0; P.hp = P.maxHp; d.Game.state = 'play'; d.advance(1, 1 / 60); }
  });
  await page.waitForTimeout(300); await page.screenshot({ path: ROOT + '/shots/' + pre + 'fire.png' });
  await page.evaluate(() => {
    const d = __dbg, P = d.player; d.clearEnemies(); d.Skill.r = {};
    const sh = Math.sin(P.heading), ch = Math.cos(P.heading);
    const a = d.airSpawn('heli', P.x + sh * 160, P.z + ch * 160, 9); a.spT = 99; a.bombPh = 1; a.bombW = 0.05; a.bombX = P.x + sh * 90; a.bombZ = P.z + ch * 90; a.ringT = 0;
    for (let i = 0; i < 95; i++) { P.vx = P.vz = 0; P.hp = P.maxHp; d.Game.state = 'play'; d.advance(1, 1 / 60); }
  });
  await page.waitForTimeout(200); await page.screenshot({ path: ROOT + '/shots/' + pre + 'bomb_fall.png' });
  await page.evaluate(() => { const d = __dbg, P = d.player; for (let i = 0; i < 60; i++) { P.hp = P.maxHp; d.Game.state = 'play'; d.advance(1, 1 / 60); if (!d.shells.some(s => s.on && s.bomb)) break; } for (let i = 0; i < 6; i++) d.advance(1, 1 / 60); });
  await page.waitForTimeout(100); await page.screenshot({ path: ROOT + '/shots/' + pre + 'bomb_hit.png' });
  await page.context().browser().close();
}
console.log('done');
