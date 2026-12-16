// 쌍열 기관총·탄 퍼짐·폭탄 모양 확인: 상점 구매, 두 줄(좌우 번갈아)·데미지 +60%, 저장/이어하기, 탄 퍼짐, 헬기 폭탄 모양
// 사용: node tools/twintest.mjs [html 경로] [접두어]   (시험용 빌드의 window.__bspy 로 쏜 탄을 받는다)
import { open } from './lib.mjs';
import { ROOT } from './env.mjs';
const file = process.argv[2] || ROOT + '/tools/test.html', pre = process.argv[3] || '';
const { page, logs } = await open({ file, W: 1280, H: 720 });
const R = await page.evaluate(() => {
  const d = __dbg, P = d.player, out = {}, fail = [], C = d.CONFIG;
  d.beginGame(); d.advance(30, 1 / 60); d.clearEnemies(); window.__hold = true; d.Game.state = 'play';
  const far = d.spawnEnemy('gunboat', P.x + 1700, P.z + 1700, 0, 1, false, null); far.hp = far.maxHp = 1e9;   // 웨이브가 끝나 카드 화면이 뜨지 않게 멀리 둔 표적 (가만히 두면 안 오게)
  const keepFar = () => { far.x = P.x + 1700; far.z = P.z + 1700; far.vx = far.vz = 0; };
  let seed = 777; Math.random = function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const spawned = []; window.__bspy = (x, y, z, vx, vy, vz, dmg, owner) => { if (owner === 0) spawned.push({ x, y, z, vx, vy, vz, dmg }); };
  function fire(n) { spawned.length = 0; d.Input.lmb = true; for (let i = 0; i < n; i++) { P.vx = 0; P.vz = 0; P.hp = P.maxHp; keepFar(); d.Game.state = 'play'; d.advance(1, 1 / 60); } d.Input.lmb = false; return spawned.slice(); }
  function stats(list) {
    // 조준 방향(평균 방향)에 수직인 가로 위치와 방향 퍼짐
    let ax = 0, az = 0; for (const b of list) { const l = Math.hypot(b.vx, b.vz); ax += b.vx / l; az += b.vz / l; }
    const al = Math.hypot(ax, az); ax /= al; az /= al;
    const pv = new d.camera.position.constructor(); P.mgPivot.getWorldPosition(pv);
    const lat = list.map(b => { const l = Math.hypot(b.vx, b.vz); return (b.x - pv.x) * (b.vz / l) - (b.z - pv.z) * (b.vx / l); });   // 포탑 축에서 탄 방향에 수직인 거리
    const ang = list.map(b => { const l = Math.hypot(b.vx, b.vz); return Math.asin((b.vx / l) * az - (b.vz / l) * ax); });   // 방향 오차(rad)
    const sd = a => { const m = a.reduce((x, y) => x + y, 0) / a.length; return Math.sqrt(a.reduce((x, y) => x + (y - m) * (y - m), 0) / a.length); };
    return { lat: lat.map(v => +v.toFixed(2)), ang: ang.map(v => +v.toFixed(3)), n: list.length, latMin: +Math.min(...lat).toFixed(2), latMax: +Math.max(...lat).toFixed(2), angSd: +sd(ang).toFixed(4), dmg: [...new Set(list.map(b => +b.dmg.toFixed(2)))] };
  }
  // 1) 기본 총 (쌍열 전): 가운데 한 줄, 데미지 3
  fire(60);                                              // 포탑이 조준 방향으로 돌아가 자리를 잡을 때까지 (처음 몇 발은 포탑이 도는 중)
  const s0 = fire(90); out.single = stats(s0);
  if (Math.max(Math.abs(out.single.latMin), Math.abs(out.single.latMax)) > 0.2 || out.single.dmg[0] !== C.mg.damage) fail.push('single ' + JSON.stringify(out.single));
  // 2) 상점 구매
  const it = C.skills.shop.find(q => q.id === 'twin');
  if (!it || !it.perm) fail.push('shop item missing');
  d.Skill.pts = 500; const before = d.Skill.pts;
  const ok = d.shopBuy('twin');
  out.bought = { ok, twin: d.Skill.twin, spent: before - d.Skill.pts, mesh2: P.mgMesh2 && P.mgMesh2.visible, x1: P.mgMesh.position.x, x2: P.mgMesh2 && P.mgMesh2.position.x };
  if (!ok || !d.Skill.twin || before - d.Skill.pts !== it.cost || !P.mgMesh2.visible) fail.push('buy ' + JSON.stringify(out.bought));
  if (d.shopBuy('twin')) fail.push('bought twice');
  // 3) 쌍열: 좌우 두 줄(번갈아), 데미지 ×1.6, 발사 수는 그대로
  fire(120);
  const s1 = fire(90); out.twin = stats(s1);
  const side = C.skills.twin.side;
  // 두 줄: 이어 나가는 두 발은 좌우로 2*side 만큼 벌어져 있다 (포탑이 조금씩 도는 것은 서로 상쇄되게 이웃한 발끼리 비교)
  { const L = out.twin.lat; let sum = 0; for (let i = 1; i < L.length; i++) sum += Math.abs(L[i] - L[i - 1]); out.twinGap = +(sum / (L.length - 1)).toFixed(2); out.expectGap = 2 * side; if (Math.abs(out.twinGap - 2 * side) > 0.12) fail.push('twin gap ' + out.twinGap); }
  { const L = out.single.lat; let sum = 0; for (let i = 1; i < L.length; i++) sum += Math.abs(L[i] - L[i - 1]); out.singleGap = +(sum / (L.length - 1)).toFixed(2); if (out.singleGap > 0.1) fail.push('single gap ' + out.singleGap); }
  if (Math.abs(out.twin.dmg[0] - C.mg.damage * C.skills.twin.dmg) > 0.01) fail.push('twin dmg ' + JSON.stringify(out.twin));
  if (Math.abs(s1.length - s0.length) > 4) fail.push('rate changed ' + s0.length + ' -> ' + s1.length);
  { let alt = 0, last = 0; for (const b of s1) { const l = Math.hypot(b.vx, b.vz); const q = (b.x - P.x) > 0 ? 1 : -1; if (q !== last) alt++; last = q; } out.alternations = alt; }
  // 4) 탄 퍼짐: 이전 값(0.014)보다 줄었는지
  out.spreadCfg = C.mg.spread; if (!(C.mg.spread <= 0.007)) fail.push('spread not reduced');
  // 5) 저장·이어하기: 쌍열 여부가 저장되고, 옛 코드(필드 없음)는 꺼진 채로 읽힌다
  d.Game.state = 'play'; const snap = d.runSnapshot(); out.snapTw = snap.tw; if (snap.tw !== 1) fail.push('snapshot tw');
  const snap2 = JSON.parse(JSON.stringify(snap)); delete snap2.tw;
  const code1 = d.toCode(snap), code2 = d.toCode(snap2);
  d.loadRun(d.fromCode(code2)); out.afterOldCode = d.Skill.twin; if (d.Skill.twin) fail.push('old code turned twin on');
  d.loadRun(d.fromCode(code1)); out.afterNewCode = d.Skill.twin; if (!d.Skill.twin || !P.mgMesh2.visible) fail.push('new code lost twin');
  // 6) 새 판은 쌍열이 풀린다
  d.beginGame(); out.afterNewGame = { twin: d.Skill.twin, mesh2: P.mgMesh2.visible, x1: P.mgMesh.position.x }; if (d.Skill.twin || P.mgMesh2.visible || P.mgMesh.position.x !== 0) fail.push('new game kept twin');
  // 7) 헬기 폭탄 모양
  d.clearEnemies(); d.advance(5, 1 / 60); d.Game.state = 'play';
  const a = d.airSpawn('heli', P.x + 250, P.z, 9); a.spT = 99; a.bombPh = 1; a.bombW = 0.05; a.bombX = P.x; a.bombZ = P.z; a.ringT = 9;
  let bs = [];
  for (let i = 0; i < 90 && bs.length < Math.max(1, C.air.heli.bombN - 1); i++) { P.hp = P.maxHp; d.Game.state = 'play'; d.advance(1, 1 / 60); const q = d.shells.filter(s => s.on && s.owner === 1); if (q.length > bs.length) bs = q; }
  out.bombs = { n: bs.length, flagged: bs.filter(s => s.bomb).length, verts: bs[0] ? bs[0].mesh.geometry.attributes.position.count : 0, scale: bs[0] && bs[0].mesh.scale.x };
  if (bs.length < Math.max(1, C.air.heli.bombN - 1) || bs.some(s => !s.bomb)) fail.push('bombs ' + JSON.stringify(out.bombs));
  // 일반 포탄은 다시 포탄 모양
  d.fireCannon(P, P.x + 100, P.z, 265, 26, 60, 50, 22, 0, 0, 1, null);
  const cs = d.shells.find(s => s.on && s.owner === 0); out.cannonShell = { bomb: cs && cs.bomb, verts: cs && cs.mesh.geometry.attributes.position.count };
  if (!cs || cs.bomb || cs.mesh.geometry.attributes.position.count === out.bombs.verts) fail.push('cannon shell geometry ' + JSON.stringify(out.cannonShell));
  out.fail = fail; return out;
});
// 화면: 쌍열 기관총 모델을 가까이서
await page.evaluate(() => {
  const d = __dbg, P = d.player, C = d.CONFIG;
  d.beginGame(); d.advance(10, 1 / 60); d.clearEnemies(); window.__hold = true; d.Skill.pts = 500; d.shopBuy('twin');
  d.Game.state = 'play'; d.Cam.view = 0;
  const cam = d.camera, sh = Math.sin(P.heading), ch = Math.cos(P.heading), rx = Math.cos(P.heading), rz = -Math.sin(P.heading);
  P.mgMesh.getWorldPosition(cam.position); const g = cam.position.clone();
  cam.position.set(g.x + sh * 6 + rx * 2.5, g.y + 2.2, g.z + ch * 6 + rz * 2.5); cam.lookAt(g.x, g.y + 0.5, g.z); cam.updateProjectionMatrix();
});
await page.waitForTimeout(400); await page.screenshot({ path: ROOT + '/shots/' + pre + 'twin_gun.png' });
for (const k of ['single', 'twin']) if (R[k]) { delete R[k].lat; delete R[k].ang; }
console.log(JSON.stringify(R, null, 1));
if (logs.some(l => /error/i.test(l))) console.log(logs.join('\n'));
console.log(R.fail.length ? 'FAIL' : 'ALL PASS');
await page.context().browser().close();
