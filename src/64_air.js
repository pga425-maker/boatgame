
/* ==========================================================================
 * 하늘의 적 — 공격 헬기와 자폭 드론 떼
 * 헬기: 낮게 날며 둘레를 돌고 기총 점사, 몇 초마다 무유도 로켓 4발. 기관총·함포(공중 폭발)·유도미사일로 잡는다
 * 자폭 드론: 떼로 날아와 150m 안에서 내리꽂혀 부딪혀 터진다. 기관총·함포로 떨어뜨리거나
 *   플레어를 쏘면 플레어 쪽으로 빠지고, 연막이 시선을 가리면 나를 놓친다
 * 레이더에는 세모로 보인다
 * ========================================================================== */
const airs = [], airPool = { heli: [], drone: [] }, rockets = [];
const ROCKET_MAX = 24, NO_FLARES = [];
let AIR_TPL = null, airGlowMat = null, laserGeo = null, laserMat = null;

function initAir() {
  AIR_TPL = { heli: buildHeliModel(), drone: buildDroneModel() };
  airGlowMat = new THREE.SpriteMaterial({ map: (navLamp(0, 0, 0, 0xffffff), navTex), color: 0xff4a30, depthWrite: false, transparent: true, fog: false, toneMapped: false });
  // 헬기 조준 레이저: 길이 1짜리 가는 막대를 표적까지 늘려 쓴다 (빛나 보이게 더하기 합성)
  laserGeo = new THREE.BoxGeometry(1, 1, 1); laserGeo.translate(0, 0, 0.5);
  laserMat = new THREE.MeshBasicMaterial({ color: 0xff2a14, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
  const rg = new THREE.CylinderGeometry(0.08, 0.08, 1.1, 6); rg.rotateX(Math.PI / 2);
  const rmat = new THREE.MeshStandardMaterial({ color: 0x55595c, roughness: 0.6, metalness: 0.4 });
  for (let i = 0; i < ROCKET_MAX; i++) { const m = new THREE.Mesh(rg, rmat); m.visible = false; scene.add(m); rockets.push({ on: false, m: m, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, dmg: 0, trail: 0 }); }
}

// 회전체(Lathe)를 배 길이 방향(z)으로 눕혀 붙인다. prof: [[반지름, z], ...], sx·sy: 옆·위 방향 비율
function airLathe(g, prof, seg, col, x, y, sx, sy) {
  const geo = new THREE.LatheGeometry(prof.map(function (q) { return new THREE.Vector2(q[0], q[1]); }), seg);
  const m = new THREE.Matrix4().makeRotationX(Math.PI / 2).premultiply(new THREE.Matrix4().makeScale(sx || 1, sy || 1, 1));
  m.premultiply(new THREE.Matrix4().makeTranslation(x || 0, y || 0, 0));
  return g.add(geo, col, m);
}
// 공격 헬기: 둥근 동체와 앞뒤 2인승 유리 조종석, 양쪽 엔진, 꼬리 붐과 꼬리 날개, 짧은 날개의 로켓 포드·미사일 레일,
// 턱 아래 기관포 포탑, 스키드. 회전 날개 위치(rotorY)·꼬리 날개 위치·판정 반지름(R)은 그대로
function buildHeliModel() {
  const g = new GeoBuilder(), r = new GeoBuilder();
  const body = sRGB(0x4d5244), body2 = sRGB(0x3f4438), dark = sRGB(0x1b1e1f), glass = sRGB(0x0d1a22), red = sRGB(0xb8322a), pod = sRGB(0x5a5e55), frameC = sRGB(0x2c302a);
  airLathe(g, [[0.05, -3.4], [0.45, -3.2], [0.72, -2.2], [0.84, -0.6], [0.82, 1.2], [0.7, 2.6], [0.48, 3.7], [0.2, 4.35], [0, 4.5]], 10, body, 0, 0.25, 0.82, 1.0);
  // 앞뒤 2인승 조종석 유리 (앞은 낮고 뒤는 높게)와 유리 틀
  g.loft(chamferRect(0.38, 1.85, 3.0, 0.12), chamferRect(0.27, 2.05, 2.75, 0.1), 0.55, 1.08, glass, true);
  g.loft(chamferRect(0.42, 0.45, 1.9, 0.14), chamferRect(0.3, 0.6, 1.55, 0.1), 0.6, 1.35, glass, true);
  g.rod(-0.3, 1.36, 1.0, 0.3, 1.36, 1.0, 0.03, frameC, 3); g.rod(-0.28, 1.1, 2.3, 0.28, 1.1, 2.3, 0.03, frameC, 3);
  // 엔진 덮개와 양쪽 엔진, 배기구
  g.loft(chamferRect(0.55, -2.0, 0.4, 0.2), chamferRect(0.42, -1.8, 0.1, 0.16), 0.7, 1.45, body2, true);
  for (const s of [1, -1]) {
    airLathe(g, [[0.05, -2.3], [0.26, -2.15], [0.3, -0.9], [0.26, 0.1], [0.05, 0.25]], 8, body2, s * 0.62, 1.05);
    g.cyl(0.2, 0.2, 0.1, 8, s * 0.62, 1.05, -2.35, dark, Math.PI / 2);
  }
  // 꼬리 붐, 수직 꼬리 날개(기울어진), 수평 꼬리 날개, 꼬리 회전 날개 덮개
  g.cyl(0.28, 0.44, 6.0, 8, 0, 0.5, -6.0, body, Math.PI / 2);
  g.loft(chamferRect(0.06, -9.2, -8.0, 0.02), chamferRect(0.05, -9.5, -8.9, 0.02), 0.6, 2.0, body2, true);
  g.box(2.4, 0.08, 0.7, 0, 0.45, -8.0, body2);
  for (const s of [1, -1]) g.box(0.06, 0.4, 0.5, s * 1.2, 0.55, -8.0, body2);
  g.cyl(0.12, 0.12, 0.25, 8, 0.12, 1.3, -8.7, dark, 0, 0, Math.PI / 2);
  // 편 구분색 띠, 문 테두리
  g.box(0.05, 0.25, 0.9, 0.0, 0.2, 1.6, red);
  for (const s of [1, -1]) g.box(0.02, 0.12, 1.4, s * 0.72, 0.15, -0.6, red, 0, 0, s * 0.1);
  for (const s of [1, -1]) {
    g.box(1.6, 0.1, 0.8, s * 1.35, -0.05, 0.1, body2, 0, 0, s * -0.08);                        // 짧은 날개 (살짝 처짐)
    g.cyl(0.22, 0.22, 1.5, 8, s * 1.9, -0.38, 0.2, pod, Math.PI / 2);                         // 로켓 포드
    g.cyl(0.23, 0.23, 0.06, 8, s * 1.9, -0.38, 0.95, dark, Math.PI / 2);
    g.box(0.08, 0.2, 0.4, s * 1.9, -0.18, 0.2, dark);                                          // 포드 걸이
    g.rod(s * 1.25, -0.25, -0.5, s * 1.25, -0.25, 0.9, 0.06, red, 4);                          // 날개 밑 미사일
    g.rod(s * 0.6, -0.75, 1.6, s * 0.6, -1.35, 1.6, 0.05, dark, 4); g.rod(s * 0.6, -0.75, -1.4, s * 0.6, -1.35, -1.4, 0.05, dark, 4);
    g.rod(s * 0.6, -1.4, 2.2, s * 0.6, -1.4, -2.0, 0.06, dark, 4);                             // 스키드
    g.rod(s * 0.6, -1.4, 2.2, s * 0.6, -1.25, 2.45, 0.06, dark, 4);
  }
  // 턱 아래 기관포 포탑
  _bm.makeTranslation(0, -0.55, 3.15); g.add(new THREE.SphereGeometry(0.24, 8, 6), dark, _bm);
  g.cyl(0.05, 0.05, 1.1, 6, 0, -0.62, 3.7, dark, Math.PI / 2);
  g.cyl(0.18, 0.22, 0.55, 8, 0, 1.6, -0.2, dark);                                               // 회전축
  // 주 회전 날개 (따로 돈다): 허브와 끝이 좁아지는 날개 넷
  r.cyl(0.32, 0.32, 0.18, 10, 0, 0, 0, dark);
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2;
    r.box(0.42, 0.05, 4.0, Math.sin(a) * 2.25, 0, Math.cos(a) * 2.25, dark, 0, a, 0);
    r.box(0.32, 0.05, 2.6, Math.sin(a) * 5.4, 0, Math.cos(a) * 5.4, dark, 0, a, 0);
    r.box(0.34, 0.06, 0.12, Math.sin(a) * 6.62, 0, Math.cos(a) * 6.62, red, 0, a, 0);
  }
  const tr = new GeoBuilder();
  for (let k = 0; k < 2; k++) tr.box(0.05, 1.5, 0.18, 0, 0, 0, dark, k * Math.PI / 2, 0, 0);
  return { geo: g.build(), rotor: r.build(), tail: tr.build(), rotorY: 2.0, tailPos: new THREE.Vector3(0.18, 1.3, -8.7), R: 5.5 };
}
// 자폭 드론: 두께 있는 삼각 날개, 원통 몸통과 붉은 탄두, 날개 끝 수직 꼬리, 뒤쪽 엔진과 프로펠러. 판정 반지름(R)은 그대로
function buildDroneModel() {
  const g = new GeoBuilder(), dark = sRGB(0x3a3d40), dark2 = sRGB(0x2a2c2e), red = sRGB(0xa8302a), light = sRGB(0x55595d);
  const T = 0.05, W = [[0, 1.4], [1.35, -1.4], [-1.35, -1.4]], P = [];
  // 윗면·아랫면·옆면 (두께 T)
  P.push(W[0][0], T, W[0][1], W[1][0], T, W[1][1], W[2][0], T, W[2][1]);
  P.push(W[0][0], -T, W[0][1], W[2][0], -T, W[2][1], W[1][0], -T, W[1][1]);
  for (let i = 0; i < 3; i++) { const a = W[i], b = W[(i + 1) % 3]; P.push(a[0], T, a[1], a[0], -T, a[1], b[0], T, b[1], b[0], T, b[1], a[0], -T, a[1], b[0], -T, b[1]); }
  const wing = new THREE.BufferGeometry(); wing.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); wing.computeVertexNormals();
  g.add(wing, dark);
  airLathe(g, [[0.04, -1.55], [0.17, -1.4], [0.2, -0.6], [0.2, 0.9], [0.16, 1.35]], 8, dark2, 0, 0.06);
  airLathe(g, [[0.16, 1.3], [0.12, 1.65], [0, 1.85]], 8, red, 0, 0.06);
  g.box(0.5, 0.03, 0.04, 0, 0.1, 0.6, light);                                                     // 날개 위 띠
  for (const s of [1, -1]) g.loft(offPts(chamferRect(0.02, -1.45, -1.0, 0.01), s * 1.3), offPts(chamferRect(0.02, -1.42, -1.25, 0.01), s * 1.32), 0.02, 0.45, dark2, true);
  g.cyl(0.13, 0.17, 0.3, 8, 0, 0.06, -1.65, dark2, Math.PI / 2);                                  // 뒤 엔진
  g.box(0.05, 0.9, 0.08, 0, 0.06, -1.85, dark2); g.box(0.9, 0.05, 0.08, 0, 0.06, -1.85, dark2);    // 프로펠러
  return { geo: g.build(), R: 2.6 };
}

function airMake(kind) {
  const T = AIR_TPL[kind], root = new THREE.Group();
  const body = new THREE.Mesh(T.geo, boatMat); root.add(body);
  const a = { kind: kind, air: true, root: root, body: body, rotor: null, tail: null, glow: null, alive: false, on: false, hp: 1, maxHp: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
    heading: 0, pitch: 0, roll: 0, isPlayer: false, submerged: false, enraged: false, ai: { state: 1 }, M: { L: kind === 'heli' ? 10 : 3, B: 2, topY: 2 }, S: {}, R: T.R };
  if (T.rotor) {
    a.rotor = new THREE.Mesh(T.rotor, boatMat); a.rotor.position.y = T.rotorY; root.add(a.rotor);
    a.tail = new THREE.Mesh(T.tail, boatMat); a.tail.position.copy(T.tailPos); root.add(a.tail);
  }
  a.glow = new THREE.Sprite(airGlowMat); a.glow.renderOrder = 20; root.add(a.glow);
  if (kind === 'heli') {
    a.laser = new THREE.Mesh(laserGeo, laserMat); a.laser.visible = false; a.laser.renderOrder = 21; a.laser.frustumCulled = false; scene.add(a.laser);
    a.dot = new THREE.Sprite(airGlowMat); a.dot.visible = false; a.dot.renderOrder = 21; scene.add(a.dot);
  }
  root.rotation.order = 'YXZ'; root.visible = false; scene.add(root);
  return a;
}

function airSpawn(kind, x, z, n) {
  const C = CONFIG.air[kind], a = airPool[kind].pop() || airMake(kind), D = DIFF();
  a.alive = true; a.on = true; a.x = x; a.z = z; a.y = rr(C.alt[0], C.alt[1]); a.alt = a.y;
  a.vx = 0; a.vy = 0; a.vz = 0; a.heading = Math.atan2(player.x - x, player.z - z); a.pitch = 0; a.roll = 0; a.spin = 0;
  a.maxHp = C.hp * (1 + 0.1 * (n - 1)) * D.hp * lvMul(); a.hp = a.maxHp; a.dmgMul = waveDmgMul(n) * D.dmg * lvMul(); adminScale(a);
  a.st = 'in'; a.t = rnd() * 10; a.ph = rnd() * TAU; a.fireT = rr(1, 2); a.burst = 0; a.rocketT = rr(C.rocketEvery ? C.rocketEvery[0] : 5, 12); a.rocketN = 0; a.rocketDT = 0;
  a.orbitR = C.orbit ? rr(C.orbit[0], C.orbit[1]) : 0; a.orbitDir = rnd() < 0.5 ? 1 : -1; a.orbitT = rr(8, 14);
  a.lastX = player.x; a.lastZ = player.z; a.lost = false; a.flare = null; a.flareSet = null; a.errX = 0; a.errZ = 0; a.errT = 0; a.beepT = 0; a.downT = 0; a.trail = 0;
  a.root.visible = true; a.body.visible = true; a.home = null;    // home: 띄운 항공모함 (있으면)
  // 헬기 특수 공격: spT초 뒤 spNext(0 레이저 미사일, 1 폭격). lockT 조준 중, bombPh 0 없음·1 경고·2 낙하 중
  a.spT = C.specEvery ? rr(5, C.specEvery[1]) : 0; a.spNext = (rnd() * 3) | 0; a.lockT = 0; a.empPh = 0; a.empW = 0; a.empX = 0; a.empZ = 0; a.bombPh = 0; a.bombW = 0; a.bombI = 0; a.bombX = 0; a.bombZ = 0; a.ringT = 0;
  if (a.laser) { a.laser.visible = false; a.dot.visible = false; }
  airs.push(a);
  return a;
}
// n번째 웨이브의 하늘 적: 헬기(from부터 every마다 1대씩, 최대 max), 드론 떼(from부터 짝수 웨이브)
function airWave(n, cx, cz, boss) {
  const H = CONFIG.air.heli, Dr = CONFIG.air.drone;
  const nh = n >= H.from ? Math.min(H.max, 1 + Math.floor((n - H.from) / H.every)) : 0;
  for (let i = 0; i < nh; i++) { const a = rnd() * TAU, r = rr(60, 140); airSpawn('heli', cx + Math.cos(a) * r, cz + Math.sin(a) * r, n); }
  if (n >= Dr.from && (n % 2 === 0 || boss)) airSwarm(n, cx, cz, Math.min(Dr.size[1], Dr.size[0] + Math.floor((n - Dr.from) / 2)));
}
function airSwarm(n, cx, cz, count) {
  const a0 = rnd() * TAU;
  for (let i = 0; i < count; i++) { const a = a0 + i * 2.4, r = 10 + 7 * Math.sqrt(i); airSpawn('drone', cx + Math.cos(a) * r, cz + Math.sin(a) * r, n); }
}
function airAliveN() { let n = 0; for (let i = 0; i < airs.length; i++) if (airs[i].alive) n++; return n; }
function heliLaserOff(a) { if (a.laser) { a.laser.visible = false; a.dot.visible = false; } a.lockT = 0; }
function airClear() {
  for (let i = 0; i < airs.length; i++) { const a = airs[i]; a.alive = false; a.on = false; a.root.visible = false; heliLaserOff(a); airPool[a.kind].push(a); }
  airs.length = 0;
  for (const r of rockets) { r.on = false; r.m.visible = false; }
}

/* ---------- 피해 ---------- */
function damageAir(a, amount, fromPlayer) {
  if (!a.alive || Number.isNaN(amount)) return false;       // 숫자가 아닌 피해가 들어오면 체력이 NaN이 되어 영영 안 죽으므로 무시한다
  if (fromPlayer) amount *= upgCrit();
  a.hp -= amount;
  if (fromPlayer && HM) Hud.hit(false);
  fxHitSpark(a.x, a.y, a.z);
  if (a.hp <= 0) { airKill(a, fromPlayer); return true; }
  return false;
}
function airKill(a, fromPlayer) {
  a.alive = false; a.st = 'down'; a.downT = 0; heliLaserOff(a); a.bombPh = 0; a.empPh = 0;
  if (a.kind === 'drone') {
    airBoom(a.x, a.y, a.z, 0.5); a.on = false; a.root.visible = false;
  } else {
    fxExplosion(a.x, a.y, a.z, 0.6); Sound.playAt('explosion', a.x, a.z, 0.9, 1.1);
    a.spin = rr(3, 5) * (rnd() < 0.5 ? 1 : -1);
  }
  if (!fromPlayer || !player.alive) return;
  kills++;
  if (HM) Hud.hit(true);
  Sound.play('kill', 0.45, a.kind === 'drone' ? 1.3 : 1, 0);
  if (a.kind === 'heli') {
    player.hp = Math.min(player.maxHp, player.hp + 10);
    skillGain(false); xpGain(15); paintGain(CONFIG.paint.heli);
    Game.flares += CONFIG.flare.perKill;
    if (rnd() < CONFIG.missile.dropP) Game.missiles = Math.min(CONFIG.missile.maxAmmo, Game.missiles + 1);
    Hud.reward(); achStat('heliKill', 1);
  } else { Skill.pts += 2; xpGain(3); achStat('droneKill', 1); }
}
function airBoom(x, y, z, s) {
  fireSys.spawn(x, y, z, 0, 0, 0, 0.12, 3 * s, 9 * s, 11, 8, 4, 1, 0, 0, 0, 0, 0.6, -100);
  for (let i = 0; i < 12; i++) { const a = rnd() * TAU, e = rr(-0.5, 0.9), sp = rr(10, 26); fireSys.spawn(x, y, z, Math.cos(a) * sp, e * sp, Math.sin(a) * sp, rr(0.3, 0.6), 0.4, 0.1, 10, 6, 2, 1, 14, 0.8, 0, 0.05, 0.3, -100); }
  for (let i = 0; i < 4; i++) { const g = rr(0.1, 0.2); smokeSys.spawn(x, y, z, rr(-2, 2), rr(0, 2), rr(-2, 2), rr(1.5, 2.5), 1.5, 5 * s + 2, g, g, g, 0.7, -0.3, 1.4, rr(-1, 1), 0, 0.9, -100); }
  Sound.playAt('explosion', x, z, 0.7, rr(1.3, 1.5));
}
// 내 기관총 탄 (선분)이 하늘 적에 맞는지
function airBullet(ox, oy, oz, nx, ny, nz, dmg) {
  for (let i = 0; i < airs.length; i++) {
    const a = airs[i]; if (!a.alive) continue;
    const R = a.R * (a.kind === 'drone' ? 1.25 : 1);
    const mx = (ox + nx) * 0.5 - a.x, my = (oy + ny) * 0.5 - a.y, mz = (oz + nz) * 0.5 - a.z;
    if (mx * mx + my * my + mz * mz > (R + 8) * (R + 8)) continue;
    if (segPointD2(ox, oy, oz, nx, ny, nz, a.x, a.y, a.z) < R * R) { DSRC = 'mg'; damageAir(a, dmg, true); DSRC = 'item'; return true; }
  }
  return false;
}
// 내 포탄: 하늘 적 가까이 지나가면 공중에서 터진다 (드론 떼에 좋다)
function airShell(s, ox, oy, oz, t) {
  for (let i = 0; i < airs.length; i++) {
    const a = airs[i]; if (!a.alive) continue;
    if (segPointD2(ox, oy, oz, s.x, s.y, s.z, a.x, a.y, a.z) < (a.R + 6) * (a.R + 6)) {
      s.on = false; s.mesh.visible = false;
      fxExplosion(s.x, s.y, s.z, 0.7 * s.scale); Sound.playAt('explosion', s.x, s.z, 0.8, 1.2); addTraumaAt(s.x, s.z, 0.3);
      HM = true; airSplash(s.x, s.y, s.z, s.radius * 1.3, s.dmg, true); HM = false;
      return true;
    }
  }
  return false;
}
function airSplash(x, y, z, r, dmg, fromPlayer) {
  for (let i = 0; i < airs.length; i++) {
    const a = airs[i]; if (!a.alive) continue;
    const d = Math.sqrt((a.x - x) * (a.x - x) + (a.y - y) * (a.y - y) + (a.z - z) * (a.z - z));
    if (d < r + a.R) damageAir(a, dmg * (1 - Math.max(0, d - a.R) / r * 0.6), fromPlayer);
  }
}
// 플레어: 드론 하나하나 decoyP 확률로 자탄 쪽으로 빠진다
function airFlare(made) {
  const P = player, F = CONFIG.flare, Dr = CONFIG.air.drone;
  for (let i = 0; i < airs.length; i++) {
    const a = airs[i];
    if (!a.alive || a.kind !== 'drone' || a.flare || Math.hypot(a.x - P.x, a.z - P.z) > F.range) continue;
    if (rnd() >= Dr.decoyP) continue;
    a.flare = made[(rnd() * made.length) | 0]; a.flareSet = made; a.st = 'decoy';
    achStat('droneDecoy', 1);
  }
}

/* ---------- 움직임 ---------- */
function airUpdate(dt, t) {
  const cam = camera.position;
  for (let i = airs.length - 1; i >= 0; i--) {
    const a = airs[i];
    if (!a.on) { airs.splice(i, 1); airPool[a.kind].push(a); continue; }
    a.t += dt;
    if (!a.alive) { airFall(a, dt, t); continue; }
    if (a.kind === 'heli') heliAI(a, dt, t); else droneAI(a, dt, t);
    a.x += a.vx * dt; a.y += a.vy * dt; a.z += a.vz * dt;
    a.root.position.set(a.x, a.y, a.z);
    a.root.rotation.set(a.pitch, a.heading, a.roll);
    if (a.rotor) { a.rotor.rotation.y += dt * 28; a.tail.rotation.x += dt * 40; }
    // 멀리서도 보이는 작은 빨간 불빛 (드론은 더 또렷하게)
    const cd = Math.hypot(a.x - cam.x, a.y - cam.y, a.z - cam.z), gs = Math.max(a.kind === 'drone' ? 1.2 : 1.6, cd * (a.kind === 'drone' ? 0.012 : 0.009)) * (0.8 + 0.2 * Math.sin(a.t * 9));
    a.glow.scale.set(gs, gs, 1); a.glow.position.set(0, a.kind === 'drone' ? 0.2 : -0.6, a.kind === 'drone' ? -1.4 : 0);
  }
  rocketsUpdate(dt, t);
}

function heliAI(a, dt, t) {
  const C = CONFIG.air.heli, P = player, dx = P.x - a.x, dz = P.z - a.z, d = Math.sqrt(dx * dx + dz * dz) || 1;
  const see = P.alive && canSeePlayer(a.x, a.y, a.z);
  if (see) { a.lastX = P.x; a.lastZ = P.z; }
  const tx = see ? P.x : a.lastX, tz = see ? P.z : a.lastZ, ex = tx - a.x, ez = tz - a.z, ed = Math.hypot(ex, ez) || 1;
  // 다가오다가 둘레를 돈다 (가끔 방향을 바꾸고 반지름을 바꾼다)
  let wx, wz, sp;
  if (ed > a.orbitR * 1.4) { wx = ex / ed; wz = ez / ed; sp = C.speed; }
  else {
    const rx = -ex / ed, rz = -ez / ed, ox = -rz * a.orbitDir, oz = rx * a.orbitDir, e = clamp((ed - a.orbitR) / (a.orbitR * 0.5), -1, 1);
    wx = ox - rx * e; wz = oz - rz * e; const wl = Math.hypot(wx, wz) || 1; wx /= wl; wz /= wl; sp = C.speed * 0.62;
  }
  a.orbitT -= dt;
  if (a.orbitT <= 0) { a.orbitT = rr(8, 14); if (rnd() < 0.5) a.orbitDir = -a.orbitDir; a.orbitR = rr(C.orbit[0], C.orbit[1]); }
  // 섬을 넘을 때는 높이 뜬다
  let ground = 0;
  for (let k = 0; k < ISLES.length; k++) { const h = isleH(ISLES[k], a.x + a.vx * 2, a.z + a.vz * 2); if (h > ground) ground = h; }
  const alt = Math.max(a.alt + Math.sin(a.t * 0.7 + a.ph) * 3, ground + 18);
  const k = 1 - Math.exp(-1.6 * dt);
  a.vx += (wx * sp - a.vx) * k; a.vz += (wz * sp - a.vz) * k; a.vy = (alt - a.y) * 1.2;
  // 쏠 때는 기수를 나에게, 아니면 가는 쪽으로. 가속하면 기수를 숙이고 돌면 옆으로 기운다
  const fwd = Math.atan2(a.vx, a.vz), aimH = Math.atan2(dx, dz), want = (see && d < C.mgRange * 1.1) ? aimH : fwd;
  const dh = wrapAngle(want - a.heading); a.heading += clamp(dh, -2 * dt, 2 * dt);
  const vf = a.vx * Math.sin(a.heading) + a.vz * Math.cos(a.heading), vs = a.vx * Math.cos(a.heading) - a.vz * Math.sin(a.heading);
  a.pitch = damp(a.pitch, clamp(vf / C.speed * 0.28, -0.2, 0.3), 3, dt); a.roll = damp(a.roll, clamp(-vs / C.speed * 0.35, -0.35, 0.35), 3, dt);
  heliDodge(a, C);
  heliSpecial(a, C, d, see && P.alive && Upg.ghostT <= 0, dt);
  if (!see || !P.alive || Upg.ghostT > 0) { a.burst = 0; return; }
  // 기총: 짧게 끊어 쏜다
  const sh = Math.sin(a.heading), ch = Math.cos(a.heading), gx = a.x + sh * 3.7, gy = a.y - 0.9, gz = a.z + ch * 3.7, AK = CONFIG.ai.accK;
  a.errT -= dt;
  if (a.errT <= 0) { a.errT = rr(0.5, 1.2); const er = (d * DIFF().ae + DIFF().mn) * AK * 1.25 * Math.sqrt(rnd()) * (Special.kind === 'storm' ? CONFIG.special.stormSpread : 1), q = rnd() * TAU; a.errX = Math.cos(q) * er; a.errZ = Math.sin(q) * er; }
  if (d < C.mgRange && Math.abs(wrapAngle(aimH - a.heading)) < 0.35) {
    if (a.burst > 0) {
      a.fireT -= dt;
      if (a.fireT <= 0) {
        a.fireT += 1 / C.mgRate; a.burst--;
        const MA = CONFIG.ai.mgAimMul, tof = d / C.mgSpeed, ax = P.x + P.vx * tof + a.errX * MA, az = P.z + P.vz * tof + a.errZ * MA;
        let vx = ax - gx, vy = P.y + 1.2 - gy, vz = az - gz; const vl = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1, spd = DIFF().sp * AK * 1.4 * CONFIG.ai.mgSpreadMul;
        vx = vx / vl + rr(-spd, spd); vy = vy / vl + rr(-spd, spd); vz = vz / vl + rr(-spd, spd); const v2 = Math.sqrt(vx * vx + vy * vy + vz * vz);
        bulletSpawn(gx, gy, gz, vx / v2 * C.mgSpeed, vy / v2 * C.mgSpeed, vz / v2 * C.mgSpeed, (C.mgRange + 150) / C.mgSpeed, C.mgDamage * a.dmgMul, 1, null);
        fxMuzzleMG(gx, gy, gz, vx / v2, vy / v2, vz / v2);
        Sound.playAt('mgEnemy', a.x, a.z, 0.55, rr(1.05, 1.2));
      }
    } else { a.fireT -= dt; if (a.fireT <= 0) { a.burst = rr(C.burst[0], C.burst[1] + 1) | 0; a.fireT = rr(C.burstPause[0], C.burstPause[1]); } }
  }
  // 로켓 일제 사격
  a.rocketT -= dt;
  if (a.rocketT <= 0 && d < 650 && d > 120) { a.rocketT = rr(C.rocketEvery[0], C.rocketEvery[1]); a.rocketN = C.rockets; a.rocketDT = 0; }
  if (a.rocketN > 0) {
    a.rocketDT -= dt;
    if (a.rocketDT <= 0) {
      a.rocketDT = 0.13; a.rocketN--;
      const side = a.rocketN % 2 ? 1 : -1, px = a.x + ch * side * 1.9 + sh * 1, py = a.y - 0.4, pz = a.z - sh * side * 1.9 + ch * 1;
      const tg = d / C.rocketSpeed, tx2 = P.x + P.vx * tg + a.errX * 1.5 + rr(-14, 14), tz2 = P.z + P.vz * tg + a.errZ * 1.5 + rr(-14, 14);
      rocketFire(px, py, pz, tx2, P.y + 0.5 + 1.5 * tg * tg, tz2, C.rocketSpeed, C.rocketDmg * a.dmgMul);   // 날아가며 처지는 만큼(중력 3) 위를 겨눈다
    }
  }
}

function droneAI(a, dt, t) {
  const C = CONFIG.air.drone, P = player;
  if (a.st === 'decoy') {
    // 플레어를 쫓는다. 닿거나 플레어가 다 타면 그 자리에서 터진다
    let f = a.flare;
    if (f && !f.on) { f = null; const S = a.flareSet || NO_FLARES; let bd = 1e9; for (let qi = 0; qi < S.length; qi++) { const q = S[qi]; if (!q.on) continue; const dd = (q.x - a.x) * (q.x - a.x) + (q.z - a.z) * (q.z - a.z); if (dd < bd) { bd = dd; f = q; } } a.flare = f; }
    const gx = f ? f.x : a.x + a.vx, gy = f ? f.y : -5, gz = f ? f.z : a.z + a.vz;
    droneSteer(a, gx, gy, gz, C.diveSpeed * 1.1, 4, dt);
    if ((f && Math.hypot(gx - a.x, gy - a.y, gz - a.z) < 5) || a.y < waveHeight(a.x, a.z, t) + 0.5) { a.alive = false; a.on = false; a.root.visible = false; fxAirBurst(a.x, Math.max(a.y, 1), a.z); }
    return;
  }
  const see = P.alive && canSeePlayer(a.x, a.y, a.z) && !(Upg.ghostT > 0);
  if (see) { a.lastX = P.x; a.lastZ = P.z; a.lost = false; }
  else if (!a.lost) { a.lost = true; a.lastX += rr(-25, 25); a.lastZ += rr(-25, 25); }
  const tx = a.lastX, tz = a.lastZ, d = Math.hypot(tx - a.x, tz - a.z);
  if (a.st !== 'dive' && d < C.diveR) { a.st = 'dive'; if (see) { Sound.play('tick', 0.6, 2.2, 0); } }
  if (a.st === 'dive') {
    const tgo = Math.hypot(P.x - a.x, P.y - a.y, P.z - a.z) / C.diveSpeed;
    const gx = see ? P.x + P.vx * tgo * 0.8 : tx, gz = see ? P.z + P.vz * tgo * 0.8 : tz, gy = see ? P.y + 1.4 : -3;
    droneSteer(a, gx, gy, gz, C.diveSpeed, see ? 2.6 : 1.5, dt);
    a.beepT -= dt;
    if (see && a.beepT <= 0) { const pd = Math.hypot(P.x - a.x, P.z - a.z); a.beepT = 0.06 + pd / 150 * 0.25; Sound.play('tick', 0.5, 2.8, 0); }
    // 닿으면 터진다
    if (P.alive && Math.hypot(P.x - a.x, P.y + 1.4 - a.y, P.z - a.z) < 4.5) { droneBlow(a, true); return; }
    if (a.y < waveHeight(a.x, a.z, t) + 0.3) { droneBlow(a, false); return; }
    if (ISLES.length) for (let k = 0; k < ISLES.length; k++) if (a.y < isleH(ISLES[k], a.x, a.z)) { droneBlow(a, false); return; }
  } else {
    // 떼 지어 날아온다: 좌우로 흔들리고 서로 간격을 둔다
    const dx = tx - a.x, dz = tz - a.z, dl = Math.hypot(dx, dz) || 1, wob = Math.sin(a.t * 1.6 + a.ph) * 0.45;
    let wx = dx / dl - dz / dl * wob, wz = dz / dl + dx / dl * wob;
    for (let i = 0; i < airs.length; i++) {
      const o = airs[i]; if (o === a || !o.alive || o.kind !== 'drone') continue;
      const ox = a.x - o.x, oz = a.z - o.z, od2 = ox * ox + oz * oz;
      if (od2 < 100 && od2 > 1e-3) { const od = Math.sqrt(od2); wx += ox / od * (1 - od / 10) * 1.5; wz += oz / od * (1 - od / 10) * 1.5; }
    }
    const wl = Math.hypot(wx, wz) || 1;
    let ground = 0;
    for (let k = 0; k < ISLES.length; k++) { const h = isleH(ISLES[k], a.x + a.vx * 1.5, a.z + a.vz * 1.5); if (h > ground) ground = h; }
    droneSteer(a, a.x + wx / wl * 60, Math.max(a.alt, ground + 12), a.z + wz / wl * 60, C.speed, 1.8, dt);
  }
}
function droneSteer(a, gx, gy, gz, sp, turn, dt) {
  let dx = gx - a.x, dy = gy - a.y, dz = gz - a.z; const dl = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1; dx /= dl; dy /= dl; dz /= dl;
  const cs = Math.sqrt(a.vx * a.vx + a.vy * a.vy + a.vz * a.vz) || 1;
  let ux = a.vx / cs, uy = a.vy / cs, uz = a.vz / cs;
  if (cs < 1) { ux = Math.sin(a.heading); uy = 0; uz = Math.cos(a.heading); }
  const k = Math.min(1, turn * dt);
  ux += (dx - ux) * k; uy += (dy - uy) * k; uz += (dz - uz) * k;
  const ul = Math.sqrt(ux * ux + uy * uy + uz * uz) || 1, s2 = cs + (sp - cs) * Math.min(1, dt * 1.5);
  a.vx = ux / ul * s2; a.vy = uy / ul * s2; a.vz = uz / ul * s2;
  const h = Math.atan2(a.vx, a.vz), dh = wrapAngle(h - a.heading);
  a.heading = h; a.roll = damp(a.roll, clamp(-dh / Math.max(dt, 1e-3) * 0.08, -0.7, 0.7), 4, dt);
  a.pitch = -Math.asin(clamp(a.vy / (s2 || 1), -1, 1));
}
function droneBlow(a, direct) {
  const C = CONFIG.air.drone, P = player;
  a.alive = false; a.on = false; a.root.visible = false;
  airBoom(a.x, Math.max(a.y, 0.5), a.z, 0.8);
  if (a.y < 3) fxWaterColumn(a.x, a.z, 0.4, simTime);
  if (!P.alive) return;
  const d = Math.max(0, Math.hypot(P.x - a.x, P.z - a.z) - P.M.L * 0.3);
  DSRC = 'drone';
  if (direct) damageBoat(P, C.dmg * a.dmgMul, a.x, a.z, false);
  else if (d < C.r) damageBoat(P, C.dmg * a.dmgMul * (1 - d / C.r) * 0.7, a.x, a.z, false);
  DSRC = 'item';
  addTraumaAt(a.x, a.z, 0.5);
}
// 격추된 헬기: 빙글빙글 돌며 연기를 끌고 떨어져 바다에 처박힌다
function airFall(a, dt, t) {
  a.downT += dt;
  a.vy -= 14 * dt; a.vx *= 1 - 0.3 * dt; a.vz *= 1 - 0.3 * dt;
  a.x += a.vx * dt; a.y += a.vy * dt; a.z += a.vz * dt;
  a.heading += a.spin * dt; a.roll = damp(a.roll, 0.6, 1.5, dt); a.pitch = damp(a.pitch, 0.4, 1.5, dt);
  if (a.rotor) a.rotor.rotation.y += dt * 14;
  a.root.position.set(a.x, a.y, a.z); a.root.rotation.set(a.pitch, a.heading, a.roll);
  a.trail += dt;
  while (a.trail > 0.04) {
    a.trail -= 0.04;
    const g = rr(0.06, 0.14);
    smokeSys.spawn(a.x + rr(-1, 1), a.y + 1, a.z + rr(-1, 1), rr(-1, 1), rr(1, 3), rr(-1, 1), rr(2, 3.5), 1.8, 6, g, g, g, 0.75, -0.6, 1.2, rr(-1, 1), 0, 0.9, -100);
    fireSys.spawn(a.x, a.y + 0.6, a.z, rr(-1, 1), rr(1, 3), rr(-1, 1), rr(0.2, 0.4), 1.4, 2.4, 10, 5, 1.5, 1, 0, 0, 0, 0, 0.5, -100);
  }
  const h = waveHeight(a.x, a.z, t);
  if (a.y < h + 0.5) {
    fxExplosion(a.x, h, a.z, 0.8); fxWaterColumn(a.x, a.z, 0.8, t); Sound.playAt('splashBig', a.x, a.z, 1.0, 0.85);
    a.on = false; a.root.visible = false;
  }
}

/* ---------- 헬기 전용 공격: EMP, 폭격, 유도 미사일 (순서대로 돌아가며) ---------- */
let heliToastT = -99;
function heliSpecial(a, C, d, see, dt) {
  const P = player;
  // 폭격: 붉은 원으로 알린 뒤 폭탄이 원 전체에 떨어진다. 떨어지는 때 원 안에 있으면 무조건 피해 (나를 놓쳐도 찍어 둔 자리에 떨어진다)
  if (a.bombPh > 0) {
    const R = C.bombR;
    a.ringT -= dt;
    if (a.ringT <= 0) {
      a.ringT = 0.4; ringOn(a.bombX, a.bombZ, R * 0.92, R, 0.4, 0.85, 0.35, ZONE_RED);
      ringOn(a.bombX, a.bombZ, R * C.bombHalo * 0.97, R * C.bombHalo, 0.4, 0.5, 0.38, ZONE_HALO);     // 바깥 둘레: 여기까지는 약한 피해
    }
    a.bombW -= dt;
    if (a.bombPh === 1 && a.bombW <= 0) {
      const T = C.bombFlight, g = 22, n = C.bombN;
      for (let k = 0; k < n; k++) {
        const q = k * 2.4 + a.bombX, r = n > 1 ? Math.sqrt((k + 0.5) / n) * (R - 6) : 0, tx = a.bombX + Math.cos(q) * r, tz = a.bombZ + Math.sin(q) * r;    // 1발이면 한가운데, 여러 발이면 원 전체에 고르게
        const T2 = n > 1 ? T * rr(0.92, 1.08) : T, ox = a.x + (n > 1 ? rr(-1.5, 1.5) : 0), oy = a.y - 1.2, oz = a.z + (n > 1 ? rr(-1.5, 1.5) : 0);    // 1발이면 피해가 들어가는 순간에 맞춰 떨어진다
        const bs = shellSpawn(ox, oy, oz, (tx - ox) / T2, (0.4 - oy + 0.5 * g * T2 * T2) / T2, (tz - oz) / T2, g, 1, 0, 0, 1, C.bombScale || 2.0);     // 폭탄 자체는 피해 0 (연출)
        if (bs) { bs.bomb = true; bs.mesh.geometry = bombGeo; bs.mesh.material = bombMat; }
      }
      fireSys.spawn(a.x, a.y - 1.2, a.z, 0, 0, 0, 0.1, 2, 4, 11, 7, 3, 1, 0, 0, 0, 0, 0.5, -100);
      Sound.playAt('missile', a.x, a.z, 0.6, 1.1);
      a.bombPh = 2; a.bombI = T; a.bombW = T * 1.1 + 0.3;
    } else if (a.bombPh === 2) {
      if (a.bombI > 0) { a.bombI -= dt; if (a.bombI <= 0) { zoneHit(a.bombX, a.bombZ, R, C.bombZone * a.dmgMul, 'bomb', C.bombHalo, C.bombHaloMul); addTraumaAt(a.bombX, a.bombZ, 0.4); } }
      if (a.bombW <= 0) a.bombPh = 0;
    }
    return;
  }
  // EMP: 붉은 원이 떠 있다가 터진다. 터지는 때 원 안에 있으면 엔진 정지
  if (a.empPh > 0) {
    const R = C.empR;
    a.ringT -= dt;
    if (a.ringT <= 0) { a.ringT = 0.4; ringOn(a.empX, a.empZ, R * 0.92, R, 0.4, 0.85, 0.35, ZONE_RED); }
    a.empW -= dt;
    if (a.empW <= 0) { a.empPh = 0; empBurst(a.empX, a.empZ, R, C.empStun); }
    return;
  }
  // 레이저 조준: 보이는 동안 lock초를 채우면 EMP 원을 띄운다. 가리면 끊긴다
  if (a.lockT > 0) {
    if (!see || d > C.lockRange[1] * 1.2) { heliLaserOff(a); a.spT = rr(3, 5); return; }
    a.lockT -= dt;
    const sh = Math.sin(a.heading), ch = Math.cos(a.heading), ox = a.x + sh * 3.9, oy = a.y - 1.1, oz = a.z + ch * 3.9;
    const tx = P.x, ty = P.y + 1.6, tz = P.z, lx = tx - ox, ly = ty - oy, lz = tz - oz, ll = Math.sqrt(lx * lx + ly * ly + lz * lz) || 1;
    const cd = Math.hypot(tx - camera.position.x, ty - camera.position.y, tz - camera.position.z), w = Math.max(0.22, cd * 0.0036) * (0.8 + 0.2 * Math.sin(a.t * 40));
    a.laser.position.set(ox, oy, oz); a.laser.lookAt(tx, ty, tz); a.laser.scale.set(w, w, ll); a.laser.visible = true;
    const ds = Math.max(3.5, cd * 0.07) * (0.7 + 0.3 * Math.sin(a.t * 25)); a.dot.position.set(tx, ty, tz); a.dot.scale.set(ds, ds, 1); a.dot.visible = true;
    a.beepT -= dt;
    if (a.beepT <= 0) { a.beepT = 0.08 + a.lockT / C.lock * 0.3; Sound.play('tick', 0.6, 2.2, 0); }
    if (a.lockT <= 0) {
      heliLaserOff(a);
      const T = C.empWarn;
      a.empPh = 1; a.empW = T; a.ringT = 0; a.empX = P.x + P.vx * T * C.empLead; a.empZ = P.z + P.vz * T * C.empLead;
      a.spT = rr(C.specEvery[0], C.specEvery[1]);
      Sound.playAt('horn', a.x, a.z, 0.35, 1.3);
    }
    return;
  }
  if (!C.specEvery) return;
  a.spT -= dt;
  if (a.spT > 0 || !see) return;
  if (a.spNext === 0 && d > C.lockRange[0] && d < C.lockRange[1]) {
    a.spNext = 1; a.lockT = C.lock; a.beepT = 0;
    if (simTime - heliToastT > 10) { heliToastT = simTime; Hud.toast('적 헬기 EMP 조준 · 섬이나 연막 뒤로 숨거나 붉은 원에서 벗어나세요'); }
  } else if (a.spNext === 1 && d > C.bombRange[0] && d < C.bombRange[1]) {
    const T = C.bombWarn + C.bombFlight;
    a.spNext = 2; a.bombPh = 1; a.bombW = C.bombWarn; a.ringT = 0;
    a.bombX = P.x + P.vx * T * C.bombLead; a.bombZ = P.z + P.vz * T * C.bombLead;
    if (simTime - heliToastT > 10) { heliToastT = simTime; Hud.toast('적 헬기 폭격 · 붉은 원에서 벗어나세요'); }
    Sound.playAt('horn', a.x, a.z, 0.35, 0.9);
    a.spT = rr(C.specEvery[0], C.specEvery[1]);
  } else if (a.spNext === 2 && d > C.hfRange[0] && d < C.hfRange[1]) {
    // 유도 미사일: 조준 없이 바로 1발
    const sh = Math.sin(a.heading), ch = Math.cos(a.heading), side = rnd() < 0.5 ? 1 : -1, px = a.x + ch * side * 2.2, pz = a.z - sh * side * 2.2;
    const lx = P.x - px, ly = P.y + 1.2 - (a.y - 0.6), lz = P.z - pz, ll = Math.sqrt(lx * lx + ly * ly + lz * lz) || 1;
    const m = spawnMissile(1, px, a.y - 0.6, pz, a.vx + lx / ll * 30, ly / ll * 30 - 4, a.vz + lz / ll * 30, P, true,
      C.hfDmg * a.dmgMul, C.hfDmg * 0.6 * a.dmgMul, C.hfRadius, 0.9, C.hfTurn, C.hfSpeed, 3.2, a.x, a.z);
    if (m) m.age = 0.32;                                          // 솟구치지 않고 바로 유도
    a.spNext = 0;
    if (simTime - heliToastT > 10) { heliToastT = simTime; Hud.toast('적 헬기 미사일 · 플레어로 떼어내세요'); }
    Sound.playAt('missile', a.x, a.z, 0.8, 1.2);
    a.spT = rr(C.specEvery[0], C.specEvery[1]);
  } else a.spT = 0.5;                                              // 거리가 안 맞으면 잠시 뒤 다시 본다
}
// 회피: 나를 쫓는 내 미사일이 가까이 오면 한 번 dodgeP 확률로 옆으로 빠지며 섬광탄을 뿌린다 (미사일은 빗나간다)
function heliDodge(a, C) {
  for (let i = 0; i < MIS_MAX; i++) {
    const m = missiles[i];
    if (!m.on || m.owner !== 0 || m.lost || m.target !== a || m.dodged) continue;
    const dx = a.x - m.x, dy = a.y - m.y, dz = a.z - m.z;
    if (dx * dx + dy * dy + dz * dz > C.dodgeR * C.dodgeR) continue;
    m.dodged = true;
    if (rnd() >= C.dodgeP) continue;
    const sp = m.speed || 1, ux = m.vx / sp, uz = m.vz / sp, hl = Math.hypot(ux, uz) || 1, s = rnd() < 0.5 ? 1 : -1;
    const px = -uz / hl * s, pz = ux / hl * s;
    a.vx += px * 34; a.vz += pz * 34;
    m.lost = true; m.target = null; m.tx = a.x + ux * 90 - px * 25; m.ty = a.y - 25; m.tz = a.z + uz * 90 - pz * 25;
    for (let k = 0; k < 10; k++) fireSys.spawn(a.x, a.y - 0.5, a.z, -px * rr(6, 16) + rr(-5, 5), rr(-8, 3), -pz * rr(6, 16) + rr(-5, 5), rr(1.2, 1.9), 2.6, 1.0, 16, 12, 7, 1, 6, 0.6, 0, 0.05, 0.5, -100);
    for (let k = 0; k < 8; k++) { const g = rr(0.42, 0.58); smokeSys.spawn(a.x - px * k * 1.5, a.y - 0.5 - k * 0.6, a.z - pz * k * 1.5, rr(-1, 1), rr(-1, 1), rr(-1, 1), rr(1.5, 2.5), 1.2, 3.5, g, g, g, 0.5, -0.3, 1.3, rr(-1, 1), 0, 0.9, -100); }
    Sound.playAt('flare', a.x, a.z, 0.5, 1.2);
  }
}

/* ---------- 헬기 로켓 ---------- */
function rocketFire(x, y, z, tx, ty, tz, sp, dmg) {
  let r = null; for (let i = 0; i < ROCKET_MAX; i++) if (!rockets[i].on) { r = rockets[i]; break; }
  if (!r) return;
  const dx = tx - x, dy = ty - y, dz = tz - z, dl = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
  r.on = true; r.x = x; r.y = y; r.z = z; r.vx = dx / dl * sp; r.vy = dy / dl * sp; r.vz = dz / dl * sp; r.t = 0; r.dmg = dmg; r.trail = 0; r.m.visible = true;
  fireSys.spawn(x, y, z, 0, 0, 0, 0.08, 1, 3, 11, 7, 3, 1, 0, 0, 0, 0, 0.5, -100);
  Sound.playAt('missile', x, z, 0.45, 1.5);
}
function rocketsUpdate(dt, t) {
  const C = CONFIG.air.heli, P = player;
  for (let i = 0; i < ROCKET_MAX; i++) {
    const r = rockets[i]; if (!r.on) continue;
    const ox = r.x, oy = r.y, oz = r.z;
    r.t += dt; r.vy -= 3 * dt;
    r.x += r.vx * dt; r.y += r.vy * dt; r.z += r.vz * dt;
    r.m.position.set(r.x, r.y, r.z); r.m.lookAt(r.x + r.vx, r.y + r.vy, r.z + r.vz);
    r.trail += dt;
    while (r.trail > 0.025) { r.trail -= 0.025; const g = rr(0.75, 0.88); smokeSys.spawn(r.x, r.y, r.z, rr(-0.4, 0.4), rr(0, 0.6), rr(-0.4, 0.4), rr(0.8, 1.4), 0.4, 2, g, g, g, 0.5, -0.2, 1.3, 0, 0, 0.9, -100); }
    fireSys.spawn(r.x - r.vx * 0.006, r.y - r.vy * 0.006, r.z - r.vz * 0.006, 0, 0, 0, 0.05, 0.6, 0.9, 10, 6, 2, 1, 0, 0, 0, 0, 0.4, -100);
    let hitP = false, boom = false;
    if (P.alive && segBoat(P, ox, oy, oz, r.x, r.y, r.z, 6, 0.3) >= 0) { hitP = true; boom = true; }
    else if (isleSeg(ox, oy, oz, r.x, r.y, r.z)) { isleBulletFx(true); r.on = false; r.m.visible = false; continue; }
    else if (r.y < waveHeight(r.x, r.z, t) || r.t > 6) boom = true;
    if (!boom) continue;
    r.on = false; r.m.visible = false;
    const h = waveHeight(r.x, r.z, t);
    fxExplosion(r.x, Math.max(r.y, h), r.z, 0.45); if (!hitP) fxWaterColumn(r.x, r.z, 0.45, t);
    Sound.playAt('explosion', r.x, r.z, 0.7, rr(1.2, 1.4));
    if (!P.alive) continue;
    DSRC = 'rocket';
    if (hitP) damageBoat(P, r.dmg, r.x, r.z, false);
    else { const d = Math.max(0, Math.hypot(P.x - r.x, P.z - r.z) - P.M.L * 0.3); if (d < C.rocketR) damageBoat(P, r.dmg * 0.6 * (1 - d / C.rocketR), r.x, r.z, false); }
    DSRC = 'item';
  }
}
