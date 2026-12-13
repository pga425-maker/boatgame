// 항공모함 확인용: 모양 크기와 판정 치수(MODELS)가 맞는지, 60초 동안 띄운 함재기 수(드론·헬기), 체력, 기함과 크기 비교 스크린샷
//   (비행갑판이 선체 밖으로 나와 있어 모양 폭은 판정 폭보다 약 1.27배 넓다: 원래 디자인)
// 사용: node tools/cvtest.mjs [html 경로] [접두어]
import { open } from './lib.mjs';
import { ROOT } from './env.mjs';
const file = process.argv[2] || ROOT + '/tools/test.html', pre = process.argv[3] || '';
const { browser, page, logs } = await open({ file, W: 1280, H: 720 });
const R = await page.evaluate(() => {
  const d = __dbg, P = d.player, out = {}, fail = [];
  d.beginGame(); d.advance(30, 1 / 60); d.clearEnemies(); window.__hold = true;
  const fx = Math.sin(P.heading), fz = Math.cos(P.heading);
  const b = d.spawnEnemy('carrier', P.x + fx * 420, P.z + fz * 420, P.heading + Math.PI / 2, 9, true, null);
  const g = b.meshes[0].geometry; g.computeBoundingBox(); const bb = g.boundingBox, M = b.M;
  out.size = { modelL: +(bb.max.z - bb.min.z).toFixed(1), modelB: +(bb.max.x - bb.min.x).toFixed(1), judgeL: M.L, judgeB: M.B, ratioL: +((bb.max.z - bb.min.z) / M.L).toFixed(2), ratioB: +((bb.max.x - bb.min.x) / M.B).toFixed(2) };
  if (Math.abs(out.size.modelL - M.L) > M.L * 0.12 || Math.abs(out.size.modelB - M.B) > M.B * 0.3) fail.push('size mismatch ' + JSON.stringify(out.size));
  out.hp = Math.round(b.maxHp);
  const seen = new Set(); let drones = 0, helis = 0, maxUp = 0;
  for (let i = 0; i < 60 * 60; i++) {
    P.hp = P.maxHp; P.vx = 0; P.vz = 0; b.hp = b.maxHp; d.advance(1, 1 / 60);
    let up = 0;
    for (const a of d.airs) if (a.alive && a.home === b) { up++; if (!seen.has(a)) { seen.add(a); if (a.kind === 'heli') helis++; else drones++; } }
    for (const a of [...seen]) if (!a.alive) seen.delete(a);
    if (up > maxUp) maxUp = up;
  }
  out.launched60s = { drones, helis, maxUp };
  if (helis < 2 || drones < 6) fail.push('launch ' + JSON.stringify(out.launched60s));
  if (maxUp > d.CONFIG.enemy.carrier.airMax) fail.push('airMax over ' + maxUp);
  // 크기 비교 장면: 내 배 앞에 기함과 항공모함을 나란히
  d.clearEnemies(); for (const a of d.airs) { a.alive = false; a.on = false; a.root.visible = false; }
  const rx = Math.cos(P.heading), rz = -Math.sin(P.heading);
  const c = d.spawnEnemy('carrier', P.x + fx * 150 - rx * 45, P.z + fz * 150 - rz * 45, P.heading + Math.PI / 2, 9, true, null);
  const k = d.spawnEnemy('boss', P.x + fx * 150 + rx * 45, P.z + fz * 150 + rz * 45, P.heading + Math.PI / 2, 9, true, null);
  c.ai.launchT = 99; k.noRage = true;
  for (let i = 0; i < 3; i++) { P.vx = 0; P.vz = 0; d.advance(1, 1 / 60); }
  const cam = d.camera; cam.position.set(P.x - fx * 20, P.y + 38, P.z - fz * 20); cam.lookAt(P.x + fx * 150, P.y, P.z + fz * 150); cam.updateProjectionMatrix();
  out.fail = fail; return out;
});
await page.waitForTimeout(500); await page.screenshot({ path: ROOT + '/shots/' + pre + 'cv_size.png' });
console.log(JSON.stringify(R));
if (logs.some(l => /error/i.test(l))) console.log(logs.join('\n'));
console.log(R.fail.length ? 'FAIL ' + R.fail.join(' | ') : 'ALL PASS');
await browser.close();
