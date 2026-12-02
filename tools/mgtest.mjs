// 적 기관총 세기 확인용: 웨이브 4(보통)에서 내 배가 가만히 있을 때 받는 피해를 출처별로 잰다
// 첫 기관총 피해부터 40초 동안. 같은 조건을 시드만 바꿔 여러 번 돌려 평균을 낸다
// 사용: node tools/mgtest.mjs [html 경로] [횟수]
import fs from 'fs';
import { ROOT, loadModule, CHROME } from './env.mjs';
const { chromium } = loadModule('playwright');
const three = fs.readFileSync(ROOT + '/vendor/three.min.js');
const file = process.argv[2] && !/^\d+$/.test(process.argv[2]) ? process.argv[2] : ROOT + '/tools/test.html';
const N = +(process.argv.find(a => /^\d+$/.test(a)) || 6);
const opt = k => { const a = process.argv.find(x => x.startsWith('--' + k + '=')); return a ? +a.split('=')[1] : null; };
const OV = { aim: opt('aim'), spread: opt('spread'), rate: opt('rate'), move: process.argv.includes('--move') };   // --move: 앞으로 가며 3초마다 좌우로 꺾는다(회피 기동)     // 시험용 덮어쓰기: --aim= --spread= (CONFIG.ai 배율), --rate= (적 기관총 연사 배율)
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const runs = [], logs = [];
for (let seed = 1; seed <= N; seed++) {
  const ctx = await browser.newContext({ viewport: { width: 640, height: 360 } });
  const page = await ctx.newPage();
  page.on('pageerror', e => logs.push('[pageerror] ' + e.message));
  await page.addInitScript(sd => { try { localStorage.clear(); } catch {} let s = sd * 7919; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647; }, seed);
  await page.route('**/three.min.js', r => r.fulfill({ body: three, contentType: 'application/javascript' }));
  await page.goto('file://' + file); await page.waitForTimeout(1200);
  runs.push(await page.evaluate(OV => {
    const d = __dbg, P = d.player;
    if (OV.aim !== null) d.CONFIG.ai.mgAimMul = OV.aim;
    if (OV.spread !== null) d.CONFIG.ai.mgSpreadMul = OV.spread;
    if (OV.rate !== null) for (const k in d.SPECS) if (d.SPECS[k].mgRate) d.SPECS[k].mgRate *= OV.rate;
    d.CONFIG.quality.adaptive = false; window.__hold = true;
    d.beginGame(); d.advance(10, 1 / 60); d.clearEnemies(); d.startRound(4);
    d.Upg.hurt = {};
    let t0 = -1;
    for (let i = 0; i < 60 * 150; i++) {
      P.hp = P.maxHp; P.alive = true;                                  // 죽지 않게 체력만 채운다 (피해 기록은 그대로)
      if (OV.move) { d.Input.fwd = true; const L = Math.floor(i / 180) % 2 === 0; d.Input.left = L; d.Input.right = !L; }
      d.advance(1, 1 / 60);
      const mg = d.Upg.hurt.mg || 0;
      if (t0 < 0 && mg > 0) { t0 = i; d.Upg.hurt = { mg: mg }; }
      if (t0 >= 0 && i - t0 >= 40 * 60) break;
    }
    const H = d.Upg.hurt, out = {};
    for (const k in H) out[k] = Math.round(H[k]);
    return { start: t0 < 0 ? null : +(t0 / 60).toFixed(1), hurt: out };
  }, OV));
  await ctx.close();
}
await browser.close();
const sum = {};
for (const r of runs) for (const k in r.hurt) sum[k] = (sum[k] || 0) + r.hurt[k] / runs.length;
for (const k in sum) sum[k] = Math.round(sum[k]);
console.log(JSON.stringify({ runs: runs, avg: sum }));
console.log(logs.join('\n') || 'NO ERRORS');
