
/* ==========================================================================
   관리자 모드: 시작 화면의 저장 코드 칸에 관리자 코드를 넣으면 켜진다
   소스에는 코드가 아니라 해시만 들어 있다. 켜진 동안은 기록·이어하기 저장을 건드리지 않는다
   (lsSet / lsDel 이 REC_KEY·SAVE_KEY 를 막는다. 끄려면 새로 고침)
   ========================================================================== */
const ADMIN_HASH = 'ac79044105454e3cda8d3d0481c36bcad0dbe1d53266d4c4d3931ef44b048013';

// SHA-256 (짧은 구현, 동기식)
function sha256Hex(str) {
  const K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
  const bytes = unescape(encodeURIComponent(str)), n = bytes.length, w = [];
  for (let i = 0; i < n; i++) w[i >> 2] |= bytes.charCodeAt(i) << (24 - (i % 4) * 8);
  w[n >> 2] |= 0x80 << (24 - (n % 4) * 8);
  const len = (((n + 8) >> 6) + 1) << 4;
  for (let i = 0; i < len; i++) if (w[i] === undefined) w[i] = 0;
  w[len - 1] = n * 8;
  const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const W = new Array(64), rot = function (x, c) { return (x >>> c) | (x << (32 - c)); };
  for (let o = 0; o < len; o += 16) {
    for (let i = 0; i < 64; i++) {
      if (i < 16) W[i] = w[o + i];
      else {
        const s0 = rot(W[i - 15], 7) ^ rot(W[i - 15], 18) ^ (W[i - 15] >>> 3), s1 = rot(W[i - 2], 17) ^ rot(W[i - 2], 19) ^ (W[i - 2] >>> 10);
        W[i] = (W[i - 16] + s0 + W[i - 7] + s1) | 0;
      }
    }
    let a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + W[i]) | 0;
      const t2 = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0; H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
  }
  let out = '';
  for (let i = 0; i < 8; i++) out += ('00000000' + (H[i] >>> 0).toString(16)).slice(-8);
  return out;
}
function adminCodeOk(s) {
  const c = String(s || '').toLowerCase().replace(/[\s-]+/g, '');
  if (c.length < 8 || c.length > 64) return false;
  return sha256Hex('gr-admin|' + c) === ADMIN_HASH;
}

// 켜기: 새 게임으로 시작한다 (기록은 건드리지 않는다)
function adminStart() {
  Admin.on = true;
  $('tab-admin').style.display = '';
  adminTag();
  startFromMenu(function () { beginGame(); Skill.pts = Math.max(Skill.pts, 5000); skillMaxAll(); Skill.autoFlare = Skill.topDown = Skill.twin = true; twinApply();     // 스킬 트리 전부 + 상점 영구 상품 3개
    Hud.banner('관리자 모드', '기록·이어하기 저장은 건드리지 않습니다 · 일시정지(P) > 관리자 탭'); });
}
function adminTag() {
  let el = $('admin-tag');
  if (!el) { el = document.createElement('div'); el.id = 'admin-tag'; el.textContent = '관리자 모드 · 기록 저장 안 함'; document.body.appendChild(el); }
  el.style.display = Admin.on ? 'block' : 'none';
}

// 매 프레임: 무한 옵션 유지
function adminUpdate() {
  if (!Admin.on) return;
  const P = player;
  if (Admin.god && P.alive) { P.hp = P.maxHp; Game.empT = 0; }
  if (Admin.inf) {
    Game.missiles = CONFIG.missile.maxAmmo; Game.flares = Math.max(Game.flares, 9); Game.smokes = Math.max(Game.smokes, 20);
    Game.boost = CONFIG.boost.max;
  }
  if (Admin.infItems) { while (Game.items.length < CONFIG.items.maxHeld) Game.items.push(Admin.item); }
  if (Admin.infPts && Skill.pts < 99999) Skill.pts = 99999;
}
// 적 체력·데미지 배율: 새로 나오는 적에게 적용된다
function adminScale(b) {
  if (!Admin.on) return;
  if (b.maxHp != null) { b.maxHp *= Admin.hpMul * (b.isBoss ? Admin.bossMul : 1); b.hp = b.maxHp; }
  if (b.dmgMul != null) b.dmgMul *= Admin.dmgMul;
}

function adminKillAll() {
  let n = 0;
  for (let i = enemies.length - 1; i >= 0; i--) {
    const b = enemies[i]; if (!b.alive) continue;
    b.rageT = 0; b.submerged = false;
    damageBoat(b, b.maxHp * 10 + 1e6, b.x, b.z, true); n++;
  }
  for (let i = airs.length - 1; i >= 0; i--) { const a = airs[i]; if (a.alive) { damageAir(a, a.maxHp * 10 + 1e6, true); n++; } }
  return n;
}
// 웨이브 이동 (지금 적·탄을 치우고 그 웨이브를 처음부터)
function adminJump(n) {
  n = Math.max(1, Math.min(999, Math.round(n) || 1));
  if (Special.kind) specialEnd(false);
  Game.cardT = 0; closeCards(true);
  clearEnemies();
  for (let i = 0; i < MIS_MAX; i++) { const ms = missiles[i]; if (ms.on && ms.owner === 1) { ms.on = false; ms.mesh.visible = false; ms.target = null; } }
  for (let i = 0; i < SHELL_MAX; i++) { const sh = shells[i]; if (sh.on && sh.owner !== 0) { sh.on = false; sh.mesh.visible = false; } }
  Lock.target = null; Fcs.target = null;
  startRound(n);
  return n;
}
// n 이상에서 처음 나오는 그 보스 웨이브
function adminBossWave(kind, from) {
  const E = CONFIG.rounds.bossEvery;
  let n = Math.max(E, Math.ceil(Math.max(1, from) / E) * E);
  for (let i = 0; i < 80; i++, n += E) if (bossKindAt(n) === kind) return n;
  return 0;
}

const ADMIN_BOSS = [['boss', '기함'], ['battleship', '전함'], ['carrier', '항공모함'], ['bigsub', '대형 잠수함']];
const ADMIN_ITEMS = ['cluster', 'barrage', 'torpedo', 'mines', 'emp', 'repair', 'nuke'];
// 적 난이도 슬라이더: [상태 이름, 이름, 최소, 최대, 간격, 기본값, 뒤에 붙는 글자, 설명]
const ADMIN_SLIDERS = [
  ['hpMul', '적 체력', 0.1, 20, 0.1, 1, '×', '일반 적과 보스 모두'],
  ['dmgMul', '적 공격력', 0, 10, 0.1, 1, '×', '0이면 적이 피해를 못 준다'],
  ['bossMul', '보스 체력', 0.1, 20, 0.1, 1, '×', '적 체력에 더해서 곱한다'],
  ['countAdd', '적 수', -3, 10, 1, 0, '', '웨이브마다 나오는 적 수 가감'],
  ['rangeMul', '적 사거리', 0.5, 2, 0.05, 1, '×', '적 기관총·함포 사거리'],
  ['misMul', '적 미사일 빈도', 0.25, 4, 0.05, 1, '×', '클수록 자주 쏜다']
];
function adminHtml() {
  const on = function (v) { return v ? ' on' : ''; };
  let h = '<div class="ad-wrap"><div class="ad-note">관리자 모드 · 기록·이어하기 저장은 바뀌지 않습니다 · 끄려면 새로 고침</div>';
  h += '<div class="ad-row"><span>무한</span>' +
    '<button type="button" class="ad-b' + on(Admin.god) + '" data-a="god">무적(체력)</button>' +
    '<button type="button" class="ad-b' + on(Admin.inf) + '" data-a="inf">미사일·플레어·연막·부스트</button>' +
    '<button type="button" class="ad-b' + on(Admin.infItems) + '" data-a="infItems">아이템</button>' +
    '<button type="button" class="ad-b' + on(Admin.infPts) + '" data-a="infPts">포인트</button></div>';
  h += '<div class="ad-row"><span>아이템 종류</span>';
  for (const k of ADMIN_ITEMS) h += '<button type="button" class="ad-b' + on(Admin.item === k) + '" data-a="item" data-v="' + k + '">' + ITEM_NAMES[k] + '</button>';
  h += '<button type="button" class="ad-b" data-a="giveItem">지금 받기</button></div>';
  h += '<div class="ad-row"><span>웨이브 이동</span><input id="ad-wave" type="number" min="1" max="999" value="' + (Admin.waveIn || round || 1) + '">' +
    '<button type="button" class="ad-b" data-a="jump">이동</button></div>';
  h += '<div class="ad-row"><span>보스 웨이브(위 숫자 이후 첫 번째)</span>';
  for (const b of ADMIN_BOSS) h += '<button type="button" class="ad-b" data-a="boss" data-v="' + b[0] + '">' + b[1] + '</button>';
  h += '</div>';
  h += '<div class="ad-row"><span>난이도</span>';
  for (const k of ['easy', 'normal', 'hard']) h += '<button type="button" class="ad-b' + on(Game.diffKey === k) + '" data-a="diff" data-v="' + k + '">' + CONFIG.difficulty[k].label + '</button>';
  h += '<small>(다음 웨이브부터)</small></div>';
  h += '<div class="ad-sec">적 난이도 세부 조절 <small>(새로 나오는 적·다음 웨이브부터 · 웨이브 이동하면 바로)</small></div>';
  for (const q of ADMIN_SLIDERS) {
    const v = Admin[q[0]];
    h += '<div class="ad-row ad-sl"><span>' + q[1] + '</span><input type="range" data-s="' + q[0] + '" min="' + q[2] + '" max="' + q[3] + '" step="' + q[4] + '" value="' + v + '">' +
      '<input type="number" class="ad-num" data-s="' + q[0] + '" min="' + q[2] + '" max="' + q[3] + '" step="' + q[4] + '" value="' + v + '"><em>' + q[6] + '</em><small>' + q[7] + '</small></div>';
  }
  h += '<div class="ad-row"><span></span><button type="button" class="ad-b" data-a="resetSl">난이도 값 기본으로</button></div>';
  h += '<div class="ad-row"><span>기타</span><button type="button" class="ad-b" data-a="pts">포인트 +5000</button><button type="button" class="ad-b" data-a="killall">적 전부 격침</button><button type="button" class="ad-b" data-a="repair">체력 가득</button></div>';
  h += '<div class="ad-msg" id="ad-msg">' + (Admin.msg || '') + '</div></div>';
  return h;
}
function adminRender() {
  const w = $('ad-wave'); if (w) Admin.waveIn = +w.value || Admin.waveIn;
  $('pane-admin').innerHTML = adminHtml();
}
function adminAct(a, v) {
  switch (a) {
    case 'god': case 'inf': case 'infItems': case 'infPts': Admin[a] = !Admin[a]; break;
    case 'item': Admin.item = v; break;
    case 'giveItem': Game.items.length = 0; while (Game.items.length < CONFIG.items.maxHeld) Game.items.push(Admin.item); Admin.msg = ITEM_NAMES[Admin.item] + ' 지급'; break;
    case 'jump': { const w = $('ad-wave'); const n = adminJump(+w.value); Admin.waveIn = n; Admin.msg = '웨이브 ' + n + '(으)로 이동'; break; }
    case 'boss': {
      const w = $('ad-wave'); const n = adminBossWave(v, +w.value || 1);
      if (!n) { Admin.msg = '그 보스 웨이브를 찾지 못했습니다'; break; }
      Admin.waveIn = n; adminJump(n); Admin.msg = '웨이브 ' + n + '(으)로 이동'; break;
    }
    case 'diff': Game.diffKey = v; Admin.msg = '난이도 ' + CONFIG.difficulty[v].label + ' (다음 웨이브부터 · 이동하면 바로)'; break;
    case 'hpMul': Admin.hpMul = +v; break;
    case 'dmgMul': Admin.dmgMul = +v; break;
    case 'resetSl': for (const q of ADMIN_SLIDERS) Admin[q[0]] = q[5]; Admin.msg = '난이도 값을 기본으로 되돌렸습니다'; break;
    case 'pts': Skill.pts += 5000; Admin.msg = '포인트 +5000'; break;
    case 'killall': Admin.msg = adminKillAll() + '척 격침'; break;
    case 'repair': player.hp = player.maxHp; Admin.msg = '체력을 채웠습니다'; break;
  }
  adminRender();
  if (a === 'pts' || a === 'infPts') { const el = $('sk-pts'); if (el) el.textContent = Math.floor(Skill.pts); }
}
function initAdmin() {
  const p = $('pane-admin');
  p.addEventListener('input', function (e) {     // 슬라이더·숫자칸: 바로 값을 바꾸고 짝꿍 칸도 맞춘다 (다시 그리지 않는다)
    const el = e.target, k = el.dataset && el.dataset.s;
    if (!k || !Admin.on) return;
    const q = ADMIN_SLIDERS.find(function (x) { return x[0] === k; });
    if (!q || el.value === '') return;
    const v = clamp(+el.value || 0, q[2], q[3]);
    Admin[k] = v;
    const o = p.querySelectorAll('[data-s="' + k + '"]');
    for (let i = 0; i < o.length; i++) if (o[i] !== el) o[i].value = v;
  });
  p.addEventListener('click', function (e) {
    e.stopPropagation();
    const b = e.target.closest('[data-a]');
    if (b && Admin.on) { Sound.play('ping', 0.35, 1.4, 0); adminAct(b.dataset.a, b.dataset.v); }
  });
  p.addEventListener('touchstart', function (e) { e.stopPropagation(); }, { passive: true });
  p.addEventListener('keydown', function (e) { e.stopPropagation(); });
  p.addEventListener('keyup', function (e) { e.stopPropagation(); });
}
