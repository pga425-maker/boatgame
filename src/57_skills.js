/* ---------- 스킬 트리 ----------
 * 적을 격파할 때마다 포인트(일반 적 4점, 기함 15점)를 받는다. 일시정지(Esc·K·폰 일시정지 버튼)하면 나오는 나무 모양 트리에서 쓴다.
 * 나무(선체·기관총·함포·미사일·엔진)마다 아래 뿌리에서 시작해 두 갈래로 뻗고, 큰 마디에서 모였다가 맨 위 궁극 스킬 두 개로 끝난다.
 * 작은 마디는 이어진 앞 마디를 1단계라도 찍으면 열리고, 큰 마디는 앞 마디를 끝까지 찍어야 열린다. 포인트와 스킬은 그 판에서만 유지된다
 * 맨 위 줄(row 5)은 확장 궁극: 앞의 궁극 하나를 찍어야 열린다. 기능형 마디(fx 없이 desc)는 아래 '기능형 마디'에서 처리한다 */
const Skill = { pts: 0, r: {}, sel: null, ship: 0, tab: 'tree', autoFlare: false, topDown: false, twin: false, fx: null, fxN: 0, bought: null };

function skillNodes() { const out = []; const T = CONFIG.skills.trees; for (let i = 0; i < T.length; i++) for (let j = 0; j < T[i].nodes.length; j++) out.push([T[i], T[i].nodes[j]]); return out; }
function skillNode(id) { const T = CONFIG.skills.trees; for (let i = 0; i < T.length; i++) for (let j = 0; j < T[i].nodes.length; j++) if (T[i].nodes[j].id === id) return [T[i], T[i].nodes[j]]; return null; }

function skillReset() { Skill.pts = 0; Skill.r = {}; Skill.sel = null; Skill.ship = 0; Skill.tab = 'tree'; Skill.autoFlare = false; Skill.topDown = false; Skill.twin = false; skillFxReset(); }
function skillGain(boss) { Skill.pts += boss ? CONFIG.skills.perBoss : CONFIG.skills.perKill; }
// 찍은 마디들의 효과 합 (field: hp, armor, killHeal, regen, mg, mgRate, mgRange, cn, reload, blast, mis, misMax, misDrop, misBlast, speed, accel, turn, boost, boostRegen, rev, boostSpd)
function skillSum(field) {
  let s = 0;
  const T = CONFIG.skills.trees;
  for (let i = 0; i < T.length; i++) for (let j = 0; j < T[i].nodes.length; j++) {
    const n = T[i].nodes[j], k = Skill.r[n.id] || 0;
    if (k && n.fx[field]) s += n.fx[field] * k;
  }
  if (field === 'mg' || field === 'mis') s += Skill.ship * CONFIG.skills.ship.per;     // 배 강화
  return s;
}
// 열렸는지: 뿌리는 늘 열림, 큰 마디는 앞 마디 하나를 끝까지, 작은 마디는 앞 마디 하나를 1단계라도
function skillOpen(n, tree) {
  if (!n.req || !n.req.length) return true;
  for (let i = 0; i < n.req.length; i++) {
    const p = tree.nodes.find(q => q.id === n.req[i]), k = Skill.r[p.id] || 0;
    if (n.big ? k >= p.max : k >= 1) return true;
  }
  return false;
}
function skillCanBuy(tree, n) { return (Skill.r[n.id] || 0) < n.max && skillOpen(n, tree) && Skill.pts >= n.cost; }
// 지금 찍을 수 있는 가장 싼 단계의 값 (없으면 0)
function skillCheapest() {
  let c = 0;
  const all = skillNodes();
  for (let i = 0; i < all.length; i++) { const [t, n] = all[i]; if ((Skill.r[n.id] || 0) < n.max && skillOpen(n, t) && (!c || n.cost < c)) c = n.cost; }
  return c;
}
function skillBuy(id) {
  const tn = skillNode(id);
  if (!tn) return false;
  const [t, n] = tn;
  if (!skillCanBuy(t, n)) return false;
  Skill.pts -= n.cost; Skill.r[id] = (Skill.r[id] || 0) + 1;
  if (n.fx.hp) { player.maxHp += n.fx.hp; player.hp += n.fx.hp; }
  upgApply();
  return true;
}
// 자동 수리 (선체)
function skillUpdate(dt) {
  const r = skillSum('regen'), P = player;
  if (r > 0 && P.alive && P.hp < P.maxHp) P.hp = Math.min(P.maxHp, P.hp + r * dt);
  skillFxUpdate(dt);
}

// ---- 화면 ----
const SK_ICON = {
  hp: '<path d="M12 20s-7-4.4-7-9.5A3.8 3.8 0 0 1 12 8a3.8 3.8 0 0 1 7 2.5C19 15.6 12 20 12 20z"/>',
  armor: '<path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z"/>',
  killHeal: '<path d="M12 20s-7-4.4-7-9.5A3.8 3.8 0 0 1 12 8a3.8 3.8 0 0 1 7 2.5C19 15.6 12 20 12 20z"/><path d="M12 11v5M9.5 13.5h5"/>',
  regen: '<path d="M15 4a4 4 0 0 0-4.6 5.4L4 15.8 6.2 18l6.4-6.4A4 4 0 0 0 18 7l-2.4 2.4-2-2z"/>',
  mg: '<path d="M6 18V9l1.5-3L9 9v9zM11 18V9l1.5-3L14 9v9zM16 18V9l1.5-3L19 9v9z"/>',
  mgRate: '<path d="M9 18V9l1.5-3L12 9v9zM14 18V9l1.5-3L17 9v9z"/><path d="M3 9h3M3 13h3M3 17h3"/>',
  mgRange: '<circle cx="12" cy="12" r="6"/><path d="M12 3v4M12 17v4M3 12h4M17 12h4"/>',
  cn: '<path d="M4 16l10-8 4 4-8 10z"/><circle cx="17.5" cy="6.5" r="2.5"/>',
  reload: '<path d="M19 12a7 7 0 1 1-2-4.9"/><path d="M19 4v4h-4"/>',
  blast: '<path d="M12 3l2 5 5-2-2 5 4 2-5 2 1 5-5-3-3 4-1-5-5 1 3-4-4-3 5-1-1-5 4 3z"/>',
  mis: '<path d="M5 19l3-3m0 0l8-8 3-1-1 3-8 8m-2-2l2 2M7 13l-2 1 2 2M11 17l-1 2-2-2"/>',
  misMax: '<path d="M4 18l3-3m0 0l7-7 3-1-1 3-7 7m-2-2l2 2"/><path d="M18 14v6M15 17h6"/>',
  misDrop: '<path d="M4 9l8-4 8 4v8l-8 4-8-4z"/><path d="M4 9l8 4 8-4M12 13v8"/>',
  misBlast: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>',
  speed: '<path d="M5 6l6 6-6 6M12 6l6 6-6 6"/>',
  accel: '<path d="M6 18L18 6M9 6h9v9"/>',
  turn: '<path d="M6 19V11a5 5 0 0 1 5-5h7"/><path d="M15 3l3 3-3 3"/>',
  boost: '<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>',
  boostRegen: '<path d="M13 4L7 13h5l-1 6 6-9h-5z"/><path d="M20 12a8 8 0 0 1-8 8"/>',
  rev: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  boostSpd: '<path d="M12 3c2 3 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-6 1-9z"/>',
  // 기능형 마디
  revive: '<path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z"/><path d="M8.5 12.5l2.5 2.5 4.5-5"/>',
  ciws: '<circle cx="12" cy="12" r="8"/><path d="M12 4v4M12 16v4M4 12h4M16 12h4"/><circle cx="12" cy="12" r="1.5"/>',
  fire: '<path d="M12 3c1 3 5 5 5 10a5 5 0 0 1-10 0c0-3 2-4 3-6 0 2 1 3 2 3 0-3-1-5 0-7z"/><path d="M3 21h18"/>',
  rail: '<path d="M3 12h13M3 9h10M3 15h10"/><path d="M16 8l5 4-5 4z"/>',
  split: '<path d="M4 20l6-6"/><path d="M10 14l4-9M10 14l9-4"/><circle cx="14" cy="5" r="1.6"/><circle cx="19" cy="10" r="1.6"/>',
  surf: '<path d="M2 16c3-4 6-4 9 0s6 4 9 0"/><path d="M6 10l6-5 4 3"/>',
  drift: '<path d="M5 19c0-7 4-11 12-12"/><path d="M14 4l3 3-3 3"/><path d="M4 14l-1 3M8 16l-1 3"/>'
};
const SK_LOCK = '<svg class="sklk" viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
function skFx(n) {
  if (n.desc) return n.desc;
  return Object.keys(n.fx).map(k => skFx1(k, n.fx[k])).join(', ');
}
function skFx1(k, v) {
  const P = x => Math.round(x * 1000) / 10;
  return ({
    hp: '최대 체력 +' + v, armor: '받는 피해 -' + P(v) + '%', killHeal: '격파할 때 회복 +' + v, regen: '자동 수리 초당 ' + v,
    mg: '기관총 데미지 +' + P(v) + '%', mgRate: '기관총 연사 +' + P(v) + '%', mgRange: '기관총 사거리 +' + P(v) + '%',
    cn: '함포 데미지 +' + P(v) + '%', reload: '함포 장전 시간 -' + P(v) + '%', blast: '함포 폭발 범위 +' + P(v) + '%',
    mis: '미사일 데미지 +' + P(v) + '%', misMax: '미사일 최대 보유 +' + v + '발', misDrop: '미사일이 나올 확률 +' + P(v) + '%p', misBlast: '미사일 폭발 범위 +' + P(v) + '%',
    speed: '최고 속도 +' + P(v) + '%', accel: '가속 +' + P(v) + '%', turn: '선회 +' + P(v) + '%', boost: '부스트 게이지 +' + P(v) + '%',
    boostRegen: '부스트 충전 +' + P(v) + '%', rev: '후진 속도 +' + P(v) + '%', boostSpd: '부스트 속도 +' + P(v) + '%'
  })[k] || '';
}
function skillRender() {
  const T = CONFIG.skills.trees, top = 7, bot = 92, rows = 5;
  const Y = r => bot - (bot - top) * r / rows;
  $('sk-pts').textContent = Skill.pts;
  let h = '';
  for (let i = 0; i < T.length; i++) {
    const t = T[i];
    let spent = 0; for (let j = 0; j < t.nodes.length; j++) spent += (Skill.r[t.nodes[j].id] || 0) * t.nodes[j].cost;
    h += '<div class="skt" style="--c:' + t.color + '"><div class="skt-name">' + t.name + (spent ? ' <span>' + spent + '점</span>' : '') + '</div><div class="skt-area"><svg class="skt-lines" viewBox="0 0 100 100" preserveAspectRatio="none">';
    for (let j = 0; j < t.nodes.length; j++) {
      const n = t.nodes[j];
      if (!n.req) continue;
      for (let q = 0; q < n.req.length; q++) {
        const p = t.nodes.find(z => z.id === n.req[q]);
        const on = (Skill.r[n.id] || 0) > 0 && (Skill.r[p.id] || 0) > 0;
        h += '<line x1="' + p.x * 100 + '" y1="' + Y(p.row) + '" x2="' + n.x * 100 + '" y2="' + Y(n.row) + '" class="' + (on ? 'on' : '') + '"/>';
      }
    }
    h += '</svg>';
    for (let j = 0; j < t.nodes.length; j++) {
      const n = t.nodes[j], k = Skill.r[n.id] || 0, open = skillOpen(n, t);
      const st = k >= n.max ? 'full' : (k > 0 ? 'part' : (open ? 'open' : 'lock'));
      const can = skillCanBuy(t, n);
      const ic = SK_ICON[n.ic || Object.keys(n.fx)[0]] || '';
      h += '<button type="button" class="skn ' + st + (n.big ? ' big' : '') + (n.ult ? ' ult' : '') + (can ? ' can' : '') + (Skill.sel === n.id ? ' sel' : '') + '" data-id="' + n.id + '" style="left:' + n.x * 100 + '%;top:' + Y(n.row) + '%">' +
        '<svg viewBox="0 0 24 24">' + ic + '</svg>' + (st === 'lock' && n.big ? SK_LOCK : '') + '<b class="rk">' + k + '/' + n.max + '</b></button>';
    }
    h += '</div></div>';
  }
  $('sk-trees').innerHTML = h;
  $('pz-lv').textContent = Rec.lv; $('pz-xp').textContent = '경험치 ' + Rec.xp + ' / ' + lvNeed(Rec.lv);
  skillInfo();
  shopRender();
  upRender();
  tabsRender();
}
function skillInfo() {
  const el = $('sk-info');
  if (!Skill.sel) { el.innerHTML = '<span class="dim">마디를 누르면 효과가 보이고, 한 번 더 누르거나 [찍기]를 누르면 찍혀요. 큰 마디는 앞 마디를 끝까지 찍어야 열려요</span>'; return; }
  const [t, n] = skillNode(Skill.sel), k = Skill.r[n.id] || 0, open = skillOpen(n, t), can = skillCanBuy(t, n);
  let why = '';
  if (k >= n.max) why = '다 찍음';
  else if (!open) why = n.big ? '앞 마디를 끝까지 찍어야 열림' : '앞 마디를 먼저 찍어야 열림';
  else if (Skill.pts < n.cost) why = '포인트 부족';
  el.innerHTML = '<b style="color:' + t.color + '">' + t.name + ' · ' + n.name + (n.ult ? ' ★' : '') + '</b> <span>' + k + '/' + n.max + '단계</span> <span class="fx">' + skFx(n) + (n.max > 1 && !n.desc ? ' (단계마다)' : '') + '</span>' +
    (k < n.max ? ' <button type="button" class="cta sk-buy"' + (can ? '' : ' disabled') + '>' + (why || '찍기') + ' · ' + n.cost + '점</button>' : ' <span class="dim">' + why + '</span>');
}
function skillClick(id) {
  if (Skill.sel === id) {
    if (skillBuy(id)) Sound.play('pickup', 0.6, 1.1, 0);
    else Sound.play('dry', 0.5, 1, 0);
  } else Skill.sel = id;
  skillRender();
}
function initSkillsUi() {
  $('sk-trees').addEventListener('click', function (e) {
    e.stopPropagation();
    const b = e.target.closest('.skn');
    if (b) skillClick(b.dataset.id);
  });
  $('sk-info').addEventListener('click', function (e) {
    e.stopPropagation();
    if (e.target.closest('.sk-buy') && Skill.sel) { if (skillBuy(Skill.sel)) Sound.play('pickup', 0.6, 1.1, 0); else Sound.play('dry', 0.5, 1, 0); skillRender(); }
  });
  $('pz-tabs').addEventListener('click', function (e) {
    e.stopPropagation();
    const b = e.target.closest('button');
    if (!b) return;
    Skill.tab = b.dataset.tab; Sound.play('ping', 0.35, 1.4, 0); skillRender();
  });
  $('pane-shop').addEventListener('click', function (e) {
    e.stopPropagation();
    const b = e.target.closest('.shc-buy');
    if (b) { shopBuy(b.dataset.id); skillRender(); }
  });
  $('pane-up').addEventListener('click', function (e) {
    e.stopPropagation();
    if (e.target.closest('.up-go')) { shipTry(); skillRender(); }
  });
  for (const id of ['sk-trees', 'sk-info', 'pz-tabs', 'pane-shop', 'pane-up', 'pane-skin', 'pane-ach', 'pane-admin']) $(id).addEventListener('touchstart', function (e) { e.stopPropagation(); }, { passive: true });
}

// ---- 일시정지 메뉴 탭: 스킬 트리 · 상점 · 강화 ----
function tabsRender() {
  const t = Skill.tab || 'tree';
  const bs = $('pz-tabs').querySelectorAll('button');
  for (let i = 0; i < bs.length; i++) bs[i].classList.toggle('on', bs[i].dataset.tab === t);
  $('pane-tree').style.display = t === 'tree' ? '' : 'none';
  $('pane-shop').style.display = t === 'shop' ? '' : 'none';
  $('pane-up').style.display = t === 'up' ? '' : 'none';
  $('pane-skin').style.display = t === 'skin' ? '' : 'none';
  $('pane-ach').style.display = t === 'ach' ? '' : 'none';
  $('pane-admin').style.display = t === 'admin' ? '' : 'none';
  if (t === 'admin' && Admin.on) adminRender();
  if (t === 'skin') $('pane-skin').innerHTML = skinHtml();
  if (t === 'ach') $('pane-ach').innerHTML = achHtml();
}

// ---- 배 강화 ----
// 한 번에 10점. 성공하면 +1강: 기관총 데미지·미사일 데미지 +3%, 최대 체력 +3% (지금 최대 체력 기준). 최대 10강. 실패하면 포인트만 잃는다
function shipRateAt(n) { if (Admin.on) return 1; const S = CONFIG.skills.ship, R = S.rates;     // 관리자: 강화는 늘 성공
   return n < R.length ? R[n] : Math.max(S.min, S.after - S.step * (n - R.length)); }
function shipRate() { return shipRateAt(Skill.ship); }
function shipTry() {
  const S = CONFIG.skills.ship;
  if (Skill.pts < S.cost) { Sound.play('dry', 0.5, 1, 0); return null; }
  Skill.pts -= S.cost;
  const ok = rnd() < shipRate();
  if (ok) {
    Skill.ship++;
    achSet('shipMax', Skill.ship);
    const add = Math.max(1, Math.round(player.maxHp * S.per));
    player.maxHp += add; player.hp += add;
    upgApply();
    Sound.play('pickup', 0.8, 1.35, 0); Sound.play('ping', 0.6, 1.2, 0);
  } else Sound.play('clank', 0.7, 0.7, 0);
  Skill.fx = ok ? 'win' : 'lose'; Skill.fxN = (Skill.fxN || 0) + 1;
  shipFx(ok);
  return ok;
}
// 강화 단계별 카드 색 (회색 → 동 → 은 → 금 → 보라 → 빨강 → 검붉은)
function shipTier(n) { return n >= 20 ? 't7' : n >= 15 ? 't6' : n >= 10 ? 't5' : n >= 8 ? 't4' : n >= 5 ? 't3' : n >= 1 ? 't2' : 't1'; }
// 성공·실패 연출: 화면 가운데 큰 글자와 빛줄기, 실패하면 패널이 흔들린다
function shipFx(ok) {
  const el = $('sk-fx');
  el.className = '';
  el.innerHTML = ok
    ? '<div class="sf-rays"></div><div class="sf-burst"></div><div class="sf-txt">강화 성공<b class="' + shipTier(Skill.ship) + '">+' + Skill.ship + '</b><span>기관총 · 선체 · 미사일 +' + Math.round(Skill.ship * CONFIG.skills.ship.per * 100) + '%</span></div>'
    : '<div class="sf-txt">강화 실패<b>+' + Skill.ship + '</b><span>단계 유지 · 포인트 ' + CONFIG.skills.ship.cost + '점 소모</span></div>';
  void el.offsetWidth;
  el.className = ok ? 'win' : 'lose';
  clearTimeout(shipFx.t);
  shipFx.t = setTimeout(function () { el.className = ''; }, 1700);
  if (!ok) { const pz = $('pz'); pz.classList.remove('shake'); void pz.offsetWidth; pz.classList.add('shake'); }
}
const UP_SHIP = '<svg viewBox="0 0 120 70"><path d="M8 40 L104 40 L96 52 Q60 58 20 52 Z" fill="currentColor" opacity=".95"/><path d="M34 40 L38 28 L70 28 L76 40 Z" fill="currentColor" opacity=".75"/><path d="M46 28 L48 18 L60 18 L62 28 Z" fill="currentColor" opacity=".6"/><path d="M60 22 L84 19" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><path d="M2 58 Q30 54 60 60 T118 58" stroke="currentColor" stroke-width="2" fill="none" opacity=".45"/></svg>';
function upRender() {
  const S = CONFIG.skills.ship, n = Skill.ship, mx = false, pct = v => Math.round(v * 100);
  const cur = pct(n * S.per), nxt = pct((n + 1) * S.per), rate = pct(shipRate());
  const hpNext = Math.round(player.maxHp + Math.max(1, Math.round(player.maxHp * S.per)));
  let h = '<div class="up-card ' + shipTier(n) + (Skill.fx ? ' fx-' + Skill.fx : '') + '"><div class="up-glow"></div><div class="up-lv">+' + n + '</div><div class="up-ship">' + UP_SHIP + '</div><div class="up-name">내 배</div></div>';
  h += '<div class="up-side"><div class="up-title">배 강화 <span>' + (mx ? '최대 강화' : '+' + n + ' → +' + (n + 1)) + '</span></div>';
  h += '<table class="up-tb"><tr><td>기관총 데미지</td><td>+' + cur + '%</td><td>' + (mx ? '' : '→ <b>+' + nxt + '%</b>') + '</td></tr>' +
    '<tr><td>유도미사일 데미지</td><td>+' + cur + '%</td><td>' + (mx ? '' : '→ <b>+' + nxt + '%</b>') + '</td></tr>' +
    '<tr><td>선체 최대 체력</td><td>' + Math.round(player.maxHp) + '</td><td>' + (mx ? '' : '→ <b>' + hpNext + '</b>') + '</td></tr></table>';
  if (!mx) h += '<div class="up-rate"><span>성공 확률</span><div class="up-bar"><i style="width:' + rate + '%"></i></div><b>' + rate + '%</b></div>';
  h += '<div class="up-steps">';
  const i0 = Math.max(0, n - 4);                                   // 지금 단계 앞뒤로 10칸
  for (let i = i0; i < i0 + 10; i++) h += '<span class="' + (i < n ? 'ok' : i === n ? 'now' : '') + '">+' + (i + 1) + '<i>' + pct(shipRateAt(i)) + '%</i></span>';
  h += '</div>';
  h += mx ? '<div class="up-max">최대 강화 달성</div>'
    : '<button type="button" class="up-go"' + (Skill.pts < S.cost ? ' disabled' : '') + '>강화하기<span>' + S.cost + 'P</span></button>';
  h += '<div class="up-note">실패하면 단계는 그대로이고 포인트만 사라집니다</div></div>';
  $('pane-up').innerHTML = h;
  Skill.fx = null;
}

// ---- 포인트 상점 ----
const SHOP_ICON = {
  cluster: '<circle cx="12" cy="7" r="3" fill="currentColor"/><circle cx="6" cy="15" r="2" fill="currentColor"/><circle cx="12" cy="17" r="2" fill="currentColor"/><circle cx="18" cy="15" r="2" fill="currentColor"/><path d="M12 10 L7 13 M12 10 V15 M12 10 L17 13" stroke="currentColor" stroke-width="1.2" stroke-dasharray="1.5 1.5"/>',
  torpedo: '<path d="M3 12 Q4 9.5 8 9.5 H18 L21 12 L18 14.5 H8 Q4 14.5 3 12 Z" fill="currentColor"/><path d="M5 8 L6.5 10 M5 16 L6.5 14" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M2 19 Q7 17 12 19 T22 19" stroke="currentColor" stroke-width="1.3" fill="none" opacity=".6"/>',
  mines: '<circle cx="12" cy="12" r="5" fill="currentColor"/><path d="M12 3 V6 M12 18 V21 M3 12 H6 M18 12 H21 M5.6 5.6 L7.8 7.8 M16.2 16.2 L18.4 18.4 M5.6 18.4 L7.8 16.2 M16.2 7.8 L18.4 5.6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  emp: '<path d="M13 2 L5 13 H11 L10 22 L19 10 H13 Z" fill="currentColor"/>',
  repair: '<path d="M14.5 5.5 a4 4 0 0 0 4.9 4.9 L11 18.8 a2 2 0 0 1-2.8 0 l-2-2 a2 2 0 0 1 0-2.8 L14.6 5.6 Z" fill="currentColor"/><path d="M4 4 L9 9" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  missile: '<path d="M4 20 L14 10 M14 10 L19 5 L20 4 L19 9 L14 10 Z M9 11 L6 10 L4 12 L7 13 M13 15 L14 18 L12 20 L11 17" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linejoin="round"/>',
  shield: '<path d="M12 3 L20 6 V12 Q20 18 12 21 Q4 18 4 12 V6 Z" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M8.5 12 L11 14.5 L15.5 9.5" stroke="currentColor" stroke-width="1.8" fill="none"/>',
  barrage: '<path d="M2 11 L12 6 L22 11 L19 12.5 L17 11.5 L15 13 L12 11.5 L9 13 L7 11.5 L5 12.5 Z" fill="currentColor"/><path d="M8 16 v3 M12 15 v4 M16 16 v3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
  nuke: '<circle cx="12" cy="12" r="2" fill="currentColor"/><path d="M12 10 L9 4.8 A8 8 0 0 1 15 4.8 Z M13.7 13 L19.7 13 A8 8 0 0 1 16.7 18.2 Z M10.3 13 L7.3 18.2 A8 8 0 0 1 4.3 13 Z" fill="currentColor"/>',
  twin: '<path d="M8 21 V9 M16 21 V9" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M8 6 V3 M16 6 V3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-dasharray="2 2.2"/><rect x="5.5" y="9" width="13" height="3" rx="1" fill="currentColor"/>',
  topdown: '<path d="M12 3 V13 M9 6 L12 3 L15 6" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/><path d="M17 9 Q20 13 15 19" stroke="currentColor" stroke-width="1.6" fill="none" stroke-dasharray="2 2"/><path d="M3 17 Q6 15.5 9 17 T15 17 T21 17" stroke="currentColor" stroke-width="1.4" fill="none" opacity=".7"/><path d="M8 20.5 H13 L14 19.5 L13 18.5 H8 Z" fill="currentColor"/>',
  smoke1: '<circle cx="9" cy="13" r="4.5" fill="currentColor" opacity=".55"/><circle cx="15" cy="11" r="5" fill="currentColor" opacity=".8"/><circle cx="12" cy="16" r="3.5" fill="currentColor"/>',
  smoke5: '<circle cx="6" cy="14" r="3.5" fill="currentColor" opacity=".5"/><circle cx="11" cy="10" r="4.5" fill="currentColor" opacity=".75"/><circle cx="17" cy="12" r="4.5" fill="currentColor" opacity=".9"/><circle cx="12" cy="16" r="3.5" fill="currentColor"/><path d="M3 20 H21" stroke="currentColor" stroke-width="1.4" opacity=".6"/>',
  autoflare: '<circle cx="12" cy="13" r="2.4" fill="currentColor"/><path d="M12 9 V4 M8.5 10.5 L5 7 M15.5 10.5 L19 7 M7.5 14 H3 M16.5 14 H21" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M5 20 Q12 16 19 20" stroke="currentColor" stroke-width="1.4" fill="none" opacity=".6"/>'
};
const SHOP_PERM = { autoflare: 'autoFlare', topdown: 'topDown', twin: 'twin' };     // 영구 상품 → Skill에 켜지는 값
const SHOP_DESC = {
  cluster: '조준한 곳(1.5km 안) 350m에 자탄 15발을 흩뿌립니다',
  torpedo: '어뢰 6발이 가까운 적부터 쫓아가 들이받습니다',
  mines: '적이 몰려갈 길목에 기뢰 12개를 깝니다',
  emp: '700m 안 적을 10초 동안 마비시킵니다',
  repair: '체력 60을 회복하고 15초 동안 무적이 됩니다',
  smoke1: '연막탄 1발 (C 키·연막 버튼은 5발씩 씁니다)',
  smoke5: '연막탄 5발 묶음 · 한 번 펼칠 수 있습니다',
  missile: '유도미사일을 바로 2발 채웁니다',
  shield: '쓰면 15초 동안 어떤 공격도 받지 않습니다',
  barrage: '적이 몰린 해역에 B-2가 폭탄과 미사일을 퍼붓습니다',
  nuke: '조준한 곳에 B-2가 핵폭탄을 떨어뜨립니다 (600m)',
  autoflare: '적 미사일이 250m 안에 오면 플레어가 저절로 나갑니다',
  topdown: '모든 미사일이 적 위로 내리꽂힙니다. 잠수함도 맞고 데미지 +30%',
  twin: '기관총이 두 줄로 나갑니다. 한 발 데미지 +60%'
};
function shopWhy(it) {
  if (it.perm) return Skill[SHOP_PERM[it.id]] ? '보유 중' : (Skill.pts < it.cost ? '포인트 부족' : '');
  if (Skill.pts < it.cost) return '포인트 부족';
  if (it.smoke) return '';
  if (it.id === 'missile') { if (Game.missiles >= CONFIG.missile.maxAmmo) return '미사일 가득'; }
  else if (Game.items.length >= CONFIG.items.maxHeld) return '아이템 칸 가득';
  return '';
}
function shopBuy(id) {
  const it = CONFIG.skills.shop.find(q => q.id === id);
  if (!it || shopWhy(it)) { Sound.play('dry', 0.5, 1, 0); return false; }
  Skill.pts -= it.cost;
  if (it.id === 'missile') Game.missiles = Math.min(CONFIG.missile.maxAmmo, Game.missiles + it.n);
  else if (it.smoke) Game.smokes += it.smoke;
  else if (it.perm) { Skill[SHOP_PERM[it.id]] = true; if (it.id === 'twin') twinApply(); }
  else Game.items.push(it.id);
  Skill.bought = it.id;
  Sound.play('pickup', 0.6, 1.1, 0);
  return true;
}
function shopRender() {
  let h = '<div class="shc-grid">';
  for (const it of CONFIG.skills.shop) {
    const why = shopWhy(it), own = why === '보유 중';
    h += '<div class="shc' + (it.perm ? ' perm' : '') + (own ? ' own' : '') + (Skill.bought === it.id ? ' got' : '') + '"><div class="shc-tag">' + (it.perm ? '영구' : (it.smoke ? '연막' : '소모품')) + '</div>' +
      '<svg class="shc-ic" viewBox="0 0 24 24">' + (SHOP_ICON[it.id] || '') + '</svg><div class="shc-name">' + it.name + '</div><div class="shc-desc">' + (SHOP_DESC[it.id] || '') + '</div>' +
      '<button type="button" class="shc-buy" data-id="' + it.id + '"' + (why ? ' disabled' : '') + '>' + (own ? '보유 중' : it.cost + 'P') + '</button>' +
      (why && !own ? '<div class="shc-why">' + why + '</div>' : '') + '</div>';
  }
  h += '</div><div class="shc-foot">아이템 칸 ' + Game.items.length + '/' + CONFIG.items.maxHeld + ' · 유도미사일 ' + Game.missiles + '/' + CONFIG.missile.maxAmmo + ' · 연막탄 ' + Game.smokes + '발 · 산 아이템은 빈 칸에 들어갑니다</div>';
  $('pane-shop').innerHTML = h;
  Skill.bought = null;
}

/* ---------- 기능형 마디 ----------
 * h13 기사회생 · g11 방공 탄막 · c11 불바다 포탄 · c12 레일포 · m12 분열 추적탄 · e10 파도타기 · e12 미끄럼 선회
 * 수치는 CONFIG.skills.fx. 효과가 걸리는 곳: 기사회생 damageBoat, 레일포 fireCannon·shellsUpdate, 불바다 shellImpact,
 * 분열 missileExplode, 파도타기·미끄럼 Boat.step과 playerDrive(부스트) */
function skR(id) { return Skill.r[id] || 0; }
const SkFx = { revUsed: false, revHealT: 0, ciwsAcc: 0, ciwsT: 0, ciwsLine: null, ciwsToast: -99, fires: [], fireTex: null, driftHold: 0, driftCd: 0, drift: false };
function skillFxReset() {
  SkFx.revUsed = false; SkFx.revHealT = 0; SkFx.ciwsAcc = 0; SkFx.ciwsT = 0; SkFx.driftHold = 0; SkFx.driftCd = 0; SkFx.drift = false;
  for (let i = 0; i < SkFx.fires.length; i++) { SkFx.fires[i].on = false; SkFx.fires[i].mesh.visible = false; }
  if (SkFx.ciwsLine) SkFx.ciwsLine.visible = false;
}
// 관리자: 모든 마디를 끝까지 찍는다 (체력 마디는 늘어난 만큼 체력도 채운다)
function skillMaxAll() {
  const all = skillNodes();
  for (let i = 0; i < all.length; i++) {
    const n = all[i][1], k = Skill.r[n.id] || 0;
    if (k >= n.max) continue;
    if (n.fx.hp && player) { player.maxHp += n.fx.hp * (n.max - k); player.hp += n.fx.hp * (n.max - k); }
    Skill.r[n.id] = n.max;
  }
  upgApply();
}

// 기사회생: 죽을 피해를 한 번 버틴다 (웨이브마다 1번). 강화 카드의 두 번째 기회·불사보다 먼저 쓴다
function skillSaveDeath(b) {
  if (!skR('h13') || SkFx.revUsed) return false;
  const R = CONFIG.skills.fx.revive;
  SkFx.revUsed = true;
  b.hp = R.hp; Game.shieldT = Math.max(Game.shieldT, R.invT); SkFx.revHealT = R.invT;
  for (let i = 0; i < R.flares; i++) { Game.flareT = 0; Game.flares++; deployFlare(); }      // 플레어는 공짜로
  ringOn(b.x, b.z, 4, 40, 0.7, 0.95, 0, RING_GOLD);
  flash(0.5, 1, 0.85, 0.4);
  Sound.play('hurt', 0.8, 0.7, 0);
  Hud.banner('기사회생', R.invT + '초 동안 무적 · 끝나면 체력 ' + Math.round(R.heal * 100) + '% 회복');
  return true;
}

// 방공 탄막: 둘레의 적 미사일(직사 고속 제외)·자폭 드론을 저절로 쏴서 떨어뜨린다
function skillCiws(dt) {
  const lv = skR('g11'), P = player;
  if (SkFx.ciwsT > 0) { SkFx.ciwsT -= dt; if (SkFx.ciwsT <= 0 && SkFx.ciwsLine) SkFx.ciwsLine.visible = false; }
  if (!lv || !P.alive || Game.state !== 'play') return;
  const C = CONFIG.skills.fx.ciws, R = C.r[lv - 1];
  SkFx.ciwsAcc = Math.min(1, SkFx.ciwsAcc + C.rate[lv - 1] * dt);
  if (SkFx.ciwsAcc < 1) return;
  let best = null, bd = R * R, air = false;
  for (let i = 0; i < MIS_MAX; i++) {
    const m = missiles[i];
    if (!m.on || m.owner !== 1 || m.fast || m.decoy || m.age < 0.25) continue;
    const dx = m.x - P.x, dy = m.y - P.y, dz = m.z - P.z, d = dx * dx + dy * dy + dz * dz;
    if (d < bd) { bd = d; best = m; air = false; }
  }
  for (let i = 0; i < airs.length; i++) {
    const a = airs[i];
    if (!a.alive || a.kind !== 'drone') continue;
    const dx = a.x - P.x, dy = a.y - P.y, dz = a.z - P.z, d = dx * dx + dy * dy + dz * dz;
    if (d < bd) { bd = d; best = a; air = true; }
  }
  if (!best) return;
  SkFx.ciwsAcc = 0;
  // 기관총 자리에서 표적까지 짧게 번쩍이는 예광선
  if (!SkFx.ciwsLine) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    SkFx.ciwsLine = new THREE.Line(g, new THREE.LineBasicMaterial({ color: sRGB(0xffd27a), transparent: true, opacity: 0.95, depthWrite: false }));
    SkFx.ciwsLine.frustumCulled = false; scene.add(SkFx.ciwsLine);
  }
  P.mgMuzzle.getWorldPosition(_v1);
  const pa = SkFx.ciwsLine.geometry.attributes.position;
  pa.setXYZ(0, _v1.x, _v1.y, _v1.z); pa.setXYZ(1, best.x, best.y, best.z); pa.needsUpdate = true;
  SkFx.ciwsLine.visible = true; SkFx.ciwsT = 0.09;
  fxMuzzleMG(_v1.x, _v1.y, _v1.z, (best.x - _v1.x) / Math.sqrt(bd), (best.y - _v1.y) / Math.sqrt(bd), (best.z - _v1.z) / Math.sqrt(bd));
  Sound.play('mg', 0.45, 1.25, 0);
  if (air) { DSRC = 'mg'; damageAir(best, best.hp + 1, true); DSRC = 'item'; return; }
  best.on = false; best.mesh.visible = false; best.target = null;
  fxExplosion(best.x, best.y, best.z, 0.5);
  Sound.playAt('explosion', best.x, best.z, 0.55, rr(1.4, 1.6));
  if (simTime - SkFx.ciwsToast > 4) { SkFx.ciwsToast = simTime; Hud.toast('방공 탄막 · 적 미사일 격추'); }
}

// 불바다 포탄: 내 포탄이 떨어진 자리에 불타는 기름 막 (최대 max곳, 넘치면 가장 오래된 것을 다시 쓴다)
function skillFireSpawn(x, z) {
  const lv = skR('c11');
  if (!lv) return;
  const C = CONFIG.skills.fx.fire;
  let f = null;
  for (let i = 0; i < SkFx.fires.length; i++) if (!SkFx.fires[i].on) { f = SkFx.fires[i]; break; }
  if (!f && SkFx.fires.length < C.max) {
    if (!SkFx.fireTex) {
      const cv = document.createElement('canvas'); cv.width = cv.height = 64;
      const cx = cv.getContext('2d'), gr = cx.createRadialGradient(32, 32, 2, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,220,120,1)'); gr.addColorStop(0.45, 'rgba(255,120,30,.85)'); gr.addColorStop(0.8, 'rgba(200,50,10,.45)'); gr.addColorStop(1, 'rgba(120,20,0,0)');
      cx.fillStyle = gr; cx.fillRect(0, 0, 64, 64);
      SkFx.fireTex = new THREE.CanvasTexture(cv);
    }
    const g = new THREE.PlaneGeometry(2, 2); g.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: SkFx.fireTex, transparent: true, depthWrite: false, opacity: 0.8 }));
    mesh.visible = false; mesh.renderOrder = 2; scene.add(mesh);
    f = { on: false, mesh: mesh, x: 0, z: 0, t: 0, tick: 0, fx: 0, lv: 1 };
    SkFx.fires.push(f);
  }
  if (!f) { f = SkFx.fires[0]; for (let i = 1; i < SkFx.fires.length; i++) if (SkFx.fires[i].t > f.t) f = SkFx.fires[i]; }
  f.on = true; f.x = x; f.z = z; f.t = 0; f.tick = 0.2; f.fx = 0; f.lv = lv; f.mesh.visible = true;
}
function skillFireUpdate(dt) {
  const C = CONFIG.skills.fx.fire;
  for (let i = 0; i < SkFx.fires.length; i++) {
    const f = SkFx.fires[i];
    if (!f.on) continue;
    f.t += dt;
    if (f.t > C.life || Game.state === 'menu') { f.on = false; f.mesh.visible = false; continue; }
    const h = waveHeight(f.x, f.z, simTime), grow = Math.min(1, f.t / 0.25), fade = Math.min(1, (C.life - f.t) / 0.8);
    f.mesh.position.set(f.x, h + 0.45, f.z); f.mesh.scale.setScalar(C.r * grow);
    f.mesh.material.opacity = 0.8 * fade * (0.85 + 0.15 * Math.sin(f.t * 23 + i));
    // 불꽃
    f.fx -= dt;
    while (f.fx <= 0) {
      f.fx += 0.11;
      const a = rnd() * TAU, r = Math.sqrt(rnd()) * C.r * 0.85, px = f.x + Math.cos(a) * r, pz = f.z + Math.sin(a) * r;
      fireSys.spawn(px, h + 0.6, pz, rr(-1, 1), rr(3, 6), rr(-1, 1), rr(0.45, 0.8), rr(1.4, 2.2), rr(3, 4.5), 9, 4.2, 1.1, 0.9 * fade, 0, 0.8, 0, 0, 0.5, -100);
    }
    // 0.5초마다 피해와 감속
    f.tick -= dt;
    if (f.tick > 0) continue;
    f.tick = 0.5;
    DSRC = 'cannon';
    for (let e = 0; e < enemies.length; e++) {
      const b = enemies[e];
      if (!b.alive || b.submerged) continue;
      const d = Math.max(0, Math.hypot(b.x - f.x, b.z - f.z) - b.M.L * 0.3);
      if (d > C.r) continue;
      b.oilT = simTime + 0.6; b.oilK = 1 - C.slow[f.lv - 1];
      damageBoat(b, C.dps[f.lv - 1] * 0.5, f.x, f.z, true);
    }
    DSRC = 'item';
  }
}

// 분열 추적탄: 내 미사일이 맞으면 둘레의 다른 적에게 작은 추적탄 (추적탄은 다시 갈라지지 않는다)
function skillSplit(x, y, z, hit) {
  if (!skR('m12')) return;
  const C = CONFIG.skills.fx.split, used = [];
  for (let k = 0; k < C.n; k++) {
    let best = null, bd = C.r * C.r;
    for (let i = 0; i < enemies.length; i++) {
      const b = enemies[i];
      if (!b.alive || b.submerged || b === hit || used.indexOf(b) >= 0) continue;
      const dx = b.x - x, dz = b.z - z, d = dx * dx + dz * dz;
      if (d < bd) { bd = d; best = b; }
    }
    if (!best) break;
    used.push(best);
    const a = Math.atan2(best.x - x, best.z - z) + (k ? 0.6 : -0.6);
    const c = spawnMissile(0, x, y + 2, z, Math.sin(a) * 22, 24, Math.cos(a) * 22, best, true, C.dmg, C.dmg * 0.6, C.radius, 1.0, 4.0, 150, 3, x, z);
    if (c) c.child = true;
  }
}

// 미끄럼 선회: 부스트 중 A·D를 hold초 넘게 누르면. 시작할 때 나를 쫓던 유도 미사일이 표적을 놓친다 (cd초에 한 번)
function skillDrift(dt, steer) {
  const P = player;
  if (!skR('e12') || !P.alive) { SkFx.drift = false; SkFx.driftHold = 0; P.drift = false; return; }
  const D = CONFIG.skills.fx.drift;
  SkFx.driftHold = Game.boostOn && Math.abs(steer) > 0.5 ? SkFx.driftHold + dt : 0;
  const on = SkFx.driftHold >= D.hold;
  if (on && !SkFx.drift && SkFx.driftCd <= 0) {
    let n = 0;
    for (let i = 0; i < MIS_MAX; i++) {
      const m = missiles[i];
      if (!m.on || m.owner !== 1 || m.fast || m.decoy || m.target !== P) continue;
      m.target = null; m.tx = P.x + rr(-35, 35); m.tz = P.z + rr(-35, 35); m.ty = -4; n++;
    }
    SkFx.driftCd = D.cd;
    if (n) Hud.toast('미끄럼 선회 · 적 미사일 ' + n + '발 따돌림');
  }
  SkFx.drift = on; P.drift = on;
}

function skillFxUpdate(dt) {
  if (SkFx.revHealT > 0) {
    SkFx.revHealT -= dt;
    if (SkFx.revHealT <= 0 && player.alive) { player.hp = Math.min(player.maxHp, player.hp + player.maxHp * CONFIG.skills.fx.revive.heal); Hud.toast('기사회생 · 체력 회복'); }
  }
  if (SkFx.driftCd > 0) SkFx.driftCd -= dt;
  skillCiws(dt);
  if (SkFx.fires.length) skillFireUpdate(dt);
}
