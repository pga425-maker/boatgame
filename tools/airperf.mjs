// 하늘 적이 많은 무거운 장면의 프레임 시간: 항공모함 웨이브 + 헬기 3대가 동시에 폭격·EMP·기총 + 연막. 시뮬레이션(JS)과 그리기를 따로 잰다
// (소프트웨어 렌더링이라 그리기 시간은 상대 비교용. 실제 기기 FPS는 아니다)
// 사용: node tools/airperf.mjs [html 경로]
import { open } from './lib.mjs';
import { ROOT } from './env.mjs';
const file = process.argv[2] || ROOT + '/tools/test.html';
const { page, logs } = await open({ file, W: 960, H: 540 });
const R = await page.evaluate(() => {
  const d = __dbg, P = d.player, out = {};
  d.CONFIG.quality.adaptive = false; d.beginGame(); d.advance(30, 1 / 60); window.__hold = true;
  let seed = 4242; Math.random = function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  d.startRound(9); d.advance(60, 1 / 60);
  const fx = Math.sin(P.heading), fz = Math.cos(P.heading);
  function heli(i) { const a = d.airSpawn('heli', P.x + fx * 220 + fz * (i - 1) * 90, P.z + fz * 220 - fx * (i - 1) * 90, 9); a.hp = a.maxHp = 1e9; return a; }
  const hs = [heli(0), heli(1), heli(2)];
  const sim = [], rend = [];
  d.Game.smokes = 10; d.smokeDeploy(true);
  for (let f = 0; f < 900; f++) {
    P.hp = P.maxHp; d.Game.state = 'play'; P.vx = 0; P.vz = 0;
    if (f % 240 === 10) for (const a of hs) { a.bombPh = 1; a.bombW = 0.1; a.bombX = P.x + 20; a.bombZ = P.z; a.ringT = 0; a.spT = 99; }
    if (f % 240 === 130) for (const a of hs) { a.empPh = 1; a.empW = 1.0; a.empX = P.x; a.empZ = P.z; a.ringT = 0; }
    const t0 = performance.now(); d.advance(1, 1 / 60); sim.push(performance.now() - t0);
    if (f % 15 === 0) { const t1 = performance.now(); d.renderer.render(d.scene, d.camera); rend.push(performance.now() - t1); }
  }
  const q = (a, p) => { const b = a.slice().sort((x, y) => x - y); return +b[Math.min(b.length - 1, Math.floor(b.length * p))].toFixed(2); };
  const avg = a => +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(2);
  out.simMs = { avg: avg(sim), p95: q(sim, 0.95), max: q(sim, 1) };
  out.renderMs = { avg: avg(rend), p95: q(rend, 0.95) };
  out.info = { calls: d.renderer.info.render.calls, tris: d.renderer.info.render.triangles };
  out.maxShellsOn = d.shells.filter(s => s.on).length;
  return out;
});
console.log(JSON.stringify(R));
if (logs.some(l => /error/i.test(l))) console.log(logs.join('\n'));
await page.context().browser().close();
