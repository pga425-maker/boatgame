// 관리자 모드 확인: 코드 입력(시작 화면 칸) → 기록·저장 보호, 무적·무한, 웨이브 이동, 보스 웨이브, 배율, 일반 모드 영향 없음
// 사용: ADMIN_CODE=<관리자 코드> node tools/admintest.mjs   (코드는 저장소에 적지 않는다)
import { open } from './lib.mjs';
import { ROOT } from './env.mjs';
const CODE = process.env.ADMIN_CODE;
if (!CODE) { console.log('ADMIN_CODE 환경 변수가 필요합니다'); process.exit(2); }
const { page, logs } = await open({ file: ROOT + '/tools/test.html', W: 1280, H: 720 });
const fail = [], out = {};
// 실제 마우스 클릭(좌표): 버튼 한가운데
const clickAt = async sel => { const r = await page.evaluate(s => { const b = document.querySelector(s).getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }, sel); await page.mouse.click(r[0], r[1]); await page.waitForTimeout(100); };
// 0) 해시 함수 / 코드 확인
const h0 = await page.evaluate(() => ({ abc: __dbg.sha256Hex('abc'), ok: __dbg.adminCodeOk('wrong-code-1234'), none: __dbg.adminCodeOk('') }));
if (h0.abc !== 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad') fail.push('sha256 wrong');
if (h0.ok || h0.none) fail.push('wrong code accepted');
// 1) 저장 상태 미리 만들기 (일반 모드): 기록·이어하기 키
await page.evaluate(() => { localStorage.setItem('gr_boat_rec_v1', JSON.stringify({ best: { easy: 0, normal: 7, hard: 0 }, kills: 55, runs: 3, lv: 4, xp: 10 })); localStorage.setItem('gr_boat_run_v1', 'GR1-keep.keep'); });
const before = await page.evaluate(() => ({ rec: localStorage.getItem('gr_boat_rec_v1'), run: localStorage.getItem('gr_boat_run_v1'), set: localStorage.getItem('gr_boat_set_v1') }));
// 2) 틀린 코드는 거절, 맞는 코드는 시작
await page.fill('#code-in', 'ZZZZ-wrong');
await page.click('#code-go');
out.wrongMsg = await page.textContent('#code-msg');
out.adminAfterWrong = await page.evaluate(() => __dbg.Admin.on);
if (out.adminAfterWrong) fail.push('wrong code turned admin on');
await page.fill('#code-in', CODE);
await page.click('#code-go');
await page.waitForTimeout(300);
const s1 = await page.evaluate(() => ({ on: __dbg.Admin.on, state: __dbg.Game.state, round: __dbg.round, pts: __dbg.Skill.pts, tab: document.getElementById('tab-admin').style.display, tag: !!document.getElementById('admin-tag') && document.getElementById('admin-tag').style.display }));
out.start = s1;
if (!s1.on || s1.state !== 'play' || s1.round !== 1 || s1.tab === 'none') fail.push('admin start ' + JSON.stringify(s1));
// 3) 무적·무한
const r3 = await page.evaluate(() => {
  const d = __dbg, P = d.player, o = {};
  d.advance(60, 1 / 60);
  o.godStart = d.Admin.god;     // 시작할 때는 무적이 꺼져 있어 피해를 받는다
  d.damageBoat(P, 50, P.x, P.z, false); d.advance(5, 1 / 60); o.hurt = P.hp < P.maxHp - 1;
  d.adminAct('god'); d.advance(5, 1 / 60);      // 무적 켜기: 체력이 다시 차고 안 죽는다
  d.damageBoat(P, 99999, P.x, P.z, false); d.advance(5, 1 / 60);
  o.alive = P.alive; o.hp = P.hp / P.maxHp;
  d.Game.missiles = 0; d.Game.flares = 0; d.Game.boost = 0; d.Game.items.length = 0; d.Skill.pts = 0;
  d.advance(2, 1 / 60);
  o.res = { mis: d.Game.missiles, fl: d.Game.flares, sm: d.Game.smokes, bo: d.Game.boost, items: d.Game.items.length, pts: d.Skill.pts };
  d.adminAct('god'); d.damageBoat(P, 99999, P.x, P.z, false); o.revivedOnce = P.alive && P.hp === 1; d.Game.shieldT = 0; d.damageBoat(P, 99999, P.x, P.z, false); o.diedWhenGodOff = !P.alive;     // 관리자는 스킬 트리 만렙이라 '기사회생'이 한 번 살린다
  return o;
});
out.god = r3;
if (!r3.alive || r3.hp < 0.99) fail.push('god ' + JSON.stringify(r3));
if (r3.godStart !== false || !r3.hurt) fail.push('admin starts invincible ' + JSON.stringify([r3.godStart, r3.hurt]));
if (r3.res.mis < 1 || r3.res.fl < 1 || r3.res.sm < 1 || r3.res.bo < 1 || r3.res.items < 1 || r3.res.pts < 1000) fail.push('infinite ' + JSON.stringify(r3.res));
if (!r3.diedWhenGodOff) fail.push('god off still immortal');
if (!r3.revivedOnce) fail.push('admin full tree: revive did not trigger');
// 죽었으니 새 판 (관리자 유지)
await page.evaluate(() => { __dbg.beginGame(); __dbg.adminAct('god'); });
// 4) 웨이브 이동·보스 웨이브·배율·난이도·전체 격침
const r4 = await page.evaluate(() => {
  const d = __dbg, o = {};
  d.adminJump(20); d.advance(10, 1 / 60); o.round20 = d.round; o.n20 = d.enemies.length;
  o.bossB = d.adminBossWave('battleship', 1); o.bossC = d.adminBossWave('carrier', 1); o.bossS = d.adminBossWave('bigsub', 1); o.bossK = d.adminBossWave('boss', 1);
  o.kinds = [o.bossK, o.bossB, o.bossC, o.bossS].map(n => d.enemies.length >= 0 && n);
  // 배율: 같은 웨이브를 배율 1과 4로 비교
  d.adminJump(10); d.advance(5, 1 / 60); const a = d.enemies.map(e => e.maxHp).reduce((x, y) => x + y, 0), da = d.enemies.map(e => e.dmgMul).reduce((x, y) => x + y, 0);
  d.adminAct('hpMul', '4'); d.adminAct('dmgMul', '2'); d.adminJump(10); d.advance(5, 1 / 60);
  const b = d.enemies.map(e => e.maxHp).reduce((x, y) => x + y, 0), db = d.enemies.map(e => e.dmgMul).reduce((x, y) => x + y, 0);
  o.hpRatio = +(b / a).toFixed(2); o.dmgRatio = +(db / da).toFixed(2); o.countEq = d.enemies.length;
  d.adminAct('hpMul', '1'); d.adminAct('dmgMul', '1');
  // 난이도
  d.adminAct('diff', 'hard'); d.adminJump(10); d.advance(5, 1 / 60); const c = d.enemies.map(e => e.maxHp).reduce((x, y) => x + y, 0); o.hardRatio = +(c / a).toFixed(2); o.diffKey = d.Game.diffKey;
  d.adminAct('diff', 'normal');
  // 보스 웨이브로 이동해 실제로 그 보스가 나오는지
  const kinds = {};
  for (const k of ['boss', 'battleship', 'carrier', 'bigsub']) { d.adminAct('boss', k); d.advance(5, 1 / 60); kinds[k] = d.enemies.some(e => e.kind === k) ? d.round : -d.round; }
  o.bossSpawn = kinds;
  // 전체 격침
  d.advance(5, 1 / 60); const before = d.enemies.filter(e => e.alive).length; o.killed = d.adminKillAll(); d.advance(10, 1 / 60); o.aliveAfter = d.enemies.filter(e => e.alive).length + d.airs.filter(a => a.alive).length; o.before = before;
  return o;
});
out.wave = r4;
if (r4.round20 !== 20 || r4.n20 < 1) fail.push('jump20 ' + JSON.stringify([r4.round20, r4.n20]));
if (Math.abs(r4.hpRatio - 4) > 0.05 || Math.abs(r4.dmgRatio - 2) > 0.05) fail.push('mul ' + r4.hpRatio + ' ' + r4.dmgRatio);
if (!(r4.hardRatio > 1.2)) fail.push('hard ratio ' + r4.hardRatio);
for (const k of Object.keys(r4.bossSpawn)) if (r4.bossSpawn[k] <= 0) fail.push('boss ' + k + ' not spawned at ' + r4.bossSpawn[k]);
if (r4.aliveAfter !== 0) fail.push('killall left ' + r4.aliveAfter);
// 5) 기록·저장 보호
await page.evaluate(() => { __dbg.adminJump(3); __dbg.Game.state = 'play'; __dbg.advance(120, 1 / 60); __dbg.pauseGame(); if (document.exitPointerLock) document.exitPointerLock(); });
const after = await page.evaluate(() => ({ rec: localStorage.getItem('gr_boat_rec_v1'), run: localStorage.getItem('gr_boat_run_v1'), set: localStorage.getItem('gr_boat_set_v1'), code: __dbg.SaveSt.code }));
if (after.rec !== before.rec) fail.push('REC changed ' + after.rec);
if (after.run !== before.run) fail.push('RUN changed ' + after.run);
if (after.set !== before.set && after.set && JSON.parse(after.set).d === 'hard') fail.push('SET diff leaked');
if (after.code) fail.push('save code made in admin');
// 6) 관리자 탭 화면
await page.waitForTimeout(700);
await clickAt('#pz-tabs [data-tab="admin"]');
await page.waitForTimeout(200);
out.paneText = (await page.textContent('#pane-admin')).slice(0, 120);
if (!/무한/.test(out.paneText)) fail.push('admin pane empty');
if (await page.evaluate(() => __dbg.Skill.tab) !== 'admin' || !(await page.isVisible('#pane-admin'))) fail.push('admin pane not shown by click');
// 패널 버튼을 실제로 눌러 본다: 적 체력 ×2, 웨이브 숫자 넣고 이동
await clickAt('#pane-admin [data-a="hpMul"][data-v="2"]');
out.hpMulAfterClick = await page.evaluate(() => __dbg.Admin.hpMul);
if (out.hpMulAfterClick !== 2) fail.push('hpMul button');
await page.fill('#ad-wave', '12');
await clickAt('#pane-admin [data-a="jump"]');
out.roundAfterJump = await page.evaluate(() => __dbg.round);
if (out.roundAfterJump !== 12) fail.push('jump button ' + out.roundAfterJump);
await page.screenshot({ path: ROOT + '/shots/admin_pane.png' });
// 7) 새로 고침하면 일반 모드: 탭 숨김, 기록 그대로, 이어하기 키 그대로
await page.reload(); await page.waitForTimeout(800);
const r7 = await page.evaluate(() => ({ on: __dbg.Admin.on, tab: document.getElementById('tab-admin').style.display, rec: JSON.stringify(__dbg.Rec).slice(0, 80), runKey: localStorage.getItem('gr_boat_run_v1') }));
out.reload = r7;
if (r7.on || r7.tab !== 'none') fail.push('admin persisted after reload');
if (r7.runKey !== 'GR1-keep.keep') fail.push('run key lost');
// 8) 일반 판은 평소처럼 기록이 쌓인다
const r8 = await page.evaluate(() => { const d = __dbg; d.beginGame(); d.advance(30, 1 / 60); return { runs: d.Rec.runs, saved: localStorage.getItem('gr_boat_run_v1') !== 'GR1-keep.keep' }; });
out.normal = r8;
if (r8.runs < 4 || !r8.saved) fail.push('normal mode record broken ' + JSON.stringify(r8));
out.fail = fail;
console.log(JSON.stringify(out, null, 1));
if (logs.some(l => /error/i.test(l))) console.log(logs.join('\n'));
console.log(fail.length ? 'FAIL' : 'ALL PASS');
await page.context().browser().close();
