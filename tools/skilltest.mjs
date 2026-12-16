// 스킬 트리 확장 확인: 구조(마디 수·앞 마디·총점), 옛 저장 호환, 수치형 5개, 기능형 7개, 관리자 시작 상태, 헬기 폭탄 1발
// 사용: node tools/skilltest.mjs [html 경로] [접두어]
import { open } from './lib.mjs';
import { ROOT } from './env.mjs';
const file = process.argv[2] || ROOT + '/tools/test.html', pre = process.argv[3] || '';
const { page, logs } = await open({ file, W: 1280, H: 720 });
const R = await page.evaluate(() => {
  const d = __dbg, P = d.player, out = {}, fail = [], C = d.CONFIG, F = C.skills.fx;
  let seed = 4242; Math.random = function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const NEW = ['h10', 'h13', 'g10', 'g11', 'c10', 'c11', 'c12', 'm11', 'm12', 'e10', 'e11', 'e12'];
  // 1) 구조
  {
    const T = C.skills.trees, ids = new Set(); let total = 0;
    out.count = {};
    for (const t of T) {
      out.count[t.key] = t.nodes.length;
      for (const n of t.nodes) {
        if (ids.has(n.id)) fail.push('dup id ' + n.id); ids.add(n.id);
        total += n.max * n.cost;
        for (const r of n.req || []) if (!t.nodes.find(q => q.id === r)) fail.push('bad req ' + n.id + '<-' + r);
        if (!d.skFx(n)) fail.push('no fx text ' + n.id);
        if (n.row < 0 || n.row > 5) fail.push('row ' + n.id);
      }
    }
    out.total = total;
    for (const id of NEW) if (!ids.has(id)) fail.push('missing ' + id);
    for (let i = 0; i < 10; i++) for (const k of 'hgcme') if (!ids.has(k + i)) fail.push('old node gone ' + k + i);
    if (total !== 924) fail.push('total ' + total);
    if (JSON.stringify(out.count) !== JSON.stringify({ hull: 12, mg: 12, cn: 13, mis: 12, eng: 13 })) fail.push('count ' + JSON.stringify(out.count));
  }
  d.beginGame(); d.advance(30, 1 / 60); d.clearEnemies(); window.__hold = true; d.Game.state = 'play';
  d.ISLES.length = 0; d.REEFS.length = 0;     // 섬에 부딪혀 결과가 흔들리지 않게
  const far = d.spawnEnemy('gunboat', P.x + 1700, P.z + 1700, 0, 1, false, null); far.hp = far.maxHp = 1e9;
  const keep = () => { far.x = P.x + 1700; far.z = P.z + 1700; far.vx = far.vz = 0; d.Game.state = 'play'; };
  const step = (n, f) => { for (let i = 0; i < n; i++) { keep(); if (f) f(i); d.advance(1, 1 / 60); } };
  // 2) 열림 조건: 새 궁극은 앞 궁극 하나를 찍어야
  {
    d.Skill.pts = 9999; d.Skill.r = {};
    const ok0 = d.skillBuy('h13');
    d.Skill.r = { h0: 3, h1: 3, h3: 1, h5: 3, h6: 3 }; const ok1 = d.skillBuy('h13');
    d.Skill.r.h8 = 1; const ok2 = d.skillBuy('h13');
    d.Skill.r = { h0: 1, h1: 1 }; const ok3 = d.skillBuy('h10');
    out.open = { noPrev: ok0, noUlt: ok1, withUlt: ok2, h10: ok3 };
    if (ok0 || ok1 || !ok2 || !ok3) fail.push('open ' + JSON.stringify(out.open));
  }
  // 3) 수치형: 효과 두 가지가 함께 오른다
  {
    d.Skill.r = {}; d.upgApply(); const b = { hp: P.maxHp, take: d.Upg.takeMul, mgR: C.mg.range, mg: C.mg.damage, cn: C.cannon.damage, cr: C.cannon.radius, mis: C.missile.damage, mr: C.missile.radius, turn: C.player.turnRate, br: C.boost.regenPerSec };
    d.Skill.pts = 9999; d.Skill.r = { h0: 1, h1: 1, g0: 1, g1: 1, c0: 1, c1: 1, e0: 1, e6: 1, m6: 1 };
    d.upgApply(); const b2 = { mgR: C.mg.range, mg: C.mg.damage, cn: C.cannon.damage, cr: C.cannon.radius, mis: C.missile.damage, mr: C.missile.radius, turn: C.player.turnRate, br: C.boost.regenPerSec, take: d.Upg.takeMul };
    const hp0 = P.maxHp;
    for (const id of ['h10', 'g10', 'c10', 'm11', 'e11']) for (let k = 0; k < 3; k++) if (!d.skillBuy(id)) fail.push('buy ' + id);
    const r = x => +x.toFixed(4);
    out.numeric = { hp: P.maxHp - hp0, take: [r(b2.take), r(d.Upg.takeMul)], mgR: r(C.mg.range / b2.mgR), mg: r(C.mg.damage / b2.mg), cn: r(C.cannon.damage / b2.cn), cr: r(C.cannon.radius / b2.cr), mis: r(C.missile.damage / b2.mis), mr: r(C.missile.radius / b2.mr), turn: r(C.player.turnRate / b2.turn), br: r(C.boost.regenPerSec / b2.br) };
    const N = out.numeric;
    if (N.hp !== 24 || !(d.Upg.takeMul < b2.take) || !(N.mgR > 1.1) || !(N.mg > 1.04) || !(N.cn > 1.06) || !(N.cr > 1.1) || !(N.mis > 1.08) || !(N.mr > 1.1) || !(N.turn > 1.1) || !(N.br > 1.1)) fail.push('numeric ' + JSON.stringify(N));
    const n10 = C.skills.trees[0].nodes.find(n => n.id === 'h10'); out.h10text = d.skFx(n10);
    if (!/체력/.test(out.h10text) || !/피해/.test(out.h10text)) fail.push('two-fx text ' + out.h10text);
    d.Skill.r = {}; d.upgApply(); P.maxHp = C.player.maxHealth; P.hp = P.maxHp;
  }
  // 4) 기사회생: 죽을 피해 → 체력 1·무적 → 2.5초 뒤 35% 회복, 같은 웨이브에 두 번째는 안 됨, 새 웨이브에 다시
  {
    d.Skill.r = { h13: 1 }; d.SkFx.revUsed = false; P.hp = 10; const fl0 = d.Game.flares;
    d.damageBoat(P, 500, P.x + 10, P.z, false);
    const a = { alive: P.alive, hp: P.hp, shield: +d.Game.shieldT.toFixed(2), flares: d.Game.flares - fl0 };
    step(170);
    a.hpAfter = Math.round(P.hp);
    d.Game.shieldT = 0; const lives0 = d.Upg.lives, sec0 = d.Upg.second; d.Upg.lives = 0; d.Upg.second = 0; d.Upg.testNoDeath = true;
    P.hp = 5; d.damageBoat(P, 500, P.x + 10, P.z, false); a.second = { hp: Math.round(P.hp), debt: d.Upg.debt > 0 };
    d.Upg.testNoDeath = false; d.Upg.debt = 0; d.Upg.lives = lives0; d.Upg.second = sec0; P.hp = P.maxHp;
    d.startRound(d.round + 1); d.clearEnemies(); a.resetOnWave = d.SkFx.revUsed === false;
    out.revive = a;
    if (!a.alive || a.hp !== 1 || a.shield < 2.4 || a.flares > 0 || a.hpAfter < 35 || !a.second.debt || !a.resetOnWave) fail.push('revive ' + JSON.stringify(a));
    d.Skill.r = {};
  }
  d.clearEnemies(); const far2 = d.spawnEnemy('gunboat', P.x + 1700, P.z + 1700, 0, 1, false, null); far2.hp = far2.maxHp = 1e9;
  Object.assign(far, far2);
  // 5) 방공 탄막: 둘레 적 미사일·드론을 초당 2발까지, 직사 고속은 못 막음
  {
    d.Skill.r = { g11: 1 }; d.SkFx.ciwsAcc = 0;
    const ms = [];
    for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; const m = d.spawnMissile(1, P.x + Math.cos(a) * 110, P.y + 20, P.z + Math.sin(a) * 110, 0, 0, 0, P, true, 30, 10, 10, 0.9, 0.01, 0.01, 3, P.x, P.z); m.age = 1; ms.push(m); }
    const fast = ms[5]; fast.fast = true; fast.ax = fast.x; fast.az = fast.z;
    const hold = () => { for (const m of ms) if (m.on) { m.vx = m.vy = m.vz = 0; m.speed = 0.01; } P.hp = P.maxHp; };
    step(60, hold);
    const down1 = ms.filter(m => !m.on).length;
    step(120, hold);
    const down3 = ms.filter(m => !m.on).length;
    const dr = d.airSpawn('drone', P.x + 100, P.z + 30, 9); dr.alive = true;
    let droneDown = false; step(90, () => { hold(); if (dr.alive) { dr.x = P.x + 100; dr.z = P.z + 30; dr.y = 20; } else droneDown = true; });
    out.ciws = { after1s: down1, after3s: down3, fastAlive: fast.on, droneDown };
    for (const m of ms) { m.on = false; m.mesh.visible = false; }
    if (down1 < 1 || down1 > 3 || down3 < 5 || !out.ciws.fastAlive || !droneDown) fail.push('ciws ' + JSON.stringify(out.ciws));
    d.Skill.r = {}; for (const a of d.airs) a.alive = false;
  }
  // 6) 불바다 포탄: 떨어진 자리가 불타고, 그 위 적이 느려지고 피해
  {
    d.Skill.r = { c11: 1 };
    const e = d.spawnEnemy('gunboat', P.x + 150, P.z, 0, 1, false, null); e.hp = e.maxHp = 5000;
    const ex = e.x, ez = e.z;
    d.shellSpawn(ex + 6, 25, ez, 0, -20, 0, 26, 0, 0, 0, 22, 1);     // 바로 위에서 떨어뜨린다 (파도 골에서 쏘면 가까운 물마루에 먼저 맞을 수 있다)
    let fires = 0, burned = false;
    step(150, () => { e.x = ex; e.z = ez; e.vx = e.vz = 0; P.hp = P.maxHp; fires = Math.max(fires, d.SkFx.fires.filter(f => f.on).length); if (e.oilT > d.simTime) burned = true; });
    const lost = 5000 - e.hp;
    step(200, () => { e.x = ex; e.z = ez; P.hp = P.maxHp; });
    out.fire = { fires, burned, hpLost: Math.round(lost), offAfter: d.SkFx.fires.filter(f => f.on).length, oilK: e.oilK };
    if (fires < 1 || !burned || lost < 10 || out.fire.offAfter !== 0 || Math.abs(e.oilK - 0.75) > 1e-6) fail.push('fire ' + JSON.stringify(out.fire));
    e.alive = false; e.retire && e.retire(); d.Skill.r = {};
  }
  // 7) 레일포: 일직선으로 빠르게, 3척 꿰뚫기
  {
    d.Skill.r = { c12: 1 }; d.clearEnemies();
    const fa = d.spawnEnemy('gunboat', P.x + 1700, P.z + 1700, 0, 1, false, null); fa.hp = fa.maxHp = 1e9;
    const sh = Math.sin(P.heading), ch = Math.cos(P.heading);
    const es = [180, 240, 300, 360].map(r => { const e = d.spawnEnemy('gunboat', P.x + sh * r, P.z + ch * r, P.heading + Math.PI / 2, 1, false, null); e.hp = e.maxHp = 5000; return e; });
    const pos = es.map(e => [e.x, e.z]);
    d.fireCannon(P, es[0].x, es[0].z, 265, 26, 100, 50, 22, 0, 0, 1, null);
    const s = d.shells.find(q => q.on && q.owner === 0);
    out.rail = { speed: s ? Math.round(Math.hypot(s.vx, s.vz)) : 0, g: s ? s.g : -1, pierce: s ? s.pierce : 0 };
    step(60, () => { es.forEach((e, i) => { e.x = pos[i][0]; e.z = pos[i][1]; e.vx = e.vz = 0; }); fa.x = P.x + 1700; fa.z = P.z + 1700; P.hp = P.maxHp; P.vx = P.vz = 0; });
    out.rail.lost = es.map(e => Math.round(5000 - e.hp));
    const hit = out.rail.lost.filter(v => v > 0).length;
    if (out.rail.speed < 600 || out.rail.g !== 0 || out.rail.pierce !== 3 || hit !== 3 || out.rail.lost[3] !== 0 || !(out.rail.lost[0] > out.rail.lost[1])) fail.push('rail ' + JSON.stringify(out.rail));
    // 레일포가 없으면 예전 포물선
    d.Skill.r = {}; d.fireCannon(P, P.x + sh * 300, P.z + ch * 300, 265, 26, 100, 50, 22, 0, 0, 1, null);
    const s2 = d.shells.filter(q => q.on && q.owner === 0).pop(); out.normalShell = { g: s2.g, pierce: s2.pierce };
    if (s2.g !== 26 || s2.pierce) fail.push('normal shell ' + JSON.stringify(out.normalShell));
    s2.on = false; s2.mesh.visible = false;
    d.clearEnemies();
  }
  // 8) 분열 추적탄: 맞으면 둘레 적 2척을 쫓는 추적탄 (추적탄은 다시 안 갈라짐)
  {
    d.Skill.r = { m12: 1 };
    const fa = d.spawnEnemy('gunboat', P.x + 1700, P.z + 1700, 0, 1, false, null); fa.hp = fa.maxHp = 1e9;
    const sh = Math.sin(P.heading), ch = Math.cos(P.heading), cx = P.x + sh * 300, cz = P.z + ch * 300;
    const tg = d.spawnEnemy('gunboat', cx, cz, 0, 1, false, null), o1 = d.spawnEnemy('gunboat', cx + 50, cz + 20, 0, 1, false, null), o2 = d.spawnEnemy('gunboat', cx - 40, cz - 45, 0, 1, false, null), o3 = d.spawnEnemy('gunboat', cx + 160, cz, 0, 1, false, null);
    const es = [tg, o1, o2, o3], pos = es.map(e => [e.x, e.z]); es.forEach(e => { e.hp = e.maxHp = 5000; });
    const m = d.spawnMissile(0, cx, 5, cz - 30, 0, 0, 120, tg, true, 140, 90, 45, 1.9, 3, 175, 4, P.x, P.z);
    d.missileExplode(m, tg.x, 1, tg.z, tg, d.simTime);     // 부모 미사일이 표적에 바로 맞은 상황
    d.missiles.forEach(q => { if (q.on && q.child) q.dodged = true; });     // 적의 확률 회피(게임 규칙)는 빼고 확인
    let kids = 0;
    step(240, () => { es.forEach((e, i) => { e.x = pos[i][0]; e.z = pos[i][1]; e.vx = e.vz = 0; }); fa.x = P.x + 1700; fa.z = P.z + 1700; P.hp = P.maxHp; kids = Math.max(kids, d.missiles.filter(q => q.on && q.owner === 0 && q.child).length); });
    out.split = { kids, lost: es.map(e => Math.round(5000 - e.hp)), parentOn: m.on };
    if (kids !== 2 || !(out.split.lost[1] > 30) || !(out.split.lost[2] > 30) || out.split.lost[3] !== 0) fail.push('split ' + JSON.stringify(out.split));
    d.Skill.r = {}; d.clearEnemies();
  }
  const fa = d.spawnEnemy('gunboat', P.x + 1700, P.z + 1700, 0, 1, false, null); fa.hp = fa.maxHp = 1e9;
  Object.assign(far, fa);
  // 9) 미끄럼 선회: 부스트+A 0.3초 → 미끄러지며 더 빨리 돌고, 쫓던 미사일을 놓치게
  {
    function turnTest(on) {
      d.Skill.r = on ? { e12: 1 } : {}; d.SkFx.driftCd = 0; d.SkFx.driftHold = 0; d.SkFx.drift = false;
      P.vx = P.vz = 0; P.yawRate = 0; d.Game.boost = C.boost.max;
      const m = d.spawnMissile(1, P.x + 300, P.y + 20, P.z, 0, 0, 0, P, true, 30, 10, 10, 0.9, 0.01, 0.01, 3, P.x, P.z); m.age = 1;
      d.Input.fwd = true; step(120, () => { P.hp = P.maxHp; d.Game.boost = C.boost.max; if (m.on) { m.vx = m.vy = m.vz = 0; m.speed = 0.01; } });
      const h0 = P.heading; let drift = false, slip = 0;
      d.Input.boost = true; d.Input.left = true;
      step(60, () => { P.hp = P.maxHp; d.Game.boost = C.boost.max; if (P.drift) drift = true; slip = Math.max(slip, Math.abs(P.vx * Math.cos(P.heading) - P.vz * Math.sin(P.heading))); if (m.on) { m.vx = m.vy = m.vz = 0; m.speed = 0.01; } });
      d.Input.boost = false; d.Input.left = false; d.Input.fwd = false;
      const turned = Math.abs(d.wrapAngle(P.heading - h0)), lost = m.on && m.target !== P;
      m.on = false; m.mesh.visible = false;
      return { turned: +turned.toFixed(2), drift, slip: +slip.toFixed(1), missileLost: lost };
    }
    const off = turnTest(false), on = turnTest(true);
    out.drift = { off, on };
    if (off.drift || off.missileLost || !on.drift || !on.missileLost || !(on.turned > off.turned * 1.25) || !(on.slip > off.slip)) fail.push('drift ' + JSON.stringify(out.drift));
    d.Skill.r = {};
  }
  // 10) 파도타기: 내리막에서 부스트가 찬다 (기본 충전은 꺼 두고 비교)
  {
    const rg = C.boost.regenPerSec;
    function surfTest(lv) {
      d.Skill.r = lv ? { e10: lv } : {}; d.upgApply(); C.boost.regenPerSec = 0;
      d.Game.boost = 0; let down = 0;
      d.Input.fwd = true; step(600, () => { P.hp = P.maxHp; const u = P.vx * Math.sin(P.heading) + P.vz * Math.cos(P.heading); if (P.slopeF * u < -0.02 && u > 4) down++; });
      d.Input.fwd = false;
      return { gauge: +d.Game.boost.toFixed(1), downFrames: down, surfK: P.surfK };
    }
    const s0 = surfTest(0), s2 = surfTest(2);
    C.boost.regenPerSec = rg; d.Skill.r = {}; d.upgApply();
    out.surf = { off: s0, lv2: s2 };
    if (s0.gauge !== 0 || !(s2.gauge > 5) || s2.surfK !== 1 || s2.downFrames < 20) fail.push('surf ' + JSON.stringify(out.surf));
  }
  // 11) 저장 호환: 새 마디가 저장 코드로 오가고, 옛 코드(새 마디 없음)도 읽힌다
  {
    d.Game.state = 'play'; d.Skill.r = { h0: 3, h10: 2, c12: 1, e12: 1 };
    const snap = d.runSnapshot(), code = d.toCode(snap);
    const old = JSON.parse(JSON.stringify(snap)); old.sr = { h0: 3, g1: 2 };
    d.loadRun(d.fromCode(d.toCode(old))); const a = JSON.stringify(d.Skill.r);
    d.loadRun(d.fromCode(code)); const b = JSON.stringify(d.Skill.r);
    out.save = { old: a, now: b };
    if (a !== '{"h0":3,"g1":2}' || b !== '{"h0":3,"h10":2,"c12":1,"e12":1}') fail.push('save ' + JSON.stringify(out.save));
    d.Skill.r = {};
  }
  // 12) 헬기 폭탄 1발: 원 한가운데, 크게
  {
    d.clearEnemies(); d.Game.state = 'play';
    const a = d.airSpawn('heli', P.x + 250, P.z, 9); a.spT = 99; a.bombPh = 1; a.bombW = 0.05; a.bombX = P.x + 40; a.bombZ = P.z; a.ringT = 9;
    let bs = []; let land = null;
    for (let i = 0; i < 200; i++) { P.hp = P.maxHp; d.Game.state = 'play'; const q = d.shells.filter(s => s.on && s.owner === 1 && s.bomb); if (q.length > bs.length) bs = q; if (bs.length && !bs[0].on && !land) land = [bs[0].x, bs[0].z]; d.advance(1, 1 / 60); }
    out.bomb = { n: bs.length, scale: bs[0] && bs[0].scale, land: land && [+(land[0] - a.bombX).toFixed(1), +(land[1] - a.bombZ).toFixed(1)] };
    if (bs.length !== 1 || !(bs[0].scale >= 4) || !land || Math.hypot(land[0] - a.bombX, land[1] - a.bombZ) > 6) fail.push('bomb ' + JSON.stringify(out.bomb));
    for (const q of d.airs) q.alive = false;
  }
  out.fail = fail; return out;
});
// 13) 관리자: 스킬 트리 만렙 + 상점 영구 3개
const code = process.env.ADMIN_CODE;
if (code) {
  await page.evaluate(() => { __dbg.Game.state = 'menu'; window.__hold = false; });
  await page.reload(); await page.waitForTimeout(1500);
  await page.evaluate(c => { __dbg.adminStart(); }, code);
  await page.waitForTimeout(2500);
  const A = await page.evaluate(() => {
    const d = __dbg, all = d.skillNodes();
    const notMax = all.filter(([t, n]) => (d.Skill.r[n.id] || 0) !== n.max).map(([t, n]) => n.id);
    return { admin: d.Admin.on, state: d.Game.state, notMax, autoFlare: d.Skill.autoFlare, topDown: d.Skill.topDown, twin: d.Skill.twin, mesh2: d.player.mgMesh2.visible, maxHp: d.player.maxHp };
  });
  R.admin = A;
  if (!A.admin || A.notMax.length || !A.autoFlare || !A.topDown || !A.twin || !A.mesh2) R.fail.push('admin ' + JSON.stringify(A));
} else R.admin = 'skipped (ADMIN_CODE 없음)';
console.log(JSON.stringify(R, null, 1));
const errs = logs.filter(l => /error/i.test(l));
if (errs.length) { console.log(errs.join('\n')); R.fail.push('console errors'); }
console.log(R.fail.length ? 'FAIL' : 'ALL PASS');
await page.context().browser().close();
