// 화면 흔들림 켜기·끄기: 버튼 글자, 카메라 흔들림 크기, 설정 저장, 옛 설정(항목 없음)은 켜짐
// 사용: node tools/shaketest.mjs
import { open } from './lib.mjs';
const { page } = await open({ W: 1280, H: 720 });
const fail = [], out = {};
const camJitter = () => page.evaluate(() => {
  const d = __dbg, P = d.player; let mx = 0, last = null;
  for (let i = 0; i < 40; i++) { d.Game.state = 'play'; d.Cam.trauma = 1; d.advance(1, 1 / 60); const q = d.camera.quaternion; if (last) mx = Math.max(mx, Math.abs(q.x - last[0]) + Math.abs(q.y - last[1]) + Math.abs(q.z - last[2])); last = [q.x, q.y, q.z]; }
  return mx;
});
await page.evaluate(() => { __dbg.beginGame(); __dbg.advance(30, 1 / 60); window.__hold = true; });
out.defaultSh = await page.evaluate(() => __dbg.Setg.sh);
out.jitterOn = await camJitter();
await page.evaluate(() => { __dbg.pauseGame && __dbg.pauseGame(); });
await page.waitForTimeout(200);
out.txtOn = await page.textContent('#shake-btn');
await page.click('#shake-btn'); await page.waitForTimeout(100);
out.txtOff = await page.textContent('#shake-btn');
out.savedOff = await page.evaluate(() => JSON.parse(localStorage.getItem('gr_boat_set_v1') || '{}').sh);
await page.evaluate(() => { __dbg.Game.state = 'play'; });
out.jitterOff = await camJitter();
if (out.defaultSh !== 1 || out.txtOn !== '흔들림: 켜짐' || !(out.jitterOn > 1e-4)) fail.push('on ' + JSON.stringify([out.defaultSh, out.txtOn, out.jitterOn]));
if (out.txtOff !== '흔들림: 꺼짐' || out.savedOff !== 0 || !(out.jitterOff < out.jitterOn * 0.05)) fail.push('off ' + JSON.stringify([out.txtOff, out.savedOff, out.jitterOff, out.jitterOn]));
// 다시 켜면 설정이 1로
await page.evaluate(() => { __dbg.pauseGame && __dbg.pauseGame(); }); await page.waitForTimeout(150);
await page.click('#shake-btn'); await page.waitForTimeout(100);
out.txtBack = await page.textContent('#shake-btn');
out.savedOn = await page.evaluate(() => JSON.parse(localStorage.getItem('gr_boat_set_v1') || '{}').sh);
if (out.txtBack !== '흔들림: 켜짐' || out.savedOn !== 1) fail.push('toggle back ' + JSON.stringify([out.txtBack, out.savedOn]));
// 새로 고침: 꺼 둔 설정이 유지되고, 옛 설정(sh 없음)은 켜짐
await page.click('#shake-btn'); await page.waitForTimeout(100);
await page.reload(); await page.waitForTimeout(800);
out.afterReload = await page.evaluate(() => __dbg.Setg.sh);
await page.evaluate(() => localStorage.setItem('gr_boat_set_v1', JSON.stringify({ d: 'normal', e: 'sunset', a: 1, v: 0, m: 2 })));
await page.reload(); await page.waitForTimeout(800);
out.oldSet = await page.evaluate(() => __dbg.Setg.sh);
if (out.afterReload !== 0) fail.push('not kept after reload ' + out.afterReload);
if (out.oldSet !== 1) fail.push('old settings not on ' + out.oldSet);
out.fail = fail;
console.log(JSON.stringify(out, null, 1));
console.log(fail.length ? 'FAIL' : 'ALL PASS');
await page.context().browser().close();
