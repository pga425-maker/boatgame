// B-2 폭격·핵폭탄을 여러 번 쓰면 쓴 횟수만큼 실행되는지 (폭격기 최대 6대, 넘으면 무시하고 아이템은 남김)
// 사용: node tools/b2multi.mjs
import { open } from './lib.mjs';
const { page } = await open({ W: 640, H: 360 });
const out = await page.evaluate(() => {
  const d = __dbg, P = d.player, res = {}, fail = [];
  d.beginGame(); d.advance(30, 1 / 60); d.clearEnemies(); window.__hold = true; d.Game.state = 'play'; d.ISLES.length = 0; d.REEFS.length = 0;
  const live = () => d.bombers.filter(b => b.on).length;
  const wait = (n, f) => { for (let i = 0; i < n; i++) { d.Game.state = 'play'; P.hp = P.maxHp; d.Game.shieldT = 5; if (f) f(); d.advance(1, 1 / 60); } };
  // 1) 핵폭탄 4번: 폭격기 4대, 폭발 4번
  d.Game.items.length = 0;
  let calls = 0; for (let i = 0; i < 4; i++) { d.Game.items.push('nuke'); d.useItem(0); calls++; }
  res.nukeBombers = live();
  const fell = new Set(); let det = 0, prev = new Map();
  for (let i = 0; i < 60 * 8; i++) {
    wait(1);
    for (const p of d.iproj) {
      const was = prev.get(p) || false, now = p.on && p.kind === 'nukefall';
      if (now) fell.add(p);
      if (was && !now && p.t >= p.T * 0.98) det++;
      prev.set(p, now);
    }
  }
  res.nukeDetonations = det; res.nukeFell = fell.size;
  if (res.nukeBombers !== 4 || det !== 4) fail.push('nuke ' + JSON.stringify([res.nukeBombers, det]));
  // 2) 융단 폭격 3번: 폭탄이 3번 분량 (한 번에 60발)
  wait(60 * 6);
  d.Game.items.length = 0; for (let i = 0; i < 3; i++) { d.Game.items.push('barrage'); d.useItem(0); }
  res.barBombers = live();
  let maxBomb = 0;
  for (let i = 0; i < 60 * 8; i++) { wait(1); maxBomb = Math.max(maxBomb, d.iproj.filter(p => p.on && (p.kind === 'bombwait' || p.kind === 'bomb')).length); }
  res.maxBombAtOnce = maxBomb; res.poolSize = d.iproj.length;
  if (res.barBombers !== 3 || maxBomb < 150) fail.push('barrage ' + JSON.stringify([res.barBombers, maxBomb]));
  // 3) 7번째는 무시하고 아이템은 남는다
  wait(60 * 8);
  d.Game.items.length = 0; for (let i = 0; i < 6; i++) { d.Game.items.push('nuke'); d.useItem(0); }
  d.Game.items.length = 0; d.Game.items.push('nuke'); d.Game.items.push('barrage'); d.useItem(0);
  res.capLive = live(); res.itemsKept = d.Game.items.length;
  if (res.capLive !== 6 || res.itemsKept !== 2) fail.push('cap ' + JSON.stringify([res.capLive, res.itemsKept]));
  // 4) 끝나면 폭격기·발사체가 다 돌아오고 다시 쓸 수 있다
  wait(60 * 12);
  res.afterLive = live(); res.afterProj = d.iproj.filter(p => p.on).length;
  d.Game.items.length = 0; d.Game.items.push('nuke'); d.useItem(0); res.again = live();
  if (res.afterLive !== 0 || res.afterProj !== 0 || res.again !== 1) fail.push('after ' + JSON.stringify([res.afterLive, res.afterProj, res.again]));
  res.fail = fail;
  return res;
});
console.log(JSON.stringify(out, null, 1));
console.log(out.fail.length ? 'FAIL' : 'ALL PASS');
await page.context().browser().close();
