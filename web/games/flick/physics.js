/**
 * FLICK HEART - 机の上の消しゴムの物理
 *
 * 机を真上から見た 2D の剛体。単位は px(= 机の上のドット)、秒。
 * 車は長方形を「軸に並べた 3つの円」で近似する(角に当たると回る)。
 * 消しゴムはタイヤで転がらず机の上を滑るので、摩擦は向きに関係なく速度を一定の割合で減らす。
 * 車の中心が机の外に出たら落下(falling)。落下中の車はもう他とぶつからない。
 *
 * 状態はただのオブジェクトなので、CPU は cloneWorld() して先の結果を読める(simulateShot)。
 *
 * 鉛筆やペン(world.props)は軽いので動く。形はカプセル(線分 + 半径)。
 *   - 軸に沿っては滑る(すべり摩擦)。軸と直角には転がる(ころがり摩擦: ずっと小さい)
 *   - 六角の鉛筆は面で止まる: 遅くなると急に止まり、転がった角度は近い面へそろう
 *   - 机から中心が出たら車と同じように落ちる
 * 筆箱やマグカップなど重い物は world.obstacles(動かない)のまま。
 *
 * ペンの当たり(flick): ペン先から車の長方形へ線を伸ばし、当たった点と面の向きを求める。
 *   ペン先のグリップ(grip)が強いと押した向きにそのまま押す。弱いと面の上で滑り、面に垂直な向きへ押し出す。
 *   当たった点が中心からずれていれば車は回る。
 * ひっくり返り: 横腹に強い衝撃を受けると、車は長い軸のまわりに転がって裏返る(flip)。
 *   背の高い車ほど返りやすい。裏返った車は屋根で滑るので止まりやすい。裏返った車も横から強く当たれば起き上がる。
 */

export const G_FRIC = 520;      // 摩擦 1.0 のときの減速(px/s^2)
export const W_FRIC = 7.5;      // 回転の減速(rad/s^2)
export const PEN_MAX = 780;     // ペンの最大の力(質量 1 の車に与える速度 px/s)
export const PEN_MIN = 90;
const E_CAR = 0.38;             // 車どうしの反発
const MU_CAR = 0.28;            // 車どうしの摩擦(当たり方で回る)
const E_WALL = 0.3;             // 障害物との反発
const STEP = 1 / 120;
const FLIP_J = 205;             // 返る衝撃(質量あたり)の目安。実際は × 幅/高さ
const FLIP_T = 0.5;             // 転がっている時間(秒)
const FLIP_FRIC = 1.4;          // 裏返った車の摩擦の倍率(屋根でこする)
const PEN_TORQUE = 0.45;        // ペンで回す力の効き(押している間の机の摩擦で回転は少し弱まる)

export function makeCar({ id, model, x, y, a, m = 1, fric = 1, L, W, H = 13 }) {
    const r = W * 0.48;
    const off = Math.max(0, L / 2 - r);
    return {
        id, model, x, y, a, vx: 0, vy: 0, w: 0, m, fric, L, W, H, r, off,
        I: (m * (L * L + W * W)) / 12,
        up: true, flip: null,
        alive: true, falling: false, fall: null,
    };
}

/** 横からの衝撃で返るか調べて、返り始める。imp: 受けた衝撃のベクトル */
function tryFlip(c, jx, jy, events) {
    if (c.flip || c.falling || !c.alive) return;
    const sx = -Math.sin(c.a), sy = Math.cos(c.a);
    const j = Math.hypot(jx, jy);
    if (j < 1e-6) return;
    const side = (jx * sx + jy * sy) / j;          // 横腹にどれだけまっすぐ当たったか
    if (Math.abs(side) < 0.72) return;
    const need = FLIP_J * (c.W / c.H) * (c.up ? 1 : 0.85);
    if (j / c.m < need) return;
    c.flip = { t: 0, dir: Math.sign(side) };
    if (events) events.push({ type: "flip", a: c.id, x: c.x, y: c.y, up: !c.up });
}

/**
 * 動く小物(鉛筆・ペン)。L: 長さ、W: 太さ、shape: "hex"(六角の鉛筆) | "round"(丸いペン)
 * a は長さ方向の向き(車と同じく軸 = (cos a, sin a))
 */
export function makeProp({ id, kind, x, y, a = 0, L, W, m = 0.45, shape = "hex" }) {
    const r = W / 2;
    return {
        id, kind, prop: true, shape, x, y, a, vx: 0, vy: 0, w: 0, m, L, W, r,
        off: Math.max(0, L / 2 - r),
        I: (m * (L * L + W * W)) / 12,
        roll: 0,                                   // 軸まわりに転がった角度(見た目用)
        muA: shape === "hex" ? 0.42 : 0.36,        // 軸に沿って滑るとき
        muL: shape === "hex" ? 0.2 : 0.09,         // 転がるとき
        alive: true, falling: false, fall: null,
    };
}

export function cloneWorld(world) {
    return {
        desk: world.desk, obstacles: world.obstacles, holes: world.holes,
        cars: world.cars.map((c) => ({ ...c, fall: c.fall && { ...c.fall }, flip: c.flip && { ...c.flip } })),
        props: (world.props || []).map((p) => ({ ...p, fall: p.fall && { ...p.fall } })),
    };
}

/** 線分 p1-q1 と p2-q2 のいちばん近い点の組(Ericson, Real-Time Collision Detection 5.1.9) */
function closestSegSeg(p1x, p1y, q1x, q1y, p2x, p2y, q2x, q2y) {
    const d1x = q1x - p1x, d1y = q1y - p1y, d2x = q2x - p2x, d2y = q2y - p2y;
    const rx = p1x - p2x, ry = p1y - p2y;
    const a = d1x * d1x + d1y * d1y, e = d2x * d2x + d2y * d2y, f = d2x * rx + d2y * ry;
    let s, t;
    if (a <= 1e-9 && e <= 1e-9) { s = 0; t = 0; }
    else if (a <= 1e-9) { s = 0; t = Math.max(0, Math.min(1, f / e)); }
    else {
        const c = d1x * rx + d1y * ry;
        if (e <= 1e-9) { t = 0; s = Math.max(0, Math.min(1, -c / a)); }
        else {
            const b = d1x * d2x + d1y * d2y, den = a * e - b * b;
            s = den > 1e-9 ? Math.max(0, Math.min(1, (b * f - c * e) / den)) : 0;
            t = (b * s + f) / e;
            if (t < 0) { t = 0; s = Math.max(0, Math.min(1, -c / a)); }
            else if (t > 1) { t = 1; s = Math.max(0, Math.min(1, (b - c) / a)); }
        }
    }
    return [p1x + d1x * s, p1y + d1y * s, p2x + d2x * t, p2y + d2y * t];
}

/** 体の芯の線分(車も小物も、軸に沿って ±off) */
function segOf(c) {
    const fx = Math.cos(c.a) * c.off, fy = Math.sin(c.a) * c.off;
    return [c.x - fx, c.y - fy, c.x + fx, c.y + fy];
}

/** カプセルどうしの当たり(どちらかが小物のとき)。押し離して衝撃を加え、衝撃の大きさを返す */
function capsuleContact(A, B, e, mu) {
    const [ax0, ay0, ax1, ay1] = segOf(A), [bx0, by0, bx1, by1] = segOf(B);
    const [pax, pay, pbx, pby] = closestSegSeg(ax0, ay0, ax1, ay1, bx0, by0, bx1, by1);
    const dx = pbx - pax, dy = pby - pay, d = Math.hypot(dx, dy), rr = A.r + B.r;
    if (d >= rr) return null;
    const nx = d > 1e-6 ? dx / d : -Math.sin(A.a), ny = d > 1e-6 ? dy / d : Math.cos(A.a);
    const pen = rr - d;
    const ima = 1 / A.m, imb = 1 / B.m, s = pen / (ima + imb) * 0.8;
    A.x -= nx * s * ima; A.y -= ny * s * ima;
    B.x += nx * s * imb; B.y += ny * s * imb;
    const px = pax + nx * A.r, py = pay + ny * A.r;
    return { j: applyImpulse(A, B, px, py, nx, ny, e, mu), x: px, y: py };
}

/** 机の上か(机はいくつかの長方形と円の和) */
export function onDesk(desk, x, y) {
    for (const p of desk) {
        if (p.type === "rect") { if (x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h) return true; }
        else if (p.type === "circle") { if ((x - p.x) ** 2 + (y - p.y) ** 2 <= p.r * p.r) return true; }
    }
    return false;
}

/** 落とし穴の中か(中心が穴に入ったら落ちる) */
export function inHole(world, x, y) {
    for (const h of world.holes || []) if ((x - h.x) ** 2 + (y - h.y) ** 2 <= h.r * h.r) return h;
    return null;
}

/**
 * (x, y) に半径 r の物を置けるか(ワープ先・落とし穴の場所えらび)。
 * 机の上に収まり、穴・障害物・車・小物にかからないこと。ignore: 数えない車の id
 */
export function spotFree(world, x, y, r, ignore = null, margin = 4) {
    for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2, px = x + Math.cos(a) * (r + margin), py = y + Math.sin(a) * (r + margin);
        if (!onDesk(world.desk, px, py)) return false;
    }
    if (!onDesk(world.desk, x, y)) return false;
    for (const h of world.holes || []) if (Math.hypot(x - h.x, y - h.y) < h.r + r + margin) return false;
    for (const o of world.obstacles) if (hitObstacle(o, x, y, r + margin)) return false;
    for (const c of world.cars) {
        if (!c.alive || c.falling || c.id === ignore) continue;
        if (Math.hypot(x - c.x, y - c.y) < r + c.L / 2 + margin) return false;
    }
    for (const p of world.props || []) {
        if (!p.alive || p.falling) continue;
        if (Math.hypot(x - p.x, y - p.y) < r + p.L / 2 + margin) return false;
    }
    return true;
}

/** 机のふちまでの距離(机の上の点について。CPU の評価用のおおまかな値) */
export function edgeDist(desk, x, y) {
    let best = 0;
    for (const p of desk) {
        let d;
        if (p.type === "rect") d = Math.min(x - p.x, p.x + p.w - x, y - p.y, p.y + p.h - y);
        else d = p.r - Math.hypot(x - p.x, y - p.y);
        if (d > best) best = d;
    }
    return best;
}

function circlesOf(c) {
    const fx = Math.cos(c.a), fy = Math.sin(c.a);
    return [-c.off, 0, c.off].map((s) => [c.x + fx * s, c.y + fy * s]);
}

/** 衝撃を接点に加える(B が null なら動かない相手) */
function applyImpulse(A, B, px, py, nx, ny, e, mu) {
    const rax = px - A.x, ray = py - A.y;
    const rbx = B ? px - B.x : 0, rby = B ? py - B.y : 0;
    const vax = A.vx - A.w * ray, vay = A.vy + A.w * rax;
    const vbx = B ? B.vx - B.w * rby : 0, vby = B ? B.vy + B.w * rbx : 0;
    const rvx = vbx - vax, rvy = vby - vay;
    const vn = rvx * nx + rvy * ny;
    if (vn >= 0) return 0;
    const ima = 1 / A.m, imb = B ? 1 / B.m : 0;
    const iIa = 1 / A.I, iIb = B ? 1 / B.I : 0;
    const ran = rax * ny - ray * nx, rbn = rbx * ny - rby * nx;
    const j = (-(1 + e) * vn) / (ima + imb + ran * ran * iIa + rbn * rbn * iIb);
    const apply = (jx, jy) => {
        A.vx -= jx * ima; A.vy -= jy * ima; A.w -= (rax * jy - ray * jx) * iIa;
        if (B) { B.vx += jx * imb; B.vy += jy * imb; B.w += (rbx * jy - rby * jx) * iIb; }
    };
    apply(j * nx, j * ny);
    // 接線方向の摩擦(角をかすめると回る)
    let tx = rvx - vn * nx, ty = rvy - vn * ny;
    const tl = Math.hypot(tx, ty);
    if (tl > 1e-6) {
        tx /= tl; ty /= tl;
        const rat = rax * ty - ray * tx, rbt = rbx * ty - rby * tx;
        let jt = -(rvx * tx + rvy * ty) / (ima + imb + rat * rat * iIa + rbt * rbt * iIb);
        jt = Math.max(-mu * j, Math.min(mu * j, jt));
        apply(jt * tx, jt * ty);
    }
    return j;
}

/** 円 (x, y, r) と障害物の当たり。当たっていれば [法線x, 法線y, めり込み, 接点x, 接点y] */
function hitObstacle(o, x, y, r) {
    if (o.type === "circle") {
        const dx = x - o.x, dy = y - o.y, d = Math.hypot(dx, dy);
        if (d >= r + o.r || d < 1e-6) return null;
        return [dx / d, dy / d, r + o.r - d, o.x + (dx / d) * o.r, o.y + (dy / d) * o.r];
    }
    // 回転した長方形
    const ca = Math.cos(o.a || 0), sa = Math.sin(o.a || 0);
    const lx = (x - o.x) * ca + (y - o.y) * sa, ly = -(x - o.x) * sa + (y - o.y) * ca;
    const hx = o.w / 2, hy = o.h / 2;
    const qx = Math.max(-hx, Math.min(hx, lx)), qy = Math.max(-hy, Math.min(hy, ly));
    let nx = lx - qx, ny = ly - qy, d = Math.hypot(nx, ny);
    let pen;
    if (d < 1e-6) { // 中心が中に入った: 近い辺から押し出す
        const ex = hx - Math.abs(lx), ey = hy - Math.abs(ly);
        if (ex < ey) { nx = Math.sign(lx) || 1; ny = 0; pen = ex + r; } else { nx = 0; ny = Math.sign(ly) || 1; pen = ey + r; }
    } else {
        if (d >= r) return null;
        nx /= d; ny /= d; pen = r - d;
    }
    const wx = nx * ca - ny * sa, wy = nx * sa + ny * ca;
    return [wx, wy, pen, o.x + qx * ca - qy * sa, o.y + qx * sa + qy * ca];
}

/**
 * 1ステップ進める。events に衝突などを積む(音・火花用。CPU の先読みでは null)
 */
export function step(world, dt = STEP, events = null) {
    const cars = world.cars;
    const props = world.props || [];
    for (const p of props) {
        if (!p.alive) continue;
        if (p.falling) {
            const f = p.fall;
            p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.w * dt;
            if (f.hole) { const k = Math.min(1, dt * 12); p.x += (f.hole.x - p.x) * k; p.y += (f.hole.y - p.y) * k; p.vx *= 0.9; p.vy *= 0.9; }
            f.vz += 520 * dt; f.z += f.vz * dt; f.t += dt;
            if (f.t > 1.3) p.alive = false;
            continue;
        }
        p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.w * dt;
        // 速度を「軸に沿う成分」と「転がる成分」に分けて、別々の摩擦で減らす
        const ax = Math.cos(p.a), ay = Math.sin(p.a);
        let va = p.vx * ax + p.vy * ay, vl = -p.vx * ay + p.vy * ax;
        const da = G_FRIC * p.muA * dt;
        // 六角は遅くなると面に乗って急に止まる
        const mul = p.shape === "hex" && Math.abs(vl) < 55 ? 0.9 : p.muL;
        const dl = G_FRIC * mul * dt;
        va = Math.abs(va) <= da ? 0 : va - Math.sign(va) * da;
        vl = Math.abs(vl) <= dl ? 0 : vl - Math.sign(vl) * dl;
        p.vx = va * ax - vl * ay; p.vy = va * ay + vl * ax;
        p.roll += (vl / p.r) * dt;
        if (vl === 0 && p.shape === "hex") { // 近い面へそろえる
            const k = Math.PI / 3, tgt = Math.round(p.roll / k) * k;
            p.roll += (tgt - p.roll) * Math.min(1, dt * 14);
        }
        // 棒が机の上で回るときの減速: 摩擦のトルク / 慣性モーメント = 3 mu g / L
        const wd = (3 * G_FRIC * p.muA / p.L) * dt;
        if (Math.abs(p.w) <= wd) p.w = 0; else p.w -= Math.sign(p.w) * wd;
    }
    for (const c of cars) {
        if (!c.alive) continue;
        if (c.falling) {
            const f = c.fall;
            c.x += c.vx * dt; c.y += c.vy * dt; c.a += c.w * dt;
            if (f.hole) { const k = Math.min(1, dt * 12); c.x += (f.hole.x - c.x) * k; c.y += (f.hole.y - c.y) * k; c.vx *= 0.9; c.vy *= 0.9; }
            f.vz += 520 * dt; f.z += f.vz * dt; f.t += dt;
            if (f.t > 1.3) c.alive = false;
            continue;
        }
        c.x += c.vx * dt; c.y += c.vy * dt; c.a += c.w * dt;
        let fk = c.up ? 1 : FLIP_FRIC;
        if (c.flip) { // 転がっている間はほとんど宙に浮いている
            c.flip.t += dt;
            fk = 0.55;
            if (c.flip.t >= FLIP_T) {
                c.up = !c.up; c.flip = null;
                if (events) events.push({ type: "flipLand", a: c.id, x: c.x, y: c.y });
            }
        }
        const sp = Math.hypot(c.vx, c.vy);
        const dec = G_FRIC * c.fric * fk * dt;
        if (sp <= dec) { c.vx = 0; c.vy = 0; } else { c.vx -= (c.vx / sp) * dec; c.vy -= (c.vy / sp) * dec; }
        const wd = W_FRIC * c.fric * fk * dt;
        if (Math.abs(c.w) <= wd) c.w = 0; else c.w -= Math.sign(c.w) * wd;
    }
    // 車どうし: 円の組のうち一番深いものを接点にする
    for (let i = 0; i < cars.length; i++) {
        const A = cars[i];
        if (!A.alive || A.falling) continue;
        for (let k = i + 1; k < cars.length; k++) {
            const B = cars[k];
            if (!B.alive || B.falling) continue;
            const rr = A.r + B.r;
            if ((A.x - B.x) ** 2 + (A.y - B.y) ** 2 > (A.L / 2 + B.L / 2 + 2) ** 2) continue;
            const ca = circlesOf(A), cb = circlesOf(B);
            let best = null;
            for (const [ax, ay] of ca) for (const [bx, by] of cb) {
                const dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy);
                if (d < rr && (!best || rr - d > best.pen)) best = { pen: rr - d, nx: d > 1e-6 ? dx / d : 1, ny: d > 1e-6 ? dy / d : 0, px: ax + dx * (A.r / rr), py: ay + dy * (A.r / rr) };
            }
            if (!best) continue;
            const ima = 1 / A.m, imb = 1 / B.m, s = best.pen / (ima + imb) * 0.8;
            A.x -= best.nx * s * ima; A.y -= best.ny * s * ima;
            B.x += best.nx * s * imb; B.y += best.ny * s * imb;
            const j = applyImpulse(A, B, best.px, best.py, best.nx, best.ny, E_CAR, MU_CAR);
            if (events && j > 25) events.push({ type: "hit", x: best.px, y: best.py, j, a: A.id, b: B.id });
            tryFlip(B, best.nx * j, best.ny * j, events);
            tryFlip(A, -best.nx * j, -best.ny * j, events);
        }
    }
    // 小物(鉛筆)と車、小物どうし
    for (let i = 0; i < props.length; i++) {
        const P = props[i];
        if (!P.alive || P.falling) continue;
        for (const c of cars) {
            if (!c.alive || c.falling) continue;
            if ((P.x - c.x) ** 2 + (P.y - c.y) ** 2 > (P.L / 2 + c.L / 2 + 2) ** 2) continue;
            const h = capsuleContact(c, P, 0.3, 0.3);
            // 鉛筆は低いので、車が乗り上げて少し浮くことはあっても返らない
            if (h && events && h.j > 12) events.push({ type: "prop", x: h.x, y: h.y, j: h.j, a: c.id, b: P.id });
        }
        for (let k = i + 1; k < props.length; k++) {
            const Q = props[k];
            if (!Q.alive || Q.falling) continue;
            if ((P.x - Q.x) ** 2 + (P.y - Q.y) ** 2 > (P.L / 2 + Q.L / 2 + 2) ** 2) continue;
            const h = capsuleContact(P, Q, 0.35, 0.25);
            if (h && events && h.j > 8) events.push({ type: "prop", x: h.x, y: h.y, j: h.j, a: P.id, b: Q.id });
        }
        // 動かない物: 線分に沿って並べた点のうち、いちばん深い 1点だけで受ける
        for (const o of world.obstacles) {
            const oR = o.type === "circle" ? o.r : Math.hypot(o.w, o.h) / 2;
            if ((P.x - o.x) ** 2 + (P.y - o.y) ** 2 > (P.L / 2 + oR + 2) ** 2) continue;
            const n = Math.max(2, Math.ceil((P.off * 2) / P.r) + 1);
            const fx = Math.cos(P.a), fy = Math.sin(P.a);
            let best = null;
            for (let q = 0; q < n; q++) {
                const sOff = -P.off + (2 * P.off * q) / (n - 1);
                const h = hitObstacle(o, P.x + fx * sOff, P.y + fy * sOff, P.r);
                if (h && (!best || h[2] > best[2])) best = h;
            }
            if (!best) continue;
            const [nx, ny, pen, px, py] = best;
            P.x += nx * pen; P.y += ny * pen;
            const j = applyImpulse(P, null, px, py, -nx, -ny, E_WALL, 0.2);
            if (events && j > 8) events.push({ type: "prop", x: px, y: py, j, a: P.id, b: null });
        }
    }
    // 障害物
    for (const c of cars) {
        if (!c.alive || c.falling) continue;
        for (const o of world.obstacles) {
            for (const [x, y] of circlesOf(c)) {
                const h = hitObstacle(o, x, y, c.r);
                if (!h) continue;
                const [nx, ny, pen, px, py] = h;
                c.x += nx * pen; c.y += ny * pen;
                const j = applyImpulse(c, null, px, py, -nx, -ny, E_WALL, 0.2);
                if (events && j > 25) events.push({ type: "wall", x: px, y: py, j, a: c.id, o });
            }
        }
    }
    // 机から落ちる
    for (const c of cars) {
        if (!c.alive || c.falling) continue;
        const hole = inHole(world, c.x, c.y);
        if (hole || !onDesk(world.desk, c.x, c.y)) {
            c.falling = true;
            c.fall = { z: 0, vz: 0, t: 0, fx: c.x, fy: c.y, hole };
            if (Math.abs(c.w) < 3) c.w += (Math.random() < 0.5 ? -1 : 1) * 2.5;
            if (events) events.push({ type: "fall", a: c.id, x: c.x, y: c.y });
        }
    }
    for (const p of props) {
        if (!p.alive || p.falling) continue;
        const hole = inHole(world, p.x, p.y);
        if (hole || !onDesk(world.desk, p.x, p.y)) {
            p.falling = true;
            p.fall = { z: 0, vz: 0, t: 0, fx: p.x, fy: p.y, hole };
            if (events) events.push({ type: "propFall", a: p.id, x: p.x, y: p.y });
        }
    }
}

export function atRest(world) {
    const still = (c) => !c.alive || (!c.falling && !c.flip && Math.hypot(c.vx, c.vy) < 3 && Math.abs(c.w) < 0.15);
    return world.cars.every(still) && (world.props || []).every(still);
}

/** 車の外形の、方向 (dx, dy) 側のふちまでの距離 */
export function extentToward(c, dx, dy) {
    const fx = Math.cos(c.a), fy = Math.sin(c.a);
    return Math.abs(dx * fx + dy * fy) * (c.L / 2) + Math.abs(-dx * fy + dy * fx) * (c.W / 2);
}

/**
 * ペン先が車のどこに当たるか。ang: 押す向き、spin: -1..1(押す線を横にずらす量。車の幅に対する割合)
 * 戻り値: { x, y: 当たった点、nx, ny: 当たった面の外向きの法線 }
 */
export function penContact(c, ang, spin = 0) {
    const fx = Math.cos(c.a), fy = Math.sin(c.a), sx = -fy, sy = fx;
    const dx = Math.cos(ang), dy = Math.sin(ang), qx = -dy, qy = dx;
    const hl = c.L / 2, hw = c.W / 2;
    // 車の座標(F = 機首の向き、S = 横)へ
    const dF = dx * fx + dy * fy, dS = dx * sx + dy * sy;
    const qF = qx * fx + qy * fy, qS = qx * sx + qy * sy;
    const reach = hl * Math.abs(qF) + hw * Math.abs(qS);  // 押す線をずらせる幅
    const lat = clampN(spin, -1, 1) * reach * 0.85;
    const oF = -dF * 200 + qF * lat, oS = -dS * 200 + qS * lat;
    // 線と長方形(slab 法)
    let tmin = -1e9, tmax = 1e9, axis = 0;
    for (const [o, d, h, k] of [[oF, dF, hl, 0], [oS, dS, hw, 1]]) {
        if (Math.abs(d) < 1e-9) { if (Math.abs(o) > h) return null; continue; }
        let t0 = (-h - o) / d, t1 = (h - o) / d;
        if (t0 > t1) [t0, t1] = [t1, t0];
        if (t0 > tmin) { tmin = t0; axis = k; }
        tmax = Math.min(tmax, t1);
    }
    if (tmin > tmax) return null;
    const pF = oF + dF * tmin, pS = oS + dS * tmin;
    let nF = 0, nS = 0;
    if (axis === 0) nF = -Math.sign(dF); else nS = -Math.sign(dS);
    return {
        x: c.x + fx * pF + sx * pS, y: c.y + fy * pF + sy * pS,
        nx: fx * nF + sx * nS, ny: fy * nF + sy * nS,
    };
}
const clampN = (v, a, b) => Math.max(a, Math.min(b, v));

/**
 * ペンで弾く。ang: 押す向き、power: 0..1、spin: -1..1(当てる位置を横にずらす)、boost: ペンと改造の倍率
 * pen: { grip: ペン先が面で滑りにくいか 0..1、twist: 回す力の倍率 }
 * 戻り値: 当たった点(描画用)
 */
export function flick(c, ang, power, spin = 0, boost = 1, pen = {}) {
    const grip = pen.grip ?? 0.7, twist = pen.twist ?? 1;
    const dx = Math.cos(ang), dy = Math.sin(ang);
    const J = (PEN_MIN + (PEN_MAX - PEN_MIN) * power) * boost; // 質量 1 の車がこの速度になる衝撃
    let hit = penContact(c, ang, spin);
    if (!hit) hit = penContact(c, ang, 0);
    let jx = dx * J, jy = dy * J;
    const dn = -(dx * hit.nx + dy * hit.ny);       // 面にどれだけまっすぐ当たったか
    if (dn < 0.999) {
        // 面に沿う成分はグリップのぶんしか伝わらない(残りはペン先が滑って逃げる)
        let tx = dx + dn * hit.nx, ty = dy + dn * hit.ny;
        const tl = Math.hypot(tx, ty);
        const Jn = J * Math.max(0, dn);
        let Jt = 0;
        if (tl > 1e-6) { tx /= tl; ty /= tl; Jt = Math.min(J * tl, grip * Jn); }
        jx = -hit.nx * Jn + tx * Jt; jy = -hit.ny * Jn + ty * Jt;
    }
    c.vx += jx / c.m; c.vy += jy / c.m;
    const rx = hit.x - c.x, ry = hit.y - c.y;
    c.w += (PEN_TORQUE * twist * (rx * jy - ry * jx)) / c.I;
    return hit;
}

/** 弾いたらどう飛び出すか(ガイド用。車は動かさない) */
export function flickPreview(c, ang, power, spin, boost, pen) {
    const q = { ...c, vx: 0, vy: 0, w: 0 };
    const hit = flick(q, ang, power, spin, boost, pen);
    return { vx: q.vx, vy: q.vy, w: q.w, hit };
}

/** 1発撃った結果を最後まで読む(CPU 用) */
export function simulateShot(world, carId, ang, power, spin, boost, maxT = 6, pen = {}) {
    const w = cloneWorld(world);
    const c = w.cars.find((q) => q.id === carId);
    flick(c, ang, power, spin, boost, pen);
    let t = 0;
    while (t < maxT) {
        step(w);
        t += STEP;
        if (t > 0.2 && atRest(w)) break;
    }
    // 落ち始めた車は最後まで落とす
    for (const q of w.cars) if (q.falling) q.alive = false;
    for (const q of w.props) if (q.falling) q.alive = false;
    return w;
}

export { STEP, FLIP_T };
